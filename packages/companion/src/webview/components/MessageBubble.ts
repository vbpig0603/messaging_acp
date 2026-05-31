import { Component } from "../Component";
import type { SessionUpdate } from "../types";

export class MessageBubble extends Component<{ update: SessionUpdate }> {
  constructor(update: SessionUpdate) {
    super({ update });
  }

  render(): HTMLElement {
    const update = this.state.update;
    const isUser = update.sessionUpdate === "user_message_chunk";
    const role = isUser ? "user" : "agent";
    const text = update.content.type === "text" ? update.content.text : "";

    return this.h("div", { class: `message-bubble ${role}` }, text);
  }
}
