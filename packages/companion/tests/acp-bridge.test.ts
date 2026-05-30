import { expect, test, describe } from "bun:test";
import { encodeExtToWebview, encodeWebviewToExt } from "../src/acp-bridge";

describe("acp-bridge message protocol", () => {
  test("encodeExtToWebview: sessionUpdate", () => {
    const result = encodeExtToWebview({
      type: "sessionUpdate",
      sessionId: "s1",
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hello" } },
    });
    expect(result.command).toBe("sessionUpdate");
    expect(result.data.sessionId).toBe("s1");
  });

  test("encodeExtToWebview: permissionRequest", () => {
    const result = encodeExtToWebview({
      type: "permissionRequest",
      sessionId: "s1",
      request: { requestId: "r1", toolName: "bash", toolCallId: "tc1", args: { command: "ls" } },
    });
    expect(result.command).toBe("permissionRequest");
    expect(result.data.request.toolName).toBe("bash");
  });

  test("encodeExtToWebview: sessionList", () => {
    const result = encodeExtToWebview({
      type: "sessionList",
      sessions: [{ sessionId: "s1", cwd: "/tmp", createdAt: "2026-01-01" }],
    });
    expect(result.command).toBe("sessionList");
    expect(result.data.sessions).toHaveLength(1);
  });

  test("encodeExtToWebview: error", () => {
    const result = encodeExtToWebview({ type: "error", message: "connection lost" });
    expect(result.command).toBe("error");
    expect(result.data.message).toBe("connection lost");
  });

  test("encodeWebviewToExt: newSession", () => {
    const result = encodeWebviewToExt({ type: "newSession", cwd: "/project" });
    expect(result).toEqual({ type: "newSession", cwd: "/project" });
  });

  test("encodeWebviewToExt: prompt", () => {
    const result = encodeWebviewToExt({ type: "prompt", sessionId: "s1", message: "hi" });
    expect(result).toEqual({ type: "prompt", sessionId: "s1", message: "hi" });
  });

  test("encodeWebviewToExt: openFile", () => {
    const result = encodeWebviewToExt({ type: "openFile", filePath: "src/index.ts", line: 42 });
    expect(result).toEqual({ type: "openFile", filePath: "src/index.ts", line: 42 });
  });

  test("encodeWebviewToExt: closeSession", () => {
    const result = encodeWebviewToExt({ type: "closeSession", sessionId: "s1" });
    expect(result).toEqual({ type: "closeSession", sessionId: "s1" });
  });
});
