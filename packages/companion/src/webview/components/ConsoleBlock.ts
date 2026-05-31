import { Component } from "../Component";

export class ConsoleBlock extends Component<{
  command: string;
  output: string;
  maxHeight: number;
}> {
  constructor(command: string, output: string, maxHeight: number) {
    super({ command, output, maxHeight });
  }

  render(): HTMLElement {
    const block = this.h("div", { class: "console-block" });
    const header = this.h("div", { class: "console-header" }, "Console");
    block.appendChild(header);

    const body = this.h("div", {
      class: "console-body",
      style: `max-height: ${this.state.maxHeight}px`,
    });
    body.textContent = this.state.output;
    block.appendChild(body);

    return block;
  }
}
