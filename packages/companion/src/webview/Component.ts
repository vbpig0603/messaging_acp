type VNode = HTMLElement | Text;

export abstract class Component<S = Record<string, unknown>> {
  protected _state: S;
  protected el: HTMLElement | null = null;

  constructor(initialState: S) {
    this._state = initialState;
  }

  get state(): S {
    return this._state;
  }

  setState(partial: Partial<S>): void {
    this._state = { ...this._state, ...partial };
    this.mount();
  }

  abstract render(): VNode;

  mount(): VNode {
    const newEl = this.render();
    if (this.el && this.el.parentNode) {
      this.el.parentNode.replaceChild(newEl, this.el);
    }
    this.el = newEl as HTMLElement;
    return newEl;
  }

  h(tag: string, attrs: Record<string, string | ((e: Event) => void)> = {}, ...children: (VNode | string)[]): HTMLElement {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith("on")) {
        const event = key.slice(2).toLowerCase();
        el.addEventListener(event, value as EventListener);
      } else if (key === "style") {
        el.style.cssText = value as string;
      } else {
        el.setAttribute(key, value as string);
      }
    }
    for (const child of children) {
      if (typeof child === "string") {
        el.appendChild(document.createTextNode(child));
      } else {
        el.appendChild(child);
      }
    }
    return el;
  }
}
