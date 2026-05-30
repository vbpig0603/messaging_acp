import { App } from "./App";

const vscode = acquireVsCodeApi();
const app = new App(vscode);

const root = document.getElementById("root");
if (root) {
  root.appendChild(app.mount());
}
