import type { JsonRpcMessage } from "./types";

export class Codec {
  private buffer = "";
  private _nextId = 0;

  encode(message: JsonRpcMessage): string {
    return JSON.stringify(message) + "\n";
  }

  decode(chunk: string): JsonRpcMessage[] {
    const messages: JsonRpcMessage[] = [];
    this.buffer += chunk;

    while (true) {
      const newlineIndex = this.buffer.indexOf("\n");
      if (newlineIndex === -1) break;

      const line = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);

      if (line.trim().length === 0) continue;

      try {
        messages.push(JSON.parse(line));
      } catch {
        // Skip invalid JSON lines
      }
    }

    return messages;
  }

  nextId(): number {
    this._nextId++;
    return this._nextId;
  }
}
