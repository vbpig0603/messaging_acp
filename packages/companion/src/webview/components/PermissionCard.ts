import { Component } from "../Component";

interface ActionArgs {
  command?: string;
  [key: string]: unknown;
}

export class PermissionCard extends Component<{
  request: { requestId: string; toolName: string; args: Record<string, unknown> };
  responded: boolean;
}> {
  constructor(
    request: { requestId: string; toolName: string; args: Record<string, unknown> },
    private onResponse: (requestId: string, allowed: boolean) => void
  ) {
    super({ request, responded: false });
  }

  render(): HTMLElement {
    if (this.state.responded) {
      return this.h("div", { class: "permission-card" }, "已回應");
    }

    const card = this.h("div", { class: "permission-card" });

    const label = this.h("div", { class: "permission-label" },
      `opencode 想執行：${this.state.request.toolName}`);
    card.appendChild(label);

    const args = this.state.request.args as ActionArgs;
    const command = this.h("div", { class: "permission-command" });
    command.textContent = args.command
      ? `$ ${args.command}`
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
