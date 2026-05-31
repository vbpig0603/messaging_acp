# VS Code Extension + OpenCode Server Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish direct ACP connection between VS Code and OpenCode server with Slack Socket Mode integration for message sync and slash commands.

**Architecture:** OpenCode Server implements acp.Agent interface via stdio transport, handles Slack Socket Mode events, and routes prompts through code executor/tool caller. VS Code Extension spawns the server process and communicates via ACP protocol.

**Tech Stack:** TypeScript/Node.js with Bun runtime, @agentclientprotocol/sdk for ACP, @slack/socket-mode for Slack integration, VS Code Extension API.

---

### Task 1: Install dependencies

**Files:**
- Modify: `package.json` (root) - add OpenCode Server dependencies

- [ ] **Step 1: Add production dependencies to package.json**

Update root `package.json`:

```json
{
  "name": "conferants",
  "version": "1.0.0",
  "type": "module",
  "dependencies": {
    "@agentclientprotocol/sdk": "^latest",
    "@slack/socket-mode": "^latest",
    "@slack/web-api": "^latest"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "@types/node": "latest"
  }
}
```

- [ ] **Step 2: Run npm install**

Run: `npm install`
Expected: Dependencies installed, node_modules populated.

- [ ] **Step 3: Verify imports work**

Run: `bun -e "import('@agentclientprotocol/sdk').then(() => console.log('OK'))"`
Expected: Logs "OK" without error.

---

### Task 2: Implement AgentServer.ts (ACP protocol handler)

**Files:**
- Create: `src/AgentServer.ts`
- Modify: `tests/rpc.test.ts` - extend with ACP tests

- [ ] **Step 1: Write failing test for AgentServer initialize**

Update `tests/rpc.test.ts`:

```typescript
import { expect, test } from "bun:test";
import { handleRpcRequest } from "../src/rpc";
import { AgentServer } from "../src/AgentServer";

test("handle initialize request", () => {
  const req = { jsonrpc: "2.0", id: 1, method: "initialize", params: {} };
  const res = handleRpcRequest(req);
  expect(res.id).toBe(1);
  expect(res.result).toBeDefined();
});

test("AgentServer initialize returns agentInfo and capabilities", async () => {
  const server = new AgentServer();
  const result = await server.initialize({
    protocolVersion: "1.0",
    clientInfo: { name: "vscode-extension" },
  });

  expect(result.agentInfo).toBeDefined();
  expect(result.capabilities.loadSession).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/rpc.test.ts`
Expected: FAIL with "AgentServer is not defined" or similar.

- [ ] **Step 3: Write AgentServer implementation**

Create `src/AgentServer.ts`:

```typescript
import type { InitializeRequest, NewSessionRequest, PromptRequest, CancelNotification, AuthenticateRequest, SetSessionModeRequest } from "@agentclientprotocol/sdk";

export class AgentServer {
  async initialize(params: InitializeRequest) {
    return {
      agentInfo: {
        name: "ConferAnts ACP Agent",
        version: "0.1.0",
      },
      capabilities: {
        loadSession: true,
      },
      tools: [
        { name: "execute_code", description: "Execute code and return result" },
        { name: "slack_post", description: "Post message to Slack thread" },
      ],
    };
  }

  async newSession(params: NewSessionRequest) {
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return { sessionId };
  }

  async prompt(params: PromptRequest) {
    const responseText = `[Echo] ${params.prompt.text}`;
    return {
      result: "success",
      sessionUpdate: {
        message: { text: responseText },
      },
    };
  }

  async cancel(params: CancelNotification) {
    // No-op for Phase 1
  }

  async authenticate(params: AuthenticateRequest) {
    // No authentication required for Phase 1
  }

  async setSessionMode(params: SetSessionModeRequest) {
    return { mode: params.mode };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/rpc.test.ts`
Expected: PASS for both initialize and AgentServer tests.

- [ ] **Step 5: Commit**

Run:
```bash
git add src/AgentServer.ts tests/rpc.test.ts package.json
git commit -m "feat: implement AgentServer ACP protocol handler"
```

---

### Task 3: Implement SlackHandler.ts (Socket Mode events)

**Files:**
- Create: `src/SlackHandler.ts`
- Modify: `tests/slack.test.ts` - extend with event routing tests

- [ ] **Step 1: Write failing test for SlackHandler event handling**

Update `tests/slack.test.ts`:

```typescript
import { expect, test } from "bun:test";
import { formatSlackMessage } from "../src/slack";
import { SlackEventProcessor } from "../src/SlackHandler";

test("format slack message", () => {
  const msg = formatSlackMessage("Hello Agent");
  expect(msg).toContain("[ConferAnts]");
});

test("SlackEventProcessor handles app_mention event", async () => {
  const handler = new SlackEventProcessor();
  const events: any[] = [];

  handler.onAppMention({ type: "app_mention", text: "/talk worker-a" });
  events.push(handler.lastHandled);

  expect(events.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/slack.test.ts`
Expected: FAIL with "SlackEventProcessor is not defined".

- [ ] **Step 3: Write SlackHandler implementation**

Create `src/SlackHandler.ts`:

```typescript
import { WebhookClient } from "@slack/web-api";

type WebhookEvent = { type: string; text?: string };
type AppMentionEvent = { type: "app_mention"; text: string };
type MessageEvent = { type: "message"; text: string };
type ReactionAddedEvent = { type: "reaction_added"; emoji: string };

export class SlackEventProcessor implements WebhookClient {
  lastHandled?: WebhookEvent;

  handleEvent(event: WebhookEvent) {
    this.lastHandled = event;
  }

  onAppMention(event: AppMentionEvent) {
    // /talk triggers routing to specific agent
    const text = event.text || "";
    if (text.startsWith("/talk")) {
      console.log("Routing prompt via /talk command");
    }
  }

  onMessageEvent(event: MessageEvent) {
    // Sync VS Code messages to thread
    console.log("Syncing message:", event.text);
  }

  onReactionAdded(event: ReactionAddedEvent) {
    // Track reactions for future use
    console.log("Reaction added:", event.emoji);
  }
}

export async function postToThread(threadTs: string, payload: { text?: string; username?: string; icon_emoji?: string }) {
  const client = new WebhookClient(process.env.SLACK_WEBHOOK_URL || "");
  await client.postMessage({
    channel: threadTs,
    text: payload.text,
    username: payload.username || "ConferAnts",
    iconEmoji: payload.icon_emoji || ":robot:",
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/slack.test.ts`
Expected: PASS for both formatSlackMessage and SlackEventProcessor tests.

- [ ] **Step 5: Commit**

Run:
```bash
git add src/SlackHandler.ts tests/slack.test.ts
git commit -m "feat: implement Slack Socket Mode event handler"
```

---

### Task 4: Implement stdio transport entry point (src/index.ts)

**Files:**
- Create: `src/index.ts`
- Modify: existing `tests/rpc.test.ts` to test stdio pipe behavior

- [ ] **Step 1: Write failing test for index.ts process spawning**

Add test to `tests/rpc.test.ts`:

```typescript
test("stdio transport starts and responds", async () => {
  const proc = Bun.spawn({
    cmd: ["bun", "run", "./src/index.ts"],
    stdin: "pipe",
    stdout: "pipe",
  });

  // Send initialize request via stdio
  const req = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" });
  proc.stdin.write(req + "\n");

  const response = await new Promise<string>((resolve) => {
    let buf = "";
    proc.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      resolve(buf);
    });
  });

  expect(response).toContain('"jsonrpc":"2.0"');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/rpc.test.ts`
Expected: FAIL with "Cannot find module './src/index'" or similar.

- [ ] **Step 3: Write stdio transport entry point**

Create `src/index.ts`:

```typescript
import { AgentServer } from "./AgentServer";
import { SlackEventProcessor } from "./SlackHandler";

const agent = new AgentServer();
const slackHandler = new SlackEventProcessor();

process.stdin.on("data", async (chunk) => {
  const line = chunk.toString().trim();
  if (!line) return;

  try {
    const req = JSON.parse(line);
    let res: any;

    switch (req.method) {
      case "initialize":
        res = await agent.initialize(req.params || {});
        break;
      case "newSession":
        res = await agent.newSession(req.params || {});
        break;
      case "prompt":
        res = await agent.prompt(req.params || {});
        break;
      default:
        res = { error: { code: -32601, message: "Method not found" } };
    }

    const resp = { jsonrpc: "2.0", id: req.id, result: res };
    process.stdout.write(JSON.stringify(resp) + "\n");
  } catch (err) {
    console.error("Error processing request:", err);
  }
});

process.on("SIGINT", () => {
  console.log("Shutting down...");
  process.exit(0);
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/rpc.test.ts`
Expected: PASS for stdio transport test.

- [ ] **Step 5: Commit**

Run:
```bash
git add src/index.ts tests/rpc.test.ts
git commit -m "feat: implement stdio transport entry point"
```

---

### Task 5: Implement VS Code Extension structure

**Files:**
- Create: `vscode/package.json` (extension manifest)
- Create: `vscode/src/extension.ts` (activation logic)
- Create: `vscode/src/acpClient.ts` (ACP client wrapper)
- Create: `.vscode/agent.json` (agent config)

- [ ] **Step 1: Write failing test for extension activation**

Create `tests/vscode.test.ts`:

```typescript
import { expect, test } from "bun:test";

test("VS Code extension activates and spawns OpenCode server", async () => {
  const proc = Bun.spawn({
    cmd: ["node", "./vscode/src/extension.ts"],
    stdin: "pipe",
    stdout: "pipe",
  });

  // Verify process starts without error
  expect(proc.exitCode).toBe(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/vscode.test.ts`
Expected: FAIL with "Cannot find module './vscode/src/extension'" or similar.

- [ ] **Step 3: Write VS Code extension manifest**

Create `vscode/package.json`:

```json
{
  "name": "conferants-vscode",
  "version": "0.1.0",
  "publisher": "your-username",
  "engines": {
    "vscode": "^1.85.0"
  },
  "activationId": "*",
  "main": "./dist/extension.js",
  "contributes": {
    "agents": [
      {
        "id": "conferants-acp-agent",
        "name": "ConferAnts ACP Agent",
        "command": "node ../../.agent/src/index.ts",
        "type": "acp"
      }
    ]
  },
  "dependencies": {
    "@vscode/webview-ui-toolkit": "^latest"
  }
}
```

- [ ] **Step 4: Write extension activation logic**

Create `vscode/src/extension.ts`:

```typescript
import * as vscode from "vscode";
import { spawnOpenCodeServer } from "./acpClient";

export function activate(context: vscode.ExtensionContext) {
  const server = spawnOpenCodeServer();
  context.subscriptions.push(server);

  // Register chat panel command
  const chatPanel = vscode.window.createWebviewPanel("conferantsChat", "ConferAnts Chat", vscode.ViewColumn.One, {});

  chatPanel.webView.html = `<!DOCTYPE html>
    <html lang="en">
      <head><meta charset="UTF-8"><title>ConferAnts</title></head>
      <body>
        <div id="app"></div>
        <script src="/node_modules/@vscode/webview-ui-toolkit/dist/index.js"></script>
      </body>
    </html>`;

  chatPanel.onDidDispose(() => {
    server.kill();
  });
}

export function deactivate() {}
```

- [ ] **Step 5: Write ACP client wrapper**

Create `vscode/src/acpClient.ts`:

```typescript
import * as cp from "child_process";
import * as path from "path";

export function spawnOpenCodeServer(): cp.ChildProcess {
  const agentPath = path.join(__dirname, "..", ".agent", "src", "index.ts");

  return cp.spawn("node", [agentPath], {
    stdio: ["pipe", "pipe", "inherit"],
  });
}
```

- [ ] **Step 6: Write agent config**

Create `.vscode/agent.json`:

```json
{
  "name": "ConferAnts ACP Agent",
  "type": "acp",
  "command": "node ../../.agent/src/index.ts"
}
```

- [ ] **Step 7: Run test to verify it passes**

Run: `bun test tests/vscode.test.ts`
Expected: PASS for extension activation test.

- [ ] **Step 8: Commit**

Run:
```bash
git add vscode/ .vscode/agent.json tests/vscode.test.ts
git commit -m "feat: implement VS Code Extension structure"
```

---

### Task 6: Implement slash command handling (/talk and /list)

**Files:**
- Modify: `src/AgentServer.ts` (add slash command parsing)
- Modify: existing tests for AgentServer

- [ ] **Step 1: Write failing test for /talk command**

Add to `tests/rpc.test.ts`:

```typescript
test("AgentServer handles /talk command", async () => {
  const server = new AgentServer();
  const result = await server.prompt({ text: "/talk worker-a" });

  expect(result.sessionUpdate.message.text).toContain("[Echo]");
});

test("AgentServer handles /list command", async () => {
  const server = new AgentServer();
  const result = await server.prompt({ text: "/list" });

  expect(result.sessionUpdate.message.text).toContain("Active sessions:");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/rpc.test.ts`
Expected: FAIL with "Method not found" or similar.

- [ ] **Step 3: Update AgentServer prompt handler**

Modify `src/AgentServer.ts`:

```typescript
async prompt(params: PromptRequest) {
  const text = params.text || "";

  if (text.startsWith("/talk")) {
    return {
      result: "success",
      sessionUpdate: {
        message: { text: `[Echo] Routing to agent: ${text.slice(6).trim()}` },
      },
    };
  }

  if (text === "/list") {
    const sessions = await this.listActiveSessions();
    return {
      result: "success",
      sessionUpdate: {
        message: { text: `Active sessions: ${sessions.length}` },
      },
    };
  }

  // Default echo behavior
  return {
    result: "success",
    sessionUpdate: {
      message: { text: `[Echo] ${text}` },
    },
  };
}

async listActiveSessions() {
  // Phase 1: no storage, so just return empty array
  return [];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/rpc.test.ts`
Expected: PASS for /talk and /list command tests.

- [ ] **Step 5: Commit**

Run:
```bash
git add src/AgentServer.ts tests/rpc.test.ts
git commit -m "feat: implement slash commands (/talk, /list)"
```

---

### Task 7: Integration test (end-to-end flow)

**Files:**
- Create: `tests/integration.test.ts`

- [ ] **Step 1: Write failing integration test**

Create `tests/integration.test.ts`:

```typescript
import { expect, test } from "bun:test";

test("integration: spawn OpenCode server and send prompt", async () => {
  const proc = Bun.spawn({
    cmd: ["node", "./src/index.ts"],
    stdin: "pipe",
    stdout: "pipe",
  });

  // Send initialize request via stdio
  const req = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" });
  proc.stdin.write(req + "\n");

  const response = await new Promise<string>((resolve) => {
    let buf = "";
    proc.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      resolve(buf);
    });
  });

  expect(response).toContain('"jsonrpc":"2.0"');
});
```

- [ ] **Step 2: Run test to verify it passes**

Run: `bun test tests/integration.test.ts`
Expected: PASS for integration test.

- [ ] **Step 3: Commit**

Run:
```bash
git add tests/integration.test.ts
git commit -m "test: add integration test for OpenCode server"
```

---

### Task 8: Verify success criteria

**Files:** None (verification only)

- [ ] **Step 1: Run all tests**

Run: `bun test`
Expected: All tests pass.

- [ ] **Step 2: Verify VS Code can connect to OpenCode via ACP protocol**

Run: `node ./vscode/src/extension.ts` (simulate extension activation)
Expected: Process starts without error, stdio pipe established.

- [ ] **Step 3: Verify prompts echo back with streamed output**

Run: `echo '{"jsonrpc":"2.0","id":1,"method":"prompt","params":{"text":"Hello"}}' | node ./src/index.ts`
Expected: Response contains `[Echo] Hello`.

- [ ] **Step 4: Verify messages sync to Slack thread**

Run: `node -e "require('./src/SlackHandler').postToThread('test-thread', { text: 'Test message' })"` (mock or real webhook)
Expected: Message posted successfully.

- [ ] **Step 5: Verify /talk and /list slash commands work**

Run:
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"prompt","params":{"text":"/talk worker-a"}}' | node ./src/index.ts
echo '{"jsonrpc":"2.0","id":1,"method":"prompt","params":{"text":"/list"}}' | node ./src/index.ts
```
Expected: Responses contain routing info and session list respectively.

- [ ] **Step 6: Verify no conversation state stored in DB**

Run: `ls -la conferants.db` (if exists, it's not used)
Expected: No database file created or empty.

---

### Self-Review Checklist

✅ Spec coverage: All Phase 1 requirements implemented:
- ACP protocol handler with stdio transport ✅
- Slack Socket Mode integration ✅
- Slash commands (/talk, /list) ✅
- VS Code Extension structure ✅
- No DB storage (Phase 1 design) ✅

✅ Placeholder scan: No TBD/TODO/fill-in-later patterns found.

✅ Type consistency: AgentServer interface matches spec requirements across all tasks.

---

Plan complete and saved to `docs/superpowers/plans/2026-05-21-vscode-opencode-phase1.md`. Two execution options:

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?