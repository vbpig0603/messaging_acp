import { expect, test, describe } from "bun:test";
import { Codec } from "../src/codec";
import type { JsonRpcRequest, JsonRpcResponse } from "../src/types";

describe("Codec", () => {
  test("encodes a JSON-RPC request to a newline-terminated string", () => {
    const codec = new Codec();
    const request: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: 1, clientInfo: { name: "test", version: "0.1.0" } },
    };
    const encoded = codec.encode(request);
    expect(encoded).toBe(JSON.stringify(request) + "\n");
  });

  test("decodes a single newline-terminated JSON-RPC message", () => {
    const codec = new Codec();
    const raw = `{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":1}}\n`;
    const messages = codec.decode(raw);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: { protocolVersion: 1 },
    });
  });

  test("decodes multiple newline-delimited messages from one buffer", () => {
    const codec = new Codec();
    const raw =
      `{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"s1","update":{"sessionUpdate":"user_message_chunk","content":{"type":"text","text":"hello"}}}}\n` +
      `{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"s1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"hi"}}}}\n`;
    const messages = codec.decode(raw);
    expect(messages).toHaveLength(2);
  });

  test("handles partial messages across multiple decode calls (buffering)", () => {
    const codec = new Codec();
    const part1 = `{"jsonrpc":"2.0","id":1,"result":{"protocolVersion"`;
    const part2 = `:1}}\n`;

    let messages = codec.decode(part1);
    expect(messages).toHaveLength(0);

    messages = codec.decode(part2);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: { protocolVersion: 1 },
    });
  });

  test("tracks and increments request IDs with nextId()", () => {
    const codec = new Codec();
    expect(codec.nextId()).toBe(1);
    expect(codec.nextId()).toBe(2);
    expect(codec.nextId()).toBe(3);
  });
});
