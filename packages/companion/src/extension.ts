import * as vscode from "vscode";
import { AcpClient } from "acp-client";
import { encodeExtToWebview, encodeWebviewToExt } from "./acp-bridge";

let acpClient: AcpClient | null = null;
let currentPanel: vscode.WebviewPanel | null = null;

function getConfig() {
  const config = vscode.workspace.getConfiguration("conferants");
  return {
    opencodeCommand: config.get<string>("opencodeCommand", "opencode"),
    opencodeArgs: config.get<string[]>("opencodeArgs", []),
    consoleMaxHeight: config.get<number>("consoleMaxHeight", 200),
  };
}

export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand("conferants.open", () => {
    openCompanionPanel(context);
  });
  context.subscriptions.push(disposable);
}

async function openCompanionPanel(context: vscode.ExtensionContext) {
  const config = getConfig();

  currentPanel = vscode.window.createWebviewPanel(
    "conferants",
    "ConferAnts Companion",
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [
        vscode.Uri.joinPath(context.extensionUri, "src", "webview"),
      ],
    }
  );

  const webviewUri = currentPanel.webview.asWebviewUri(
    vscode.Uri.joinPath(context.extensionUri, "src", "webview")
  );

  currentPanel.webview.html = getWebviewHtml(webviewUri);

  currentPanel.webview.postMessage({
    command: "config",
    data: { consoleMaxHeight: config.consoleMaxHeight },
  });

  acpClient = new AcpClient({
    command: config.opencodeCommand,
    args: config.opencodeArgs,
    cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
  });

  try {
    await acpClient.start();
  } catch (err) {
    currentPanel.webview.postMessage({
      command: "error",
      data: { message: `Failed to start opencode: ${err}` },
    });
    return;
  }

  acpClient.on("sessionUpdate", (sessionId, update) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "sessionUpdate", sessionId, update })
    );
  });

  acpClient.on("permissionRequest", (sessionId, request) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "permissionRequest", sessionId, request })
    );
  });

  acpClient.on("error", (error) => {
    currentPanel?.webview.postMessage(
      encodeExtToWebview({ type: "error", message: error.message })
    );
  });

  currentPanel.webview.onDidReceiveMessage(async (message) => {
    const msg = decodeWebviewToExt(message);
    if (!acpClient) return;

    switch (msg.type) {
      case "newSession":
        try {
          const sessionId = await acpClient.newSession({ cwd: msg.cwd });
          const sessions = await acpClient.listSessions();
          currentPanel?.webview.postMessage(
            encodeExtToWebview({
              type: "sessionList",
              sessions: sessions.map((sid) => ({
                sessionId: sid,
                cwd: msg.cwd,
                createdAt: new Date().toISOString(),
              })),
            })
          );
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Failed to create session: ${err}` })
          );
        }
        break;

      case "switchSession":
        break;

      case "closeSession":
        try {
          await acpClient.closeSession(msg.sessionId);
          const sessions = await acpClient.listSessions();
          currentPanel?.webview.postMessage(
            encodeExtToWebview({
              type: "sessionList",
              sessions: sessions.map((sid) => ({
                sessionId: sid,
                cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? ".",
                createdAt: new Date().toISOString(),
              })),
            })
          );
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Failed to close session: ${err}` })
          );
        }
        break;

      case "prompt":
        try {
          await acpClient.prompt(msg.sessionId, msg.message);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Prompt error: ${err}` })
          );
        }
        break;

      case "cancelPrompt":
        try {
          await acpClient.cancel(msg.sessionId);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Cancel error: ${err}` })
          );
        }
        break;

      case "permissionResponse":
        try {
          await acpClient.respondToPermission(msg.sessionId, msg.requestId, msg.allowed);
        } catch (err) {
          currentPanel?.webview.postMessage(
            encodeExtToWebview({ type: "error", message: `Permission response error: ${err}` })
          );
        }
        break;

      case "openFile":
        const uri = vscode.Uri.file(msg.filePath);
        const doc = await vscode.workspace.openTextDocument(uri);
        const pos = new vscode.Position(Math.max(0, msg.line - 1), 0);
        await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos) });
        break;
    }
  });

  currentPanel.onDidDispose(() => {
    acpClient?.stop();
    acpClient = null;
    currentPanel = null;
  });
}

function getWebviewHtml(baseUri: vscode.Uri): string {
  const styleUri = baseUri.with({ path: baseUri.path + "/styles/main.css" });
  const scriptUri = baseUri.with({ path: baseUri.path + "/main.js" });
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${baseUri.scheme}://${baseUri.authority} 'unsafe-inline'; script-src ${baseUri.scheme}://${baseUri.authority};">
  <title>ConferAnts Companion</title>
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div id="root"></div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
}

function decodeWebviewToExt(raw: Record<string, unknown>): {
  type: string;
  sessionId?: string;
  message?: string;
  cwd?: string;
  requestId?: string;
  allowed?: boolean;
  filePath?: string;
  line?: number;
} {
  return raw as { type: string; sessionId?: string; message?: string; cwd?: string; requestId?: string; allowed?: boolean; filePath?: string; line?: number };
}

export function deactivate() {
  acpClient?.stop();
  acpClient = null;
  currentPanel?.dispose();
  currentPanel = null;
}
