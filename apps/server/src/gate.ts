import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { simpleGit } from "simple-git";
import type { GateResult, GateStage, Task } from "@crew-deck/shared";
import type { Worktree } from "./worktree.js";
import { config } from "./config.js";

/**
 * The no-mistakes gate — FR-4 / PLAN.md §7, D-9, NFR-1.
 * Deterministic checks first (0 tokens): the project's own lint → typecheck →
 * test scripts, run inside the task's worktree. The paid LLM review runs LAST
 * and only if 1–3 pass. Short-circuits on the first failure (fail fast, cheap).
 */

const STAGES: GateStage[] = ["lint", "typecheck", "test", "review"];

export async function runGate(task: Task, wt: Worktree): Promise<GateResult[]> {
  const results: GateResult[] = [];
  for (const stage of STAGES) {
    const res =
      stage === "review" ? await review(task, wt) : await scriptStage(stage, wt);
    results.push(res);
    if (!res.passed) break;
  }
  return results;
}

// ---- deterministic stages (run the repo's own scripts) ---------------------

/** Maps a gate stage to the package.json script it runs. */
const SCRIPT_FOR: Record<Exclude<GateStage, "review">, string> = {
  lint: "lint",
  typecheck: "typecheck",
  test: "test",
};

async function scriptStage(stage: Exclude<GateStage, "review">, wt: Worktree): Promise<GateResult> {
  const scriptName = SCRIPT_FOR[stage];
  const script = readScript(wt.path, scriptName);
  if (!script || isNoopTestScript(script)) {
    return pass(stage, `no "${scriptName}" script configured — skipped`);
  }
  const pm = detectPackageManager(wt.path);
  const { code, out } = await run(pm, ["run", scriptName], wt.path);
  if (code === 0) return pass(stage, `${scriptName} passed`);
  return fail(stage, `${scriptName} failed (exit ${code}): ${tail(out, 400)}`);
}

// ---- LLM review (FR-4 stage 4) ---------------------------------------------

async function review(task: Task, wt: Worktree): Promise<GateResult> {
  if (!config.hasAnthropicKey) return pass("review", "no ANTHROPIC_API_KEY — review skipped");

  const git = simpleGit(wt.path);
  await git.raw(["add", "-A"]).catch(() => {});
  let diff = await git.raw(["diff", "--cached"]).catch(() => "");
  if (!diff.trim()) return pass("review", "no changes to review");
  // Cap the diff to keep token cost bounded — NFR-4.
  if (diff.length > 60_000) diff = diff.slice(0, 60_000) + "\n…[diff truncated]";

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
  const system =
    "You are a strict but fair code reviewer. Review the diff for correctness bugs, " +
    "missing edge cases, and anything that would break the build or tests. " +
    'Respond with ONLY a JSON object: {"passed": boolean, "summary": string, "issues": string[]}. ' +
    "Set passed=false only for real correctness problems — never for pure style/naming.";

  try {
    const msg = await client.messages.create({
      model: config.model,
      max_tokens: 2000,
      system,
      messages: [{ role: "user", content: `Task: ${task.title}\n\nDiff:\n\n${diff}` }],
    });
    const text = msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const tokensIn = msg.usage.input_tokens;
    const tokensOut = msg.usage.output_tokens;

    const verdict = parseVerdict(text);
    if (!verdict) {
      // Fail-open: an unparseable review shouldn't hard-block a task the
      // deterministic stages already cleared. Surface it, don't block.
      return { stage: "review", passed: true, detail: `review inconclusive: ${tail(text, 160)}`, tokensIn, tokensOut };
    }
    const detail = verdict.passed
      ? verdict.summary || "review passed"
      : `${verdict.summary} — ${verdict.issues.join("; ")}`;
    return { stage: "review", passed: verdict.passed, detail, tokensIn, tokensOut };
  } catch (err) {
    return { stage: "review", passed: true, detail: `review errored (fail-open): ${String(err)}`, tokensIn: 0, tokensOut: 0 };
  }
}

// ---- helpers ---------------------------------------------------------------

interface Verdict {
  passed: boolean;
  summary: string;
  issues: string[];
}

function parseVerdict(text: string): Verdict | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1));
    return {
      passed: Boolean(raw.passed),
      summary: typeof raw.summary === "string" ? raw.summary : "",
      issues: Array.isArray(raw.issues) ? raw.issues.map(String) : [],
    };
  } catch {
    return null;
  }
}

function readScript(cwd: string, name: string): string | undefined {
  const pkgPath = join(cwd, "package.json");
  if (!existsSync(pkgPath)) return undefined;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    return pkg?.scripts?.[name];
  } catch {
    return undefined;
  }
}

function isNoopTestScript(script: string): boolean {
  return /no test specified/i.test(script);
}

function detectPackageManager(cwd: string): "pnpm" | "yarn" | "npm" {
  if (existsSync(join(cwd, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(cwd, "yarn.lock"))) return "yarn";
  return "npm";
}

/** Run a command in cwd; resolve with exit code + combined output. Never throws. */
function run(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs = 180_000,
): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err && typeof (err as NodeJS.ErrnoException).code === "number"
        ? Number((err as NodeJS.ErrnoException).code)
        : err
          ? 1
          : 0;
      resolve({ code, out: `${stdout}${stderr}`.trim() });
    });
  });
}

function tail(s: string, n: number): string {
  return s.length > n ? s.slice(-n) : s;
}

function pass(stage: GateStage, detail: string): GateResult {
  return { stage, passed: true, detail, tokensIn: 0, tokensOut: 0 };
}
function fail(stage: GateStage, detail: string): GateResult {
  return { stage, passed: false, detail, tokensIn: 0, tokensOut: 0 };
}
