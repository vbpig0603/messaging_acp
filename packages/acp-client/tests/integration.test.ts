import { expect, test, describe } from "bun:test";
import { AcpClient } from "../src/AcpClient";

// A script that simulates a full ACP agent lifecycle
const FULL_AGENT_SCRIPT = `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", id: msg.id,
      result: { protocolVersion: 1, agentInfo: { name: "full-agent", version: "2.0.0" }, agentCapabilities: { loadSession: true } },
    }) + "\\n");
  } else if (msg.method === "session/new") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", id: msg.id,
      result: { sessionId: "sess_full_" + Date.now() },
    }) + "\\n");
  } else if (msg.method === "session/prompt") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_thinking_chunk", content: { type: "text", text: "analyzing..." } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "result from agent" } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", method: "session/update",
      params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_status_chunk", content: { type: "text", text: "done" } } },
    }) + "\\n");
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", id: msg.id,
      result: { stopReason: "end_turn" },
    }) + "\\n");
  } else if (msg.method === "session/list") {
    process.stdout.write(JSON.stringify({
      jsonrpc: "2.0", id: msg.id,
      result: { sessionIds: ["sess_full_123"] },
    }) + "\\n");
  }
});
`;

describe("AcpClient Integration", () => {
  test("full lifecycle: initialize -> newSession -> prompt -> updates", async () => {
    const client = new AcpClient({
      command: process.execPath,
      args: ["-e", FULL_AGENT_SCRIPT],
    });

    const info = await client.start();
    expect(info.name).toBe("full-agent");

    const sessionId = await client.newSession({ cwd: "/project" });
    expect(sessionId).toBeString();

    const updates: Array<{ sessionId: string; update: unknown }> = [];
    client.on("sessionUpdate", (sid, update) => {
      updates.push({ sessionId: sid, update });
    });

    await client.prompt(sessionId, "analyze this code");

    expect(updates.length).toBe(3);
    const updateTypes = updates.map((u) => (u.update as { sessionUpdate: string }).sessionUpdate);
    expect(updateTypes).toContain("agent_thinking_chunk");
    expect(updateTypes).toContain("agent_message_chunk");
    expect(updateTypes).toContain("agent_status_chunk");

    await client.stop();
  });
});
