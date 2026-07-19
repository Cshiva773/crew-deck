import { EventEmitter } from "node:events";
import type { ServerEvent } from "@crew-deck/shared";

/**
 * Tiny in-process pub/sub that fans server events out to every connected
 * SSE client (the cockpit). FR-11: the board updates in real time.
 */
class Bus extends EventEmitter {
  emitEvent(evt: ServerEvent) {
    this.emit("event", evt);
  }
  onEvent(fn: (evt: ServerEvent) => void) {
    this.on("event", fn);
    return () => this.off("event", fn);
  }
}

export const bus = new Bus();
