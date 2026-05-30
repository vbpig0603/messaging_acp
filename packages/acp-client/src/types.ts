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

export interface NewSessionParams {
  cwd: string;
  mcpServers?: McpServerConfig[];
}

export interface PermissionRequest {
  requestId: string;
  toolName: string;
  toolCallId: string;
  args: Record<string, unknown>;
}
