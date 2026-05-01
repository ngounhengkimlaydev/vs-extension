import * as vscode from "vscode";
import { createModuleScaffold } from "./generator/admin";
import { generateCoreModule, syncPrismaFields } from "./generator/core";
import { generateMobileApi } from "./generator/mobile-api";
import { createHumanApiDocumentation, createPostmanCollectionFiles } from "./generator/api-doc";

class LayScaffoldViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "layScaffold.sidebarView";

  constructor(private readonly context: vscode.ExtensionContext) {}

  resolveWebviewView(webviewView: vscode.WebviewView) {
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri],
    };

    webviewView.webview.html = getRedirectHtml();

    const openPanel = () => {
      openLayScaffoldPanel(this.context);
      vscode.commands.executeCommand("workbench.action.closeSidebar");
    };

    webviewView.webview.onDidReceiveMessage((message) => {
      if (message.command === "openLayScaffold") {
        openPanel();
      }
    });

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        openPanel();
      }
    });

    openPanel();
  }
}

export function activate(context: vscode.ExtensionContext) {
  const provider = new LayScaffoldViewProvider(context);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      LayScaffoldViewProvider.viewType,
      provider,
      { webviewOptions: { retainContextWhenHidden: true } },
    ),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("lay.createModule", () => {
      openLayScaffoldPanel(context);
    }),
  );
}

let layScaffoldPanel: vscode.WebviewPanel | undefined;

function openLayScaffoldPanel(context: vscode.ExtensionContext) {
  if (layScaffoldPanel) {
    layScaffoldPanel.reveal(vscode.ViewColumn.One);
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    "layScaffold",
    "Lay Scaffold",
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [context.extensionUri],
    },
  );

  layScaffoldPanel = panel;

  panel.webview.html = getHtml(false);
  panel.webview.onDidReceiveMessage((message) =>
    handleWebviewMessage(panel.webview, message),
  );

  panel.onDidDispose(() => {
    layScaffoldPanel = undefined;
  });
}

async function handleWebviewMessage(webview: vscode.Webview, message: any) {
  if (message.command === "selectRoot") {
    const result = await vscode.window.showOpenDialog({
      canSelectFolders: true,
      canSelectFiles: false,
      canSelectMany: false,
      openLabel: "Select Project Root",
    });

    if (result?.[0]) {
      webview.postMessage({ command: "rootSelected", rootDir: result[0].fsPath });
    }
    return;
  }

  if (message.command === "selectSourceRoot") {
    const result = await vscode.window.showOpenDialog({
      canSelectFolders: true,
      canSelectFiles: false,
      canSelectMany: false,
      openLabel: "Select Core Source Root",
    });

    if (result?.[0]) {
      webview.postMessage({ command: "sourceRootSelected", rootDir: result[0].fsPath });
    }
    return;
  }

  if (message.command === "selectDestinationRoot") {
    const result = await vscode.window.showOpenDialog({
      canSelectFolders: true,
      canSelectFiles: false,
      canSelectMany: false,
      openLabel: "Select Admin Destination Root",
    });

    if (result?.[0]) {
      webview.postMessage({ command: "destinationRootSelected", rootDir: result[0].fsPath });
    }
    return;
  }

  if (message.command === "syncAutoFields") {
    const data = message.data;
    if (!data.sourceRoot) return vscode.window.showErrorMessage("Please select Core source root.");
    if (!data.tableName) return vscode.window.showErrorMessage("Please enter Prisma model/table name.");

    try {
      const fields = syncPrismaFields(data.sourceRoot, data.tableName);
      webview.postMessage({ command: "autoFieldsSynced", fields });
      vscode.window.showInformationMessage(`Synced ${fields.length} fields.`);
    } catch (error: any) {
      vscode.window.showErrorMessage(error.message);
    }
    return;
  }

  if (message.command !== "generate") return;
  const data = message.data;

  if (data.scriptType === "admin") {
    const rootDir = data.rootDir || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!rootDir) return vscode.window.showErrorMessage("Please select Admin project root directory.");
    await createModuleScaffold(rootDir, data);
    vscode.window.showInformationMessage(`Admin module created: ${data.moduleName}`);
    return;
  }

  if (data.scriptType === "core") {
    const rootDir = data.rootDir || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!rootDir) return vscode.window.showErrorMessage("Please select Core project root directory.");
    const result = await generateCoreModule(rootDir, { moduleName: data.moduleName, tableName: data.tableName });

    if (data.generatePostmanDoc || data.generateHumanDoc) {
      const outputDir = `${rootDir}/src/modules/${data.moduleName}`;

      if (data.generatePostmanDoc) {
        createPostmanCollectionFiles(rootDir, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: ["GET", "POST", "PUT", "DELETE"],
          routePrefix: data.moduleName,
        });
      }

      if (data.generateHumanDoc) {
        createHumanApiDocumentation(rootDir, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: ["GET", "POST", "PUT", "DELETE"],
          routePrefix: data.moduleName,
        });
      }
    }

    vscode.window.showInformationMessage(`Core module created: ${result.moduleName} from ${result.table}`);
    return;
  }

  if (data.scriptType === "mobile_api") {
    const rootDir = data.rootDir || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!rootDir) return vscode.window.showErrorMessage("Please select Core project root directory.");
    const result = await generateMobileApi(rootDir, { moduleName: data.moduleName, tableName: data.tableName, methods: data.methods });

    if (data.generatePostmanDoc || data.generateHumanDoc) {
      const outputDir = `${rootDir}/src/api/mobile/${data.moduleName}`;

      if (data.generatePostmanDoc) {
        createPostmanCollectionFiles(rootDir, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: data.methods,
          routePrefix: `api/mobile/${data.moduleName}`,
        });
      }

      if (data.generateHumanDoc) {
        createHumanApiDocumentation(rootDir, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: data.methods,
          routePrefix: `api/mobile/${data.moduleName}`,
        });
      }
    }

    vscode.window.showInformationMessage(`Mobile API created: ${result.moduleName} [${result.methods.join(", ")}] from ${result.table}`);
    return;
  }

  if (data.scriptType === "auto") {
    if (!data.sourceRoot) return vscode.window.showErrorMessage("Please select Core source root.");
    if (!data.destinationRoot) return vscode.window.showErrorMessage("Please select Admin destination root.");
    if (!data.moduleName) return vscode.window.showErrorMessage("Please enter Admin module name.");
    if (!data.fields?.length) return vscode.window.showErrorMessage("Please sync fields first.");
    await generateCoreModule(data.sourceRoot, { moduleName: data.moduleName, tableName: data.tableName });
    await createModuleScaffold(data.destinationRoot, { ...data, scriptType: "admin" });

    if (data.generatePostmanDoc || data.generateHumanDoc) {
      const outputDir = `${data.sourceRoot}/src/modules/${data.moduleName}`;

      if (data.generatePostmanDoc) {
        createPostmanCollectionFiles(data.sourceRoot, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: ["GET", "POST", "PUT", "DELETE"],
          routePrefix: data.moduleName,
        });
      }

      if (data.generateHumanDoc) {
        createHumanApiDocumentation(data.sourceRoot, {
          moduleName: data.moduleName,
          tableName: data.tableName,
          outputDir,
          methods: ["GET", "POST", "PUT", "DELETE"],
          routePrefix: data.moduleName,
        });
      }
    }

    vscode.window.showInformationMessage(`Auto admin module created: ${data.moduleName}`);
  }
}

function getHtml(isSidebar = false) {
  return `
<!DOCTYPE html>
<html>
<head>
<style>
  * { box-sizing: border-box; }

  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: #111113;
    color: #f5f5f5;
    padding: 32px;
  }

  body.sidebar { padding: 14px; }
  body.sidebar .container { max-width: 100%; }
  body.sidebar .panel { border-radius: 14px; padding: 16px; }
  body.sidebar h2 { font-size: 20px; }
  body.sidebar .grid,
  body.sidebar .path-row,
  body.sidebar .method-grid { grid-template-columns: 1fr; }

  .container { max-width: 1100px; margin: 0 auto; }

  .panel {
    background: #1b1b1f;
    border: 1px solid #2b2b31;
    border-radius: 18px;
    padding: 24px;
  }

  h2 { margin: 0 0 22px; font-size: 26px; }
  h3 { margin: 0; font-size: 16px; }

  .form-group { margin-bottom: 18px; }

  label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: #a1a1aa;
    margin-bottom: 8px;
  }

  input, select {
    width: 100%;
    height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid #34343b;
    background-color: #24242a;
    color: #fff;
    outline: none;
  }

  input:focus, select:focus {
    border-color: #818cf8;
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.22);
  }

  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
  }

  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 28px 0 14px;
  }

  .field-card {
    background: #24242a;
    border: 1px solid #34343b;
    border-radius: 16px;
    padding: 18px;
    margin-bottom: 14px;
  }

  .checkbox {
    display: flex;
    align-items: center;
    gap: 10px;
    color: #d4d4d8;
    margin-top: 8px;
  }

  .checkbox input {
    width: 16px;
    height: 16px;
  }

  button {
    border: none;
    border-radius: 10px;
    padding: 11px 16px;
    color: white;
    cursor: pointer;
    font-weight: 700;
    white-space: nowrap;
  }

  .secondary { background: #303038; }

  .danger {
    background: #7f1d1d;
  }

  .primary {
    width: 100%;
    margin-top: 16px;
    background: linear-gradient(135deg, #6366f1, #8b5cf6);
  }

  .path-row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 10px;
  }

  .hidden { display: none; }

  .hint {
    margin-top: -8px;
    margin-bottom: 18px;
    color: #71717a;
    font-size: 12px;
    line-height: 1.5;
  }

  .field-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
  }

  .field-head strong {
    font-size: 13px;
    color: #e4e4e7;
  }

  .method-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  .method-card {
    position: relative;
    display: block;
    min-height: 96px;
    padding: 16px;
    border-radius: 18px;
    border: 1px solid #34343b;
    background: linear-gradient(180deg, #25252c, #1d1d22);
    cursor: pointer;
    transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease, background .18s ease;
    overflow: hidden;
  }

  .method-card:hover {
    transform: translateY(-2px);
    border-color: #6366f1;
    box-shadow: 0 16px 40px rgba(0, 0, 0, .22);
  }

  .method-card input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .method-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 54px;
    height: 28px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .04em;
    background: #303038;
    color: #d4d4d8;
  }

  .method-title {
    display: block;
    margin-top: 12px;
    font-weight: 800;
    color: #f4f4f5;
  }

  .method-desc {
    display: block;
    margin-top: 5px;
    font-size: 12px;
    color: #8b8b96;
    line-height: 1.35;
  }

  .method-card:has(input:checked) {
    border-color: #8b5cf6;
    background: linear-gradient(135deg, rgba(99, 102, 241, .28), rgba(139, 92, 246, .18)), #202027;
    box-shadow: 0 0 0 3px rgba(139, 92, 246, .16), 0 20px 50px rgba(99, 102, 241, .16);
  }

  .method-card:has(input:checked) .method-chip {
    background: linear-gradient(135deg, #6366f1, #8b5cf6);
    color: white;
  }


  .doc-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  body.sidebar .doc-options { grid-template-columns: 1fr; }

  .doc-card {
    position: relative;
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 15px;
    border-radius: 16px;
    border: 1px solid #34343b;
    background: linear-gradient(180deg, #25252c, #1d1d22);
    cursor: pointer;
    transition: .18s ease;
  }

  .doc-card:hover {
    border-color: #6366f1;
    transform: translateY(-1px);
  }

  .doc-card input {
    width: 18px;
    height: 18px;
    margin-top: 2px;
    accent-color: #8b5cf6;
  }

  .doc-card strong {
    display: block;
    color: #f4f4f5;
    font-size: 13px;
    margin-bottom: 4px;
  }

  .doc-card span {
    display: block;
    color: #8b8b96;
    font-size: 12px;
    line-height: 1.4;
  }

  .doc-card:has(input:checked) {
    border-color: #8b5cf6;
    background: linear-gradient(135deg, rgba(99, 102, 241, .20), rgba(139, 92, 246, .14)), #202027;
    box-shadow: 0 0 0 3px rgba(139, 92, 246, .12);
  }

  @media (max-width: 720px) {
    body { padding: 18px; }
    .grid, .path-row, .method-grid, .doc-options { grid-template-columns: 1fr; }
  }
</style>
</head>

<body class="${isSidebar ? 'sidebar' : ''}">
  <div class="container">
    <div class="panel">
      <h2>Lay Scaffold</h2>

      <div class="form-group">
        <label>Script Type</label>
        <select id="scriptType" onchange="toggleScriptType()">
          <option value="admin">Admin Script</option>
          <option value="core">Core Script</option>
          <option value="mobile_api">Mobile API Script</option>
          <option value="auto">Auto Script</option>
        </select>
      </div>

      <div id="normalRootSection" class="form-group">
        <label>Project Root Directory</label>
        <div class="path-row">
          <input id="rootDir" placeholder="Select project root..." readonly />
          <button class="secondary" onclick="selectRoot()">Browse</button>
        </div>
      </div>

      <div id="adminSection">
        <div class="form-group">
          <label>Admin Module Name</label>
          <input id="adminModuleName" placeholder="property-type" />
        </div>

        <div class="form-group">
          <label>Mode</label>
          <select id="mode">
            <option value="both">Form + Modal</option>
            <option value="form">Form Only</option>
            <option value="modal">Modal Only</option>
          </select>
        </div>

        <div class="toolbar">
          <h3>Fields</h3>
          <button class="secondary" onclick="addField()">+ Add</button>
        </div>

        <div id="fields"></div>
      </div>

      <div id="coreSection" class="hidden">
        <div class="form-group">
          <label>Core Module Name</label>
          <input id="coreModuleName" placeholder="evaluation" />
        </div>

        <div class="form-group">
          <label>Database Table / Prisma Model Name</label>
          <input id="coreTableName" placeholder="Evaluation or evaluations" />
        </div>

        <div class="form-group">
          <label>API Documentation</label>
          <div class="doc-options">
            <label class="doc-card">
              <input id="corePostmanDoc" type="checkbox" checked />
              <div><strong>Postman JSON</strong><span>Importable collection + environment for testing.</span></div>
            </label>
            <label class="doc-card">
              <input id="coreHumanDoc" type="checkbox" checked />
              <div><strong>Human API Doc</strong><span>Markdown guide with required fields, params, examples.</span></div>
            </label>
          </div>
        </div>
      </div>

      <div id="mobileApiSection" class="hidden">
        <p class="hint">
          Mobile API Script generates NestJS files under src/api/mobile/module-name.
          Select the HTTP methods you want to generate for your mobile app.
        </p>

        <div class="form-group">
          <label>Mobile API Module Name</label>
          <input id="mobileApiModuleName" placeholder="evaluation" />
        </div>

        <div class="form-group">
          <label>Database Table / Prisma Model Name</label>
          <input id="mobileApiTableName" placeholder="Evaluation or evaluations" />
        </div>

        <div class="form-group">
          <label>API Documentation</label>
          <div class="doc-options">
            <label class="doc-card">
              <input id="mobilePostmanDoc" type="checkbox" checked />
              <div><strong>Postman JSON</strong><span>Importable collection + environment for testing.</span></div>
            </label>
            <label class="doc-card">
              <input id="mobileHumanDoc" type="checkbox" checked />
              <div><strong>Human API Doc</strong><span>Markdown guide with required fields, params, examples.</span></div>
            </label>
          </div>
        </div>

        <div class="form-group">
          <label>Choose Method</label>
          <div class="method-grid">
            <label class="method-card">
              <input type="checkbox" name="mobileMethod" value="GET" checked />
              <span class="method-chip">GET</span>
              <span class="method-title">Read API</span>
              <span class="method-desc">List and detail endpoint</span>
            </label>

            <label class="method-card">
              <input type="checkbox" name="mobileMethod" value="POST" />
              <span class="method-chip">POST</span>
              <span class="method-title">Create API</span>
              <span class="method-desc">Create DTO and endpoint</span>
            </label>

            <label class="method-card">
              <input type="checkbox" name="mobileMethod" value="PUT" />
              <span class="method-chip">PUT</span>
              <span class="method-title">Update API</span>
              <span class="method-desc">Update DTO and endpoint</span>
            </label>

            <label class="method-card">
              <input type="checkbox" name="mobileMethod" value="DELETE" />
              <span class="method-chip">DELETE</span>
              <span class="method-title">Delete API</span>
              <span class="method-desc">Remove endpoint</span>
            </label>
          </div>
        </div>
      </div>

      <div id="autoSection" class="hidden">
        <p class="hint">
          Auto Script syncs fields from Core Prisma schema and generates Admin files into the destination project.
          Choose source and destination carefully.
        </p>

        <div class="form-group">
          <label>Source Root Directory (Core Project)</label>
          <div class="path-row">
            <input id="sourceRoot" placeholder="Select core project..." readonly />
            <button class="secondary" onclick="selectSourceRoot()">Browse</button>
          </div>
        </div>

        <div class="form-group">
          <label>Destination Root Directory (Admin Project)</label>
          <div class="path-row">
            <input id="destinationRoot" placeholder="Select admin project..." readonly />
            <button class="secondary" onclick="selectDestinationRoot()">Browse</button>
          </div>
        </div>

        <div class="form-group">
          <label>Prisma Model / Table Name</label>
          <div class="path-row">
            <input id="autoTableName" placeholder="Evaluation or evaluations" />
            <button class="secondary" onclick="syncAutoFields()">Sync Fields</button>
          </div>
        </div>

        <div class="form-group">
          <label>Admin Module Name</label>
          <input id="autoModuleName" placeholder="evaluation" />
        </div>

        <div class="form-group">
          <label>Admin Mode</label>
          <select id="autoMode">
            <option value="both">Form + Modal</option>
            <option value="form">Form Only</option>
            <option value="modal">Modal Only</option>
          </select>
        </div>

        <div class="form-group">
          <label>API Documentation</label>
          <div class="doc-options">
            <label class="doc-card">
              <input id="autoPostmanDoc" type="checkbox" checked />
              <div><strong>Postman JSON</strong><span>Importable collection + environment for testing.</span></div>
            </label>
            <label class="doc-card">
              <input id="autoHumanDoc" type="checkbox" checked />
              <div><strong>Human API Doc</strong><span>Markdown guide with required fields, params, examples.</span></div>
            </label>
          </div>
        </div>

        <div class="toolbar">
          <h3>Synced Fields</h3>
          <button class="secondary" onclick="clearAutoFields()">Clear</button>
        </div>

        <div id="autoFields"></div>
      </div>

      <button class="primary" onclick="generate()">Generate</button>
    </div>
  </div>

<script>
  const vscode = acquireVsCodeApi();

  function selectRoot() {
    vscode.postMessage({ command: "selectRoot" });
  }

  function selectSourceRoot() {
    vscode.postMessage({ command: "selectSourceRoot" });
  }

  function selectDestinationRoot() {
    vscode.postMessage({ command: "selectDestinationRoot" });
  }

  window.addEventListener("message", event => {
    const message = event.data;

    if (message.command === "rootSelected") {
      document.getElementById("rootDir").value = message.rootDir;
    }

    if (message.command === "sourceRootSelected") {
      document.getElementById("sourceRoot").value = message.rootDir;
    }

    if (message.command === "destinationRootSelected") {
      document.getElementById("destinationRoot").value = message.rootDir;
    }

    if (message.command === "autoFieldsSynced") {
      renderAutoFields(message.fields);
    }
  });

  function toggleScriptType() {
    const type = document.getElementById("scriptType").value;

    document.getElementById("normalRootSection").classList.toggle("hidden", type === "auto");
    document.getElementById("adminSection").classList.toggle("hidden", type !== "admin");
    document.getElementById("coreSection").classList.toggle("hidden", type !== "core");
    document.getElementById("mobileApiSection").classList.toggle("hidden", type !== "mobile_api");
    document.getElementById("autoSection").classList.toggle("hidden", type !== "auto");
  }

  function componentOptions(selected) {
    const items = [
      ["text_input", "TextInput"],
      ["textarea_input", "Textarea"],
      ["custom_select", "Select"],
      ["custom_search_select", "Search Select"],
      ["date_picker", "Date Picker"],
      ["image_uploader", "Image"],
      ["gallery_uploader", "Gallery"],
      ["file_uploader", "File"],
      ["checkbox", "Checkbox"],
      ["html_input", "HTML Input"],
      ["html_textarea", "HTML Textarea"]
    ];

    return items.map(([value, label]) =>
      \`<option value="\${value}" \${selected === value ? "selected" : ""}>\${label}</option>\`
    ).join("");
  }

  function typeOptions(selected) {
    const items = [
      ["string", "string"],
      ["number", "number"],
      ["boolean", "boolean"],
      ["stringArray", "string[]"],
      ["numberArray", "number[]"],
      ["anyArray", "any[]"],
      ["any", "any"]
    ];

    return items.map(([value, label]) =>
      \`<option value="\${value}" \${selected === value ? "selected" : ""}>\${label}</option>\`
    ).join("");
  }

  function createFieldCard(className, field = {}) {
    const fieldName = field.name || "";
    const type = field.type || "string";
    const component = field.component || "text_input";
    const validators = field.validators || "";
    const table = field.table !== false;

    return \`
      <div class="field-card \${className}">
        <div class="field-head">
          <strong>Field</strong>
          <button class="danger" onclick="this.closest('.field-card').remove()">Remove</button>
        </div>

        <div class="form-group">
          <label>Field Name</label>
          <input class="fieldName" placeholder="title" value="\${fieldName}" />
        </div>

        <div class="grid">
          <div class="form-group">
            <label>Type</label>
            <select class="fieldType">
              \${typeOptions(type)}
            </select>
          </div>

          <div class="form-group">
            <label>Component</label>
            <select class="component">
              \${componentOptions(component)}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label>Validators</label>
          <input class="validators" placeholder="required,email,maxLength:100" value="\${validators}" />
        </div>

        <label class="checkbox">
          <input type="checkbox" class="table" \${table ? "checked" : ""} />
          <span>Show in table</span>
        </label>
      </div>
    \`;
  }

  function addField() {
    const wrap = document.createElement("div");
    wrap.innerHTML = createFieldCard("admin-field-card");
    document.getElementById("fields").appendChild(wrap.firstElementChild);
  }

  function getFields() {
    return [...document.querySelectorAll(".admin-field-card")].map(el => ({
      name: el.querySelector(".fieldName").value,
      type: el.querySelector(".fieldType").value,
      component: el.querySelector(".component").value,
      validators: el.querySelector(".validators").value,
      table: el.querySelector(".table").checked
    }));
  }

  function getAutoFields() {
    return [...document.querySelectorAll(".auto-field-card")].map(el => ({
      name: el.querySelector(".fieldName").value,
      type: el.querySelector(".fieldType").value,
      component: el.querySelector(".component").value,
      validators: el.querySelector(".validators").value,
      table: el.querySelector(".table").checked
    }));
  }

  function mapPrismaTypeToAdminType(field) {
    if (field.list) {
      if (["Int", "BigInt", "Float", "Decimal"].includes(field.type)) return "numberArray";
      if (field.type === "String") return "stringArray";
      return "anyArray";
    }

    if (["Int", "BigInt", "Float", "Decimal"].includes(field.type)) return "number";
    if (field.type === "Boolean") return "boolean";
    if (field.type === "Json") return "any";
    return "string";
  }

  function guessAdminComponent(field) {
    const name = String(field.name || "").toLowerCase();

    if (name.includes("image") || name.includes("logo") || name.includes("avatar") || name.includes("thumbnail")) {
      return "image_uploader";
    }

    if (name.includes("gallery") || name.includes("photos") || name.includes("images")) {
      return "gallery_uploader";
    }

    if (name.includes("file") || name.includes("document") || name.includes("attachment")) {
      return "file_uploader";
    }

    if (name.includes("description") || name.includes("content") || name.includes("note") || name.includes("address")) {
      return "textarea_input";
    }

    if (name.includes("date") || name.includes("time")) {
      return "date_picker";
    }

    if (field.type === "Boolean") {
      return "checkbox";
    }

    if (name === "status" || name.endsWith("_id")) {
      return "custom_select";
    }

    return "text_input";
  }

  function renderAutoFields(fields) {
    const container = document.getElementById("autoFields");

    container.innerHTML = fields.map(field => {
      const adminType = mapPrismaTypeToAdminType(field);
      const component = guessAdminComponent(field);
      const validators = field.optional || field.default || field.id ? "" : "required";

      return createFieldCard("auto-field-card", {
        name: field.name,
        type: adminType,
        component,
        validators,
        table: !field.list && field.name !== "id"
      });
    }).join("");
  }

  function clearAutoFields() {
    document.getElementById("autoFields").innerHTML = "";
  }

  function syncAutoFields() {
    vscode.postMessage({
      command: "syncAutoFields",
      data: {
        sourceRoot: document.getElementById("sourceRoot").value,
        tableName: document.getElementById("autoTableName").value
      }
    });
  }

  function getMobileMethods() {
    const selected = [...document.querySelectorAll('input[name="mobileMethod"]:checked')].map(input => input.value);
    return selected.length ? selected : ["GET"];
  }

  function generate() {
    const scriptType = document.getElementById("scriptType").value;

    if (scriptType === "admin") {
      vscode.postMessage({
        command: "generate",
        data: {
          scriptType: "admin",
          rootDir: document.getElementById("rootDir").value,
          moduleName: document.getElementById("adminModuleName").value,
          tableName: "",
          mode: document.getElementById("mode").value,
          fields: getFields()
        }
      });

      return;
    }

    if (scriptType === "core") {
      vscode.postMessage({
        command: "generate",
        data: {
          scriptType: "core",
          rootDir: document.getElementById("rootDir").value,
          moduleName: document.getElementById("coreModuleName").value,
          tableName: document.getElementById("coreTableName").value,
          generatePostmanDoc: document.getElementById("corePostmanDoc").checked,
          generateHumanDoc: document.getElementById("coreHumanDoc").checked,
          mode: "",
          fields: []
        }
      });

      return;
    }

    if (scriptType === "mobile_api") {
      vscode.postMessage({
        command: "generate",
        data: {
          scriptType: "mobile_api",
          rootDir: document.getElementById("rootDir").value,
          moduleName: document.getElementById("mobileApiModuleName").value,
          tableName: document.getElementById("mobileApiTableName").value,
          methods: getMobileMethods(),
          generatePostmanDoc: document.getElementById("mobilePostmanDoc").checked,
          generateHumanDoc: document.getElementById("mobileHumanDoc").checked,
          mode: "",
          fields: []
        }
      });

      return;
    }

    if (scriptType === "auto") {
      vscode.postMessage({
        command: "generate",
        data: {
          scriptType: "auto",
          sourceRoot: document.getElementById("sourceRoot").value,
          destinationRoot: document.getElementById("destinationRoot").value,
          moduleName: document.getElementById("autoModuleName").value,
          tableName: document.getElementById("autoTableName").value,
          mode: document.getElementById("autoMode").value,
          generatePostmanDoc: document.getElementById("autoPostmanDoc").checked,
          generateHumanDoc: document.getElementById("autoHumanDoc").checked,
          fields: getAutoFields()
        }
      });
    }
  }

  addField();
  toggleScriptType();
</script>
</body>
</html>
`;
}

function getRedirectHtml() {
  return `
<!DOCTYPE html>
<html>
<body>
<script>
  const vscode = acquireVsCodeApi();
  vscode.postMessage({ command: "openLayScaffold" });
</script>
</body>
</html>
`;
}

export function deactivate() {}
