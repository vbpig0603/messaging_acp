# VS Code Extension + OpenCode Server Phase 1 Design Spec

## Overview

Phase 1 establishes direct ACP connection between VS Code and OpenCode server, with Slack Socket Mode integration for message sync and slash commands.

---

## Architecture

### Components

```mermaid
graph TB
    subgraph "VS Code Environment"
        A[User Input] --> B[VS Code Extension]
        B --> C[agent.json config]
        C --> D[Spawn OpenCode Server]
    end
    
    subgraph "OpenCode Server (.agent/)"
        E[AgentServer<br/>acp.Agent interface]
        F[SlackHandler<br/>Socket Mode events]
        G[Stdio Transport<br/>ndJsonStream]
        
        H{Event Router}
        H -->|initialize/sessionUpdate| E
        H -->|slack event| F
        
        E -->|prompt response| I[Execute Code + Tools]
        F -->|webhook input| J[Socket Mode App]
        
        E --> K[sessionUpdate → VS Code]
        F --> L[chat.postMessage → Slack Thread]
    end
    
    subgraph "Slack Integration"
        M[Thread Messages<br/>synced to VS Code chat]
        N[/talk [agent]<br/>route prompt]
        O[/list<br/>active sessions]
        
        K -.→. M
        J -.→. N & O
    end
    
    D -->|stdio pipe| G
    G --> E
    J --> F
    
    style OpenCode Server fill:#e1f5e1
    style VS Code Extension fill:#fff3e0
```

---

## Data Flow

### 1. Initialization Flow

```
VS Code → agent.initialize() → OpenCode responds with agentInfo
         ↓
         OpenCode advertises capabilities: loadSession, tools[]
```

### 2. Session/Prompt Flow

```
User types in VS Code
    ↓
VS Code Extension creates ACP session
    ↓
VS Code sends session/prompt to OpenCode via stdio
    ↓
OpenCode routes prompt to code executor / tool caller
    ↓
Executor returns result (streamed via sessionUpdate)
    ↓
OpenCode syncs message to Slack thread (chat.postMessage)
    ↓
VS Code displays full conversation in chat panel
```

### 3. Slash Command Flow

```
User: /talk worker-a
    ↓
VS Code sends prompt with slash command context
    ↓
OpenCode parses command → routes to specific agent
    ↓
Agent executes and returns result
```

---

## Implementation Details

### OpenCode Server Structure (`.agent/`)

| File | Purpose |
|------|---------|
| `package.json` | Dependencies: `@agentclientprotocol/sdk`, `@slack/socket-mode` |
| `src/index.ts` | Entry point, spawn Slack webhook handler subprocess |
| `src/AgentServer.ts` | Implements `acp.Agent` interface (initialize/sessionUpdate/prompt) |
| `src/SlackHandler.ts` | Handles Socket Mode events, posts to threads via `chat.postMessage` |
| `tsconfig.json` | TypeScript config |

### VS Code Extension Structure (`vscode/`)

| File | Purpose |
|------|---------|
| `package.json` | Extension manifest with `agent` contribution |
| `src/extension.ts` | Activation logic, spawn OpenCode server process |
| `src/acpClient.ts` | Wraps ClientSideConnection for stdio transport |
| `.vscode/agent.json` | Agent config specifying the spawned OpenCode path |

### Key Interfaces

#### ACP Agent (OpenCode Server)

```typescript
interface ConferAntsAgent implements acp.Agent {
  async initialize(params: InitializeRequest): Promise<InitializeResponse>
    // Returns: agentInfo, capabilities (loadSession: true), tools[]
  
  async newSession(params: NewSessionRequest): Promise<NewSessionResponse>
    // Creates unique sessionId for this VS Code session
  
  async prompt(params: PromptRequest): Promise<PromptResponse>
    // Routes to code executor, streams via sessionUpdate
  
  async cancel(params: CancelNotification): Promise<void>
  
  async authenticate(params: AuthenticateRequest): Promise<void | AuthenticateResponse>
  
  async setSessionMode(params: SetSessionModeRequest): Promise<SetSessionModeResponse>
}
```

#### Slack Socket Mode Handler (OpenCode Server)

```typescript
interface SlackEventProcessor {
  handleEvent(event: WebhookEvent): void
  
  // Event handlers
  onAppMention(event: AppMentionEvent): void           // /talk triggers this
  onMessageEvent(event: MessageEvent): void            // sync VS Code messages to thread
  onReactionAdded(event: ReactionAddedEvent): void      // track reactions
}

// Posting to thread
function postToThread(threadTs: string, payload: { text?: string, username?: string, icon_emoji?: string }): Promise<void>
```

---

## Slash Commands

| Command | Description | Implementation |
|---------|-------------|----------------|
| `/talk [agent_name]` | Route next prompt to specific agent (Phase 1: only OpenCode) | Parse → set session mode / route context |
| `/list` | List active sessions in current thread | Query → return via sessionUpdate text block |

---

## Dependencies

### OpenCode Server (`package.json`)

```json
{
  "dependencies": {
    "@agentclientprotocol/sdk": "^latest",
    "@slack/socket-mode": "^latest",
    "@slack/web-api": "^latest"
  },
  "devDependencies": {
    "@types/bun": "^latest",
    "@types/node": "^latest"
  }
}
```

### VS Code Extension (`package.json`)

```json
{
  "name": "conferants-vscode",
  "version": "0.1.0",
  "publisher": "your-username",
  "engines": {
    "vscode": "^1.85.0"
  },
  "contributes": {
    "agents": [
      {
        "id": "conferants-acp-agent",
        "name": "ConferAnts ACP Agent",
        "command": "node ../../.agent/src/index.ts",
        "type": "acp"
      }
    ]
  }
}
```

---

## Testing Strategy

### Unit Tests (OpenCode Server)

- `tests/AgentServer.test.ts` - ACP protocol handlers
- `tests/SlackHandler.test.ts` - Socket Mode event routing
- `tests/slackFormatter.test.ts` - Message payload formatting

### Integration Test

```typescript
// tests/integration.test.ts
- Spawn OpenCode server as subprocess
- Create ACP session via ClientSideConnection
- Send prompt, verify sessionUpdate arrives back
- Verify Slack message posted (mock or real webhook)
```

---

## Success Criteria

1. ✅ VS Code can connect to OpenCode via ACP protocol (stdio transport)
2. ✅ Prompts echo back with streamed output via sessionUpdate
3. ✅ Messages sync to Slack thread in designated channel
4. ✅ `/talk` and `/list` slash commands work correctly
5. ✅ No conversation state stored in DB (Phase 1 design: C - no storage)

---

## Out of Scope (Future Phases)

- Multi-agent orchestration (Decision Agent routing)
- SQLite persistence for message history
- Custom VS Code Extension with rich multi-agent UI (_meta field support)
- HTTP transport for ACP (Phase 1 uses stdio only)
