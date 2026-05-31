import { Component } from "../Component";

export class CodeLink extends Component<{
  filePath: string;
  line: number;
  label: string;
}> {
  constructor(filePath: string, line: number, label?: string) {
    super({ filePath, line, label: label || `${filePath}:${line}` });
  }

  render(): HTMLElement {
    return this.h("span", {
      class: "code-link",
      onClick: () => {
        window.dispatchEvent(new CustomEvent("conferants:openFile", {
          detail: { filePath: this.state.filePath, line: this.state.line },
        }));
      },
    }, this.state.label);
  }
}
