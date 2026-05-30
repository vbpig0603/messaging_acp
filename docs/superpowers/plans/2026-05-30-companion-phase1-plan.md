# ConferAnts Companion Phase 1 實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立 ConferAnts Companion — 一個 VS Code 擴充套件，透過 ACP stdio 連接 opencode，提供雙區聊天 UI。

**Architecture:** monorepo 結構，`acp-client`（共用 ACP client 函式庫）和 `companion`（VS Code Extension）兩個套件。acp-client 封裝 JSON-RPC over stdio 通訊，companion 則由 extension host (Node.js) 和 webview UI (純 DOM) 組成，兩者透過 `postMessage` 橋接。

**Tech Stack:** TypeScript, Bun (acp-client 測試), VS Code Extension API (companion), 原生 DOM API (webview UI)

---

## 前置作業：專案重組

### Task 0: 清理舊腳手架，建立 monorepo 結構

**Files:**
- Modify: `package.json` (root)
- Modify: `tsconfig.json` (root)
- Delete: `src/db.ts`
- Delete: `src/rpc.ts`
- Delete: `src/slack.ts`
- Delete: `tests/db.test.ts`
- Delete: `tests/rpc.test.ts`
- Delete: `tests/sanity.test.ts`
- Delete: `tests/slack.test.ts`
- Create: `packages/acp-client/package.json`
- Create: `packages/acp-client/tsconfig.json`
- Create: `packages/companion/package.json`
- Create: `packages/companion/tsconfig.json`

- [ ] **Step 1: 更新 root 的 package.json 加上 workspaces**

```json
{
  "name": "conferants",
  "version": "1.0.0",
  "type": "module",
  "workspaces": [
    "packages/*"
  ],
  "devDependencies": {
    "@types/bun": "latest"
  }
}
```

- [ ] **Step 2: 更新 root 的 tsconfig.json 作為 base**

Run: `git rm src/db.ts src/rpc.ts src/slack.ts tests/db.test.ts tests/rpc.test.ts tests/sanity.test.ts tests/slack.test.ts`

Update `package.json` and `tsconfig.json` with above content.

Commit:
```
git add package.json tsconfig.json
git commit -m "chore: add workspaces to monorepo"
git rm src/db.ts src/rpc.ts src/slack.ts tests/db.test.ts tests/rpc.test.ts tests/sanity.test.ts tests/slack.test.ts
git commit -m "chore: remove old scaffolding"
```

- [ ] **Step 3: 建立 acp-client 的 package.json**

```json
{
  "name": "acp-client",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "devDependencies": {
    "@types/node": "^latest"
  }
}
```

- [ ] **Step 4: 建立 acp-client 的 tsconfig.json**

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "types": ["node"]
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 5: 建立 companion 的 package.json**

```json
{
  "name": "companion",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/extension.ts",
  "engines": {
    "vscode": "^1.85.0"
  },
  "activationEvents": [],
  "contributes": {
    "commands": [
      {
        "command": "conferants.open",
        "title": "Open ConferAnts Companion"
      }
    ],
    "configuration": {
      "title": "ConferAnts",
      "properties": {
        "conferants.consoleMaxHeight": {
          "type": "number",
          "default": 200,
          "description": "console log 區塊最大高度（px）"
        },
        "conferants.opencodeCommand": {
          "type": "string",
          "default": "opencode",
          "description": "opencode 執行檔路徑或命令"
        },
        "conferants.opencodeArgs": {
          "type": "array",
          "default": [],
          "description": "opencode 額外的 CLI 參數"
        }
      }
    }
  },
  "dependencies": {
    "acp-client": "workspace:*"
  },
  "devDependencies": {
    "@types/vscode": "^1.85.0"
  }
}
```

- [ ] **Step 6: 建立 companion 的 tsconfig.json**

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "types": ["node"]
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 7: Commit**

```
git add packages/
git commit -m "chore: setup monorepo packages (acp-client, companion)"
```

---

## Part A: acp-client（共用套件）

### Task A1: 定義 ACP 型別

**Files:**
- Create: `packages/acp-client/src/types.ts`

- [ ] **Step 1: 寫入型別定義**

```typescript
// JSON-RPC 2.0 base types
export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number | string;
  result?: unknown;
  error?: JsonRpcError;
}

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export type JsonRpcMessage = JsonRpcRequest | JsonRpcResponse | JsonRpcNotification;

// ACP Agent capabilities
export interface AgentCapabilities {
  loadSession?: boolean;
  sessionCapabilities?: {
    resume?: Record<string, never>;
    close?: Record<string, never>;
  };
  mcpCapabilities?: {
    http?: boolean;
    sse?: boolean;
  };
}

export interface AgentInfo {
  name: string;
  version: string;
}

// ACP method params
export interface InitializeParams {
  protocolVersion: number;
  clientInfo: {
    name: string;
    version: string;
  };
}

export interface InitializeResult {
  protocolVersion: number;
  agentInfo: AgentInfo;
  agentCapabilities: AgentCapabilities;
}

export interface NewSessionParams {
  cwd: string;
  mcpServers?: McpServerConfig[];
}

export interface McpServerConfig {
  name: string;
  command: string;
  args?: string[];
  env?: { name: string; value: string }[];
}

export interface SessionInfo {
  sessionId: string;
  cwd: string;
  createdAt: string;
}

export interface NewSessionResult {
  sessionId: string;
}

export interface PromptParams {
  sessionId: string;
  prompt: { text: string; role: "user" }[];
}

// ACP content block types
export type SessionUpdateType =
  | "user_message_chunk"
  | "agent_message_chunk"
  | "agent_thinking_chunk"
  | "tool_call"
  | "tool_result"
  | "permission_request"
  | "agent_status_chunk"
  | "error";

export interface TextContent {
  type: "text";
  text: string;
}

export interface ResourceLinkContent {
  type: "resource_link";
  uri: string;
  name: string;
}

export interface ResourceContent {
  type: "resource";
  resource: {
    uri: string;
    text: string;
    mimeType: string;
  };
}

export interface ToolCallContent {
  type: "tool_call";
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface ToolResultContent {
  type: "tool_result";
  toolCallId: string;
  toolName: string;
  result: {
    content: TextContent[];
    isError: boolean;
  };
}

export interface PermissionRequestContent {
  type: "permission_request";
  requestId: string;
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
  label?: string;
}

export type ContentBlock =
  | TextContent
  | ResourceLinkContent
  | ResourceContent
  | ToolCallContent
  | ToolResultContent
  | PermissionRequestContent;

export interface SessionUpdate {
  sessionUpdate: SessionUpdateType;
  content: ContentBlock;
}

export interface SessionUpdateParams {
  sessionId: string;
  update: SessionUpdate;
}

export interface CancelParams {
  sessionId: string;
}

export interface CloseSessionParams {
  sessionId: string;
}

export interface AcpClientConfig {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}
```

- [ ] **Step 2: Commit**

```
git add packages/acp-client/src/types.ts
git commit -m "feat(acp-client): define ACP protocol types"
```

---

### Task A2: 實作 JSON-RPC 編解碼器

**Files:**
- Create: `packages/acp-client/src/codec.ts`
- Create: `packages/acp-client/tests/codec.test.ts`

- [ ] **Step 1: 寫入測試**

`packages/acp-client/tests/codec.test.ts`:
```typescript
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
```

- [ ] **Step 2: 執行測試確認失敗**

```
bun test packages/acp-client/tests/codec.test.ts
```
Expected: FAIL — `Codec` class not found.

- [ ] **Step 3: 實作 Codec**

`packages/acp-client/src/codec.ts`:
```typescript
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
        // Skip invalid JSON lines; error will surface via higher-level handling
      }
    }

    return messages;
  }

  nextId(): number {
    this._nextId++;
    return this._nextId;
  }
}
```

- [ ] **Step 4: 執行測試確認通過**

```
bun test packages/acp-client/tests/codec.test.ts
```
Expected: PASS — all 5 tests pass.

- [ ] **Step 5: Commit**

```
git add packages/acp-client/src/codec.ts packages/acp-client/tests/codec.test.ts
git commit -m "feat(acp-client): implement JSON-RPC codec with newline framing"
```

---

### Task A3: 實作 stdio transport

**Files:**
- Create: `packages/acp-client/src/transport.ts`

- [ ] **Step 1: 實作 Transport**

`packages/acp-client/src/transport.ts`:
```typescript
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";

export interface TransportConfig {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export class Transport extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;

  constructor(private config: TransportConfig) {
    super();
  }

  start(): void {
    const env = { ...process.env, ...this.config.env };

    this.process = spawn(this.config.command, this.config.args ?? [], {
      cwd: this.config.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    this.process.stdout.on("data", (chunk: Buffer) => {
      this.emit("data", chunk.toString());
    });

    this.process.stderr.on("data", (chunk: Buffer) => {
      this.emit("stderr", chunk.toString());
    });

    this.process.on("close", (code: number | null) => {
      this.emit("close", code);
    });

    this.process.on("error", (err: Error) => {
      this.emit("error", err);
    });
  }

  send(data: string): void {
    if (!this.process || !this.process.stdin.writable) {
      throw new Error("Transport not connected");
    }
    this.process.stdin.write(data);
  }

  stop(): void {
    if (this.process) {
      this.process.stdin.end();
      this.process.kill();
      this.process = null;
    }
  }
}
```

- [ ] **Step 2: Commit**

```
git add packages/acp-client/src/transport.ts
git commit -m "feat(acp-client): implement stdio transport (spawn + pipe)"
```

---

### Task A4: 實作 AcpClient 主類別

**Files:**
- Create: `packages/acp-client/src/AcpClient.ts`
- Create: `packages/acp-client/src/index.ts`
- Create: `packages/acp-client/tests/AcpClient.test.ts`

- [ ] **Step 1: 寫入測試**

`packages/acp-client/tests/AcpClient.test.ts`:
```typescript
import { expect, test, describe, beforeEach, afterEach } from "bun:test";
import { AcpClient } from "../src/AcpClient";
import type { AcpClientConfig } from "../src/types";

// A small test agent script that speaks ACP over stdio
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
    // Stream a user message chunk, then agent response, then status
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

  const config: AcpClientConfig = {
    command: process.execPath, // Use current node/bun to run the agent script
    args: ["-e", ACP_AGENT_SCRIPT],
  };

  beforeEach(() => {
    client = new AcpClient(config);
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
    // First should be user message echo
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
```

- [ ] **Step 2: 執行測試確認失敗**

```
bun test packages/acp-client/tests/AcpClient.test.ts
```
Expected: FAIL — `AcpClient` class not found.

- [ ] **Step 3: 實作 AcpClient**

`packages/acp-client/src/AcpClient.ts`:
```typescript
import { EventEmitter } from "node:events";
import { Transport, type TransportConfig } from "./transport";
import { Codec } from "./codec";
import type {
  AcpClientConfig,
  AgentInfo,
  InitializeParams,
  NewSessionParams,
  SessionUpdateParams,
  PermissionRequest,
} from "./types";

type AcpClientEvents = {
  sessionUpdate: [sessionId: string, update: unknown];
  permissionRequest: [sessionId: string, request: PermissionRequest];
  error: [error: Error];
  close: [];
};

export class AcpClient extends EventEmitter<AcpClientEvents> {
  private transport: Transport;
  private codec = new Codec();
  private sessions: string[] = [];
  private pendingRequests = new Map<number | string, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  private started = false;

  constructor(config: AcpClientConfig) {
    super();
    const transportConfig: TransportConfig = {
      command: config.command,
      args: config.args,
      cwd: config.cwd,
      env: config.env,
    };
    this.transport = new Transport(transportConfig);
    this.transport.on("data", (chunk: string) => this.handleData(chunk));
    this.transport.on("stderr", (msg: string) => this.emit("error", new Error(`stderr: ${msg}`)));
    this.transport.on("close", () => {
      this.started = false;
      this.emit("close");
    });
    this.transport.on("error", (err: Error) => this.emit("error", err));
  }

  async start(): Promise<AgentInfo> {
    this.transport.start();
    this.started = true;

    const id = this.codec.nextId();
    const initParams: InitializeParams = {
      protocolVersion: 1,
      clientInfo: { name: "conferants-companion", version: "0.1.0" },
    };
    const result = await this.sendRequest(id, "initialize", initParams) as { protocolVersion: number; agentInfo: AgentInfo; agentCapabilities: unknown };

    return result.agentInfo;
  }

  async stop(): Promise<void> {
    this.transport.stop();
    this.started = false;
  }

  async newSession(params: NewSessionParams): Promise<string> {
    this.ensureStarted();
    const id = this.codec.nextId();
    const result = await this.sendRequest(id, "session/new", params) as { sessionId: string };
    this.sessions.push(result.sessionId);
    return result.sessionId;
  }

  async listSessions(): Promise<string[]> {
    this.ensureStarted();
    return [...this.sessions];
  }

  async closeSession(sessionId: string): Promise<void> {
    this.ensureStarted();
    const id = this.codec.nextId();
    await this.sendRequest(id, "session/close", { sessionId });
    this.sessions = this.sessions.filter((s) => s !== sessionId);
  }

  async prompt(sessionId: string, message: string): Promise<void> {
    this.ensureStarted();
    const id = this.codec.nextId();
    await this.sendRequest(id, "session/prompt", {
      sessionId,
      prompt: [{ text: message, role: "user" }],
    });
  }

  async cancel(sessionId: string): Promise<void> {
    this.ensureStarted();
    const id = this.codec.nextId();
    await this.sendRequest(id, "session/cancel", { sessionId });
  }

  async respondToPermission(sessionId: string, requestId: string, allowed: boolean): Promise<void> {
    this.ensureStarted();
    const id = this.codec.nextId();
    await this.sendRequest(id, "session/permissionResponse", { sessionId, requestId, allowed });
  }

  private ensureStarted(): void {
    if (!this.started) {
      throw new Error("AcpClient not started. Call start() first.");
    }
  }

  private sendRequest(id: number | string, method: string, params: Record<string, unknown>): Promise<unknown> {
    const payload = this.codec.encode({
      jsonrpc: "2.0",
      id,
      method,
      params,
    });
    this.transport.send(payload);

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, { resolve, reject });
    });
  }

  private handleData(chunk: string): void {
    const messages = this.codec.decode(chunk);

    for (const msg of messages) {
      if ("id" in msg && !("method" in msg)) {
        // This is a response
        const pending = this.pendingRequests.get(msg.id);
        if (pending) {
          this.pendingRequests.delete(msg.id);
          if (msg.error) {
            pending.reject(new Error(msg.error.message));
          } else {
            pending.resolve(msg.result);
          }
        }
      } else if ("method" in msg) {
        // This is a notification or request
        const method = msg.method as string;
        const params = (msg as { params?: Record<string, unknown> }).params ?? {};

        if (method === "session/update") {
          const updateParams = params as unknown as SessionUpdateParams;
          const update = updateParams.update;
          const updateType = update.sessionUpdate;

          if (updateType === "permission_request") {
            this.emit("permissionRequest", updateParams.sessionId, update.content as PermissionRequest);
          }

          this.emit("sessionUpdate", updateParams.sessionId, update);
        }
      }
    }
  }
}
```

- [ ] **Step 4: 匯出 index.ts**

`packages/acp-client/src/index.ts`:
```typescript
export { AcpClient } from "./AcpClient";
export { Transport } from "./transport";
export { Codec } from "./codec";
export type * from "./types";
```

- [ ] **Step 5: 執行測試確認通過**

```
bun test packages/acp-client/tests/AcpClient.test.ts
```
Expected: PASS.

- [ ] **Step 6: Commit**

```
git add packages/acp-client/src/AcpClient.ts packages/acp-client/src/index.ts packages/acp-client/tests/AcpClient.test.ts
git commit -m "feat(acp-client): implement AcpClient with session, prompt, and event streaming"
```

---

### Task A5: acp-client 整合測試

**Files:**
- Create: `packages/acp-client/tests/integration.test.ts`

- [ ] **Step 1: 寫入整合測試**

`packages/acp-client/tests/integration.test.ts`:
```typescript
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
    // Simulate streaming content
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
  test("full lifecycle: initialize → newSession → prompt → updates", async () => {
    const client = new AcpClient({
      command: process.execPath,
      args: ["-e", FULL_AGENT_SCRIPT],
    });

    // Start
    const info = await client.start();
    expect(info.name).toBe("full-agent");

    // New session
    const sessionId = await client.newSession({ cwd: "/project" });
    expect(sessionId).toBeString();

    // Collect updates
    const updates: Array<{ sessionId: string; update: unknown }> = [];
    client.on("sessionUpdate", (sid, update) => {
      updates.push({ sessionId: sid, update });
    });

    // Prompt
    await client.prompt(sessionId, "analyze this code");

    // Verify updates
    expect(updates.length).toBe(3);
    const updateTypes = updates.map((u) => (u.update as { sessionUpdate: string }).sessionUpdate);
    expect(updateTypes).toContain("agent_thinking_chunk");
    expect(updateTypes).toContain("agent_message_chunk");
    expect(updateTypes).toContain("agent_status_chunk");

    await client.stop();
  });
});
```

- [ ] **Step 2: 執行整合測試**

```
bun test packages/acp-client/tests/integration.test.ts
```
Expected: PASS — full lifecycle works.

- [ ] **Step 3: Commit**

```
git add packages/acp-client/tests/integration.test.ts
git commit -m "test(acp-client): add integration test for full ACP lifecycle"
```

---

## Part B: Companion Extension

### Task B1: 實作 acp-bridge.ts（訊息橋接）

**Files:**
- Create: `packages/companion/src/acp-bridge.ts`
- Create: `packages/companion/tests/acp-bridge.test.ts`

- [ ] **Step 1: 寫入測試**

`packages/companion/tests/acp-bridge.test.ts`:
```typescript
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
```

- [ ] **Step 2: 執行測試確認失敗**

```
bun test packages/companion/tests/acp-bridge.test.ts
```
Expected: FAIL.

- [ ] **Step 3: 實作 acp-bridge.ts**

`packages/companion/src/acp-bridge.ts`:
```typescript
import type { SessionUpdate, PermissionRequest, SessionInfo } from "acp-client";

type ExtToWebview =
  | { type: "sessionUpdate"; sessionId: string; update: SessionUpdate }
  | { type: "permissionRequest"; sessionId: string; request: PermissionRequest }
  | { type: "sessionList"; sessions: SessionInfo[] }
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

export function decodeExtToWebview(command: string, data: Record<string, unknown>): ExtToWebview {
  return { type: data.type ?? command, ...data } as unknown as ExtToWebview;
}

export function encodeWebviewToExt(msg: WebviewToExt): Record<string, unknown> {
  return { ...msg } as Record<string, unknown>;
}

export function decodeWebviewToExt(raw: Record<string, unknown>): WebviewToExt {
  return raw as unknown as WebviewToExt;
}
```

- [ ] **Step 4: 執行測試確認通過**

```
bun test packages/companion/tests/acp-bridge.test.ts
```
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add packages/companion/src/acp-bridge.ts packages/companion/tests/acp-bridge.test.ts
git commit -m "feat(companion): implement acp-bridge message protocol"
```

---

### Task B2: 實作 extension.ts

**Files:**
- Create: `packages/companion/src/extension.ts`

- [ ] **Step 1: 實作 extension.ts**

`packages/companion/src/extension.ts`:
```typescript
import * as vscode from "vscode";
import { AcpClient } from "acp-client";
import { encodeExtToWebview, decodeWebviewToExt } from "./acp-bridge";

let acpClient: AcpClient | null = null;
let currentPanel: vscode.WebviewPanel | null = null;

function getConfig() {
  const config = vscode.workspace.getConfiguration("conferants");
  return {
    opencodeCommand: config.get<string>("opencodeCommand", "opencode"),
    opencodeArgs: config.get<string[]>("opencodeArgs", []),
    consoleMaxHeight: config.get<number>("consoleMaxHeight", 200),
  };
}

export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand("conferants.open", () => {
    openCompanionPanel(context);
  });
  context.subscriptions.push(disposable);
}

async function openCompanionPanel(context: vscode.ExtensionContext) {
  const config = getConfig();

  currentPanel = vscode.window.createWebviewPanel(
    "conferants",
    "ConferAnts Companion",
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
    }
  );

  // Set HTML
  currentPanel.webview.html = getWebviewHtml(context, currentPanel.webview);

  // Apply config
  currentPanel.webview.postMessage({
    command: "config",
    data: { consoleMaxHeight: config.consoleMaxHeight },
  });

  // Start acp-client
  acpClient = new AcpClient({
    command: config.opencodeCommand,
    args: config.opencodeArgs,
    cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
  });

  try {
    await acpClient.start();
  } catch (err) {
    currentPanel.webview.postMessage({
      command: "error",
      data: { message: `Failed to start opencode: ${err}` },
    });
    return;
  }

  // Bridge events to webview
  acpClient.on("sessionUpdate", (sessionId, update) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "sessionUpdate", sessionId, update })
    );
  });

  acpClient.on("permissionRequest", (sessionId, request) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "permissionRequest", sessionId, request })
    );
  });

  acpClient.on("error", (error) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "error", message: error.message })
    );
  });

  // Handle messages from webview
  currentPanel.webview.onDidReceiveMessage(async (message) => {
    const msg = decodeWebviewToExt(message);
    if (!acpClient) return;

    switch (msg.type) {
      case "newSession":
        try {
          const sessionId = await acpClient.newSession({ cwd: msg.cwd });
          const sessions = await acpClient.listSessions();
          currentPanel?.webview.postMessage(
            encodeExtToWebview({
              type: "sessionList",
              sessions: sessions.map((sid) => ({ sessionId: sid, cwd: msg.cwd, createdAt: new Date().toISOString() })),
            })
          );
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Failed to create session: ${err}` })
          );
        }
        break;

      case "switchSession":
        // Notify webview which session to display; no acp-client call needed
        break;

      case "closeSession":
        try {
          await acpClient.closeSession(msg.sessionId);
          const sessions = await acpClient.listSessions();
          currentPanel?.webview.postMessage(
            encodeExtToWebview({
              type: "sessionList",
              sessions: sessions.map((sid) => ({
                sessionId: sid,
                cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? ".",
                createdAt: new Date().toISOString(),
              })),
            })
          );
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Failed to close session: ${err}` })
          );
        }
        break;

      case "prompt":
        try {
          await acpClient.prompt(msg.sessionId, msg.message);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Prompt error: ${err}` })
          );
        }
        break;

      case "cancelPrompt":
        try {
          await acpClient.cancel(msg.sessionId);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Cancel error: ${err}` })
          );
        }
        break;

      case "permissionResponse":
        try {
          await acpClient.respondToPermission(msg.sessionId, msg.requestId, msg.allowed);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Permission response error: ${err}` })
          );
        }
        break;

      case "openFile":
        const uri = vscode.Uri.file(msg.filePath);
        const doc = await vscode.workspace.openTextDocument(uri);
        const pos = new vscode.Position(Math.max(0, msg.line - 1), 0);
        await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos) });
        break;
    }
  });

  currentPanel.onDidDispose(() => {
    acpClient?.stop();
    acpClient = null;
    currentPanel = null;
  });
}

function getWebviewHtml(context: vscode.ExtensionContext, webview: vscode.Webview): string {
  // In production, bundle the webview JS. For Phase 1 development, we inline a bootstrap script.
  // The actual webview code is in webview/ directory and must be compiled/bundled into a single JS file.
  // For now, we use raw script loading approach.

  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(context.extensionUri, "dist", "webview.js")
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ConferAnts Companion</title>
  <link rel="stylesheet" href="${webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "dist", "webview.css"))}">
</head>
<body>
  <div id="root"></div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
}

export function deactivate() {
  acpClient?.stop();
  acpClient = null;
  currentPanel?.dispose();
  currentPanel = null;
}
```

- [ ] **Step 2: Commit**

```
git add packages/companion/src/extension.ts
git commit -m "feat(companion): implement extension host (activate, bridge, file nav)"
```

---

### Task B3: Webview UI — 基礎框架

**Files:**
- Create: `packages/companion/src/webview/main.ts`
- Create: `packages/companion/src/webview/App.ts`
- Create: `packages/companion/src/webview/styles/main.css`

- [ ] **Step 1: 建立 Component 基底類別**

`packages/companion/src/webview/Component.ts`:
```typescript
type VNode = HTMLElement | Text;

export abstract class Component<S = Record<string, unknown>> {
  protected _state: S;
  protected el: HTMLElement | null = null;

  constructor(initialState: S) {
    this._state = initialState;
  }

  get state(): S {
    return this._state;
  }

  setState(partial: Partial<S>): void {
    this._state = { ...this._state, ...partial };
    this.mount();
  }

  abstract render(): VNode;

  mount(): VNode {
    const newEl = this.render();
    if (this.el && this.el.parentNode) {
      this.el.parentNode.replaceChild(newEl, this.el);
    }
    this.el = newEl as HTMLElement;
    return newEl;
  }

  h(tag: string, attrs: Record<string, string> = {}, ...children: (VNode | string)[]): HTMLElement {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith("on")) {
        const event = key.slice(2).toLowerCase();
        el.addEventListener(event, value as unknown as EventListener);
      } else {
        el.setAttribute(key, value);
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        el.appendChild(document.createTextNode(child));
      } else {
        el.appendChild(child);
      }
    }
    return el;
  }
}
```

- [ ] **Step 2: 建立 main.ts**

`packages/companion/src/webview/main.ts`:
```typescript
import { App } from "./App";

const vscode = acquireVsCodeApi();
const app = new App(vscode);

document.getElementById("root")!.appendChild(app.mount());
```

- [ ] **Step 3: 建立 App.ts**

`packages/companion/src/webview/App.ts`:
```typescript
import { Component } from "./Component";
import { FlowBar } from "./components/FlowBar";
import { ChatView } from "./components/ChatView";
import type { SessionInfo, SessionUpdate, PermissionRequest } from "./types";

interface AppState {
  sessions: SessionInfo[];
  activeSessionId: string | null;
  messages: Array<{ sessionId: string; update: SessionUpdate }>;
  consoleMaxHeight: number;
}

export class App extends Component<AppState> {
  private flowBar: FlowBar;
  private chatView: ChatView;

  constructor(private vscode: { postMessage: (msg: unknown) => void; getState: () => unknown; setState: (s: unknown) => void }) {
    super({
      sessions: [],
      activeSessionId: null,
      messages: [],
      consoleMaxHeight: 200,
    });

    this.flowBar = new FlowBar(
      () => this.state.sessions,
      (sessionId) => this.switchSession(sessionId),
      (cwd) => this.newSession(cwd),
      (sessionId) => this.closeSession(sessionId)
    );

    this.chatView = new ChatView(
      () => this.state.messages.filter((m) => m.sessionId === this.state.activeSessionId).map((m) => m.update),
      () => this.state.consoleMaxHeight,
      (sessionId, filePath, line) => this.openFile(filePath, line),
      (sessionId, requestId, allowed) => this.respondToPermission(sessionId, requestId, allowed),
      (message) => this.sendPrompt(message)
    );

    window.addEventListener("message", (event) => this.handleMessage(event.data));
  }

  render(): HTMLElement {
    const container = this.h("div", { class: "app" });
    container.appendChild(this.flowBar.mount());
    container.appendChild(this.chatView.mount());
    return container;
  }

  private handleMessage(msg: { command: string; data: Record<string, unknown> }): void {
    switch (msg.command) {
      case "sessionUpdate":
        this.setState({ messages: [...this.state.messages, { sessionId: msg.data.sessionId as string, update: msg.data.update as SessionUpdate }] });
        break;
      case "permissionRequest":
        // Triggered through ChatView internal state
        break;
      case "sessionList":
        this.setState({ sessions: msg.data.sessions as SessionInfo[] });
        break;
      case "error":
        // Display error in chat
        break;
      case "config":
        this.setState({ consoleMaxHeight: msg.data.consoleMaxHeight as number });
        break;
    }
  }

  private switchSession(sessionId: string): void {
    this.setState({ activeSessionId: sessionId });
  }

  private newSession(cwd: string): void {
    this.vscode.postMessage({ type: "newSession", cwd });
  }

  private closeSession(sessionId: string): void {
    this.vscode.postMessage({ type: "closeSession", sessionId });
  }

  private sendPrompt(message: string): void {
    if (this.state.activeSessionId) {
      this.vscode.postMessage({ type: "prompt", sessionId: this.state.activeSessionId, message });
    }
  }

  private openFile(filePath: string, line: number): void {
    this.vscode.postMessage({ type: "openFile", filePath, line });
  }

  private respondToPermission(sessionId: string, requestId: string, allowed: boolean): void {
    this.vscode.postMessage({ type: "permissionResponse", sessionId, requestId, allowed });
  }
}
```

- [ ] **Step 4: 建立 webview types**

`packages/companion/src/webview/types.ts`:
```typescript
export interface SessionInfo {
  sessionId: string;
  cwd: string;
  createdAt: string;
}

export interface TextContent {
  type: "text";
  text: string;
}

export interface ToolCallContent {
  type: "tool_call";
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface ToolResultContent {
  type: "tool_result";
  toolCallId: string;
  toolName: string;
  result: {
    content: TextContent[];
    isError: boolean;
  };
}

export interface PermissionRequest {
  requestId: string;
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
}

export interface PermissionRequestContent {
  type: "permission_request";
  requestId: string;
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
}

export interface SessionUpdate {
  sessionUpdate: string;
  content:
    | TextContent
    | ToolCallContent
    | ToolResultContent
    | PermissionRequestContent
    | { type: string; [key: string]: unknown };
}
```

- [ ] **Step 5: 建立 main.css**

`packages/companion/src/webview/styles/main.css`:
```css
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #root {
  height: 100%;
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
  color: var(--vscode-foreground);
  background: var(--vscode-sideBar-background);
}

.app {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* FlowBar */
.flow-bar {
  flex: 0 0 33.333%;
  border-bottom: 1px solid var(--vscode-sideBar-border);
  overflow-y: auto;
  padding: 8px;
}

.flow-bar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.flow-bar-title {
  font-weight: 600;
  font-size: 12px;
  text-transform: uppercase;
  color: var(--vscode-descriptionForeground);
}

.flow-bar-new-btn {
  background: var(--vscode-button-background);
  color: var(--vscode-button-foreground);
  border: none;
  padding: 2px 8px;
  cursor: pointer;
  font-size: 12px;
  border-radius: 3px;
}

.flow-bar-new-btn:hover {
  background: var(--vscode-button-hoverBackground);
}

.session-item {
  padding: 6px 8px;
  cursor: pointer;
  border-radius: 3px;
  margin-bottom: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.session-item:hover {
  background: var(--vscode-list-hoverBackground);
}

.session-item.active {
  background: var(--vscode-list-activeSelectionBackground);
  color: var(--vscode-list-activeSelectionForeground);
}

.session-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid currentColor;
  flex-shrink: 0;
}

.session-item.active .session-dot {
  background: currentColor;
}

.session-close {
  margin-left: auto;
  opacity: 0.5;
  cursor: pointer;
  font-size: 11px;
  border: none;
  background: none;
  color: inherit;
}

.session-close:hover {
  opacity: 1;
}

/* ChatView */
.chat-view {
  flex: 1 1 66.666%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.chat-input-area {
  border-top: 1px solid var(--vscode-sideBar-border);
  padding: 8px;
  display: flex;
  gap: 8px;
}

.chat-input {
  flex: 1;
  background: var(--vscode-input-background);
  color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border);
  padding: 6px 8px;
  font-family: inherit;
  font-size: 13px;
  border-radius: 3px;
  resize: none;
  min-height: 32px;
}

.chat-send-btn {
  background: var(--vscode-button-background);
  color: var(--vscode-button-foreground);
  border: none;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
  border-radius: 3px;
}

.chat-send-btn:hover {
  background: var(--vscode-button-hoverBackground);
}

/* MessageBubble */
.message-bubble {
  margin-bottom: 8px;
  padding: 6px 10px;
  border-radius: 6px;
  max-width: 85%;
  font-size: 13px;
  line-height: 1.5;
}

.message-bubble.user {
  background: var(--vscode-textBlockQuote-background);
  margin-left: auto;
}

.message-bubble.agent {
  background: var(--vscode-editor-background);
  border: 1px solid var(--vscode-sideBar-border);
}

/* ThinkingBlock */
.thinking-block {
  margin-bottom: 8px;
  border: 1px solid var(--vscode-sideBar-border);
  border-radius: 4px;
  overflow: hidden;
}

.thinking-header {
  padding: 4px 10px;
  font-size: 12px;
  color: var(--vscode-descriptionForeground);
  cursor: pointer;
  user-select: none;
  display: flex;
  align-items: center;
  gap: 4px;
}

.thinking-header:hover {
  background: var(--vscode-list-hoverBackground);
}

.thinking-arrow {
  transition: transform 0.15s;
  font-size: 10px;
}

.thinking-arrow.expanded {
  transform: rotate(90deg);
}

.thinking-body {
  padding: 6px 10px;
  font-size: 12px;
  color: var(--vscode-descriptionForeground);
  white-space: pre-wrap;
  max-height: 300px;
  overflow-y: auto;
}

/* ConsoleBlock */
.console-block {
  margin-bottom: 8px;
  border: 1px solid var(--vscode-sideBar-border);
  border-radius: 4px;
  overflow: hidden;
}

.console-header {
  padding: 2px 10px;
  font-size: 11px;
  background: var(--vscode-titleBar-activeBackground);
  color: var(--vscode-descriptionForeground);
  text-transform: uppercase;
  font-weight: 600;
}

.console-body {
  padding: 6px 10px;
  font-family: var(--vscode-editor-font-family, monospace);
  font-size: 12px;
  color: var(--vscode-terminal-foreground);
  background: var(--vscode-terminal-background, #1e1e1e);
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

/* CodeLink */
.code-link {
  color: var(--vscode-textLink-foreground);
  cursor: pointer;
  text-decoration: underline;
  font-family: var(--vscode-editor-font-family, monospace);
}

.code-link:hover {
  color: var(--vscode-textLink-activeForeground);
}

/* PermissionCard */
.permission-card {
  margin-bottom: 8px;
  border: 1px solid var(--vscode-inputValidation-warningBorder, #cca700);
  border-radius: 4px;
  padding: 8px 10px;
  background: var(--vscode-inputValidation-warningBackground, rgba(204, 167, 0, 0.1));
}

.permission-label {
  font-size: 12px;
  color: var(--vscode-descriptionForeground);
  margin-bottom: 4px;
}

.permission-command {
  font-family: var(--vscode-editor-font-family, monospace);
  font-size: 12px;
  padding: 4px 6px;
  background: var(--vscode-textCodeBlock-background);
  border-radius: 3px;
  margin-bottom: 8px;
  white-space: pre-wrap;
  word-break: break-all;
}

.permission-actions {
  display: flex;
  gap: 8px;
}

.permission-allow-btn {
  background: var(--vscode-button-background);
  color: var(--vscode-button-foreground);
  border: none;
  padding: 4px 12px;
  cursor: pointer;
  font-size: 12px;
  border-radius: 3px;
}

.permission-allow-btn:hover {
  background: var(--vscode-button-hoverBackground);
}

.permission-deny-btn {
  background: transparent;
  color: var(--vscode-foreground);
  border: 1px solid var(--vscode-sideBar-border);
  padding: 4px 12px;
  cursor: pointer;
  font-size: 12px;
  border-radius: 3px;
}

.permission-deny-btn:hover {
  background: var(--vscode-list-hoverBackground);
}
```

- [ ] **Step 6: Commit**

```
git add packages/companion/src/webview/main.ts packages/companion/src/webview/App.ts packages/companion/src/webview/Component.ts packages/companion/src/webview/types.ts packages/companion/src/webview/styles/main.css
git commit -m "feat(companion): implement webview base framework (Component, App, styles)"
```

---

### Task B4: Webview UI — FlowBar 元件

**Files:**
- Create: `packages/companion/src/webview/components/FlowBar.ts`

- [ ] **Step 1: 實作 FlowBar**

`packages/companion/src/webview/components/FlowBar.ts`:
```typescript
import { Component } from "../Component";
import type { SessionInfo } from "../types";

interface FlowBarState {
  sessions: SessionInfo[];
  activeSessionId: string | null;
}

export class FlowBar extends Component<FlowBarState> {
  constructor(
    private getSessions: () => SessionInfo[],
    private onSwitchSession: (sessionId: string) => void,
    private onNewSession: (cwd: string) => void,
    private onCloseSession: (sessionId: string) => void
  ) {
    super({ sessions: [], activeSessionId: null });

    const refresh = () => {
      this.setState({
        sessions: this.getSessions(),
      });
      requestAnimationFrame(refresh);
    };
    refresh();
  }

  render(): HTMLElement {
    const sessions = this.getSessions();
    const activeId = this.state.activeSessionId;

    const container = this.h("div", { class: "flow-bar" });

    const header = this.h("div", { class: "flow-bar-header" });
    header.appendChild(this.h("span", { class: "flow-bar-title" }, "Sessions"));

    const newBtn = this.h("button", {
      class: "flow-bar-new-btn",
      onClick: () => {
        this.onNewSession("/workspace");
      },
    }, "+");
    header.appendChild(newBtn);
    container.appendChild(header);

    const list = this.h("div", { class: "session-list" });

    for (const session of sessions) {
      const item = this.h("div", {
        class: `session-item${session.sessionId === activeId ? " active" : ""}`,
        onClick: () => this.onSwitchSession(session.sessionId),
      });

      const dot = this.h("span", { class: "session-dot" });
      item.appendChild(dot);

      const name = this.h("span", {}, session.sessionId.slice(0, 12) + "...");
      item.appendChild(name);

      const closeBtn = this.h("button", {
        class: "session-close",
        onClick: (e: Event) => {
          e.stopPropagation();
          this.onCloseSession(session.sessionId);
        },
      }, "x");
      item.appendChild(closeBtn);

      list.appendChild(item);
    }

    container.appendChild(list);
    return container;
  }
}
```

- [ ] **Step 2: Commit**

```
git add packages/companion/src/webview/components/FlowBar.ts
git commit -m "feat(companion): implement FlowBar component"
```

---

### Task B5: Webview UI — ChatView, MessageBubble, ThinkingBlock

**Files:**
- Create: `packages/companion/src/webview/components/ChatView.ts`
- Create: `packages/companion/src/webview/components/MessageBubble.ts`
- Create: `packages/companion/src/webview/components/ThinkingBlock.ts`

- [ ] **Step 1: 實作 MessageBubble**

`packages/companion/src/webview/components/MessageBubble.ts`:
```typescript
import { Component } from "../Component";
import type { SessionUpdate } from "../types";

interface MessageBubbleState {
  update: SessionUpdate;
}

export class MessageBubble extends Component<MessageBubbleState> {
  constructor(update: SessionUpdate) {
    super({ update });
  }

  render(): HTMLElement {
    const update = this.state.update;
    const isUser = update.sessionUpdate === "user_message_chunk";
    const role = isUser ? "user" : "agent";
    const text = update.content.type === "text" ? update.content.text : JSON.stringify(update.content);

    return this.h("div", { class: `message-bubble ${role}` }, text);
  }
}
```

- [ ] **Step 2: 實作 ThinkingBlock**

`packages/companion/src/webview/components/ThinkingBlock.ts`:
```typescript
import { Component } from "../Component";
import type { SessionUpdate } from "../types";

interface ThinkingBlockState {
  updates: SessionUpdate[];
  expanded: boolean;
}

export class ThinkingBlock extends Component<ThinkingBlockState> {
  constructor(updates: SessionUpdate[]) {
    super({ updates, expanded: false });
  }

  addUpdate(update: SessionUpdate): void {
    this.setState({ updates: [...this.state.updates, update] });
  }

  toggle(): void {
    this.setState({ expanded: !this.state.expanded });
  }

  render(): HTMLElement {
    const { updates, expanded } = this.state;

    const block = this.h("div", { class: "thinking-block" });

    const header = this.h("div", {
      class: "thinking-header",
      onClick: () => this.toggle(),
    });

    const arrow = this.h("span", { class: `thinking-arrow${expanded ? " expanded" : ""}` }, "▶");
    header.appendChild(arrow);
    header.appendChild(document.createTextNode(" 思考中…"));
    block.appendChild(header);

    if (expanded) {
      const body = this.h("div", { class: "thinking-body" });
      body.textContent = updates
        .filter((u) => u.content.type === "text")
        .map((u) => u.content.type === "text" ? u.content.text : "")
        .join("\n");
      block.appendChild(body);
    }

    return block;
  }
}
```

- [ ] **Step 3: 實作 ChatView**

`packages/companion/src/webview/components/ChatView.ts`:
```typescript
import { Component } from "../Component";
import { MessageBubble } from "./MessageBubble";
import { ThinkingBlock } from "./ThinkingBlock";
import { ConsoleBlock } from "./ConsoleBlock";
import { CodeLink } from "./CodeLink";
import { PermissionCard } from "./PermissionCard";
import type { SessionUpdate } from "../types";
import type { PermissionRequestContent } from "../types";

interface ChatViewState {
  messages: SessionUpdate[];
  consoleMaxHeight: number;
  inputValue: string;
}

export class ChatView extends Component<ChatViewState> {
  constructor(
    private getUpdates: () => SessionUpdate[],
    private getConsoleMaxHeight: () => number,
    private onOpenFile: (filePath: string, line: number) => void,
    private onPermissionResponse: (sessionId: string, requestId: string, allowed: boolean) => void,
    private onSendPrompt: (message: string) => void
  ) {
    super({ messages: [], consoleMaxHeight: 200, inputValue: "" });

    const refresh = () => {
      const updates = this.getUpdates();
      if (updates.length !== this.state.messages.length) {
        this.setState({ messages: updates, consoleMaxHeight: this.getConsoleMaxHeight() });
      }
      requestAnimationFrame(refresh);
    };
    refresh();

    window.addEventListener("conferants:openFile", (e: Event) => {
      const detail = (e as CustomEvent).detail;
      this.onOpenFile(detail.filePath, detail.line);
    });
  }

  render(): HTMLElement {
    const container = this.h("div", { class: "chat-view" });

    const messagesDiv = this.h("div", { class: "chat-messages" });

    let currentThinking: SessionUpdate[] = [];
    let inThinking = false;

    for (const update of this.state.messages) {
      const type = update.sessionUpdate;

      if (type === "agent_thinking_chunk") {
        inThinking = true;
        currentThinking.push(update);
        continue;
      }

      if (inThinking && type !== "agent_thinking_chunk") {
        const tb = new ThinkingBlock(currentThinking);
        messagesDiv.appendChild(tb.mount());
        currentThinking = [];
        inThinking = false;
      }

      if (type === "user_message_chunk" || type === "agent_message_chunk" || type === "agent_status_chunk") {
        const bubble = new MessageBubble(update);
        messagesDiv.appendChild(bubble.mount());

        // Parse code links from agent message text
        if (type !== "user_message_chunk" && update.content.type === "text") {
          const text = update.content.text;
          const codeLinkPattern = /([^\s]+\.[a-z]+):(\d+)/gi;
          let match;
          while ((match = codeLinkPattern.exec(text)) !== null) {
            const cl = new CodeLink(match[1], parseInt(match[2]), match[0]);
            messagesDiv.appendChild(cl.mount());
          }
        }
      }

      if (type === "tool_call" && update.content.type === "tool_call") {
        const tc = update.content;
        const cb = new ConsoleBlock(tc.toolName, JSON.stringify(tc.args, null, 2), this.state.consoleMaxHeight);
        messagesDiv.appendChild(cb.mount());
      }

      if (type === "tool_result" && update.content.type === "tool_result") {
        const tr = update.content;
        const output = tr.result?.content?.map((c) => c.text).join("\n") ?? "";
        const cb = new ConsoleBlock(tr.toolName, output, this.state.consoleMaxHeight);
        messagesDiv.appendChild(cb.mount());
      }

      if (type === "permission_request" && update.content.type === "permission_request") {
        const pc = new PermissionCard(
          update.content as PermissionRequestContent,
          (requestId, allowed) => this.onPermissionResponse("", requestId, allowed)
        );
        messagesDiv.appendChild(pc.mount());
      }
    }

    // Remaining thinking content
    if (inThinking && currentThinking.length > 0) {
      const tb = new ThinkingBlock(currentThinking);
      messagesDiv.appendChild(tb.mount());
    }

    container.appendChild(messagesDiv);

    // Input area
    const inputArea = this.h("div", { class: "chat-input-area" });

    const input = this.h("textarea", {
      class: "chat-input",
      placeholder: "輸入訊息…",
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.send();
        }
      },
    }) as HTMLTextAreaElement;
    input.value = this.state.inputValue;
    input.addEventListener("input", (e) => {
      this.setState({ inputValue: (e.target as HTMLTextAreaElement).value });
    });
    inputArea.appendChild(input);

    const sendBtn = this.h("button", {
      class: "chat-send-btn",
      onClick: () => this.send(),
    }, "送出");
    inputArea.appendChild(sendBtn);

    container.appendChild(inputArea);
    return container;
  }

  private send(): void {
    const msg = this.state.inputValue.trim();
    if (msg) {
      this.onSendPrompt(msg);
      this.setState({ inputValue: "" });
    }
  }
}
```

- [ ] **Step 4: Commit**

```
git add packages/companion/src/webview/components/ChatView.ts packages/companion/src/webview/components/MessageBubble.ts packages/companion/src/webview/components/ThinkingBlock.ts
git commit -m "feat(companion): implement ChatView, MessageBubble, ThinkingBlock"
```

---

### Task B6: Webview UI — ConsoleBlock, CodeLink, PermissionCard

**Files:**
- Create: `packages/companion/src/webview/components/ConsoleBlock.ts`
- Create: `packages/companion/src/webview/components/CodeLink.ts`
- Create: `packages/companion/src/webview/components/PermissionCard.ts`

- [ ] **Step 1: 實作 ConsoleBlock**

`packages/companion/src/webview/components/ConsoleBlock.ts`:
```typescript
import { Component } from "../Component";

interface ConsoleBlockState {
  command: string;
  output: string;
  maxHeight: number;
}

export class ConsoleBlock extends Component<ConsoleBlockState> {
  constructor(command: string, output: string, maxHeight: number) {
    super({ command, output, maxHeight });
  }

  render(): HTMLElement {
    const block = this.h("div", { class: "console-block" });
    const header = this.h("div", { class: "console-header" }, "Console");
    block.appendChild(header);

    const body = this.h("div", {
      class: "console-body",
      style: `max-height: ${this.state.maxHeight}px;`,
    });
    body.textContent = this.state.output;
    block.appendChild(body);

    return block;
  }
}
```

- [ ] **Step 2: 實作 CodeLink**

`packages/companion/src/webview/components/CodeLink.ts`:
```typescript
import { Component } from "../Component";

interface CodeLinkState {
  filePath: string;
  line: number;
  label: string;
}

export class CodeLink extends Component<CodeLinkState> {
  constructor(filePath: string, line: number, label?: string) {
    super({ filePath, line, label: label || `${filePath}:${line}` });
  }

  render(): HTMLElement {
    return this.h("span", {
      class: "code-link",
      onClick: () => {
        // This will be handled by ChatView/App to route to extension host
        window.dispatchEvent(new CustomEvent("conferants:openFile", {
          detail: { filePath: this.state.filePath, line: this.state.line },
        }));
      },
    }, this.state.label);
  }
}
```

- [ ] **Step 3: 實作 PermissionCard**

`packages/companion/src/webview/components/PermissionCard.ts`:
```typescript
import { Component } from "../Component";
import type { PermissionRequestContent } from "../types";

interface PermissionCardState {
  request: PermissionRequestContent;
  responded: boolean;
}

export class PermissionCard extends Component<PermissionCardState> {
  constructor(
    request: PermissionRequestContent,
    private onResponse: (requestId: string, allowed: boolean) => void
  ) {
    super({ request, responded: false });
  }

  render(): HTMLElement {
    if (this.state.responded) {
      return this.h("div", { class: "permission-card" }, "已回應");
    }

    const card = this.h("div", { class: "permission-card" });

    const label = this.h("div", { class: "permission-label" }, `opencode 想執行：${this.state.request.toolName}`);
    card.appendChild(label);

    const command = this.h("div", { class: "permission-command" });
    command.textContent = this.state.request.args?.command
      ? `$ ${this.state.request.args.command}`
      : JSON.stringify(this.state.request.args, null, 2);
    card.appendChild(command);

    const actions = this.h("div", { class: "permission-actions" });

    const allowBtn = this.h("button", {
      class: "permission-allow-btn",
      onClick: () => {
        this.setState({ responded: true });
        this.onResponse(this.state.request.requestId, true);
      },
    }, "允許");
    actions.appendChild(allowBtn);

    const denyBtn = this.h("button", {
      class: "permission-deny-btn",
      onClick: () => {
        this.setState({ responded: true });
        this.onResponse(this.state.request.requestId, false);
      },
    }, "拒絕");
    actions.appendChild(denyBtn);

    card.appendChild(actions);
    return card;
  }
}
```

- [ ] **Step 4: Commit**

```
git add packages/companion/src/webview/components/ConsoleBlock.ts packages/companion/src/webview/components/CodeLink.ts packages/companion/src/webview/components/PermissionCard.ts
git commit -m "feat(companion): implement ConsoleBlock, CodeLink, PermissionCard"
```

---

### Task B7: 最終驗證

**Files:** none (verification only)

- [ ] **Step 1: 執行所有 acp-client 測試**

```
bun test packages/acp-client/tests/
```
Expected: all tests pass.

- [ ] **Step 2: 執行所有 companion 測試**

```
bun test packages/companion/tests/
```
Expected: all tests pass.

- [ ] **Step 3: 檢查最終檔案結構**

```
ls -R packages/
```
Expected: acp-client 和 companion 目錄結構符合設計。

- [ ] **Step 4: Commit 最終狀態**

```
git status
git add -A
git commit -m "chore: final Phase 1 structure verification"
```
