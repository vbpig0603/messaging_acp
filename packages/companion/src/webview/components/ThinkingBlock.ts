import { Component } from "../Component";
import type { SessionUpdate } from "../types";

export class ThinkingBlock extends Component<{
  updates: SessionUpdate[];
  expanded: boolean;
}> {
  constructor(updates: SessionUpdate[]) {
    super({ updates, expanded: false });
  }

  render(): HTMLElement {
    const block = this.h("div", { class: "thinking-block" });

    const header = this.h("div", {
      class: "thinking-header",
      onClick: () => this.setState({ expanded: !this.state.expanded }),
    });

    const arrow = this.h("span", {
      class: `thinking-arrow${this.state.expanded ? " expanded" : ""}`,
    }, "▶");
    header.appendChild(arrow);
    header.appendChild(document.createTextNode(" 思考中…"));
    block.appendChild(header);

    if (this.state.expanded) {
      const body = this.h("div", { class: "thinking-body" });
      body.textContent = this.state.updates
        .filter((u) => u.content.type === "text")
        .map((u) => (u.content as { type: "text"; text: string }).text)
        .join("\n");
      block.appendChild(body);
    }

    return block;
  }
}
