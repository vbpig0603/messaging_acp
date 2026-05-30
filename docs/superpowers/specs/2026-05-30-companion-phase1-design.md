# ConferAnts Companion Phase 1 Design Spec

## Overview

Phase 1 builds the **ConferAnts Companion**: a VS Code extension that connects to opencode via the Agent Client Protocol (ACP). Users interact with opencode through a two-panel chat UI inside VS Code, with structured rendering for thinking blocks, console logs, code links, and permission requests.

---

## Architecture

### System Overview

```
┌──────────────────────────────────────────────────────┐
│  VS Code                                             │
│  ┌────────────────────────────────────────────────┐  │
│  │  Companion (Extension)                         │  │
│  │  ┌──────────┐  ┌────────────────────────────┐  │  │
│  │  │ Flow Bar │  │  Chat View                 │  │  │
│  │  │ session  │  │  - text messages            │  │  │
│  │  │ list &   │  │  - thinking (collapsible)   │  │  │
│  │  │ switch   │  │  - console log (scrollable) │  │  │
│  │  │          │  │  - code links (clickable)   │  │  │
│  │  │          │  │  - permission cards         │  │  │
│  │  └──────────┘  └──────────┬─────────────────┘  │  │
│  │                           │                     │  │
│  │                  ┌────────▼────────┐            │  │
│  │                  │   acp-client    │            │  │
│  │                  │ (shared package)│            │  │
│  │                  └────────┬────────┘            │  │
│  └───────────────────────────┼──────────────────────┘  │
│                              │ stdio pipe             │
│                      ┌───────▼───────┐                │
│                      │   opencode    │                │
│                      │  (ACP Agent)  │                │
│                      └───────────────┘                │
└──────────────────────────────────────────────────────┘
```

### Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| ACP transport | stdio | Only stable transport; Streamable HTTP is draft |
| Sessions per connection | Multiple via one ACP connection | ACP spec: "Each connection can support several concurrent sessions" |
| acp-client runtime | Pure Node.js API | Must work in both VS Code (Node.js) and future Hub (Bun) |
| Companion runtime | Node.js | VS Code Extension Host requirement |
| Monorepo | npm/bun workspaces | acp-client shared between companion and future hub |

---

## Project Structure

```
messaging_acp/
├── package.json                    # root workspace config
├── tsconfig.json                   # shared tsconfig base
├── packages/
│   ├── acp-client/                 # Shared ACP client library (pure Node.js)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts            # public API exports
│   │       ├── AcpClient.ts        # main client: connection, session, prompt
│   │       ├── transport.ts        # stdio subprocess management
│   │       ├── codec.ts            # JSON-RPC encode/decode, newline framing
│   │       └── types.ts            # ACP protocol types
│   ├── companion/                  # VS Code Extension
│   │   ├── package.json            # extension manifest
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── extension.ts        # activate/deactivate, spawn opencode, init acp-client
│   │       ├── acp-bridge.ts       # extension-host ↔ webview message bridge
│   │       └── webview/
│   │           ├── main.ts         # webview entry point
│   │           ├── App.ts          # top-level layout (FlowBar + ChatView)
│   │           ├── components/
│   │           │   ├── FlowBar.ts         # session list, switch, new session
│   │           │   ├── ChatView.ts        # chat stream container
│   │           │   ├── MessageBubble.ts   # single message (user/agent)
│   │           │   ├── ThinkingBlock.ts   # collapsible thinking content
│   │           │   ├── ConsoleBlock.ts    # console log (fixed height + scroll)
│   │           │   ├── CodeLink.ts        # clickable file:line links
│   │           │   └── PermissionCard.ts  # inline allow/deny card
│   │           └── styles/
│   │               └── main.css
│   └── hub/                        # ConferAnts Hub (Phase 3 — directory only)
│       └── package.json
├── docs/
│   └── superpowers/
│       └── specs/
└── tests/
```

---

## Component Design

### acp-client (Shared Package)

The acp-client wraps ACP stdio communication and exposes a high-level API for session and prompt management.

**Public API:**

```typescript
class AcpClient {
  constructor(config: AcpClientConfig);

  // Lifecycle
  start(): Promise<void>;
  stop(): Promise<void>;

  // Session management
  newSession(params: NewSessionParams): Promise<string>;     // returns sessionId
  listSessions(): Promise<string[]>;
  closeSession(sessionId: string): Promise<void>;

  // Prompt
  prompt(sessionId: string, message: string): Promise<void>;
  cancel(sessionId: string): Promise<void>;

  // Permission
  respondToPermission(sessionId: string, requestId: string, allowed: boolean): Promise<void>;

  // Events (EventEmitter)
  on(event: "sessionUpdate", handler: (sessionId: string, update: SessionUpdate) => void): void;
  on(event: "permissionRequest", handler: (sessionId: string, request: PermissionRequest) => void): void;
  on(event: "error", handler: (error: Error) => void): void;
  on(event: "close", handler: () => void): void;
}

interface AcpClientConfig {
  command: string;     // path to opencode executable
  args?: string[];     // CLI arguments
  cwd?: string;        // working directory for the subprocess
  env?: Record<string, string>;
}

interface NewSessionParams {
  cwd: string;
  mcpServers?: McpServerConfig[];
}

interface SessionInfo {
  sessionId: string;
  cwd: string;
  createdAt: string;
}

interface PermissionRequest {
  requestId: string;
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
}
```

**Design principles:**
- Pure Node.js APIs only — no `bun:*`, no browser APIs — for cross-runtime compatibility.
- EventEmitter-based streaming: session updates and permission requests arrive as events.
- One stdio subprocess per AcpClient instance; multiple sessions multiplexed over the same pipe.

**Internal modules:**

| Module | Responsibility |
|--------|---------------|
| `transport.ts` | Spawn/manage opencode subprocess, pipe stdin/stdout/stderr |
| `codec.ts` | JSON-RPC newline framing, message encode/decode, request ID management |
| `AcpClient.ts` | Session state machine, prompt lifecycle, event routing |
| `types.ts` | ACP type definitions (SessionUpdate, ContentBlock, PermissionRequest, etc.) |

---

### Companion Extension

#### Extension Host (`extension.ts`, `acp-bridge.ts`)

The extension host runs in Node.js and manages the ACP lifecycle. It communicates with the webview via VS Code's `postMessage` API.

**Responsibilities:**
1. On activation: spawn opencode via acp-client, create webview panel
2. Bridge acp-client events → webview via `postMessage`
3. Bridge webview user actions → acp-client method calls
4. Handle file:line navigation via `vscode.window.showTextDocument()`
5. Provide configuration values (console log max height) from VS Code settings

**Message protocol (extension ↔ webview):**

```typescript
// Extension → Webview
type ExtToWebview =
  | { type: "sessionUpdate"; sessionId: string; update: SessionUpdate }
  | { type: "permissionRequest"; sessionId: string; request: PermissionRequest }
  | { type: "sessionList"; sessions: SessionInfo[] }
  | { type: "error"; message: string };

// Webview → Extension
type WebviewToExt =
  | { type: "newSession"; cwd: string }
  | { type: "switchSession"; sessionId: string }
  | { type: "closeSession"; sessionId: string }
  | { type: "prompt"; sessionId: string; message: string }
  | { type: "cancelPrompt"; sessionId: string }
  | { type: "permissionResponse"; sessionId: string; requestId: string; allowed: boolean }
  | { type: "openFile"; filePath: string; line: number };
```

---

#### Webview UI

The webview is a self-contained HTML/JS/CSS application rendered inside VS Code's sidebar or panel.

**Layout:**

```
┌─────────────────────────────────────────┐
│  Flow Bar (1/3 height)                  │
│  [+ New Session]                        │
│  ┌─────────────────────────────────────┐│
│  │ ● session_1  (active)              ││
│  │ ○ session_2                         ││
│  │ ○ session_3                         ││
│  └─────────────────────────────────────┘│
├─────────────────────────────────────────┤
│  Chat View (2/3 height)                 │
│  ┌─────────────────────────────────────┐│
│  │ 👤 User: "refactor this function"   ││
│  ├─────────────────────────────────────┤│
│  │ ▶ Thinking... (click to expand)     ││
│  ├─────────────────────────────────────┤│
│  │ ┌─ Console ──────────────────┬─┐   ││
│  │ │ $ npm run build             │▲│   ││
│  │ │ > build success             │█│   ││
│  │ │                             │▼│   ││
│  │ └─────────────────────────────┴─┘   ││
│  ├─────────────────────────────────────┤│
│  │ 🤖 Agent: "Done. See src/utils.ts  ││
│  │            line 42."      ↑ click   ││
│  ├─────────────────────────────────────┤│
│  │ ┌─ Permission ────────────────────┐││
│  │ │ opencode wants to run:          │││
│  │ │ $ rm -rf /tmp/cache             │││
│  │ │ [Allow]  [Deny]                 │││
│  │ └─────────────────────────────────┘││
│  └─────────────────────────────────────┘│
│  ┌─────────────────────────────────────┐│
│  │ [Type your message...]        [Send]││
│  └─────────────────────────────────────┘│
└─────────────────────────────────────────┘
```

**Component specifications:**

| Component | Behavior |
|-----------|----------|
| **FlowBar** | Lists all sessions; click to switch; "+" button creates new session; active session highlighted |
| **ChatView** | Scrollable message stream; auto-scroll to bottom on new content; input box at bottom |
| **MessageBubble** | Renders text content as Markdown; user messages right-aligned, agent messages left-aligned |
| **ThinkingBlock** | Collapsed by default showing "▶ Thinking..."; click to expand/collapse; streams content while generating |
| **ConsoleBlock** | Fixed max-height (default 200px, configurable via VS Code settings); monospace font; overflow-y scroll; displays raw text |
| **CodeLink** | File path and line number rendered as clickable link; click triggers `openFile` message to extension host; uses `vscode://file` URI |
| **PermissionCard** | Inline card with command preview; [Allow] and [Deny] buttons; sends `permissionResponse` on click |

**UI framework:** Native DOM APIs with a thin reactive helper (custom `Component` base class with `setState` + `render`). No external UI framework dependency — keeps webview bundle minimal and avoids VS Code webview compatibility issues.

---

## Data Flow

### Session Creation

```
User clicks [+ New Session] in FlowBar
    ↓
Webview → postMessage → extension.ts
    ↓
extension.ts → acpClient.newSession({ cwd })
    ↓
acp-client → stdin: {"method":"session/new","params":{...}}
    ↓
opencode → stdout: {"result":{"sessionId":"sess_xxx"}}
    ↓
acp-client resolves sessionId
    ↓
extension.ts → postMessage → webview adds session to FlowBar
```

### Prompt Flow

```
User types message, clicks Send
    ↓
Webview → postMessage({ type: "prompt", sessionId, message })
    ↓
extension.ts → acpClient.prompt(sessionId, message)
    ↓
acp-client → stdin: {"method":"session/prompt",...}
    ↓
opencode → stdout: {"method":"session/update","params":{...}} (repeatedly)
    ↓
acp-client emits "sessionUpdate" events
    ↓
extension.ts → postMessage({ type: "sessionUpdate", ... })
    ↓
Webview renders appropriate component based on content block type
```

### Permission Flow

```
opencode → stdout: {"method":"session/update","params":{"update":{"sessionUpdate":"tool_call",...}}}
    ↓
acp-client emits "permissionRequest" event
    ↓
extension.ts → postMessage({ type: "permissionRequest", ... })
    ↓
Webview renders PermissionCard
    ↓
User clicks [Allow] or [Deny]
    ↓
Webview → postMessage({ type: "permissionResponse", allowed: true/false })
    ↓
extension.ts → acpClient.respondToPermission(sessionId, requestId, allowed)
    ↓
acp-client → stdin: appropriate ACP response
```

### Code Link Navigation

```
User clicks on file:line link in agent message
    ↓
Webview → postMessage({ type: "openFile", filePath, line })
    ↓
extension.ts → vscode.window.showTextDocument(uri, { selection: new Range(line, 0, line, 0) })
    ↓
VS Code opens file and jumps to line
```

---

## Configuration

Companion exposes these VS Code settings (in `package.json` contributes.configuration):

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `conferants.consoleMaxHeight` | number | 200 | Maximum height (px) of console log blocks |
| `conferants.opencodeCommand` | string | `"opencode"` | Path or command to launch opencode |
| `conferants.opencodeArgs` | string[] | `[]` | Additional CLI arguments for opencode |

---

## Testing Strategy

### Unit Tests (`packages/acp-client`)

| Test file | Covers |
|-----------|--------|
| `tests/codec.test.ts` | JSON-RPC encode/decode, newline framing, malformed input handling |
| `tests/AcpClient.test.ts` | Session creation/mgmt, prompt dispatch, event emission (mock transport) |
| `tests/types.test.ts` | Type guards, ACP message validation |

### Integration Tests (`packages/acp-client`)

| Test file | Covers |
|-----------|--------|
| `tests/integration.test.ts` | Spawn opencode subprocess, full initialize → newSession → prompt → sessionUpdate cycle |

### Extension Tests (`packages/companion`)

| Test file | Covers |
|-----------|--------|
| `tests/acp-bridge.test.ts` | Message protocol encode/decode, postMessage routing |
| `tests/webview-components.test.ts` | Component render states, user interaction simulation |

**Test runner:** Bun test for acp-client. VS Code Extension Test Runner for companion.

---

## Success Criteria

1. Companion extension activates and renders the two-panel layout (FlowBar + ChatView) in VS Code side panel
2. FlowBar lists sessions, supports switching between sessions, and creating new sessions
3. ChatView displays user and agent messages in real-time via streaming session updates
4. ThinkingBlock collapses by default and expands on click
5. ConsoleBlock renders with fixed max-height, scrollable overflow; height configurable via VS Code settings
6. CodeLink file:line references are clickable and navigate to the correct file and line in the editor
7. PermissionCard renders inline with Allow/Deny buttons; responses correctly routed back to opencode
8. All unit and integration tests pass

---

## Out of Scope (Future Phases)

- Slack Socket Mode integration (Phase 2)
- ConferAnts Hub / proxy server (Phase 3)
- Multi-agent orchestration and conference concept (Phase 3+)
- Session load/resume — Phase 1 only supports `session/new`; no persistence
- SQLite persistence for message history
- Remote ACP transport (Streamable HTTP is still draft)
- Custom VS Code extension icons and branding
