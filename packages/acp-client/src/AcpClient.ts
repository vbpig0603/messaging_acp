import { EventEmitter } from "node:events";
import { Transport, type TransportConfig } from "./transport";
import { Codec } from "./codec";
import type {
  AcpClientConfig,
  AgentInfo,
  InitializeParams,
  NewSessionParams,
  SessionUpdateParams,
  PermissionRequestContent,
} from "./types";

type AcpClientEvents = {
  sessionUpdate: [sessionId: string, update: unknown];
  permissionRequest: [sessionId: string, request: PermissionRequestContent];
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
    this.transport.on("stderr", (msg: string) => console.debug("[acp-client agent]", msg));
    this.transport.on("close", () => {
      this.started = false;
      this.emit("close");
    });
    this.transport.on("error", (err: Error) => this.emit("error", err));
  }

  async start(): Promise<AgentInfo> {
    if (this.started) {
      throw new Error("AcpClient already started");
    }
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
    return new Promise<void>((resolve) => {
      if (!this.started) {
        resolve();
        return;
      }
      const timeout = setTimeout(() => resolve(), 1000);
      this.once("close", () => {
        clearTimeout(timeout);
        resolve();
      });
      this.transport.stop();
      this.started = false;
    });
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
      prompt: [{ text: message, role: "user" as const }],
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

  private sendRequest(id: number | string, method: string, params: Record<string, unknown>, timeoutMs = 30000): Promise<unknown> {
    const payload = this.codec.encode({
      jsonrpc: "2.0" as const,
      id,
      method,
      params,
    });
    this.transport.send(payload);

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request ${method} (${id}) timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pendingRequests.set(id, {
        resolve: (value) => { clearTimeout(timeout); resolve(value); },
        reject: (error) => { clearTimeout(timeout); reject(error); },
      });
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
          if ("error" in msg && msg.error) {
            const err = msg.error as { message: string };
            pending.reject(new Error(err.message));
          } else {
            pending.resolve(msg.result);
          }
        }
      } else if ("method" in msg) {
        // This is a notification from the agent
        const method = msg.method as string;
        const params = (msg as { params?: Record<string, unknown> }).params ?? {};

        if (method === "session/update") {
          const updateParams = params as unknown as SessionUpdateParams;
          const update = updateParams.update;
          const updateType = update.sessionUpdate;

          if (updateType === "permission_request") {
            this.emit("permissionRequest", updateParams.sessionId, update.content as PermissionRequestContent);
          }

          this.emit("sessionUpdate", updateParams.sessionId, update);
        }
      }
    }
  }
}
