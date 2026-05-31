import { Component } from "../Component";
import { MessageBubble } from "./MessageBubble";
import { ThinkingBlock } from "./ThinkingBlock";
import { ConsoleBlock } from "./ConsoleBlock";
import { CodeLink } from "./CodeLink";
import { PermissionCard } from "./PermissionCard";
import type { SessionUpdate } from "../types";

export class ChatView extends Component<{
  messages: SessionUpdate[];
  consoleMaxHeight: number;
  inputValue: string;
}> {
  constructor(
    private getUpdates: () => SessionUpdate[],
    private getConsoleMaxHeight: () => number,
    private onOpenFile: (filePath: string, line: number) => void,
    private onPermissionResponse: (requestId: string, allowed: boolean) => void,
    private onSendPrompt: (message: string) => void
  ) {
    super({ messages: [], consoleMaxHeight: 200, inputValue: "" });

    const refresh = () => {
      const updates = this.getUpdates();
      if (updates.length !== this.state.messages.length) {
        this.setState({ messages: updates, consoleMaxHeight: this.getConsoleMaxHeight() });
      }
      requestAnimationFrame(refresh);
    };
    refresh();
  }

  render(): HTMLElement {
    const container = this.h("div", { class: "chat-view" });
    const messagesDiv = this.h("div", { class: "chat-messages" });

    let currentThinking: SessionUpdate[] = [];
    let inThinking = false;

    for (const update of this.state.messages) {
      const type = update.sessionUpdate;

      if (type === "agent_thinking_chunk") {
        inThinking = true;
        currentThinking.push(update);
        continue;
      }

      if (inThinking && type !== "agent_thinking_chunk") {
        messagesDiv.appendChild(new ThinkingBlock(currentThinking).mount());
        currentThinking = [];
        inThinking = false;
      }

      if (type === "user_message_chunk" || type === "agent_message_chunk" || type === "agent_status_chunk") {
        messagesDiv.appendChild(new MessageBubble(update).mount());
      }

      if (type === "tool_call" && update.content.type === "tool_call") {
        const tc = update.content;
        messagesDiv.appendChild(new ConsoleBlock(
          tc.toolName,
          JSON.stringify(tc.args, null, 2),
          this.state.consoleMaxHeight
        ).mount());
      }

      if (type === "tool_result" && update.content.type === "tool_result") {
        const tr = update.content;
        const output = tr.result?.content?.map((c) => c.text).join("\n") ?? "";
        messagesDiv.appendChild(new ConsoleBlock(tr.toolName, output, this.state.consoleMaxHeight).mount());
      }

      if (type === "permission_request" && update.content.type === "permission_request") {
        messagesDiv.appendChild(new PermissionCard(
          update.content,
          (requestId, allowed) => this.onPermissionResponse(requestId, allowed)
        ).mount());
      }
    }

    if (inThinking && currentThinking.length > 0) {
      messagesDiv.appendChild(new ThinkingBlock(currentThinking).mount());
    }

    container.appendChild(messagesDiv);

    // Input area
    const inputArea = this.h("div", { class: "chat-input-area" });
    const input = this.h("textarea", {
      class: "chat-input",
      placeholder: "輸入訊息…",
      onkeydown: (e: Event) => {
        const ke = e as KeyboardEvent;
        if (ke.key === "Enter" && !ke.shiftKey) {
          ke.preventDefault();
          this.send();
        }
      },
    }) as HTMLTextAreaElement;
    input.value = this.state.inputValue;
    input.addEventListener("input", (e) => {
      this.setState({ inputValue: (e.target as HTMLTextAreaElement).value });
    });
    inputArea.appendChild(input);

    const sendBtn = this.h("button", {
      class: "chat-send-btn",
      onClick: () => this.send(),
    }, "送出");
    inputArea.appendChild(sendBtn);
    container.appendChild(inputArea);

    return container;
  }

  private send(): void {
    const msg = this.state.inputValue.trim();
    if (msg) {
      this.onSendPrompt(msg);
      this.setState({ inputValue: "" });
    }
  }
}
