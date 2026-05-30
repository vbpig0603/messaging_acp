import { expect, test, describe, beforeEach, afterEach } from "bun:test";
import { AcpClient } from "../src/AcpClient";

// A small ACP test agent that responds over stdio
const ACP_AGENT_SCRIPT = `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });

rl.on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: 1,
        agentInfo: { name: "test-agent", version: "1.0.0" },
        agentCapabilities: { loadSession: true },
      },
    }) + "\\n");
  } else if (msg.method === "session/new") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: { sessionId: "sess_test001" },
    }) + "\\n");
  } else if (msg.method === "session/prompt") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "user_message_chunk", content: { type: "text", text: msg.params.prompt[0].text } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_thinking_chunk", content: { type: "text", text: "Let me think about that..." } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Here is the answer." } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: { stopReason: "end_turn" },
    }) + "\\n");
  }
});
`;

describe("AcpClient", () => {
  let client: AcpClient;

  beforeEach(() => {
    client = new AcpClient({
      command: process.execPath,
      args: ["-e", ACP_AGENT_SCRIPT],
    });
  });

  afterEach(async () => {
    await client.stop();
  });

  test("start initializes connection and returns agent info", async () => {
    const info = await client.start();
    expect(info.name).toBe("test-agent");
    expect(info.version).toBe("1.0.0");
  });

  test("newSession returns a sessionId", async () => {
    await client.start();
    const sessionId = await client.newSession({ cwd: "/tmp" });
    expect(sessionId).toBeString();
    expect(sessionId.length).toBeGreaterThan(0);
  });

  test("listSessions returns session list", async () => {
    await client.start();
    await client.newSession({ cwd: "/tmp" });
    const sessions = await client.listSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toBe("sess_test001");
  });

  test("prompt triggers sessionUpdate events with correct content", async () => {
    await client.start();
    const sessionId = await client.newSession({ cwd: "/tmp" });

    const updates: Array<{ sessionId: string; update: unknown }> = [];
    client.on("sessionUpdate", (sid, update) => {
      updates.push({ sessionId: sid, update });
    });

    await client.prompt(sessionId, "hello");
    expect(updates.length).toBeGreaterThanOrEqual(3);
    expect(updates[0].sessionId).toBe(sessionId);
  });

  test("stop closes the connection gracefully", async () => {
    await client.start();
    let closed = false;
    client.on("close", () => { closed = true; });
    await client.stop();
    expect(closed).toBe(true);
  });
});
