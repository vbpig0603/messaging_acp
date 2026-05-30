import type { JsonRpcMessage } from "./types";

export class Codec {
  private buffer = "";
  private _nextId = 0;
  private readonly maxBufferSize = 10 * 1024 * 1024;

  encode(message: JsonRpcMessage): string {
    return JSON.stringify(message) + "\n";
  }

  decode(chunk: string): JsonRpcMessage[] {
    const messages: JsonRpcMessage[] = [];
    this.buffer += chunk;

    if (this.buffer.length > this.maxBufferSize) {
      throw new Error("Codec buffer exceeded maximum size");
    }

    while (true) {
      const newlineIndex = this.buffer.indexOf("\n");
      if (newlineIndex === -1) break;

      const line = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);

      if (line.length === 0) continue;

      try {
        messages.push(JSON.parse(line));
      } catch {
        console.warn("Codec: skipping malformed JSON line");
      }
    }

    return messages;
  }

  nextId(): number {
    this._nextId++;
    return this._nextId;
  }
}
