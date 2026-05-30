type ExtToWebview =
  | { type: "sessionUpdate"; sessionId: string; update: unknown }
  | { type: "permissionRequest"; sessionId: string; request: unknown }
  | { type: "sessionList"; sessions: Array<{ sessionId: string; cwd: string; createdAt: string }> }
  | { type: "error"; message: string };

type WebviewToExt =
  | { type: "newSession"; cwd: string }
  | { type: "switchSession"; sessionId: string }
  | { type: "closeSession"; sessionId: string }
  | { type: "prompt"; sessionId: string; message: string }
  | { type: "cancelPrompt"; sessionId: string }
  | { type: "permissionResponse"; sessionId: string; requestId: string; allowed: boolean }
  | { type: "openFile"; filePath: string; line: number };

export function encodeExtToWebview(msg: ExtToWebview): { command: string; data: Record<string, unknown> } {
  const { type, ...data } = msg;
  return { command: type, data: data as Record<string, unknown> };
}

export function encodeWebviewToExt(msg: WebviewToExt): Record<string, unknown> {
  return { ...msg } as Record<string, unknown>;
}
