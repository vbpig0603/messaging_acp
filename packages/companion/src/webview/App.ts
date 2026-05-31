import { Component } from "./Component";
import { FlowBar } from "./components/FlowBar";
import { ChatView } from "./components/ChatView";
import type { SessionInfo, SessionUpdate, PermissionRequestContent } from "./types";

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
      (filePath, line) => this.openFile(filePath, line),
      (requestId, allowed) => this.respondToPermission(requestId, allowed),
      (message) => this.sendPrompt(message)
    );

    window.addEventListener("message", (event) => this.handleMessage(event.data));
    window.addEventListener("conferants:openFile", ((e: CustomEvent) => {
      this.openFile(e.detail.filePath, e.detail.line);
    }) as EventListener);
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
        this.setState({
          messages: [
            ...this.state.messages,
            { sessionId: msg.data.sessionId as string, update: msg.data.update as SessionUpdate },
          ],
        });
        break;
      case "sessionList":
        this.setState({ sessions: msg.data.sessions as SessionInfo[] });
        break;
      case "config":
        this.setState({ consoleMaxHeight: msg.data.consoleMaxHeight as number });
        break;
      case "error":
        console.error("Companion error:", msg.data.message);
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

  private respondToPermission(requestId: string, allowed: boolean): void {
    if (this.state.activeSessionId) {
      this.vscode.postMessage({ type: "permissionResponse", sessionId: this.state.activeSessionId, requestId, allowed });
    }
  }
}
