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
