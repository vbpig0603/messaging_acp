# ConferAnts Companion Phase 1 設計規格書

## 概述

Phase 1 建立 **ConferAnts Companion**：一個 VS Code 擴充套件，透過 Agent Client Protocol (ACP) 連接 opencode。使用者在 VS Code 內透過上下雙區聊天 UI 與 opencode 互動，支援思考區塊摺疊、console log、程式碼行號跳轉、權限詢問等結構化渲染。

---

## 架構

### 系統總覽

```
┌──────────────────────────────────────────────────────┐
│  VS Code                                             │
│  ┌────────────────────────────────────────────────┐  │
│  │  Companion (Extension)                         │  │
│  │  ┌──────────┐  ┌────────────────────────────┐  │  │
│  │  │ Flow Bar │  │  對話區                     │  │  │
│  │  │ session  │  │  - 文字訊息                  │  │  │
│  │  │ 列表與    │  │  - 思考區塊（可摺疊）        │  │  │
│  │  │ 切換     │  │  - console log（可捲動）     │  │  │
│  │  │          │  │  - 程式碼連結（可點擊）      │  │  │
│  │  │          │  │  - 權限卡片                  │  │  │
│  │  └──────────┘  └──────────┬─────────────────┘  │  │
│  │                           │                     │  │
│  │                  ┌────────▼────────┐            │  │
│  │                  │   acp-client    │            │  │
│  │                  │ （共用套件）     │            │  │
│  │                  └────────┬────────┘            │  │
│  └───────────────────────────┼──────────────────────┘  │
│                              │ stdio pipe             │
│                      ┌───────▼───────┐                │
│                      │   opencode    │                │
│                      │  (ACP Agent)  │                │
│                      └───────────────┘                │
└──────────────────────────────────────────────────────┘
```

### 關鍵設計決策

| 決策 | 選擇 | 原因 |
|------|------|------|
| ACP 傳輸方式 | stdio | 唯一穩定傳輸方式；Streamable HTTP 仍在草案階段 |
| Session 數量 | 一個 ACP 連線支援多個 session | ACP 規格：「每個連線可支援多個並行 session」 |
| acp-client 執行環境 | 純 Node.js API | 需同時在 VS Code (Node.js) 和未來 Hub (Bun) 執行 |
| Companion 執行環境 | Node.js | VS Code Extension Host 要求 |
| 專案結構 | monorepo (npm/bun workspaces) | acp-client 在 companion 和 hub 之間共用 |

---

## 專案結構

```
messaging_acp/
├── package.json                    # root workspace 設定
├── tsconfig.json                   # 共用 tsconfig base
├── packages/
│   ├── acp-client/                 # 共用 ACP client 函式庫（純 Node.js）
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts            # 公開 API 匯出
│   │       ├── AcpClient.ts        # 主要 client：連線、session、prompt
│   │       ├── transport.ts        # stdio 子行程管理
│   │       ├── codec.ts            # JSON-RPC 編解碼、newline 分幀
│   │       └── types.ts            # ACP 協議型別定義
│   ├── companion/                  # VS Code 擴充套件
│   │   ├── package.json            # extension manifest
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── extension.ts        # activate/deactivate，啟動 opencode，初始化 acp-client
│   │       ├── acp-bridge.ts       # extension host ↔ webview 訊息橋接
│   │       └── webview/
│   │           ├── main.ts         # webview 進入點
│   │           ├── App.ts          # 頂層佈局（FlowBar + 對話區）
│   │           ├── components/
│   │           │   ├── FlowBar.ts         # session 列表、切換、新增
│   │           │   ├── ChatView.ts        # 對話串流容器
│   │           │   ├── MessageBubble.ts   # 單一訊息（user/agent）
│   │           │   ├── ThinkingBlock.ts   # 可摺疊思考內容
│   │           │   ├── ConsoleBlock.ts    # console log（固定高度 + 捲動）
│   │           │   ├── CodeLink.ts        # 可點擊檔案:行號連結
│   │           │   └── PermissionCard.ts  # inline 允許/拒絕卡片
│   │           └── styles/
│   │               └── main.css
│   └── hub/                        # ConferAnts Hub（Phase 3 — 先建目錄）
│       └── package.json
├── docs/
│   └── superpowers/
│       └── specs/
└── tests/
```

---

## 元件設計

### acp-client（共用套件）

acp-client 封裝 ACP stdio 通訊，提供高階 API 進行 session 與 prompt 管理。

**公開 API：**

```typescript
class AcpClient {
  constructor(config: AcpClientConfig);

  // 生命週期
  start(): Promise<void>;
  stop(): Promise<void>;

  // Session 管理
  newSession(params: NewSessionParams): Promise<string>;     // 回傳 sessionId
  listSessions(): Promise<string[]>;
  closeSession(sessionId: string): Promise<void>;

  // Prompt
  prompt(sessionId: string, message: string): Promise<void>;
  cancel(sessionId: string): Promise<void>;

  // 權限回應
  respondToPermission(sessionId: string, requestId: string, allowed: boolean): Promise<void>;

  // 事件（EventEmitter）
  on(event: "sessionUpdate", handler: (sessionId: string, update: SessionUpdate) => void): void;
  on(event: "permissionRequest", handler: (sessionId: string, request: PermissionRequest) => void): void;
  on(event: "error", handler: (error: Error) => void): void;
  on(event: "close", handler: () => void): void;
}

interface AcpClientConfig {
  command: string;     // opencode 執行檔路徑
  args?: string[];     // CLI 參數
  cwd?: string;        // 子行程工作目錄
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

**設計原則：**
- 純 Node.js API — 不使用 `bun:*` 或瀏覽器 API — 確保跨執行環境相容。
- EventEmitter 串流：session 更新和權限請求以事件形式送達。
- 每個 AcpClient 實例對應一個 stdio 子行程；多個 session 在同一條 pipe 上多工。

**內部模組：**

| 模組 | 職責 |
|------|------|
| `transport.ts` | 啟動/管理 opencode 子行程，pipe stdin/stdout/stderr |
| `codec.ts` | JSON-RPC newline 分幀、訊息編解碼、request ID 管理 |
| `AcpClient.ts` | Session 狀態機、prompt 生命週期、事件路由 |
| `types.ts` | ACP 型別定義（SessionUpdate、ContentBlock、PermissionRequest 等） |

---

### Companion Extension

#### Extension Host (`extension.ts`, `acp-bridge.ts`)

Extension host 在 Node.js 中執行，管理 ACP 生命週期。透過 VS Code 的 `postMessage` API 與 webview 通訊。

**職責：**
1. 啟動時：透過 acp-client 啟動 opencode，建立 webview 面板
2. 將 acp-client 事件橋接 → webview（透過 `postMessage`）
3. 將 webview 使用者操作橋接 → acp-client 方法呼叫
4. 處理檔案:行號導航（透過 `vscode.window.showTextDocument()`）
5. 從 VS Code 設定取得組態值（console log 最大高度等）

**訊息協議（extension ↔ webview）：**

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

Webview 是在 VS Code 側邊欄或面板中呈現的獨立 HTML/JS/CSS 應用程式。

**佈局：**

```
┌─────────────────────────────────────────┐
│  Flow Bar（佔 1/3 高度）                 │
│  [+ 新增 Session]                       │
│  ┌─────────────────────────────────────┐│
│  │ ● session_1（使用中）               ││
│  │ ○ session_2                         ││
│  │ ○ session_3                         ││
│  └─────────────────────────────────────┘│
├─────────────────────────────────────────┤
│  對話區（佔 2/3 高度）                   │
│  ┌─────────────────────────────────────┐│
│  │ 👤 User：「幫我重構這個 function」    ││
│  ├─────────────────────────────────────┤│
│  │ ▶ 思考中…（點擊展開）               ││
│  ├─────────────────────────────────────┤│
│  │ ┌─ Console ──────────────────┬─┐   ││
│  │ │ $ npm run build             │▲│   ││
│  │ │ > build success             │█│   ││
│  │ │                             │▼│   ││
│  │ └─────────────────────────────┴─┘   ││
│  ├─────────────────────────────────────┤│
│  │ 🤖 Agent：「已完成，修改在          ││
│  │           src/utils.ts:42」 ↑ 點擊  ││
│  ├─────────────────────────────────────┤│
│  │ ┌─ 權限 ──────────────────────────┐││
│  │ │ opencode 想執行：               │││
│  │ │ $ rm -rf /tmp/cache             │││
│  │ │ [允許]  [拒絕]                   │││
│  │ └─────────────────────────────────┘││
│  └─────────────────────────────────────┘│
│  ┌─────────────────────────────────────┐│
│  │ [輸入訊息…]                   [送出]││
│  └─────────────────────────────────────┘│
└─────────────────────────────────────────┘
```

**元件規格：**

| 元件 | 行為 |
|------|------|
| **FlowBar** | 列出所有 session；點擊切換；「+」按鈕新增 session；使用中的 session 高亮 |
| **ChatView** | 可捲動訊息串流；新內容自動捲到底部；底部輸入框 |
| **MessageBubble** | 文字內容以 Markdown 呈現；user 訊息靠右、agent 訊息靠左 |
| **ThinkingBlock** | 預設摺疊顯示「▶ 思考中…」；點擊展開/摺疊；生成過程中即時串流內容 |
| **ConsoleBlock** | 固定最大高度（預設 200px，可透過 VS Code 設定調整）；等寬字型；overflow-y 捲動；顯示原始文字 |
| **CodeLink** | 檔案路徑和行號以可點擊連結呈現；點擊觸發 `openFile` 訊息給 extension host |
| **PermissionCard** | Inline 卡片附指令預覽；[允許] 和 [拒絕] 按鈕；點擊後送出 `permissionResponse` |

**UI 框架：** 使用原生 DOM API 搭配輕量 reactive 輔助（自訂 `Component` 基底類別，提供 `setState` + `render`）。不依賴外部 UI 框架 — 保持 webview bundle 最小化、避免 VS Code webview 相容性問題。

---

## 資料流

### Session 建立

```
使用者在 FlowBar 點擊 [+ 新增 Session]
    ↓
Webview → postMessage → extension.ts
    ↓
extension.ts → acpClient.newSession({ cwd })
    ↓
acp-client → stdin: {"method":"session/new","params":{...}}
    ↓
opencode → stdout: {"result":{"sessionId":"sess_xxx"}}
    ↓
acp-client 解析 sessionId
    ↓
extension.ts → postMessage → webview 將 session 加入 FlowBar
```

### Prompt 流程

```
使用者輸入訊息，點擊送出
    ↓
Webview → postMessage({ type: "prompt", sessionId, message })
    ↓
extension.ts → acpClient.prompt(sessionId, message)
    ↓
acp-client → stdin: {"method":"session/prompt",...}
    ↓
opencode → stdout: {"method":"session/update","params":{...}}（重複多次）
    ↓
acp-client 發出 "sessionUpdate" 事件
    ↓
extension.ts → postMessage({ type: "sessionUpdate", ... })
    ↓
Webview 根據 content block 類型渲染對應元件
```

### 權限流程

```
opencode → stdout: {"method":"session/update","params":{"update":{"sessionUpdate":"tool_call",...}}}
    ↓
acp-client 發出 "permissionRequest" 事件
    ↓
extension.ts → postMessage({ type: "permissionRequest", ... })
    ↓
Webview 渲染 PermissionCard
    ↓
使用者點擊 [允許] 或 [拒絕]
    ↓
Webview → postMessage({ type: "permissionResponse", allowed: true/false })
    ↓
extension.ts → acpClient.respondToPermission(sessionId, requestId, allowed)
    ↓
acp-client → stdin: 對應的 ACP 回應
```

### 程式碼連結導航

```
使用者點擊 agent 訊息中的 file:line 連結
    ↓
Webview → postMessage({ type: "openFile", filePath, line })
    ↓
extension.ts → vscode.window.showTextDocument(uri, { selection: new Range(line, 0, line, 0) })
    ↓
VS Code 開啟檔案並跳轉到指定行
```

---

## 設定

Companion 提供以下 VS Code 設定（在 `package.json` contributes.configuration 中宣告）：

| 設定項 | 型別 | 預設值 | 說明 |
|--------|------|--------|------|
| `conferants.consoleMaxHeight` | number | 200 | console log 區塊最大高度（px） |
| `conferants.opencodeCommand` | string | `"opencode"` | opencode 執行檔路徑或命令 |
| `conferants.opencodeArgs` | string[] | `[]` | opencode 額外的 CLI 參數 |

---

## 測試策略

### 單元測試 (`packages/acp-client`)

| 測試檔案 | 涵蓋範圍 |
|----------|----------|
| `tests/codec.test.ts` | JSON-RPC 編解碼、newline 分幀、格式錯誤輸入處理 |
| `tests/AcpClient.test.ts` | Session 建立/管理、prompt 派送、事件發送（mock transport） |
| `tests/types.test.ts` | 型別守衛、ACP 訊息驗證 |

### 整合測試 (`packages/acp-client`)

| 測試檔案 | 涵蓋範圍 |
|----------|----------|
| `tests/integration.test.ts` | 啟動 opencode 子行程，完整 initialize → newSession → prompt → sessionUpdate 循環 |

### Extension 測試 (`packages/companion`)

| 測試檔案 | 涵蓋範圍 |
|----------|----------|
| `tests/acp-bridge.test.ts` | 訊息協議編解碼、postMessage 路由 |
| `tests/webview-components.test.ts` | 元件渲染狀態、使用者互動模擬 |

**測試執行器：** acp-client 使用 Bun test；companion 使用 VS Code Extension Test Runner。

---

## 成功條件

1. Companion extension 在 VS Code 側邊欄啟用並渲染雙區佈局（FlowBar + 對話區）
2. FlowBar 列出 session，支援切換 session 和新增 session
3. 對話區即時顯示 user 和 agent 訊息（透過 streaming session update）
4. ThinkingBlock 預設摺疊、點擊展開
5. ConsoleBlock 以固定最大高度呈現、超出內容可捲動；高度可透過 VS Code 設定調整
6. CodeLink 檔案:行號參照可點擊並正確導航到編輯器中對應檔案和行號
7. PermissionCard 以 inline 方式呈現允許/拒絕按鈕；回應正確路由回 opencode
8. 所有單元和整合測試通過

---

## 不做的事（後續 Phase）

- Slack Socket Mode 整合（Phase 2）
- ConferAnts Hub / proxy server（Phase 3）
- Multi-agent 編排和 conference 概念（Phase 3+）
- Session load/resume — Phase 1 僅支援 `session/new`，無持久化
- SQLite 訊息歷史持久化
- 遠端 ACP 傳輸（Streamable HTTP 仍在草案階段）
- 自訂 VS Code extension 圖示和品牌

---

## 後續 Phase 規劃（部分）

### Reliable Agent（Phase 3+）

Reliable 是 ConferAnts Hub 中的一個 Sub-Agent，對使用者呈現為一般 agent，但行為特質為「耿直」—— 產生絕對一致、可預測的回覆。

**設計原則：**

- **核心邏輯由程式碼實作**，不依賴 LLM 生成，確保輸出確定性
- 可搭配低階 LLM 用於參數提取（如從自然語言中解析結構化參數）
- 以 Sub-Agent 形式存在於 Hub 架構中，透過 ACP session 與其他 agent 並列
- 使用者看到的就是一個名為 Reliable 的 agent，行為特質是產生可信賴的確定性回覆
