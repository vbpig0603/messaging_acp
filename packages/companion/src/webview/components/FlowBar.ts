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
      const sessions = this.getSessions();
      if (sessions.length !== this.state.sessions.length || sessions !== this.state.sessions) {
        this.setState({ sessions });
      }
      requestAnimationFrame(refresh);
    };
    refresh();
  }

  render(): HTMLElement {
    const sessions = this.getSessions();
    const container = this.h("div", { class: "flow-bar" });

    const header = this.h("div", { class: "flow-bar-header" });
    header.appendChild(this.h("span", { class: "flow-bar-title" }, "Sessions"));

    const newBtn = this.h("button", {
      class: "flow-bar-new-btn",
      onClick: () => this.onNewSession("/workspace"),
    }, "+");
    header.appendChild(newBtn);
    container.appendChild(header);

    for (const session of sessions) {
      const isActive = session.sessionId === this.state.activeSessionId;
      const item = this.h("div", {
        class: `session-item${isActive ? " active" : ""}`,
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

      container.appendChild(item);
    }

    return container;
  }
}
