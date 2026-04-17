var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ObsidianBlogPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  serverUrl: "http://127.0.0.1:3001",
  accessToken: "dev-token",
  siteId: "default-site",
  localRootPath: "content/blog"
};
var DEFAULT_DATA = {
  posts: {}
};
function escapeYaml(input) {
  return input.replace(/"/g, '\\"');
}
function parseFrontmatter(content) {
  if (!content.startsWith("---\n")) {
    return { data: {}, body: content };
  }
  const end = content.indexOf("\n---\n", 4);
  if (end === -1) {
    return { data: {}, body: content };
  }
  const raw = content.slice(4, end).split("\n");
  const data = {};
  for (const line of raw) {
    const separator = line.indexOf(":");
    if (separator === -1) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^"|"$/g, "");
    if (key) {
      data[key] = value;
    }
  }
  return { data, body: content.slice(end + 5) };
}
function buildFrontmatter(file, title) {
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const resolvedTitle = title?.trim() || file.basename;
  return [
    "---",
    `title: "${escapeYaml(resolvedTitle)}"`,
    'summary: ""',
    `date: "${today}"`,
    `updated: "${today}"`,
    "comment: true",
    'visibility: "public"',
    "---",
    ""
  ].join("\n");
}
function padDateNumber(value) {
  return String(value).padStart(2, "0");
}
function formatDateTime(input) {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return typeof input === "string" ? input : "";
  }
  return [
    `${date.getFullYear()}-${padDateNumber(date.getMonth() + 1)}-${padDateNumber(date.getDate())}`,
    `${padDateNumber(date.getHours())}:${padDateNumber(date.getMinutes())}:${padDateNumber(date.getSeconds())}`
  ].join(" ");
}
function hashContent(input) {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = hash * 31 + input.charCodeAt(index) | 0;
  }
  return `h${Math.abs(hash)}`;
}
function toStatusLabel(status) {
  switch (status) {
    case "published":
      return "\u5DF2\u53D1\u5E03";
    case "modified":
      return "\u5DF2\u4FEE\u6539";
    case "unpublished":
      return "\u5DF2\u4E0B\u7EBF";
    case "failed":
      return "\u53D1\u5E03\u5931\u8D25";
    case "draft":
    default:
      return "\u672A\u53D1\u5E03";
  }
}
function toStatusClass(status) {
  switch (status) {
    case "published":
      return "is-published";
    case "modified":
      return "is-modified";
    case "unpublished":
      return "is-unpublished";
    case "failed":
      return "is-failed";
    case "draft":
    default:
      return "is-draft";
  }
}
function toStatusIcon(status) {
  switch (status) {
    case "published":
      return "cloud-check";
    case "modified":
      return "pencil";
    case "unpublished":
      return "cloud-off";
    case "failed":
      return "alert-triangle";
    case "draft":
    default:
      return "file-pen";
  }
}
var ObsidianBlogPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.settings = DEFAULT_SETTINGS;
    this.data = DEFAULT_DATA;
  }
  async onload() {
    await this.loadSettings();
    this.addRibbonIcon("send", "Obsidian Blog Actions", (evt) => {
      this.showRibbonMenu(evt);
    });
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("obsidian-blog-status");
    this.statusBarIconEl = this.statusBarEl.createSpan({ cls: "obsidian-blog-status-icon" });
    this.statusBarTextEl = this.statusBarEl.createSpan({ cls: "obsidian-blog-status-text" });
    this.addSettingTab(new BlogSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("file-open", () => void this.refreshStatusBar()));
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file instanceof import_obsidian.TFile && file === this.getCurrentFile()) {
          void this.refreshStatusBar();
        }
      })
    );
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu) => {
        const file = this.getCurrentFile();
        if (!file) {
          return;
        }
        this.addArticleContextMenuItems(menu, file);
      })
    );
    await this.refreshStatusBar();
  }
  async loadSettings() {
    const saved = await this.loadData();
    this.settings = { ...DEFAULT_SETTINGS, ...saved?.settings ?? {} };
    this.data = { ...DEFAULT_DATA, ...saved?.data ?? {} };
  }
  async saveAllData() {
    await this.saveData({
      settings: this.settings,
      data: this.data
    });
  }
  async saveSettings() {
    await this.saveAllData();
  }
  getExistingFolder(path) {
    const normalized = (0, import_obsidian.normalizePath)(path).replace(/\/$/, "");
    const target = this.app.vault.getAbstractFileByPath(normalized);
    return target instanceof import_obsidian.TFolder ? target : null;
  }
  getAllVaultFolders() {
    const folders = [];
    this.app.vault.getAllLoadedFiles().forEach((entry) => {
      if (entry instanceof import_obsidian.TFolder && entry.path) {
        folders.push(entry);
      }
    });
    return folders.sort((a, b) => a.path.localeCompare(b.path, "zh-CN"));
  }
  getCurrentFileFolder() {
    const file = this.getCurrentFile();
    if (!file || !(file.parent instanceof import_obsidian.TFolder)) {
      return null;
    }
    return file.parent;
  }
  async setLocalRootPath(path) {
    const normalized = (0, import_obsidian.normalizePath)(path.trim()).replace(/\/$/, "");
    if (!normalized) {
      throw new Error("Local Root Path \u4E0D\u80FD\u4E3A\u7A7A\u3002");
    }
    const folder = this.getExistingFolder(normalized);
    if (!folder) {
      throw new Error("\u8BE5\u76EE\u5F55\u4E0D\u5B58\u5728\uFF0C\u8BF7\u4ECE Vault \u4E2D\u9009\u62E9\u5DF2\u6709\u76EE\u5F55\u3002");
    }
    this.settings.localRootPath = folder.path;
    await this.saveSettings();
  }
  getCurrentFile() {
    const file = this.app.workspace.getActiveFile();
    return file instanceof import_obsidian.TFile && file.extension === "md" ? file : null;
  }
  isInsideRoot(file) {
    const root = (0, import_obsidian.normalizePath)(this.settings.localRootPath).replace(/\/$/, "");
    return file.path === root || file.path.startsWith(`${root}/`);
  }
  relativePath(file) {
    const root = (0, import_obsidian.normalizePath)(this.settings.localRootPath).replace(/\/$/, "");
    const fullPath = (0, import_obsidian.normalizePath)(file.path);
    if (fullPath === root) {
      return "";
    }
    if (fullPath.startsWith(`${root}/`)) {
      return fullPath.slice(root.length + 1);
    }
    return fullPath;
  }
  getState(file) {
    return this.data.posts[file.path] ?? { status: "draft" };
  }
  async cacheEffectiveState(file, state) {
    const current = this.data.posts[file.path];
    if (current?.postId === state.postId && current?.status === state.status && current?.lastPublishedAt === state.lastPublishedAt && current?.lastPublishedHash === state.lastPublishedHash) {
      return;
    }
    this.data.posts[file.path] = state;
    await this.saveAllData();
  }
  async getEffectiveState(file) {
    let state = this.getState(file);
    try {
      state = await this.syncFileState(file);
    } catch {
    }
    if (state.status !== "published" || !state.lastPublishedHash) {
      return state;
    }
    const content = await this.app.vault.read(file);
    const currentHash = hashContent(content);
    if (currentHash !== state.lastPublishedHash) {
      const nextState = { ...state, status: "modified" };
      await this.cacheEffectiveState(file, nextState);
      return nextState;
    }
    await this.cacheEffectiveState(file, state);
    return state;
  }
  async setState(file, patch) {
    this.data.posts[file.path] = { ...this.getState(file), ...patch };
    await this.saveAllData();
    await this.refreshStatusBar();
  }
  setStatusBarState(statusClass) {
    this.statusBarEl.removeClass("is-draft", "is-published", "is-modified", "is-unpublished", "is-failed", "is-inactive");
    if (statusClass) {
      this.statusBarEl.addClass(statusClass);
    }
  }
  async refreshStatusBar() {
    const file = this.getCurrentFile();
    if (!file) {
      this.setStatusBarState("is-inactive");
      (0, import_obsidian.setIcon)(this.statusBarIconEl, "send");
      this.statusBarTextEl.setText("\u65E0\u6D3B\u52A8\u6587\u7AE0");
      return;
    }
    if (!this.isInsideRoot(file)) {
      this.setStatusBarState("is-inactive");
      (0, import_obsidian.setIcon)(this.statusBarIconEl, "send");
      this.statusBarTextEl.setText("\u4E0D\u5728\u535A\u5BA2\u76EE\u5F55");
      return;
    }
    const state = await this.getEffectiveState(file);
    const label = toStatusLabel(state.status);
    this.setStatusBarState(toStatusClass(state.status));
    (0, import_obsidian.setIcon)(this.statusBarIconEl, toStatusIcon(state.status));
    this.statusBarTextEl.setText(label);
  }
  async ensureTemplateFrontmatter(file) {
    if (!this.isInsideRoot(file)) {
      throw new Error("\u5F53\u524D\u6587\u7AE0\u4E0D\u5728 Local Root Path \u5185\u3002");
    }
    const content = await this.app.vault.read(file);
    const parsed = parseFrontmatter(content);
    if (Object.keys(parsed.data).length > 0) {
      new import_obsidian.Notice("\u5F53\u524D\u6587\u7AE0\u5DF2\u7ECF\u5B58\u5728\u6587\u7AE0\u5C5E\u6027\u3002");
      return;
    }
    const nextContent = `${buildFrontmatter(file)}${content}`;
    await this.app.vault.modify(file, nextContent);
    new import_obsidian.Notice("\u6587\u7AE0\u5C5E\u6027\u5DF2\u63D2\u5165\u3002");
  }
  getPublishMenuTitle(state) {
    switch (state.status) {
      case "modified":
      case "unpublished":
        return "\u91CD\u65B0\u53D1\u5E03";
      case "failed":
        return "\u518D\u6B21\u53D1\u5E03";
      case "published":
        return "\u5DF2\u53D1\u5E03";
      case "draft":
      default:
        return "\u53D1\u5E03";
    }
  }
  buildActionContext(file, state, hasProperties, hasTitle) {
    const inRoot = this.isInsideRoot(file);
    const publishTitle = this.getPublishMenuTitle(state);
    return {
      file,
      inRoot,
      hasTitle,
      hasProperties,
      state,
      publishTitle,
      canPublish: inRoot && hasTitle && state.status !== "published",
      canUnpublish: Boolean(state.postId) && state.status !== "unpublished",
      canOpenOnline: Boolean(state.postId) && state.status !== "unpublished",
      canInsertProperties: inRoot && !hasProperties
    };
  }
  async getActionContext(file) {
    const [state, content] = await Promise.all([this.getEffectiveState(file), this.app.vault.read(file)]);
    const properties = parseFrontmatter(content).data;
    return this.buildActionContext(file, state, Object.keys(properties).length > 0, Boolean(properties.title));
  }
  getCachedActionContext(file) {
    const properties = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
    const state = this.getState(file);
    return this.buildActionContext(file, state, Object.keys(properties).length > 0, Boolean(properties.title));
  }
  async showRibbonMenu(evt) {
    const menu = new import_obsidian.Menu();
    const currentFile = this.getCurrentFile();
    const context = currentFile ? await this.getActionContext(currentFile) : null;
    menu.setUseNativeMenu(true);
    menu.addItem(
      (item) => item.setTitle(context?.publishTitle ?? "\u53D1\u5E03").setIcon("cloud-upload").setDisabled(!context?.canPublish).onClick(() => {
        if (context) {
          void this.runWithNotice(() => this.publishFile(context.file));
        }
      })
    );
    menu.addItem(
      (item) => item.setTitle("\u6253\u5F00\u7EBF\u4E0A").setIcon("external-link").setDisabled(!context?.canOpenOnline).onClick(() => {
        if (context) {
          void this.runWithNotice(() => this.openPublishedUrlForFile(context.file));
        }
      })
    );
    menu.addItem(
      (item) => item.setTitle("\u8BE6\u60C5").setIcon("send").setDisabled(!context).onClick(() => this.openActionModal(context?.file))
    );
    menu.addItem(
      (item) => item.setTitle("\u63D2\u5165\u6587\u7AE0\u5C5E\u6027").setIcon("file-plus-2").setDisabled(!context?.canInsertProperties).onClick(() => {
        if (context) {
          void this.runWithNotice(() => this.ensureTemplateFrontmatter(context.file));
        }
      })
    );
    menu.addSeparator();
    menu.addItem(
      (item) => item.setTitle(context?.state.status === "unpublished" ? "\u5DF2\u4E0B\u7EBF" : "\u4E0B\u7EBF").setIcon("cloud-off").setWarning(true).setDisabled(!context?.canUnpublish).onClick(() => {
        if (context) {
          void this.runWithNotice(() => this.unpublishFile(context.file));
        }
      })
    );
    menu.addSeparator();
    menu.addItem(
      (item) => item.setTitle("\u8BBE\u7F6E").setIcon("settings").onClick(() => this.openPluginSettings())
    );
    menu.addItem(
      (item) => item.setTitle(`\u7248\u672C v${this.manifest.version}`).setIcon("info").onClick(() => this.openVersionInfo())
    );
    menu.showAtMouseEvent(evt);
  }
  addArticleContextMenuItems(menu, file) {
    const context = this.getCachedActionContext(file);
    menu.addSeparator();
    menu.addItem(
      (item) => item.setTitle(context.publishTitle).setIcon("cloud-upload").setDisabled(!context.canPublish).onClick(() => void this.runWithNotice(() => this.publishFile(context.file)))
    );
    menu.addItem(
      (item) => item.setTitle("\u6253\u5F00\u7EBF\u4E0A").setIcon("external-link").setDisabled(!context.canOpenOnline).onClick(() => void this.runWithNotice(() => this.openPublishedUrlForFile(context.file)))
    );
    menu.addItem(
      (item) => item.setTitle("\u8BE6\u60C5").setIcon("send").onClick(() => this.openActionModal(context.file))
    );
    menu.addItem(
      (item) => item.setTitle("\u63D2\u5165\u6587\u7AE0\u5C5E\u6027").setIcon("file-plus-2").setDisabled(!context.canInsertProperties).onClick(() => void this.runWithNotice(() => this.ensureTemplateFrontmatter(context.file)))
    );
    menu.addSeparator();
    menu.addItem(
      (item) => item.setTitle(context.state.status === "unpublished" ? "\u5DF2\u4E0B\u7EBF" : "\u4E0B\u7EBF").setIcon("cloud-off").setWarning(true).setDisabled(!context.canUnpublish).onClick(() => void this.runWithNotice(() => this.unpublishFile(context.file)))
    );
  }
  openActionModal(file) {
    new BlogActionModal(this.app, this, file ?? this.getCurrentFile()).open();
  }
  openPluginSettings() {
    const internalApp = this.app;
    if (!internalApp.setting) {
      new import_obsidian.Notice("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u76F4\u63A5\u8DF3\u8F6C\u63D2\u4EF6\u8BBE\u7F6E\u3002");
      return;
    }
    internalApp.setting.open();
    internalApp.setting.openTabById?.(this.manifest.id);
  }
  openVersionInfo() {
    new PluginVersionModal(this.app, this).open();
  }
  async runWithNotice(action) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : "\u672A\u77E5\u9519\u8BEF";
      new import_obsidian.Notice(message);
    }
  }
  buildApiUrl(path) {
    return `${this.settings.serverUrl.replace(/\/$/, "")}${path}`;
  }
  buildQueryUrl(path, params) {
    const url = new URL(this.buildApiUrl(path));
    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        url.searchParams.set(key, value);
      }
    });
    return url.toString();
  }
  async postJson(path, payload) {
    const response = await (0, import_obsidian.requestUrl)({
      url: this.buildApiUrl(path),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.settings.accessToken}`
      },
      body: JSON.stringify(payload)
    });
    if (response.status >= 400) {
      let errorMessage = response.text;
      try {
        const parsed = JSON.parse(response.text);
        if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch {
      }
      throw new Error(errorMessage || `HTTP ${response.status}`);
    }
    return response.json;
  }
  async getJsonWithAuth(path, params) {
    const response = await (0, import_obsidian.requestUrl)({
      url: this.buildQueryUrl(path, params),
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.settings.accessToken}`
      }
    });
    if (response.status >= 400) {
      let errorMessage = response.text;
      try {
        const parsed = JSON.parse(response.text);
        if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch {
      }
      throw new Error(errorMessage || `HTTP ${response.status}`);
    }
    return response.json;
  }
  async syncFileState(file) {
    if (!this.isInsideRoot(file)) {
      return { status: "draft" };
    }
    const remote = await this.getJsonWithAuth("/api/posts/status", {
      siteId: this.settings.siteId,
      relativeFilePath: this.relativePath(file),
      localRootPath: (0, import_obsidian.normalizePath)(this.settings.localRootPath)
    });
    const nextState = remote.found ? {
      postId: remote.id,
      status: remote.status === "unpublished" ? "unpublished" : "published",
      lastPublishedAt: remote.lastPublishedAt ? formatDateTime(remote.lastPublishedAt) : void 0,
      lastPublishedHash: remote.contentHash
    } : { status: "draft" };
    this.data.posts[file.path] = nextState;
    await this.saveAllData();
    return nextState;
  }
  async getJson(path) {
    const response = await (0, import_obsidian.requestUrl)({
      url: this.buildApiUrl(path),
      method: "GET"
    });
    if (response.status >= 400) {
      throw new Error(response.text || `HTTP ${response.status}`);
    }
    return response.json;
  }
  async testConnection() {
    const result = await this.getJson("/api/health");
    if (!result.ok) {
      throw new Error("\u670D\u52A1\u7AEF\u5065\u5EB7\u68C0\u67E5\u672A\u901A\u8FC7\u3002");
    }
    new import_obsidian.Notice(`\u8FDE\u63A5\u6210\u529F\uFF1A${result.service}`);
  }
  async publishFile(file) {
    if (!this.isInsideRoot(file)) {
      throw new Error("\u5F53\u524D\u6587\u7AE0\u4E0D\u5728 Local Root Path \u5185\u3002");
    }
    const content = await this.app.vault.read(file);
    const { data } = parseFrontmatter(content);
    if (!data.title) {
      throw new Error("\u8BF7\u5148\u63D2\u5165\u6587\u7AE0\u5C5E\u6027\uFF0C\u6216\u81F3\u5C11\u8865\u9F50 title\u3002");
    }
    try {
      const currentHash = hashContent(content);
      const result = await this.postJson("/api/posts/publish", {
        siteId: this.settings.siteId,
        title: data.title,
        summary: data.summary ?? "",
        markdown: content,
        contentHash: currentHash,
        relativeFilePath: this.relativePath(file),
        localRootPath: (0, import_obsidian.normalizePath)(this.settings.localRootPath)
      });
      await this.setState(file, {
        postId: result.id,
        status: "published",
        lastPublishedAt: formatDateTime(/* @__PURE__ */ new Date()),
        lastPublishedHash: currentHash
      });
      new import_obsidian.Notice(`\u53D1\u5E03\u6210\u529F\uFF1A${result.publishedUrl}`);
    } catch (error) {
      await this.setState(file, { status: "failed" });
      throw error;
    }
  }
  async publishCurrentNote() {
    const file = this.getCurrentFile();
    if (!file) {
      throw new Error("\u5F53\u524D\u6CA1\u6709\u6FC0\u6D3B\u7684 Markdown \u6587\u4EF6\u3002");
    }
    await this.publishFile(file);
  }
  async unpublishFile(file) {
    const state = await this.getEffectiveState(file);
    if (!state.postId) {
      throw new Error("\u5F53\u524D\u6587\u7AE0\u8FD8\u6CA1\u6709\u53D1\u5E03\u8BB0\u5F55\u3002");
    }
    await this.postJson("/api/posts/unpublish", {
      id: state.postId
    });
    await this.setState(file, { status: "unpublished" });
    new import_obsidian.Notice("\u6587\u7AE0\u5DF2\u4E0B\u7EBF\u3002");
  }
  async unpublishCurrentNote() {
    const file = this.getCurrentFile();
    if (!file) {
      throw new Error("\u5F53\u524D\u6CA1\u6709\u6FC0\u6D3B\u7684 Markdown \u6587\u4EF6\u3002");
    }
    await this.unpublishFile(file);
  }
  async openPublishedUrlForFile(file) {
    const state = await this.getEffectiveState(file);
    if (!state.postId) {
      new import_obsidian.Notice("\u5F53\u524D\u6587\u7AE0\u8FD8\u6CA1\u6709\u7EBF\u4E0A\u5730\u5740\u3002");
      return;
    }
    window.open(`${this.settings.serverUrl}/posts/${encodeURIComponent(state.postId)}`, "_blank");
  }
  async openPublishedUrl() {
    const file = this.getCurrentFile();
    if (!file) {
      new import_obsidian.Notice("\u5F53\u524D\u6CA1\u6709\u6FC0\u6D3B\u6587\u4EF6\u3002");
      return;
    }
    await this.openPublishedUrlForFile(file);
  }
};
var BlogActionModal = class extends import_obsidian.Modal {
  constructor(app, plugin, targetFile) {
    super(app);
    this.plugin = plugin;
    this.targetFile = targetFile ?? null;
  }
  onOpen() {
    void this.render();
  }
  async render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("obsidian-blog-actions");
    const file = this.targetFile ?? this.plugin.getCurrentFile();
    const header = contentEl.createEl("h2", { text: "Obsidian Blog Actions" });
    header.style.marginBottom = "8px";
    if (!file) {
      contentEl.createEl("p", { text: "\u5F53\u524D\u6CA1\u6709\u6FC0\u6D3B\u7684 Markdown \u6587\u4EF6\u3002" });
      return;
    }
    const state = await this.plugin.getEffectiveState(file);
    const inRoot = this.plugin.isInsideRoot(file);
    const content = await this.plugin.app.vault.read(file);
    const frontmatter = parseFrontmatter(content).data;
    const hasTitle = Boolean(frontmatter.title);
    const hasFrontmatter = Object.keys(frontmatter).length > 0;
    const canPublish = inRoot && hasTitle && state.status !== "published";
    const canUnpublish = Boolean(state.postId) && state.status !== "unpublished";
    const canOpenOnline = Boolean(state.postId) && state.status !== "unpublished";
    const publishButtonText = state.status === "modified" ? "\u66F4\u65B0\u53D1\u5E03" : state.status === "unpublished" ? "\u91CD\u65B0\u53D1\u5E03" : state.status === "failed" ? "\u518D\u6B21\u53D1\u5E03" : state.status === "published" ? "\u5DF2\u53D1\u5E03" : "\u53D1\u5E03";
    const publishDescription = !inRoot ? "\u5F53\u524D\u6587\u7AE0\u4E0D\u5728 Local Root Path \u5185\u3002" : !hasTitle ? "\u8BF7\u5148\u63D2\u5165\u6587\u7AE0\u5C5E\u6027\uFF0C\u81F3\u5C11\u8865\u9F50 title\u3002" : state.status === "published" ? "\u5F53\u524D\u7EBF\u4E0A\u7248\u672C\u5DF2\u7ECF\u662F\u6700\u65B0\u72B6\u6001\u3002" : "\u4E3B\u52A8\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u5230 vault-blog-web\u3002";
    const badge = contentEl.createDiv({
      cls: `obsidian-blog-status-badge ${toStatusClass(state.status)}`
    });
    badge.setText(toStatusLabel(state.status));
    contentEl.createEl("p", { text: `\u5F53\u524D\u6587\u4EF6\uFF1A${file.path}` });
    contentEl.createEl("p", {
      text: `\u72B6\u6001\uFF1A${toStatusLabel(state.status)}${state.lastPublishedAt ? ` \xB7 \u6700\u8FD1\u53D1\u5E03 ${state.lastPublishedAt}` : ""}`,
      cls: "obsidian-blog-muted"
    });
    contentEl.createEl("p", {
      text: inRoot ? `\u5F53\u524D\u6587\u4EF6\u4F4D\u4E8E\u535A\u5BA2\u7A7A\u95F4\u5185\uFF1A${this.plugin.settings.localRootPath}` : `\u5F53\u524D\u6587\u4EF6\u4E0D\u5728\u535A\u5BA2\u7A7A\u95F4\u5185\uFF1A${this.plugin.settings.localRootPath}`,
      cls: "obsidian-blog-muted"
    });
    new import_obsidian.Setting(contentEl).setName("\u63D2\u5165\u6587\u7AE0\u5C5E\u6027").setDesc(hasFrontmatter ? "\u5F53\u524D\u6587\u7AE0\u5DF2\u7ECF\u5B58\u5728\u6587\u7AE0\u5C5E\u6027\u3002" : "\u4E3A\u5F53\u524D\u6587\u7AE0\u63D2\u5165\u6807\u51C6\u6587\u7AE0\u5C5E\u6027\u3002").addButton(
      (button) => button.setButtonText(hasFrontmatter ? "\u5DF2\u5B58\u5728" : "\u6267\u884C").setDisabled(!inRoot || hasFrontmatter).onClick(async () => {
        await this.runAction(() => this.plugin.ensureTemplateFrontmatter(file));
        await this.render();
      })
    );
    new import_obsidian.Setting(contentEl).setName("\u53D1\u5E03\u5F53\u524D\u6587\u7AE0").setDesc(publishDescription).addButton((button) => {
      button.setButtonText(publishButtonText).setDisabled(!canPublish);
      if (canPublish) {
        button.setCta();
      }
      button.onClick(async () => {
        await this.runAction(() => this.plugin.publishFile(file));
        await this.render();
      });
    });
    new import_obsidian.Setting(contentEl).setName("\u4E0B\u7EBF\u5F53\u524D\u6587\u7AE0").setDesc("\u5C06\u5F53\u524D\u5DF2\u53D1\u5E03\u6587\u7AE0\u4ECE\u670D\u52A1\u7AEF\u4E0B\u7EBF\u3002").addButton((button) => {
      button.setButtonText("\u4E0B\u7EBF").setDisabled(!canUnpublish);
      if (canUnpublish) {
        button.setWarning();
      }
      button.onClick(async () => {
        await this.runAction(() => this.plugin.unpublishFile(file));
        await this.render();
      });
    });
    new import_obsidian.Setting(contentEl).setName("\u6253\u5F00\u7EBF\u4E0A\u6587\u7AE0").setDesc(canOpenOnline ? "\u5728\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u5F53\u524D\u6587\u7AE0\u3002" : "\u5F53\u524D\u6587\u7AE0\u6CA1\u6709\u53EF\u6253\u5F00\u7684\u7EBF\u4E0A\u9875\u9762\u3002").addButton(
      (button) => button.setButtonText("\u6253\u5F00").setDisabled(!canOpenOnline).onClick(() => void this.plugin.openPublishedUrlForFile(file))
    );
  }
  async runAction(action) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : "\u672A\u77E5\u9519\u8BEF";
      new import_obsidian.Notice(message);
    }
  }
};
var PluginVersionModal = class extends import_obsidian.Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "\u63D2\u4EF6\u7248\u672C\u4FE1\u606F" });
    contentEl.createEl("p", { text: `\u540D\u79F0\uFF1A${this.plugin.manifest.name}` });
    contentEl.createEl("p", { text: `\u7248\u672C\uFF1A${this.plugin.manifest.version}` });
    contentEl.createEl("p", { text: `\u63D2\u4EF6 ID\uFF1A${this.plugin.manifest.id}` });
    contentEl.createEl("p", { text: `\u6700\u4F4E Obsidian \u7248\u672C\uFF1A${this.plugin.manifest.minAppVersion}` });
  }
};
var BlogSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.activeSection = "general";
    this.searchQuery = "";
    this.rootEl = null;
    this.navEl = null;
    this.panelEl = null;
    this.plugin = plugin;
  }
  getSections() {
    return [
      {
        id: "general",
        label: "\u901A\u7528\u8BBE\u7F6E",
        title: "\u901A\u7528\u8BBE\u7F6E",
        description: "\u7BA1\u7406\u672C\u5730\u5185\u5BB9\u76EE\u5F55\uFF0C\u4EE5\u53CA\u540E\u7EED\u4F1A\u6301\u7EED\u8865\u5145\u7684\u7AD9\u70B9\u57FA\u7840\u914D\u7F6E\u3002"
      },
      {
        id: "remote",
        label: "\u8FDC\u7AEF\u914D\u7F6E",
        title: "\u8FDC\u7AEF\u914D\u7F6E",
        description: "\u914D\u7F6E\u670D\u52A1\u7AEF\u8FDE\u63A5\u4FE1\u606F\uFF0C\u5E76\u9A8C\u8BC1\u5F53\u524D Blog \u670D\u52A1\u662F\u5426\u53EF\u8BBF\u95EE\u3002"
      },
      {
        id: "sync",
        label: "\u540C\u6B65\u63A7\u5236",
        title: "\u540C\u6B65\u63A7\u5236",
        description: "\u7BA1\u7406\u6587\u7AE0\u72B6\u6001\u540C\u6B65\u7684\u547D\u540D\u7A7A\u95F4\u548C\u7AD9\u70B9\u7EF4\u5EA6\u6807\u8BC6\u3002"
      },
      {
        id: "media",
        label: "\u9644\u4EF6\u4E91\u9884\u89C8",
        title: "\u9644\u4EF6\u4E91\u9884\u89C8",
        description: "\u8FD9\u91CC\u4F1A\u7EE7\u7EED\u627F\u63A5\u56FE\u7247\u4E0A\u4F20\u3001\u9644\u4EF6\u6258\u7BA1\u548C\u8D44\u6E90\u5F15\u7528\u91CD\u5199\u76F8\u5173\u914D\u7F6E\u3002"
      },
      {
        id: "debug",
        label: "\u8C03\u8BD5",
        title: "\u8C03\u8BD5\u4E0E\u65E5\u5FD7",
        description: "\u67E5\u770B\u63D2\u4EF6\u7248\u672C\u3001\u65E5\u5FD7\u89C4\u5212\u548C\u540E\u7EED\u7684\u8BCA\u65AD\u80FD\u529B\u5165\u53E3\u3002"
      }
    ];
  }
  getFilterText(...parts) {
    return parts.filter((part) => Boolean(part)).join(" ").toLowerCase();
  }
  createSearchableSetting(containerEl, ...parts) {
    const setting = new import_obsidian.Setting(containerEl);
    setting.settingEl.dataset.filterText = this.getFilterText(...parts);
    return setting;
  }
  renderSearchBar(containerEl) {
    const searchSetting = new import_obsidian.Setting(containerEl).setClass("obsidian-blog-settings-search-row");
    searchSetting.infoEl.remove();
    searchSetting.addSearch(
      (search) => search.setPlaceholder("\u641C\u7D22\u9762\u677F\u8BBE\u7F6E...").setValue(this.searchQuery).onChange((value) => {
        this.searchQuery = value;
        const panelEl = this.containerEl.querySelector(".obsidian-blog-settings-panel");
        if (panelEl) {
          this.applySearchFilter(panelEl);
        }
      })
    );
  }
  renderSectionTabs(containerEl) {
    const navEl = containerEl.createDiv({ cls: "obsidian-blog-settings-nav" });
    this.navEl = navEl;
    this.getSections().forEach((section) => {
      const button = navEl.createEl("button", {
        cls: `obsidian-blog-settings-nav-item${this.activeSection === section.id ? " is-active" : ""}`,
        text: section.label
      });
      button.type = "button";
      button.addEventListener("click", () => {
        if (this.activeSection === section.id) {
          return;
        }
        this.activeSection = section.id;
        this.syncTabState();
        if (this.panelEl) {
          this.renderPanel(this.panelEl);
        }
      });
    });
  }
  syncTabState() {
    if (!this.navEl) {
      return;
    }
    const items = Array.from(this.navEl.querySelectorAll(".obsidian-blog-settings-nav-item"));
    items.forEach((item, index) => {
      const section = this.getSections()[index];
      item.classList.toggle("is-active", section?.id === this.activeSection);
    });
  }
  renderPlaceholderSetting(containerEl, title, description, badge = "\u89C4\u5212\u4E2D") {
    this.createSearchableSetting(containerEl, title, description, badge).setName(title).setDesc(`${description}\uFF08${badge}\uFF09`);
  }
  renderSectionSubheading(containerEl, text) {
    new import_obsidian.Setting(containerEl).setName(text).setHeading();
  }
  renderGeneralSettings(containerEl) {
    const localRootDescription = this.plugin.getExistingFolder(this.plugin.settings.localRootPath) ? `\u5F53\u524D\u76EE\u5F55\u6709\u6548\uFF1A${this.plugin.settings.localRootPath}` : "\u53EA\u6709\u8BE5\u76EE\u5F55\u5185\u7684 Markdown \u624D\u5141\u8BB8\u53D1\u5E03\u3002\u5F53\u524D\u503C\u65E0\u6548\u65F6\u8BF7\u91CD\u65B0\u9009\u62E9\u76EE\u5F55\u3002";
    this.createSearchableSetting(containerEl, "Local Root Path", localRootDescription, this.plugin.settings.localRootPath).setName("Local Root Path").setDesc(localRootDescription).addText(
      (text) => text.setValue(this.plugin.settings.localRootPath).onChange(async (value) => {
        this.plugin.settings.localRootPath = (0, import_obsidian.normalizePath)(value.trim());
        await this.plugin.saveSettings();
        this.display();
      })
    ).addButton(
      (button) => button.setButtonText("\u9009\u62E9\u76EE\u5F55").onClick(() => {
        new FolderSelectModal(this.app, this.plugin, async (folder) => {
          try {
            await this.plugin.setLocalRootPath(folder.path);
            new import_obsidian.Notice(`\u5DF2\u8BBE\u7F6E Local Root Path\uFF1A${folder.path}`);
            this.display();
          } catch (error) {
            const message = error instanceof Error ? error.message : "\u8BBE\u7F6E\u5931\u8D25";
            new import_obsidian.Notice(message);
          }
        }).open();
      })
    );
    this.renderPlaceholderSetting(containerEl, "\u7AD9\u70B9\u4FE1\u606F", "\u540E\u7EED\u7528\u4E8E\u914D\u7F6E\u7AD9\u70B9\u540D\u79F0\u3001\u7B80\u4ECB\u3001\u5934\u50CF\u548C\u7AD9\u70B9\u7EA7\u5C55\u793A\u4FE1\u606F\u3002");
    this.renderPlaceholderSetting(containerEl, "\u4E2A\u4EBA\u8D44\u6599", "\u540E\u7EED\u7528\u4E8E\u914D\u7F6E\u4F5C\u8005\u6635\u79F0\u3001\u793E\u4EA4\u94FE\u63A5\u3001\u5934\u50CF\u548C\u5173\u4E8E\u9875\u5C55\u793A\u4FE1\u606F\u3002");
    this.renderPlaceholderSetting(containerEl, "\u9ED8\u8BA4\u53D1\u5E03\u9009\u9879", "\u540E\u7EED\u7528\u4E8E\u914D\u7F6E\u9ED8\u8BA4\u53EF\u89C1\u6027\u3001\u8BC4\u8BBA\u5F00\u5173\u548C\u6587\u7AE0\u5C5E\u6027\u9ED8\u8BA4\u503C\u3002");
    this.renderSectionSubheading(containerEl, "\u5E2E\u52A9\u4E0E\u652F\u6301");
    this.createSearchableSetting(containerEl, "\u63D2\u4EF6\u7248\u672C", "\u67E5\u770B\u5F53\u524D\u63D2\u4EF6\u7248\u672C\u3001\u63D2\u4EF6 ID \u4E0E\u517C\u5BB9\u6027\u4FE1\u606F\u3002").setName("\u63D2\u4EF6\u7248\u672C").setDesc("\u67E5\u770B\u5F53\u524D\u63D2\u4EF6\u7248\u672C\u3001\u63D2\u4EF6 ID \u4E0E\u517C\u5BB9\u6027\u4FE1\u606F\u3002").addButton(
      (button) => button.setButtonText("\u67E5\u770B").onClick(() => {
        new PluginVersionModal(this.app, this.plugin).open();
      })
    );
  }
  renderRemoteSettings(containerEl) {
    this.createSearchableSetting(containerEl, "Server URL", "\u4F8B\u5982 http://127.0.0.1:3001", this.plugin.settings.serverUrl).setName("Server URL").setDesc("\u4F8B\u5982 http://127.0.0.1:3001").addText(
      (text) => text.setPlaceholder("http://127.0.0.1:3001").setValue(this.plugin.settings.serverUrl).onChange(async (value) => {
        this.plugin.settings.serverUrl = value.trim();
        await this.plugin.saveSettings();
      })
    );
    this.createSearchableSetting(containerEl, "Access Token", "\u4E0E\u670D\u52A1\u7AEF PUBLISH_TOKEN \u4FDD\u6301\u4E00\u81F4\u3002", this.plugin.settings.accessToken).setName("Access Token").setDesc("\u4E0E\u670D\u52A1\u7AEF PUBLISH_TOKEN \u4FDD\u6301\u4E00\u81F4\u3002").addText(
      (text) => text.setPlaceholder("dev-token").setValue(this.plugin.settings.accessToken).onChange(async (value) => {
        this.plugin.settings.accessToken = value.trim();
        await this.plugin.saveSettings();
      })
    );
    this.createSearchableSetting(containerEl, "\u6D4B\u8BD5\u8FDE\u63A5", "\u9A8C\u8BC1\u5F53\u524D Server URL \u662F\u5426\u53EF\u8BBF\u95EE\u3002").setName("\u6D4B\u8BD5\u8FDE\u63A5").setDesc("\u9A8C\u8BC1\u5F53\u524D Server URL \u662F\u5426\u53EF\u8BBF\u95EE\u3002").addButton(
      (button) => button.setButtonText("\u6D4B\u8BD5\u8FDE\u63A5").onClick(async () => {
        try {
          await this.plugin.testConnection();
        } catch (error) {
          const message = error instanceof Error ? error.message : "\u8FDE\u63A5\u5931\u8D25";
          new import_obsidian.Notice(message);
        }
      })
    );
  }
  renderSyncSettings(containerEl) {
    this.createSearchableSetting(containerEl, "Site ID", "\u5355\u7AD9\u70B9\u573A\u666F\u53EF\u4EE5\u4FDD\u6301\u9ED8\u8BA4\u503C\u3002", this.plugin.settings.siteId, "\u72B6\u6001\u540C\u6B65").setName("Site ID").setDesc("\u5355\u7AD9\u70B9\u573A\u666F\u53EF\u4EE5\u4FDD\u6301\u9ED8\u8BA4\u503C\u3002").addText(
      (text) => text.setValue(this.plugin.settings.siteId).onChange(async (value) => {
        this.plugin.settings.siteId = value.trim();
        await this.plugin.saveSettings();
      })
    );
    this.renderPlaceholderSetting(
      containerEl,
      "\u540C\u6B65\u8BF4\u660E",
      "\u6587\u7AE0\u72B6\u6001\u4EE5\u670D\u52A1\u7AEF\u4E3A\u51C6\uFF0C\u63D2\u4EF6\u672C\u5730\u4EC5\u4FDD\u7559\u7F13\u5B58\u3002\u5F53\u524D\u6309 Site ID\u3001Local Root Path \u548C\u76F8\u5BF9\u8DEF\u5F84\u8FDB\u884C\u540C\u6B65\u3002",
      "\u8BF4\u660E"
    );
  }
  renderMediaSettings(containerEl) {
    this.renderPlaceholderSetting(
      containerEl,
      "\u9644\u4EF6\u4E0E\u56FE\u7247",
      "\u8FD9\u91CC\u5C06\u7528\u4E8E\u914D\u7F6E\u56FE\u7247\u4E0A\u4F20\u7B56\u7565\u3001\u9644\u4EF6\u76EE\u5F55\u6620\u5C04\u3001\u8FDC\u7A0B\u8D44\u6E90\u5730\u5740\u4E0E\u5F15\u7528\u91CD\u5199\u89C4\u5219\u3002"
    );
  }
  renderDebugSettings(containerEl) {
    this.renderPlaceholderSetting(
      containerEl,
      "\u8C03\u8BD5\u4E0E\u65E5\u5FD7",
      "\u8FD9\u91CC\u5C06\u7528\u4E8E\u67E5\u770B\u53D1\u5E03\u65E5\u5FD7\u3001\u540C\u6B65\u65E5\u5FD7\u3001\u8BF7\u6C42\u7ED3\u679C\u548C\u9519\u8BEF\u6392\u67E5\u4FE1\u606F\u3002"
    );
    this.createSearchableSetting(containerEl, "\u63D2\u4EF6\u7248\u672C\u4FE1\u606F", "\u67E5\u770B\u7248\u672C\u3001\u63D2\u4EF6 ID \u548C\u6700\u4F4E\u517C\u5BB9\u7248\u672C\u3002").setName("\u63D2\u4EF6\u7248\u672C\u4FE1\u606F").setDesc("\u67E5\u770B\u7248\u672C\u3001\u63D2\u4EF6 ID \u548C\u6700\u4F4E\u517C\u5BB9\u7248\u672C\u3002").addButton(
      (button) => button.setButtonText("\u6253\u5F00").onClick(() => {
        new PluginVersionModal(this.app, this.plugin).open();
      })
    );
  }
  applySearchFilter(panelEl) {
    const query = this.searchQuery.trim().toLowerCase();
    const items = Array.from(panelEl.querySelectorAll(".setting-item[data-filter-text]"));
    let visibleCount = 0;
    items.forEach((itemEl) => {
      const matches = !query || (itemEl.dataset.filterText ?? "").includes(query);
      itemEl.classList.toggle("is-hidden", !matches);
      if (matches) {
        visibleCount += 1;
      }
    });
    const emptyStateEl = panelEl.querySelector(".obsidian-blog-settings-empty");
    if (emptyStateEl) {
      emptyStateEl.classList.toggle("is-hidden", visibleCount > 0);
    }
  }
  renderActiveSection(containerEl) {
    switch (this.activeSection) {
      case "general":
        this.renderGeneralSettings(containerEl);
        break;
      case "remote":
        this.renderRemoteSettings(containerEl);
        break;
      case "sync":
        this.renderSyncSettings(containerEl);
        break;
      case "media":
        this.renderMediaSettings(containerEl);
        break;
      case "debug":
        this.renderDebugSettings(containerEl);
        break;
      default:
        break;
    }
  }
  renderPanel(panelEl) {
    panelEl.empty();
    this.renderActiveSection(panelEl);
    panelEl.createDiv({
      cls: "obsidian-blog-settings-empty is-hidden",
      text: "\u6CA1\u6709\u5339\u914D\u5230\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u7684\u8BBE\u7F6E\u9879\u3002"
    });
    this.applySearchFilter(panelEl);
  }
  display() {
    const { containerEl } = this;
    containerEl.querySelectorAll(".obsidian-blog-settings-root").forEach((element) => element.remove());
    this.rootEl = containerEl.createDiv({ cls: "obsidian-blog-settings-root" });
    this.navEl = null;
    this.panelEl = null;
    this.renderSearchBar(this.rootEl);
    this.renderSectionTabs(this.rootEl);
    const sectionEl = this.rootEl.createDiv({ cls: "obsidian-blog-settings-panel" });
    this.panelEl = sectionEl;
    this.renderPanel(sectionEl);
  }
};
var FolderSelectModal = class extends import_obsidian.FuzzySuggestModal {
  constructor(app, plugin, onChooseFolder) {
    super(app);
    this.plugin = plugin;
    this.onChooseFolder = onChooseFolder;
    this.setPlaceholder("\u9009\u62E9 Local Root Path \u76EE\u5F55");
  }
  getItems() {
    return this.plugin.getAllVaultFolders();
  }
  getItemText(folder) {
    return folder.path;
  }
  async onChooseItem(folder) {
    await this.onChooseFolder(folder);
  }
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic3JjL21haW4udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7XG4gIEFwcCxcbiAgRnV6enlTdWdnZXN0TW9kYWwsXG4gIE1lbnUsXG4gIE1vZGFsLFxuICBOb3RpY2UsXG4gIFBsdWdpbixcbiAgUGx1Z2luU2V0dGluZ1RhYixcbiAgU2V0dGluZyxcbiAgc2V0SWNvbixcbiAgVEZpbGUsXG4gIFRGb2xkZXIsXG4gIG5vcm1hbGl6ZVBhdGgsXG4gIHJlcXVlc3RVcmxcbn0gZnJvbSBcIm9ic2lkaWFuXCI7XG5cbmludGVyZmFjZSBQdWJsaXNoUmVzcG9uc2Uge1xuICBpZDogc3RyaW5nO1xuICBzdGF0dXM6IHN0cmluZztcbiAgcHVibGlzaGVkVXJsOiBzdHJpbmc7XG59XG5cbmludGVyZmFjZSBIZWFsdGhSZXNwb25zZSB7XG4gIG9rOiBib29sZWFuO1xuICBzZXJ2aWNlOiBzdHJpbmc7XG4gIHRpbWVzdGFtcDogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgUmVtb3RlUG9zdFN0YXR1c1Jlc3BvbnNlIHtcbiAgZm91bmQ6IGJvb2xlYW47XG4gIGlkPzogc3RyaW5nO1xuICBzdGF0dXM/OiBcInB1Ymxpc2hlZFwiIHwgXCJ1bnB1Ymxpc2hlZFwiO1xuICBsYXN0UHVibGlzaGVkQXQ/OiBzdHJpbmc7XG4gIGNvbnRlbnRIYXNoPzogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgQmxvZ1BsdWdpblNldHRpbmdzIHtcbiAgc2VydmVyVXJsOiBzdHJpbmc7XG4gIGFjY2Vzc1Rva2VuOiBzdHJpbmc7XG4gIHNpdGVJZDogc3RyaW5nO1xuICBsb2NhbFJvb3RQYXRoOiBzdHJpbmc7XG59XG5cbmludGVyZmFjZSBMb2NhbFBvc3RTdGF0ZSB7XG4gIHBvc3RJZD86IHN0cmluZztcbiAgc3RhdHVzOiBcImRyYWZ0XCIgfCBcInB1Ymxpc2hlZFwiIHwgXCJtb2RpZmllZFwiIHwgXCJ1bnB1Ymxpc2hlZFwiIHwgXCJmYWlsZWRcIjtcbiAgbGFzdFB1Ymxpc2hlZEF0Pzogc3RyaW5nO1xuICBsYXN0UHVibGlzaGVkSGFzaD86IHN0cmluZztcbn1cblxuaW50ZXJmYWNlIFBlcnNpc3RlZERhdGEge1xuICBwb3N0czogUmVjb3JkPHN0cmluZywgTG9jYWxQb3N0U3RhdGU+O1xufVxuXG5pbnRlcmZhY2UgQXBpRXJyb3JQYXlsb2FkIHtcbiAgZXJyb3I/OiBzdHJpbmc7XG59XG5cbmludGVyZmFjZSBBcnRpY2xlQWN0aW9uQ29udGV4dCB7XG4gIGZpbGU6IFRGaWxlO1xuICBpblJvb3Q6IGJvb2xlYW47XG4gIGhhc1RpdGxlOiBib29sZWFuO1xuICBoYXNQcm9wZXJ0aWVzOiBib29sZWFuO1xuICBzdGF0ZTogTG9jYWxQb3N0U3RhdGU7XG4gIHB1Ymxpc2hUaXRsZTogc3RyaW5nO1xuICBjYW5QdWJsaXNoOiBib29sZWFuO1xuICBjYW5VbnB1Ymxpc2g6IGJvb2xlYW47XG4gIGNhbk9wZW5PbmxpbmU6IGJvb2xlYW47XG4gIGNhbkluc2VydFByb3BlcnRpZXM6IGJvb2xlYW47XG59XG5cbmNvbnN0IERFRkFVTFRfU0VUVElOR1M6IEJsb2dQbHVnaW5TZXR0aW5ncyA9IHtcbiAgc2VydmVyVXJsOiBcImh0dHA6Ly8xMjcuMC4wLjE6MzAwMVwiLFxuICBhY2Nlc3NUb2tlbjogXCJkZXYtdG9rZW5cIixcbiAgc2l0ZUlkOiBcImRlZmF1bHQtc2l0ZVwiLFxuICBsb2NhbFJvb3RQYXRoOiBcImNvbnRlbnQvYmxvZ1wiXG59O1xuXG5jb25zdCBERUZBVUxUX0RBVEE6IFBlcnNpc3RlZERhdGEgPSB7XG4gIHBvc3RzOiB7fVxufTtcblxuZnVuY3Rpb24gZXNjYXBlWWFtbChpbnB1dDogc3RyaW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGlucHV0LnJlcGxhY2UoL1wiL2csICdcXFxcXCInKTtcbn1cblxuZnVuY3Rpb24gcGFyc2VGcm9udG1hdHRlcihjb250ZW50OiBzdHJpbmcpOiB7IGRhdGE6IFJlY29yZDxzdHJpbmcsIHN0cmluZz47IGJvZHk6IHN0cmluZyB9IHtcbiAgaWYgKCFjb250ZW50LnN0YXJ0c1dpdGgoXCItLS1cXG5cIikpIHtcbiAgICByZXR1cm4geyBkYXRhOiB7fSwgYm9keTogY29udGVudCB9O1xuICB9XG5cbiAgY29uc3QgZW5kID0gY29udGVudC5pbmRleE9mKFwiXFxuLS0tXFxuXCIsIDQpO1xuICBpZiAoZW5kID09PSAtMSkge1xuICAgIHJldHVybiB7IGRhdGE6IHt9LCBib2R5OiBjb250ZW50IH07XG4gIH1cblxuICBjb25zdCByYXcgPSBjb250ZW50LnNsaWNlKDQsIGVuZCkuc3BsaXQoXCJcXG5cIik7XG4gIGNvbnN0IGRhdGE6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7fTtcblxuICBmb3IgKGNvbnN0IGxpbmUgb2YgcmF3KSB7XG4gICAgY29uc3Qgc2VwYXJhdG9yID0gbGluZS5pbmRleE9mKFwiOlwiKTtcbiAgICBpZiAoc2VwYXJhdG9yID09PSAtMSkge1xuICAgICAgY29udGludWU7XG4gICAgfVxuXG4gICAgY29uc3Qga2V5ID0gbGluZS5zbGljZSgwLCBzZXBhcmF0b3IpLnRyaW0oKTtcbiAgICBjb25zdCB2YWx1ZSA9IGxpbmUuc2xpY2Uoc2VwYXJhdG9yICsgMSkudHJpbSgpLnJlcGxhY2UoL15cInxcIiQvZywgXCJcIik7XG4gICAgaWYgKGtleSkge1xuICAgICAgZGF0YVtrZXldID0gdmFsdWU7XG4gICAgfVxuICB9XG5cbiAgcmV0dXJuIHsgZGF0YSwgYm9keTogY29udGVudC5zbGljZShlbmQgKyA1KSB9O1xufVxuXG5mdW5jdGlvbiBidWlsZEZyb250bWF0dGVyKGZpbGU6IFRGaWxlLCB0aXRsZT86IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IHRvZGF5ID0gbmV3IERhdGUoKS50b0lTT1N0cmluZygpLnNsaWNlKDAsIDEwKTtcbiAgY29uc3QgcmVzb2x2ZWRUaXRsZSA9IHRpdGxlPy50cmltKCkgfHwgZmlsZS5iYXNlbmFtZTtcblxuICByZXR1cm4gW1xuICAgIFwiLS0tXCIsXG4gICAgYHRpdGxlOiBcIiR7ZXNjYXBlWWFtbChyZXNvbHZlZFRpdGxlKX1cImAsXG4gICAgJ3N1bW1hcnk6IFwiXCInLFxuICAgIGBkYXRlOiBcIiR7dG9kYXl9XCJgLFxuICAgIGB1cGRhdGVkOiBcIiR7dG9kYXl9XCJgLFxuICAgIFwiY29tbWVudDogdHJ1ZVwiLFxuICAgICd2aXNpYmlsaXR5OiBcInB1YmxpY1wiJyxcbiAgICBcIi0tLVwiLFxuICAgIFwiXCJcbiAgXS5qb2luKFwiXFxuXCIpO1xufVxuXG5mdW5jdGlvbiBwYWREYXRlTnVtYmVyKHZhbHVlOiBudW1iZXIpOiBzdHJpbmcge1xuICByZXR1cm4gU3RyaW5nKHZhbHVlKS5wYWRTdGFydCgyLCBcIjBcIik7XG59XG5cbmZ1bmN0aW9uIGZvcm1hdERhdGVUaW1lKGlucHV0OiBEYXRlIHwgc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgZGF0ZSA9IHR5cGVvZiBpbnB1dCA9PT0gXCJzdHJpbmdcIiA/IG5ldyBEYXRlKGlucHV0KSA6IGlucHV0O1xuXG4gIGlmIChOdW1iZXIuaXNOYU4oZGF0ZS5nZXRUaW1lKCkpKSB7XG4gICAgcmV0dXJuIHR5cGVvZiBpbnB1dCA9PT0gXCJzdHJpbmdcIiA/IGlucHV0IDogXCJcIjtcbiAgfVxuXG4gIHJldHVybiBbXG4gICAgYCR7ZGF0ZS5nZXRGdWxsWWVhcigpfS0ke3BhZERhdGVOdW1iZXIoZGF0ZS5nZXRNb250aCgpICsgMSl9LSR7cGFkRGF0ZU51bWJlcihkYXRlLmdldERhdGUoKSl9YCxcbiAgICBgJHtwYWREYXRlTnVtYmVyKGRhdGUuZ2V0SG91cnMoKSl9OiR7cGFkRGF0ZU51bWJlcihkYXRlLmdldE1pbnV0ZXMoKSl9OiR7cGFkRGF0ZU51bWJlcihkYXRlLmdldFNlY29uZHMoKSl9YFxuICBdLmpvaW4oXCIgXCIpO1xufVxuXG5mdW5jdGlvbiBoYXNoQ29udGVudChpbnB1dDogc3RyaW5nKTogc3RyaW5nIHtcbiAgbGV0IGhhc2ggPSAwO1xuXG4gIGZvciAobGV0IGluZGV4ID0gMDsgaW5kZXggPCBpbnB1dC5sZW5ndGg7IGluZGV4ICs9IDEpIHtcbiAgICBoYXNoID0gKGhhc2ggKiAzMSArIGlucHV0LmNoYXJDb2RlQXQoaW5kZXgpKSB8IDA7XG4gIH1cblxuICByZXR1cm4gYGgke01hdGguYWJzKGhhc2gpfWA7XG59XG5cbmZ1bmN0aW9uIHRvU3RhdHVzTGFiZWwoc3RhdHVzOiBMb2NhbFBvc3RTdGF0ZVtcInN0YXR1c1wiXSk6IHN0cmluZyB7XG4gIHN3aXRjaCAoc3RhdHVzKSB7XG4gICAgY2FzZSBcInB1Ymxpc2hlZFwiOlxuICAgICAgcmV0dXJuIFwiXHU1REYyXHU1M0QxXHU1RTAzXCI7XG4gICAgY2FzZSBcIm1vZGlmaWVkXCI6XG4gICAgICByZXR1cm4gXCJcdTVERjJcdTRGRUVcdTY1MzlcIjtcbiAgICBjYXNlIFwidW5wdWJsaXNoZWRcIjpcbiAgICAgIHJldHVybiBcIlx1NURGMlx1NEUwQlx1N0VCRlwiO1xuICAgIGNhc2UgXCJmYWlsZWRcIjpcbiAgICAgIHJldHVybiBcIlx1NTNEMVx1NUUwM1x1NTkzMVx1OEQyNVwiO1xuICAgIGNhc2UgXCJkcmFmdFwiOlxuICAgIGRlZmF1bHQ6XG4gICAgICByZXR1cm4gXCJcdTY3MkFcdTUzRDFcdTVFMDNcIjtcbiAgfVxufVxuXG5mdW5jdGlvbiB0b1N0YXR1c0NsYXNzKHN0YXR1czogTG9jYWxQb3N0U3RhdGVbXCJzdGF0dXNcIl0pOiBzdHJpbmcge1xuICBzd2l0Y2ggKHN0YXR1cykge1xuICAgIGNhc2UgXCJwdWJsaXNoZWRcIjpcbiAgICAgIHJldHVybiBcImlzLXB1Ymxpc2hlZFwiO1xuICAgIGNhc2UgXCJtb2RpZmllZFwiOlxuICAgICAgcmV0dXJuIFwiaXMtbW9kaWZpZWRcIjtcbiAgICBjYXNlIFwidW5wdWJsaXNoZWRcIjpcbiAgICAgIHJldHVybiBcImlzLXVucHVibGlzaGVkXCI7XG4gICAgY2FzZSBcImZhaWxlZFwiOlxuICAgICAgcmV0dXJuIFwiaXMtZmFpbGVkXCI7XG4gICAgY2FzZSBcImRyYWZ0XCI6XG4gICAgZGVmYXVsdDpcbiAgICAgIHJldHVybiBcImlzLWRyYWZ0XCI7XG4gIH1cbn1cblxuZnVuY3Rpb24gdG9TdGF0dXNJY29uKHN0YXR1czogTG9jYWxQb3N0U3RhdGVbXCJzdGF0dXNcIl0pOiBzdHJpbmcge1xuICBzd2l0Y2ggKHN0YXR1cykge1xuICAgIGNhc2UgXCJwdWJsaXNoZWRcIjpcbiAgICAgIHJldHVybiBcImNsb3VkLWNoZWNrXCI7XG4gICAgY2FzZSBcIm1vZGlmaWVkXCI6XG4gICAgICByZXR1cm4gXCJwZW5jaWxcIjtcbiAgICBjYXNlIFwidW5wdWJsaXNoZWRcIjpcbiAgICAgIHJldHVybiBcImNsb3VkLW9mZlwiO1xuICAgIGNhc2UgXCJmYWlsZWRcIjpcbiAgICAgIHJldHVybiBcImFsZXJ0LXRyaWFuZ2xlXCI7XG4gICAgY2FzZSBcImRyYWZ0XCI6XG4gICAgZGVmYXVsdDpcbiAgICAgIHJldHVybiBcImZpbGUtcGVuXCI7XG4gIH1cbn1cblxuZXhwb3J0IGRlZmF1bHQgY2xhc3MgT2JzaWRpYW5CbG9nUGx1Z2luIGV4dGVuZHMgUGx1Z2luIHtcbiAgc2V0dGluZ3M6IEJsb2dQbHVnaW5TZXR0aW5ncyA9IERFRkFVTFRfU0VUVElOR1M7XG4gIGRhdGE6IFBlcnNpc3RlZERhdGEgPSBERUZBVUxUX0RBVEE7XG4gIHN0YXR1c0JhckVsITogSFRNTEVsZW1lbnQ7XG4gIHN0YXR1c0Jhckljb25FbCE6IEhUTUxFbGVtZW50O1xuICBzdGF0dXNCYXJUZXh0RWwhOiBIVE1MRWxlbWVudDtcblxuICBhc3luYyBvbmxvYWQoKSB7XG4gICAgYXdhaXQgdGhpcy5sb2FkU2V0dGluZ3MoKTtcblxuICAgIHRoaXMuYWRkUmliYm9uSWNvbihcInNlbmRcIiwgXCJPYnNpZGlhbiBCbG9nIEFjdGlvbnNcIiwgKGV2dCkgPT4ge1xuICAgICAgdGhpcy5zaG93UmliYm9uTWVudShldnQpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5zdGF0dXNCYXJFbCA9IHRoaXMuYWRkU3RhdHVzQmFySXRlbSgpO1xuICAgIHRoaXMuc3RhdHVzQmFyRWwuYWRkQ2xhc3MoXCJvYnNpZGlhbi1ibG9nLXN0YXR1c1wiKTtcbiAgICB0aGlzLnN0YXR1c0Jhckljb25FbCA9IHRoaXMuc3RhdHVzQmFyRWwuY3JlYXRlU3Bhbih7IGNsczogXCJvYnNpZGlhbi1ibG9nLXN0YXR1cy1pY29uXCIgfSk7XG4gICAgdGhpcy5zdGF0dXNCYXJUZXh0RWwgPSB0aGlzLnN0YXR1c0JhckVsLmNyZWF0ZVNwYW4oeyBjbHM6IFwib2JzaWRpYW4tYmxvZy1zdGF0dXMtdGV4dFwiIH0pO1xuICAgIHRoaXMuYWRkU2V0dGluZ1RhYihuZXcgQmxvZ1NldHRpbmdUYWIodGhpcy5hcHAsIHRoaXMpKTtcblxuICAgIHRoaXMucmVnaXN0ZXJFdmVudCh0aGlzLmFwcC53b3Jrc3BhY2Uub24oXCJmaWxlLW9wZW5cIiwgKCkgPT4gdm9pZCB0aGlzLnJlZnJlc2hTdGF0dXNCYXIoKSkpO1xuICAgIHRoaXMucmVnaXN0ZXJFdmVudChcbiAgICAgIHRoaXMuYXBwLnZhdWx0Lm9uKFwibW9kaWZ5XCIsIChmaWxlKSA9PiB7XG4gICAgICAgIGlmIChmaWxlIGluc3RhbmNlb2YgVEZpbGUgJiYgZmlsZSA9PT0gdGhpcy5nZXRDdXJyZW50RmlsZSgpKSB7XG4gICAgICAgICAgdm9pZCB0aGlzLnJlZnJlc2hTdGF0dXNCYXIoKTtcbiAgICAgICAgfVxuICAgICAgfSlcbiAgICApO1xuICAgIHRoaXMucmVnaXN0ZXJFdmVudChcbiAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vbihcImVkaXRvci1tZW51XCIsIChtZW51KSA9PiB7XG4gICAgICAgIGNvbnN0IGZpbGUgPSB0aGlzLmdldEN1cnJlbnRGaWxlKCk7XG4gICAgICAgIGlmICghZmlsZSkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIHRoaXMuYWRkQXJ0aWNsZUNvbnRleHRNZW51SXRlbXMobWVudSwgZmlsZSk7XG4gICAgICB9KVxuICAgICk7XG5cbiAgICBhd2FpdCB0aGlzLnJlZnJlc2hTdGF0dXNCYXIoKTtcbiAgfVxuXG4gIGFzeW5jIGxvYWRTZXR0aW5ncygpIHtcbiAgICBjb25zdCBzYXZlZCA9IChhd2FpdCB0aGlzLmxvYWREYXRhKCkpIGFzIHsgc2V0dGluZ3M/OiBQYXJ0aWFsPEJsb2dQbHVnaW5TZXR0aW5ncz47IGRhdGE/OiBQZXJzaXN0ZWREYXRhIH0gfCBudWxsO1xuICAgIHRoaXMuc2V0dGluZ3MgPSB7IC4uLkRFRkFVTFRfU0VUVElOR1MsIC4uLihzYXZlZD8uc2V0dGluZ3MgPz8ge30pIH07XG4gICAgdGhpcy5kYXRhID0geyAuLi5ERUZBVUxUX0RBVEEsIC4uLihzYXZlZD8uZGF0YSA/PyB7fSkgfTtcbiAgfVxuXG4gIGFzeW5jIHNhdmVBbGxEYXRhKCkge1xuICAgIGF3YWl0IHRoaXMuc2F2ZURhdGEoe1xuICAgICAgc2V0dGluZ3M6IHRoaXMuc2V0dGluZ3MsXG4gICAgICBkYXRhOiB0aGlzLmRhdGFcbiAgICB9KTtcbiAgfVxuXG4gIGFzeW5jIHNhdmVTZXR0aW5ncygpIHtcbiAgICBhd2FpdCB0aGlzLnNhdmVBbGxEYXRhKCk7XG4gIH1cblxuICBnZXRFeGlzdGluZ0ZvbGRlcihwYXRoOiBzdHJpbmcpOiBURm9sZGVyIHwgbnVsbCB7XG4gICAgY29uc3Qgbm9ybWFsaXplZCA9IG5vcm1hbGl6ZVBhdGgocGF0aCkucmVwbGFjZSgvXFwvJC8sIFwiXCIpO1xuICAgIGNvbnN0IHRhcmdldCA9IHRoaXMuYXBwLnZhdWx0LmdldEFic3RyYWN0RmlsZUJ5UGF0aChub3JtYWxpemVkKTtcbiAgICByZXR1cm4gdGFyZ2V0IGluc3RhbmNlb2YgVEZvbGRlciA/IHRhcmdldCA6IG51bGw7XG4gIH1cblxuICBnZXRBbGxWYXVsdEZvbGRlcnMoKTogVEZvbGRlcltdIHtcbiAgICBjb25zdCBmb2xkZXJzOiBURm9sZGVyW10gPSBbXTtcblxuICAgIHRoaXMuYXBwLnZhdWx0LmdldEFsbExvYWRlZEZpbGVzKCkuZm9yRWFjaCgoZW50cnkpID0+IHtcbiAgICAgIGlmIChlbnRyeSBpbnN0YW5jZW9mIFRGb2xkZXIgJiYgZW50cnkucGF0aCkge1xuICAgICAgICBmb2xkZXJzLnB1c2goZW50cnkpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgcmV0dXJuIGZvbGRlcnMuc29ydCgoYSwgYikgPT4gYS5wYXRoLmxvY2FsZUNvbXBhcmUoYi5wYXRoLCBcInpoLUNOXCIpKTtcbiAgfVxuXG4gIGdldEN1cnJlbnRGaWxlRm9sZGVyKCk6IFRGb2xkZXIgfCBudWxsIHtcbiAgICBjb25zdCBmaWxlID0gdGhpcy5nZXRDdXJyZW50RmlsZSgpO1xuICAgIGlmICghZmlsZSB8fCAhKGZpbGUucGFyZW50IGluc3RhbmNlb2YgVEZvbGRlcikpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIHJldHVybiBmaWxlLnBhcmVudDtcbiAgfVxuXG4gIGFzeW5jIHNldExvY2FsUm9vdFBhdGgocGF0aDogc3RyaW5nKSB7XG4gICAgY29uc3Qgbm9ybWFsaXplZCA9IG5vcm1hbGl6ZVBhdGgocGF0aC50cmltKCkpLnJlcGxhY2UoL1xcLyQvLCBcIlwiKTtcblxuICAgIGlmICghbm9ybWFsaXplZCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiTG9jYWwgUm9vdCBQYXRoIFx1NEUwRFx1ODBGRFx1NEUzQVx1N0E3QVx1MzAwMlwiKTtcbiAgICB9XG5cbiAgICBjb25zdCBmb2xkZXIgPSB0aGlzLmdldEV4aXN0aW5nRm9sZGVyKG5vcm1hbGl6ZWQpO1xuICAgIGlmICghZm9sZGVyKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXCJcdThCRTVcdTc2RUVcdTVGNTVcdTRFMERcdTVCNThcdTU3MjhcdUZGMENcdThCRjdcdTRFQ0UgVmF1bHQgXHU0RTJEXHU5MDA5XHU2MkU5XHU1REYyXHU2NzA5XHU3NkVFXHU1RjU1XHUzMDAyXCIpO1xuICAgIH1cblxuICAgIHRoaXMuc2V0dGluZ3MubG9jYWxSb290UGF0aCA9IGZvbGRlci5wYXRoO1xuICAgIGF3YWl0IHRoaXMuc2F2ZVNldHRpbmdzKCk7XG4gIH1cblxuICBnZXRDdXJyZW50RmlsZSgpOiBURmlsZSB8IG51bGwge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmFwcC53b3Jrc3BhY2UuZ2V0QWN0aXZlRmlsZSgpO1xuICAgIHJldHVybiBmaWxlIGluc3RhbmNlb2YgVEZpbGUgJiYgZmlsZS5leHRlbnNpb24gPT09IFwibWRcIiA/IGZpbGUgOiBudWxsO1xuICB9XG5cbiAgaXNJbnNpZGVSb290KGZpbGU6IFRGaWxlKTogYm9vbGVhbiB7XG4gICAgY29uc3Qgcm9vdCA9IG5vcm1hbGl6ZVBhdGgodGhpcy5zZXR0aW5ncy5sb2NhbFJvb3RQYXRoKS5yZXBsYWNlKC9cXC8kLywgXCJcIik7XG4gICAgcmV0dXJuIGZpbGUucGF0aCA9PT0gcm9vdCB8fCBmaWxlLnBhdGguc3RhcnRzV2l0aChgJHtyb290fS9gKTtcbiAgfVxuXG4gIHJlbGF0aXZlUGF0aChmaWxlOiBURmlsZSk6IHN0cmluZyB7XG4gICAgY29uc3Qgcm9vdCA9IG5vcm1hbGl6ZVBhdGgodGhpcy5zZXR0aW5ncy5sb2NhbFJvb3RQYXRoKS5yZXBsYWNlKC9cXC8kLywgXCJcIik7XG4gICAgY29uc3QgZnVsbFBhdGggPSBub3JtYWxpemVQYXRoKGZpbGUucGF0aCk7XG5cbiAgICBpZiAoZnVsbFBhdGggPT09IHJvb3QpIHtcbiAgICAgIHJldHVybiBcIlwiO1xuICAgIH1cblxuICAgIGlmIChmdWxsUGF0aC5zdGFydHNXaXRoKGAke3Jvb3R9L2ApKSB7XG4gICAgICByZXR1cm4gZnVsbFBhdGguc2xpY2Uocm9vdC5sZW5ndGggKyAxKTtcbiAgICB9XG5cbiAgICByZXR1cm4gZnVsbFBhdGg7XG4gIH1cblxuICBnZXRTdGF0ZShmaWxlOiBURmlsZSk6IExvY2FsUG9zdFN0YXRlIHtcbiAgICByZXR1cm4gdGhpcy5kYXRhLnBvc3RzW2ZpbGUucGF0aF0gPz8geyBzdGF0dXM6IFwiZHJhZnRcIiB9O1xuICB9XG5cbiAgYXN5bmMgY2FjaGVFZmZlY3RpdmVTdGF0ZShmaWxlOiBURmlsZSwgc3RhdGU6IExvY2FsUG9zdFN0YXRlKSB7XG4gICAgY29uc3QgY3VycmVudCA9IHRoaXMuZGF0YS5wb3N0c1tmaWxlLnBhdGhdO1xuXG4gICAgaWYgKFxuICAgICAgY3VycmVudD8ucG9zdElkID09PSBzdGF0ZS5wb3N0SWQgJiZcbiAgICAgIGN1cnJlbnQ/LnN0YXR1cyA9PT0gc3RhdGUuc3RhdHVzICYmXG4gICAgICBjdXJyZW50Py5sYXN0UHVibGlzaGVkQXQgPT09IHN0YXRlLmxhc3RQdWJsaXNoZWRBdCAmJlxuICAgICAgY3VycmVudD8ubGFzdFB1Ymxpc2hlZEhhc2ggPT09IHN0YXRlLmxhc3RQdWJsaXNoZWRIYXNoXG4gICAgKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5kYXRhLnBvc3RzW2ZpbGUucGF0aF0gPSBzdGF0ZTtcbiAgICBhd2FpdCB0aGlzLnNhdmVBbGxEYXRhKCk7XG4gIH1cblxuICBhc3luYyBnZXRFZmZlY3RpdmVTdGF0ZShmaWxlOiBURmlsZSk6IFByb21pc2U8TG9jYWxQb3N0U3RhdGU+IHtcbiAgICBsZXQgc3RhdGUgPSB0aGlzLmdldFN0YXRlKGZpbGUpO1xuXG4gICAgdHJ5IHtcbiAgICAgIHN0YXRlID0gYXdhaXQgdGhpcy5zeW5jRmlsZVN0YXRlKGZpbGUpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gRmFsbCBiYWNrIHRvIGxvY2FsIGNhY2hlIHdoZW4gdGhlIHNlcnZpY2UgaXMgdGVtcG9yYXJpbHkgdW5hdmFpbGFibGUuXG4gICAgfVxuXG4gICAgaWYgKHN0YXRlLnN0YXR1cyAhPT0gXCJwdWJsaXNoZWRcIiB8fCAhc3RhdGUubGFzdFB1Ymxpc2hlZEhhc2gpIHtcbiAgICAgIHJldHVybiBzdGF0ZTtcbiAgICB9XG5cbiAgICBjb25zdCBjb250ZW50ID0gYXdhaXQgdGhpcy5hcHAudmF1bHQucmVhZChmaWxlKTtcbiAgICBjb25zdCBjdXJyZW50SGFzaCA9IGhhc2hDb250ZW50KGNvbnRlbnQpO1xuXG4gICAgaWYgKGN1cnJlbnRIYXNoICE9PSBzdGF0ZS5sYXN0UHVibGlzaGVkSGFzaCkge1xuICAgICAgY29uc3QgbmV4dFN0YXRlID0geyAuLi5zdGF0ZSwgc3RhdHVzOiBcIm1vZGlmaWVkXCIgYXMgY29uc3QgfTtcbiAgICAgIGF3YWl0IHRoaXMuY2FjaGVFZmZlY3RpdmVTdGF0ZShmaWxlLCBuZXh0U3RhdGUpO1xuICAgICAgcmV0dXJuIG5leHRTdGF0ZTtcbiAgICB9XG5cbiAgICBhd2FpdCB0aGlzLmNhY2hlRWZmZWN0aXZlU3RhdGUoZmlsZSwgc3RhdGUpO1xuICAgIHJldHVybiBzdGF0ZTtcbiAgfVxuXG4gIGFzeW5jIHNldFN0YXRlKGZpbGU6IFRGaWxlLCBwYXRjaDogUGFydGlhbDxMb2NhbFBvc3RTdGF0ZT4pIHtcbiAgICB0aGlzLmRhdGEucG9zdHNbZmlsZS5wYXRoXSA9IHsgLi4udGhpcy5nZXRTdGF0ZShmaWxlKSwgLi4ucGF0Y2ggfTtcbiAgICBhd2FpdCB0aGlzLnNhdmVBbGxEYXRhKCk7XG4gICAgYXdhaXQgdGhpcy5yZWZyZXNoU3RhdHVzQmFyKCk7XG4gIH1cblxuICBzZXRTdGF0dXNCYXJTdGF0ZShzdGF0dXNDbGFzczogc3RyaW5nIHwgbnVsbCkge1xuICAgIHRoaXMuc3RhdHVzQmFyRWwucmVtb3ZlQ2xhc3MoXCJpcy1kcmFmdFwiLCBcImlzLXB1Ymxpc2hlZFwiLCBcImlzLW1vZGlmaWVkXCIsIFwiaXMtdW5wdWJsaXNoZWRcIiwgXCJpcy1mYWlsZWRcIiwgXCJpcy1pbmFjdGl2ZVwiKTtcblxuICAgIGlmIChzdGF0dXNDbGFzcykge1xuICAgICAgdGhpcy5zdGF0dXNCYXJFbC5hZGRDbGFzcyhzdGF0dXNDbGFzcyk7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgcmVmcmVzaFN0YXR1c0JhcigpIHtcbiAgICBjb25zdCBmaWxlID0gdGhpcy5nZXRDdXJyZW50RmlsZSgpO1xuXG4gICAgaWYgKCFmaWxlKSB7XG4gICAgICB0aGlzLnNldFN0YXR1c0JhclN0YXRlKFwiaXMtaW5hY3RpdmVcIik7XG4gICAgICBzZXRJY29uKHRoaXMuc3RhdHVzQmFySWNvbkVsLCBcInNlbmRcIik7XG4gICAgICB0aGlzLnN0YXR1c0JhclRleHRFbC5zZXRUZXh0KFwiXHU2NUUwXHU2RDNCXHU1MkE4XHU2NTg3XHU3QUUwXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICghdGhpcy5pc0luc2lkZVJvb3QoZmlsZSkpIHtcbiAgICAgIHRoaXMuc2V0U3RhdHVzQmFyU3RhdGUoXCJpcy1pbmFjdGl2ZVwiKTtcbiAgICAgIHNldEljb24odGhpcy5zdGF0dXNCYXJJY29uRWwsIFwic2VuZFwiKTtcbiAgICAgIHRoaXMuc3RhdHVzQmFyVGV4dEVsLnNldFRleHQoXCJcdTRFMERcdTU3MjhcdTUzNUFcdTVCQTJcdTc2RUVcdTVGNTVcIik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc3RhdGUgPSBhd2FpdCB0aGlzLmdldEVmZmVjdGl2ZVN0YXRlKGZpbGUpO1xuICAgIGNvbnN0IGxhYmVsID0gdG9TdGF0dXNMYWJlbChzdGF0ZS5zdGF0dXMpO1xuICAgIHRoaXMuc2V0U3RhdHVzQmFyU3RhdGUodG9TdGF0dXNDbGFzcyhzdGF0ZS5zdGF0dXMpKTtcblxuICAgIHNldEljb24odGhpcy5zdGF0dXNCYXJJY29uRWwsIHRvU3RhdHVzSWNvbihzdGF0ZS5zdGF0dXMpKTtcbiAgICB0aGlzLnN0YXR1c0JhclRleHRFbC5zZXRUZXh0KGxhYmVsKTtcbiAgfVxuXG4gIGFzeW5jIGVuc3VyZVRlbXBsYXRlRnJvbnRtYXR0ZXIoZmlsZTogVEZpbGUpIHtcbiAgICBpZiAoIXRoaXMuaXNJbnNpZGVSb290KGZpbGUpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXCJcdTVGNTNcdTUyNERcdTY1ODdcdTdBRTBcdTRFMERcdTU3MjggTG9jYWwgUm9vdCBQYXRoIFx1NTE4NVx1MzAwMlwiKTtcbiAgICB9XG5cbiAgICBjb25zdCBjb250ZW50ID0gYXdhaXQgdGhpcy5hcHAudmF1bHQucmVhZChmaWxlKTtcbiAgICBjb25zdCBwYXJzZWQgPSBwYXJzZUZyb250bWF0dGVyKGNvbnRlbnQpO1xuXG4gICAgaWYgKE9iamVjdC5rZXlzKHBhcnNlZC5kYXRhKS5sZW5ndGggPiAwKSB7XG4gICAgICBuZXcgTm90aWNlKFwiXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXHU1REYyXHU3RUNGXHU1QjU4XHU1NzI4XHU2NTg3XHU3QUUwXHU1QzVFXHU2MDI3XHUzMDAyXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IG5leHRDb250ZW50ID0gYCR7YnVpbGRGcm9udG1hdHRlcihmaWxlKX0ke2NvbnRlbnR9YDtcbiAgICBhd2FpdCB0aGlzLmFwcC52YXVsdC5tb2RpZnkoZmlsZSwgbmV4dENvbnRlbnQpO1xuICAgIG5ldyBOb3RpY2UoXCJcdTY1ODdcdTdBRTBcdTVDNUVcdTYwMjdcdTVERjJcdTYzRDJcdTUxNjVcdTMwMDJcIik7XG4gIH1cblxuICBnZXRQdWJsaXNoTWVudVRpdGxlKHN0YXRlOiBMb2NhbFBvc3RTdGF0ZSk6IHN0cmluZyB7XG4gICAgc3dpdGNoIChzdGF0ZS5zdGF0dXMpIHtcbiAgICAgIGNhc2UgXCJtb2RpZmllZFwiOlxuICAgICAgY2FzZSBcInVucHVibGlzaGVkXCI6XG4gICAgICAgIHJldHVybiBcIlx1OTFDRFx1NjVCMFx1NTNEMVx1NUUwM1wiO1xuICAgICAgY2FzZSBcImZhaWxlZFwiOlxuICAgICAgICByZXR1cm4gXCJcdTUxOERcdTZCMjFcdTUzRDFcdTVFMDNcIjtcbiAgICAgIGNhc2UgXCJwdWJsaXNoZWRcIjpcbiAgICAgICAgcmV0dXJuIFwiXHU1REYyXHU1M0QxXHU1RTAzXCI7XG4gICAgICBjYXNlIFwiZHJhZnRcIjpcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiBcIlx1NTNEMVx1NUUwM1wiO1xuICAgIH1cbiAgfVxuXG4gIGJ1aWxkQWN0aW9uQ29udGV4dChmaWxlOiBURmlsZSwgc3RhdGU6IExvY2FsUG9zdFN0YXRlLCBoYXNQcm9wZXJ0aWVzOiBib29sZWFuLCBoYXNUaXRsZTogYm9vbGVhbik6IEFydGljbGVBY3Rpb25Db250ZXh0IHtcbiAgICBjb25zdCBpblJvb3QgPSB0aGlzLmlzSW5zaWRlUm9vdChmaWxlKTtcbiAgICBjb25zdCBwdWJsaXNoVGl0bGUgPSB0aGlzLmdldFB1Ymxpc2hNZW51VGl0bGUoc3RhdGUpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGZpbGUsXG4gICAgICBpblJvb3QsXG4gICAgICBoYXNUaXRsZSxcbiAgICAgIGhhc1Byb3BlcnRpZXMsXG4gICAgICBzdGF0ZSxcbiAgICAgIHB1Ymxpc2hUaXRsZSxcbiAgICAgIGNhblB1Ymxpc2g6IGluUm9vdCAmJiBoYXNUaXRsZSAmJiBzdGF0ZS5zdGF0dXMgIT09IFwicHVibGlzaGVkXCIsXG4gICAgICBjYW5VbnB1Ymxpc2g6IEJvb2xlYW4oc3RhdGUucG9zdElkKSAmJiBzdGF0ZS5zdGF0dXMgIT09IFwidW5wdWJsaXNoZWRcIixcbiAgICAgIGNhbk9wZW5PbmxpbmU6IEJvb2xlYW4oc3RhdGUucG9zdElkKSAmJiBzdGF0ZS5zdGF0dXMgIT09IFwidW5wdWJsaXNoZWRcIixcbiAgICAgIGNhbkluc2VydFByb3BlcnRpZXM6IGluUm9vdCAmJiAhaGFzUHJvcGVydGllc1xuICAgIH07XG4gIH1cblxuICBhc3luYyBnZXRBY3Rpb25Db250ZXh0KGZpbGU6IFRGaWxlKTogUHJvbWlzZTxBcnRpY2xlQWN0aW9uQ29udGV4dD4ge1xuICAgIGNvbnN0IFtzdGF0ZSwgY29udGVudF0gPSBhd2FpdCBQcm9taXNlLmFsbChbdGhpcy5nZXRFZmZlY3RpdmVTdGF0ZShmaWxlKSwgdGhpcy5hcHAudmF1bHQucmVhZChmaWxlKV0pO1xuICAgIGNvbnN0IHByb3BlcnRpZXMgPSBwYXJzZUZyb250bWF0dGVyKGNvbnRlbnQpLmRhdGE7XG4gICAgcmV0dXJuIHRoaXMuYnVpbGRBY3Rpb25Db250ZXh0KGZpbGUsIHN0YXRlLCBPYmplY3Qua2V5cyhwcm9wZXJ0aWVzKS5sZW5ndGggPiAwLCBCb29sZWFuKHByb3BlcnRpZXMudGl0bGUpKTtcbiAgfVxuXG4gIGdldENhY2hlZEFjdGlvbkNvbnRleHQoZmlsZTogVEZpbGUpOiBBcnRpY2xlQWN0aW9uQ29udGV4dCB7XG4gICAgY29uc3QgcHJvcGVydGllcyA9IHRoaXMuYXBwLm1ldGFkYXRhQ2FjaGUuZ2V0RmlsZUNhY2hlKGZpbGUpPy5mcm9udG1hdHRlciA/PyB7fTtcbiAgICBjb25zdCBzdGF0ZSA9IHRoaXMuZ2V0U3RhdGUoZmlsZSk7XG4gICAgcmV0dXJuIHRoaXMuYnVpbGRBY3Rpb25Db250ZXh0KGZpbGUsIHN0YXRlLCBPYmplY3Qua2V5cyhwcm9wZXJ0aWVzKS5sZW5ndGggPiAwLCBCb29sZWFuKHByb3BlcnRpZXMudGl0bGUpKTtcbiAgfVxuXG4gIGFzeW5jIHNob3dSaWJib25NZW51KGV2dDogTW91c2VFdmVudCkge1xuICAgIGNvbnN0IG1lbnUgPSBuZXcgTWVudSgpO1xuICAgIGNvbnN0IGN1cnJlbnRGaWxlID0gdGhpcy5nZXRDdXJyZW50RmlsZSgpO1xuICAgIGNvbnN0IGNvbnRleHQgPSBjdXJyZW50RmlsZSA/IGF3YWl0IHRoaXMuZ2V0QWN0aW9uQ29udGV4dChjdXJyZW50RmlsZSkgOiBudWxsO1xuXG4gICAgbWVudS5zZXRVc2VOYXRpdmVNZW51KHRydWUpO1xuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW1cbiAgICAgICAgLnNldFRpdGxlKGNvbnRleHQ/LnB1Ymxpc2hUaXRsZSA/PyBcIlx1NTNEMVx1NUUwM1wiKVxuICAgICAgICAuc2V0SWNvbihcImNsb3VkLXVwbG9hZFwiKVxuICAgICAgICAuc2V0RGlzYWJsZWQoIWNvbnRleHQ/LmNhblB1Ymxpc2gpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHtcbiAgICAgICAgICBpZiAoY29udGV4dCkge1xuICAgICAgICAgICAgdm9pZCB0aGlzLnJ1bldpdGhOb3RpY2UoKCkgPT4gdGhpcy5wdWJsaXNoRmlsZShjb250ZXh0LmZpbGUpKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pXG4gICAgKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShcIlx1NjI1M1x1NUYwMFx1N0VCRlx1NEUwQVwiKVxuICAgICAgICAuc2V0SWNvbihcImV4dGVybmFsLWxpbmtcIilcbiAgICAgICAgLnNldERpc2FibGVkKCFjb250ZXh0Py5jYW5PcGVuT25saW5lKVxuICAgICAgICAub25DbGljaygoKSA9PiB7XG4gICAgICAgICAgaWYgKGNvbnRleHQpIHtcbiAgICAgICAgICAgIHZvaWQgdGhpcy5ydW5XaXRoTm90aWNlKCgpID0+IHRoaXMub3BlblB1Ymxpc2hlZFVybEZvckZpbGUoY29udGV4dC5maWxlKSk7XG4gICAgICAgICAgfVxuICAgICAgICB9KVxuICAgICk7XG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PlxuICAgICAgaXRlbVxuICAgICAgICAuc2V0VGl0bGUoXCJcdThCRTZcdTYwQzVcIilcbiAgICAgICAgLnNldEljb24oXCJzZW5kXCIpXG4gICAgICAgIC5zZXREaXNhYmxlZCghY29udGV4dClcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4gdGhpcy5vcGVuQWN0aW9uTW9kYWwoY29udGV4dD8uZmlsZSkpXG4gICAgKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShcIlx1NjNEMlx1NTE2NVx1NjU4N1x1N0FFMFx1NUM1RVx1NjAyN1wiKVxuICAgICAgICAuc2V0SWNvbihcImZpbGUtcGx1cy0yXCIpXG4gICAgICAgIC5zZXREaXNhYmxlZCghY29udGV4dD8uY2FuSW5zZXJ0UHJvcGVydGllcylcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIGlmIChjb250ZXh0KSB7XG4gICAgICAgICAgICB2b2lkIHRoaXMucnVuV2l0aE5vdGljZSgoKSA9PiB0aGlzLmVuc3VyZVRlbXBsYXRlRnJvbnRtYXR0ZXIoY29udGV4dC5maWxlKSk7XG4gICAgICAgICAgfVxuICAgICAgICB9KVxuICAgICk7XG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShjb250ZXh0Py5zdGF0ZS5zdGF0dXMgPT09IFwidW5wdWJsaXNoZWRcIiA/IFwiXHU1REYyXHU0RTBCXHU3RUJGXCIgOiBcIlx1NEUwQlx1N0VCRlwiKVxuICAgICAgICAuc2V0SWNvbihcImNsb3VkLW9mZlwiKVxuICAgICAgICAuc2V0V2FybmluZyh0cnVlKVxuICAgICAgICAuc2V0RGlzYWJsZWQoIWNvbnRleHQ/LmNhblVucHVibGlzaClcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIGlmIChjb250ZXh0KSB7XG4gICAgICAgICAgICB2b2lkIHRoaXMucnVuV2l0aE5vdGljZSgoKSA9PiB0aGlzLnVucHVibGlzaEZpbGUoY29udGV4dC5maWxlKSk7XG4gICAgICAgICAgfVxuICAgICAgICB9KVxuICAgICk7XG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShcIlx1OEJCRVx1N0Y2RVwiKVxuICAgICAgICAuc2V0SWNvbihcInNldHRpbmdzXCIpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHRoaXMub3BlblBsdWdpblNldHRpbmdzKCkpXG4gICAgKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShgXHU3MjQ4XHU2NzJDIHYke3RoaXMubWFuaWZlc3QudmVyc2lvbn1gKVxuICAgICAgICAuc2V0SWNvbihcImluZm9cIilcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4gdGhpcy5vcGVuVmVyc2lvbkluZm8oKSlcbiAgICApO1xuICAgIG1lbnUuc2hvd0F0TW91c2VFdmVudChldnQpO1xuICB9XG5cbiAgYWRkQXJ0aWNsZUNvbnRleHRNZW51SXRlbXMobWVudTogTWVudSwgZmlsZTogVEZpbGUpIHtcbiAgICBjb25zdCBjb250ZXh0ID0gdGhpcy5nZXRDYWNoZWRBY3Rpb25Db250ZXh0KGZpbGUpO1xuXG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShjb250ZXh0LnB1Ymxpc2hUaXRsZSlcbiAgICAgICAgLnNldEljb24oXCJjbG91ZC11cGxvYWRcIilcbiAgICAgICAgLnNldERpc2FibGVkKCFjb250ZXh0LmNhblB1Ymxpc2gpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHZvaWQgdGhpcy5ydW5XaXRoTm90aWNlKCgpID0+IHRoaXMucHVibGlzaEZpbGUoY29udGV4dC5maWxlKSkpXG4gICAgKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShcIlx1NjI1M1x1NUYwMFx1N0VCRlx1NEUwQVwiKVxuICAgICAgICAuc2V0SWNvbihcImV4dGVybmFsLWxpbmtcIilcbiAgICAgICAgLnNldERpc2FibGVkKCFjb250ZXh0LmNhbk9wZW5PbmxpbmUpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHZvaWQgdGhpcy5ydW5XaXRoTm90aWNlKCgpID0+IHRoaXMub3BlblB1Ymxpc2hlZFVybEZvckZpbGUoY29udGV4dC5maWxlKSkpXG4gICAgKTtcbiAgICBtZW51LmFkZEl0ZW0oKGl0ZW0pID0+XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZShcIlx1OEJFNlx1NjBDNVwiKVxuICAgICAgICAuc2V0SWNvbihcInNlbmRcIilcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4gdGhpcy5vcGVuQWN0aW9uTW9kYWwoY29udGV4dC5maWxlKSlcbiAgICApO1xuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW1cbiAgICAgICAgLnNldFRpdGxlKFwiXHU2M0QyXHU1MTY1XHU2NTg3XHU3QUUwXHU1QzVFXHU2MDI3XCIpXG4gICAgICAgIC5zZXRJY29uKFwiZmlsZS1wbHVzLTJcIilcbiAgICAgICAgLnNldERpc2FibGVkKCFjb250ZXh0LmNhbkluc2VydFByb3BlcnRpZXMpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHZvaWQgdGhpcy5ydW5XaXRoTm90aWNlKCgpID0+IHRoaXMuZW5zdXJlVGVtcGxhdGVGcm9udG1hdHRlcihjb250ZXh0LmZpbGUpKSlcbiAgICApO1xuICAgIG1lbnUuYWRkU2VwYXJhdG9yKCk7XG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PlxuICAgICAgaXRlbVxuICAgICAgICAuc2V0VGl0bGUoY29udGV4dC5zdGF0ZS5zdGF0dXMgPT09IFwidW5wdWJsaXNoZWRcIiA/IFwiXHU1REYyXHU0RTBCXHU3RUJGXCIgOiBcIlx1NEUwQlx1N0VCRlwiKVxuICAgICAgICAuc2V0SWNvbihcImNsb3VkLW9mZlwiKVxuICAgICAgICAuc2V0V2FybmluZyh0cnVlKVxuICAgICAgICAuc2V0RGlzYWJsZWQoIWNvbnRleHQuY2FuVW5wdWJsaXNoKVxuICAgICAgICAub25DbGljaygoKSA9PiB2b2lkIHRoaXMucnVuV2l0aE5vdGljZSgoKSA9PiB0aGlzLnVucHVibGlzaEZpbGUoY29udGV4dC5maWxlKSkpXG4gICAgKTtcbiAgfVxuXG4gIG9wZW5BY3Rpb25Nb2RhbChmaWxlPzogVEZpbGUgfCBudWxsKSB7XG4gICAgbmV3IEJsb2dBY3Rpb25Nb2RhbCh0aGlzLmFwcCwgdGhpcywgZmlsZSA/PyB0aGlzLmdldEN1cnJlbnRGaWxlKCkpLm9wZW4oKTtcbiAgfVxuXG4gIG9wZW5QbHVnaW5TZXR0aW5ncygpIHtcbiAgICBjb25zdCBpbnRlcm5hbEFwcCA9IHRoaXMuYXBwIGFzIEFwcCAmIHtcbiAgICAgIHNldHRpbmc/OiB7XG4gICAgICAgIG9wZW46ICgpID0+IHZvaWQ7XG4gICAgICAgIG9wZW5UYWJCeUlkPzogKGlkOiBzdHJpbmcpID0+IHZvaWQ7XG4gICAgICB9O1xuICAgIH07XG5cbiAgICBpZiAoIWludGVybmFsQXBwLnNldHRpbmcpIHtcbiAgICAgIG5ldyBOb3RpY2UoXCJcdTVGNTNcdTUyNERcdTczQUZcdTU4ODNcdTRFMERcdTY1MkZcdTYzMDFcdTc2RjRcdTYzQTVcdThERjNcdThGNkNcdTYzRDJcdTRFRjZcdThCQkVcdTdGNkVcdTMwMDJcIik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaW50ZXJuYWxBcHAuc2V0dGluZy5vcGVuKCk7XG4gICAgaW50ZXJuYWxBcHAuc2V0dGluZy5vcGVuVGFiQnlJZD8uKHRoaXMubWFuaWZlc3QuaWQpO1xuICB9XG5cbiAgb3BlblZlcnNpb25JbmZvKCkge1xuICAgIG5ldyBQbHVnaW5WZXJzaW9uTW9kYWwodGhpcy5hcHAsIHRoaXMpLm9wZW4oKTtcbiAgfVxuXG4gIGFzeW5jIHJ1bldpdGhOb3RpY2UoYWN0aW9uOiAoKSA9PiBQcm9taXNlPHZvaWQ+KSB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IGFjdGlvbigpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCBtZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBcIlx1NjcyQVx1NzdFNVx1OTUxOVx1OEJFRlwiO1xuICAgICAgbmV3IE5vdGljZShtZXNzYWdlKTtcbiAgICB9XG4gIH1cblxuICBidWlsZEFwaVVybChwYXRoOiBzdHJpbmcpOiBzdHJpbmcge1xuICAgIHJldHVybiBgJHt0aGlzLnNldHRpbmdzLnNlcnZlclVybC5yZXBsYWNlKC9cXC8kLywgXCJcIil9JHtwYXRofWA7XG4gIH1cblxuICBidWlsZFF1ZXJ5VXJsKHBhdGg6IHN0cmluZywgcGFyYW1zOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmcgfCB1bmRlZmluZWQ+KTogc3RyaW5nIHtcbiAgICBjb25zdCB1cmwgPSBuZXcgVVJMKHRoaXMuYnVpbGRBcGlVcmwocGF0aCkpO1xuXG4gICAgT2JqZWN0LmVudHJpZXMocGFyYW1zKS5mb3JFYWNoKChba2V5LCB2YWx1ZV0pID0+IHtcbiAgICAgIGlmICh2YWx1ZSkge1xuICAgICAgICB1cmwuc2VhcmNoUGFyYW1zLnNldChrZXksIHZhbHVlKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHJldHVybiB1cmwudG9TdHJpbmcoKTtcbiAgfVxuXG4gIGFzeW5jIHBvc3RKc29uPFRSZXNwb25zZT4ocGF0aDogc3RyaW5nLCBwYXlsb2FkOiB1bmtub3duKTogUHJvbWlzZTxUUmVzcG9uc2U+IHtcbiAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IHJlcXVlc3RVcmwoe1xuICAgICAgdXJsOiB0aGlzLmJ1aWxkQXBpVXJsKHBhdGgpLFxuICAgICAgbWV0aG9kOiBcIlBPU1RcIixcbiAgICAgIGhlYWRlcnM6IHtcbiAgICAgICAgXCJDb250ZW50LVR5cGVcIjogXCJhcHBsaWNhdGlvbi9qc29uXCIsXG4gICAgICAgIEF1dGhvcml6YXRpb246IGBCZWFyZXIgJHt0aGlzLnNldHRpbmdzLmFjY2Vzc1Rva2VufWBcbiAgICAgIH0sXG4gICAgICBib2R5OiBKU09OLnN0cmluZ2lmeShwYXlsb2FkKVxuICAgIH0pO1xuXG4gICAgaWYgKHJlc3BvbnNlLnN0YXR1cyA+PSA0MDApIHtcbiAgICAgIGxldCBlcnJvck1lc3NhZ2UgPSByZXNwb25zZS50ZXh0O1xuXG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBwYXJzZWQgPSBKU09OLnBhcnNlKHJlc3BvbnNlLnRleHQpIGFzIEFwaUVycm9yUGF5bG9hZDtcbiAgICAgICAgaWYgKHBhcnNlZC5lcnJvcikge1xuICAgICAgICAgIGVycm9yTWVzc2FnZSA9IHBhcnNlZC5lcnJvcjtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIC8vIEtlZXAgcmF3IHJlc3BvbnNlIHRleHQgd2hlbiBpdCBpcyBub3QgSlNPTi5cbiAgICAgIH1cblxuICAgICAgdGhyb3cgbmV3IEVycm9yKGVycm9yTWVzc2FnZSB8fCBgSFRUUCAke3Jlc3BvbnNlLnN0YXR1c31gKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVzcG9uc2UuanNvbiBhcyBUUmVzcG9uc2U7XG4gIH1cblxuICBhc3luYyBnZXRKc29uV2l0aEF1dGg8VFJlc3BvbnNlPihwYXRoOiBzdHJpbmcsIHBhcmFtczogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgdW5kZWZpbmVkPik6IFByb21pc2U8VFJlc3BvbnNlPiB7XG4gICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCByZXF1ZXN0VXJsKHtcbiAgICAgIHVybDogdGhpcy5idWlsZFF1ZXJ5VXJsKHBhdGgsIHBhcmFtcyksXG4gICAgICBtZXRob2Q6IFwiR0VUXCIsXG4gICAgICBoZWFkZXJzOiB7XG4gICAgICAgIEF1dGhvcml6YXRpb246IGBCZWFyZXIgJHt0aGlzLnNldHRpbmdzLmFjY2Vzc1Rva2VufWBcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGlmIChyZXNwb25zZS5zdGF0dXMgPj0gNDAwKSB7XG4gICAgICBsZXQgZXJyb3JNZXNzYWdlID0gcmVzcG9uc2UudGV4dDtcblxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShyZXNwb25zZS50ZXh0KSBhcyBBcGlFcnJvclBheWxvYWQ7XG4gICAgICAgIGlmIChwYXJzZWQuZXJyb3IpIHtcbiAgICAgICAgICBlcnJvck1lc3NhZ2UgPSBwYXJzZWQuZXJyb3I7XG4gICAgICAgIH1cbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICAvLyBLZWVwIHJhdyByZXNwb25zZSB0ZXh0IHdoZW4gaXQgaXMgbm90IEpTT04uXG4gICAgICB9XG5cbiAgICAgIHRocm93IG5ldyBFcnJvcihlcnJvck1lc3NhZ2UgfHwgYEhUVFAgJHtyZXNwb25zZS5zdGF0dXN9YCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc3BvbnNlLmpzb24gYXMgVFJlc3BvbnNlO1xuICB9XG5cbiAgYXN5bmMgc3luY0ZpbGVTdGF0ZShmaWxlOiBURmlsZSk6IFByb21pc2U8TG9jYWxQb3N0U3RhdGU+IHtcbiAgICBpZiAoIXRoaXMuaXNJbnNpZGVSb290KGZpbGUpKSB7XG4gICAgICByZXR1cm4geyBzdGF0dXM6IFwiZHJhZnRcIiB9O1xuICAgIH1cblxuICAgIGNvbnN0IHJlbW90ZSA9IGF3YWl0IHRoaXMuZ2V0SnNvbldpdGhBdXRoPFJlbW90ZVBvc3RTdGF0dXNSZXNwb25zZT4oXCIvYXBpL3Bvc3RzL3N0YXR1c1wiLCB7XG4gICAgICBzaXRlSWQ6IHRoaXMuc2V0dGluZ3Muc2l0ZUlkLFxuICAgICAgcmVsYXRpdmVGaWxlUGF0aDogdGhpcy5yZWxhdGl2ZVBhdGgoZmlsZSksXG4gICAgICBsb2NhbFJvb3RQYXRoOiBub3JtYWxpemVQYXRoKHRoaXMuc2V0dGluZ3MubG9jYWxSb290UGF0aClcbiAgICB9KTtcbiAgICBjb25zdCBuZXh0U3RhdGU6IExvY2FsUG9zdFN0YXRlID0gcmVtb3RlLmZvdW5kXG4gICAgICA/IHtcbiAgICAgICAgICBwb3N0SWQ6IHJlbW90ZS5pZCxcbiAgICAgICAgICBzdGF0dXM6IHJlbW90ZS5zdGF0dXMgPT09IFwidW5wdWJsaXNoZWRcIiA/IFwidW5wdWJsaXNoZWRcIiA6IFwicHVibGlzaGVkXCIsXG4gICAgICAgICAgbGFzdFB1Ymxpc2hlZEF0OiByZW1vdGUubGFzdFB1Ymxpc2hlZEF0ID8gZm9ybWF0RGF0ZVRpbWUocmVtb3RlLmxhc3RQdWJsaXNoZWRBdCkgOiB1bmRlZmluZWQsXG4gICAgICAgICAgbGFzdFB1Ymxpc2hlZEhhc2g6IHJlbW90ZS5jb250ZW50SGFzaFxuICAgICAgICB9XG4gICAgICA6IHsgc3RhdHVzOiBcImRyYWZ0XCIgfTtcblxuICAgIHRoaXMuZGF0YS5wb3N0c1tmaWxlLnBhdGhdID0gbmV4dFN0YXRlO1xuICAgIGF3YWl0IHRoaXMuc2F2ZUFsbERhdGEoKTtcbiAgICByZXR1cm4gbmV4dFN0YXRlO1xuICB9XG5cbiAgYXN5bmMgZ2V0SnNvbjxUUmVzcG9uc2U+KHBhdGg6IHN0cmluZyk6IFByb21pc2U8VFJlc3BvbnNlPiB7XG4gICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCByZXF1ZXN0VXJsKHtcbiAgICAgIHVybDogdGhpcy5idWlsZEFwaVVybChwYXRoKSxcbiAgICAgIG1ldGhvZDogXCJHRVRcIlxuICAgIH0pO1xuXG4gICAgaWYgKHJlc3BvbnNlLnN0YXR1cyA+PSA0MDApIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihyZXNwb25zZS50ZXh0IHx8IGBIVFRQICR7cmVzcG9uc2Uuc3RhdHVzfWApO1xuICAgIH1cblxuICAgIHJldHVybiByZXNwb25zZS5qc29uIGFzIFRSZXNwb25zZTtcbiAgfVxuXG4gIGFzeW5jIHRlc3RDb25uZWN0aW9uKCkge1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZ2V0SnNvbjxIZWFsdGhSZXNwb25zZT4oXCIvYXBpL2hlYWx0aFwiKTtcblxuICAgIGlmICghcmVzdWx0Lm9rKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXCJcdTY3MERcdTUyQTFcdTdBRUZcdTUwNjVcdTVFQjdcdTY4QzBcdTY3RTVcdTY3MkFcdTkwMUFcdThGQzdcdTMwMDJcIik7XG4gICAgfVxuXG4gICAgbmV3IE5vdGljZShgXHU4RkRFXHU2M0E1XHU2MjEwXHU1MjlGXHVGRjFBJHtyZXN1bHQuc2VydmljZX1gKTtcbiAgfVxuXG4gIGFzeW5jIHB1Ymxpc2hGaWxlKGZpbGU6IFRGaWxlKSB7XG4gICAgaWYgKCF0aGlzLmlzSW5zaWRlUm9vdChmaWxlKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwiXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXHU0RTBEXHU1NzI4IExvY2FsIFJvb3QgUGF0aCBcdTUxODVcdTMwMDJcIik7XG4gICAgfVxuXG4gICAgY29uc3QgY29udGVudCA9IGF3YWl0IHRoaXMuYXBwLnZhdWx0LnJlYWQoZmlsZSk7XG4gICAgY29uc3QgeyBkYXRhIH0gPSBwYXJzZUZyb250bWF0dGVyKGNvbnRlbnQpO1xuXG4gICAgaWYgKCFkYXRhLnRpdGxlKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXCJcdThCRjdcdTUxNDhcdTYzRDJcdTUxNjVcdTY1ODdcdTdBRTBcdTVDNUVcdTYwMjdcdUZGMENcdTYyMTZcdTgxRjNcdTVDMTFcdTg4NjVcdTlGNTAgdGl0bGVcdTMwMDJcIik7XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGN1cnJlbnRIYXNoID0gaGFzaENvbnRlbnQoY29udGVudCk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLnBvc3RKc29uPFB1Ymxpc2hSZXNwb25zZT4oXCIvYXBpL3Bvc3RzL3B1Ymxpc2hcIiwge1xuICAgICAgICBzaXRlSWQ6IHRoaXMuc2V0dGluZ3Muc2l0ZUlkLFxuICAgICAgICB0aXRsZTogZGF0YS50aXRsZSxcbiAgICAgICAgc3VtbWFyeTogZGF0YS5zdW1tYXJ5ID8/IFwiXCIsXG4gICAgICAgIG1hcmtkb3duOiBjb250ZW50LFxuICAgICAgICBjb250ZW50SGFzaDogY3VycmVudEhhc2gsXG4gICAgICAgIHJlbGF0aXZlRmlsZVBhdGg6IHRoaXMucmVsYXRpdmVQYXRoKGZpbGUpLFxuICAgICAgICBsb2NhbFJvb3RQYXRoOiBub3JtYWxpemVQYXRoKHRoaXMuc2V0dGluZ3MubG9jYWxSb290UGF0aClcbiAgICAgIH0pO1xuXG4gICAgICBhd2FpdCB0aGlzLnNldFN0YXRlKGZpbGUsIHtcbiAgICAgICAgcG9zdElkOiByZXN1bHQuaWQsXG4gICAgICAgIHN0YXR1czogXCJwdWJsaXNoZWRcIixcbiAgICAgICAgbGFzdFB1Ymxpc2hlZEF0OiBmb3JtYXREYXRlVGltZShuZXcgRGF0ZSgpKSxcbiAgICAgICAgbGFzdFB1Ymxpc2hlZEhhc2g6IGN1cnJlbnRIYXNoXG4gICAgICB9KTtcblxuICAgICAgbmV3IE5vdGljZShgXHU1M0QxXHU1RTAzXHU2MjEwXHU1MjlGXHVGRjFBJHtyZXN1bHQucHVibGlzaGVkVXJsfWApO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBhd2FpdCB0aGlzLnNldFN0YXRlKGZpbGUsIHsgc3RhdHVzOiBcImZhaWxlZFwiIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgcHVibGlzaEN1cnJlbnROb3RlKCkge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmdldEN1cnJlbnRGaWxlKCk7XG5cbiAgICBpZiAoIWZpbGUpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIlx1NUY1M1x1NTI0RFx1NkNBMVx1NjcwOVx1NkZDMFx1NkQzQlx1NzY4NCBNYXJrZG93biBcdTY1ODdcdTRFRjZcdTMwMDJcIik7XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy5wdWJsaXNoRmlsZShmaWxlKTtcbiAgfVxuXG4gIGFzeW5jIHVucHVibGlzaEZpbGUoZmlsZTogVEZpbGUpIHtcbiAgICBjb25zdCBzdGF0ZSA9IGF3YWl0IHRoaXMuZ2V0RWZmZWN0aXZlU3RhdGUoZmlsZSk7XG4gICAgaWYgKCFzdGF0ZS5wb3N0SWQpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIlx1NUY1M1x1NTI0RFx1NjU4N1x1N0FFMFx1OEZEOFx1NkNBMVx1NjcwOVx1NTNEMVx1NUUwM1x1OEJCMFx1NUY1NVx1MzAwMlwiKTtcbiAgICB9XG5cbiAgICBhd2FpdCB0aGlzLnBvc3RKc29uPHsgaWQ6IHN0cmluZzsgc3RhdHVzOiBzdHJpbmcgfT4oXCIvYXBpL3Bvc3RzL3VucHVibGlzaFwiLCB7XG4gICAgICBpZDogc3RhdGUucG9zdElkXG4gICAgfSk7XG5cbiAgICBhd2FpdCB0aGlzLnNldFN0YXRlKGZpbGUsIHsgc3RhdHVzOiBcInVucHVibGlzaGVkXCIgfSk7XG4gICAgbmV3IE5vdGljZShcIlx1NjU4N1x1N0FFMFx1NURGMlx1NEUwQlx1N0VCRlx1MzAwMlwiKTtcbiAgfVxuXG4gIGFzeW5jIHVucHVibGlzaEN1cnJlbnROb3RlKCkge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmdldEN1cnJlbnRGaWxlKCk7XG5cbiAgICBpZiAoIWZpbGUpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcIlx1NUY1M1x1NTI0RFx1NkNBMVx1NjcwOVx1NkZDMFx1NkQzQlx1NzY4NCBNYXJrZG93biBcdTY1ODdcdTRFRjZcdTMwMDJcIik7XG4gICAgfVxuXG4gICAgYXdhaXQgdGhpcy51bnB1Ymxpc2hGaWxlKGZpbGUpO1xuICB9XG5cbiAgYXN5bmMgb3BlblB1Ymxpc2hlZFVybEZvckZpbGUoZmlsZTogVEZpbGUpIHtcbiAgICBjb25zdCBzdGF0ZSA9IGF3YWl0IHRoaXMuZ2V0RWZmZWN0aXZlU3RhdGUoZmlsZSk7XG4gICAgaWYgKCFzdGF0ZS5wb3N0SWQpIHtcbiAgICAgIG5ldyBOb3RpY2UoXCJcdTVGNTNcdTUyNERcdTY1ODdcdTdBRTBcdThGRDhcdTZDQTFcdTY3MDlcdTdFQkZcdTRFMEFcdTU3MzBcdTU3NDBcdTMwMDJcIik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgd2luZG93Lm9wZW4oYCR7dGhpcy5zZXR0aW5ncy5zZXJ2ZXJVcmx9L3Bvc3RzLyR7ZW5jb2RlVVJJQ29tcG9uZW50KHN0YXRlLnBvc3RJZCl9YCwgXCJfYmxhbmtcIik7XG4gIH1cblxuICBhc3luYyBvcGVuUHVibGlzaGVkVXJsKCkge1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmdldEN1cnJlbnRGaWxlKCk7XG4gICAgaWYgKCFmaWxlKSB7XG4gICAgICBuZXcgTm90aWNlKFwiXHU1RjUzXHU1MjREXHU2Q0ExXHU2NzA5XHU2RkMwXHU2RDNCXHU2NTg3XHU0RUY2XHUzMDAyXCIpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGF3YWl0IHRoaXMub3BlblB1Ymxpc2hlZFVybEZvckZpbGUoZmlsZSk7XG4gIH1cbn1cblxuY2xhc3MgQmxvZ0FjdGlvbk1vZGFsIGV4dGVuZHMgTW9kYWwge1xuICBwbHVnaW46IE9ic2lkaWFuQmxvZ1BsdWdpbjtcbiAgdGFyZ2V0RmlsZTogVEZpbGUgfCBudWxsO1xuXG4gIGNvbnN0cnVjdG9yKGFwcDogQXBwLCBwbHVnaW46IE9ic2lkaWFuQmxvZ1BsdWdpbiwgdGFyZ2V0RmlsZT86IFRGaWxlIHwgbnVsbCkge1xuICAgIHN1cGVyKGFwcCk7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gICAgdGhpcy50YXJnZXRGaWxlID0gdGFyZ2V0RmlsZSA/PyBudWxsO1xuICB9XG5cbiAgb25PcGVuKCkge1xuICAgIHZvaWQgdGhpcy5yZW5kZXIoKTtcbiAgfVxuXG4gIGFzeW5jIHJlbmRlcigpIHtcbiAgICBjb25zdCB7IGNvbnRlbnRFbCB9ID0gdGhpcztcbiAgICBjb250ZW50RWwuZW1wdHkoKTtcbiAgICBjb250ZW50RWwuYWRkQ2xhc3MoXCJvYnNpZGlhbi1ibG9nLWFjdGlvbnNcIik7XG5cbiAgICBjb25zdCBmaWxlID0gdGhpcy50YXJnZXRGaWxlID8/IHRoaXMucGx1Z2luLmdldEN1cnJlbnRGaWxlKCk7XG4gICAgY29uc3QgaGVhZGVyID0gY29udGVudEVsLmNyZWF0ZUVsKFwiaDJcIiwgeyB0ZXh0OiBcIk9ic2lkaWFuIEJsb2cgQWN0aW9uc1wiIH0pO1xuICAgIGhlYWRlci5zdHlsZS5tYXJnaW5Cb3R0b20gPSBcIjhweFwiO1xuXG4gICAgaWYgKCFmaWxlKSB7XG4gICAgICBjb250ZW50RWwuY3JlYXRlRWwoXCJwXCIsIHsgdGV4dDogXCJcdTVGNTNcdTUyNERcdTZDQTFcdTY3MDlcdTZGQzBcdTZEM0JcdTc2ODQgTWFya2Rvd24gXHU2NTg3XHU0RUY2XHUzMDAyXCIgfSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3Qgc3RhdGUgPSBhd2FpdCB0aGlzLnBsdWdpbi5nZXRFZmZlY3RpdmVTdGF0ZShmaWxlKTtcbiAgICBjb25zdCBpblJvb3QgPSB0aGlzLnBsdWdpbi5pc0luc2lkZVJvb3QoZmlsZSk7XG4gICAgY29uc3QgY29udGVudCA9IGF3YWl0IHRoaXMucGx1Z2luLmFwcC52YXVsdC5yZWFkKGZpbGUpO1xuICAgIGNvbnN0IGZyb250bWF0dGVyID0gcGFyc2VGcm9udG1hdHRlcihjb250ZW50KS5kYXRhO1xuICAgIGNvbnN0IGhhc1RpdGxlID0gQm9vbGVhbihmcm9udG1hdHRlci50aXRsZSk7XG4gICAgY29uc3QgaGFzRnJvbnRtYXR0ZXIgPSBPYmplY3Qua2V5cyhmcm9udG1hdHRlcikubGVuZ3RoID4gMDtcbiAgICBjb25zdCBjYW5QdWJsaXNoID0gaW5Sb290ICYmIGhhc1RpdGxlICYmIHN0YXRlLnN0YXR1cyAhPT0gXCJwdWJsaXNoZWRcIjtcbiAgICBjb25zdCBjYW5VbnB1Ymxpc2ggPSBCb29sZWFuKHN0YXRlLnBvc3RJZCkgJiYgc3RhdGUuc3RhdHVzICE9PSBcInVucHVibGlzaGVkXCI7XG4gICAgY29uc3QgY2FuT3Blbk9ubGluZSA9IEJvb2xlYW4oc3RhdGUucG9zdElkKSAmJiBzdGF0ZS5zdGF0dXMgIT09IFwidW5wdWJsaXNoZWRcIjtcbiAgICBjb25zdCBwdWJsaXNoQnV0dG9uVGV4dCA9XG4gICAgICBzdGF0ZS5zdGF0dXMgPT09IFwibW9kaWZpZWRcIlxuICAgICAgICA/IFwiXHU2NkY0XHU2NUIwXHU1M0QxXHU1RTAzXCJcbiAgICAgICAgOiBzdGF0ZS5zdGF0dXMgPT09IFwidW5wdWJsaXNoZWRcIlxuICAgICAgICAgID8gXCJcdTkxQ0RcdTY1QjBcdTUzRDFcdTVFMDNcIlxuICAgICAgICAgIDogc3RhdGUuc3RhdHVzID09PSBcImZhaWxlZFwiXG4gICAgICAgICAgICA/IFwiXHU1MThEXHU2QjIxXHU1M0QxXHU1RTAzXCJcbiAgICAgICAgICAgIDogc3RhdGUuc3RhdHVzID09PSBcInB1Ymxpc2hlZFwiXG4gICAgICAgICAgICAgID8gXCJcdTVERjJcdTUzRDFcdTVFMDNcIlxuICAgICAgICAgICAgICA6IFwiXHU1M0QxXHU1RTAzXCI7XG4gICAgY29uc3QgcHVibGlzaERlc2NyaXB0aW9uID1cbiAgICAgICFpblJvb3RcbiAgICAgICAgPyBcIlx1NUY1M1x1NTI0RFx1NjU4N1x1N0FFMFx1NEUwRFx1NTcyOCBMb2NhbCBSb290IFBhdGggXHU1MTg1XHUzMDAyXCJcbiAgICAgICAgOiAhaGFzVGl0bGVcbiAgICAgICAgICA/IFwiXHU4QkY3XHU1MTQ4XHU2M0QyXHU1MTY1XHU2NTg3XHU3QUUwXHU1QzVFXHU2MDI3XHVGRjBDXHU4MUYzXHU1QzExXHU4ODY1XHU5RjUwIHRpdGxlXHUzMDAyXCJcbiAgICAgICAgICA6IHN0YXRlLnN0YXR1cyA9PT0gXCJwdWJsaXNoZWRcIlxuICAgICAgICAgICAgPyBcIlx1NUY1M1x1NTI0RFx1N0VCRlx1NEUwQVx1NzI0OFx1NjcyQ1x1NURGMlx1N0VDRlx1NjYyRlx1NjcwMFx1NjVCMFx1NzJCNlx1NjAwMVx1MzAwMlwiXG4gICAgICAgICAgICA6IFwiXHU0RTNCXHU1MkE4XHU0RTBBXHU0RjIwXHU1RjUzXHU1MjREXHU3QjE0XHU4QkIwXHU1MjMwIHZhdWx0LWJsb2ctd2ViXHUzMDAyXCI7XG4gICAgY29uc3QgYmFkZ2UgPSBjb250ZW50RWwuY3JlYXRlRGl2KHtcbiAgICAgIGNsczogYG9ic2lkaWFuLWJsb2ctc3RhdHVzLWJhZGdlICR7dG9TdGF0dXNDbGFzcyhzdGF0ZS5zdGF0dXMpfWBcbiAgICB9KTtcbiAgICBiYWRnZS5zZXRUZXh0KHRvU3RhdHVzTGFiZWwoc3RhdGUuc3RhdHVzKSk7XG5cbiAgICBjb250ZW50RWwuY3JlYXRlRWwoXCJwXCIsIHsgdGV4dDogYFx1NUY1M1x1NTI0RFx1NjU4N1x1NEVGNlx1RkYxQSR7ZmlsZS5wYXRofWAgfSk7XG4gICAgY29udGVudEVsLmNyZWF0ZUVsKFwicFwiLCB7XG4gICAgICB0ZXh0OiBgXHU3MkI2XHU2MDAxXHVGRjFBJHt0b1N0YXR1c0xhYmVsKHN0YXRlLnN0YXR1cyl9JHtzdGF0ZS5sYXN0UHVibGlzaGVkQXQgPyBgIFx1MDBCNyBcdTY3MDBcdThGRDFcdTUzRDFcdTVFMDMgJHtzdGF0ZS5sYXN0UHVibGlzaGVkQXR9YCA6IFwiXCJ9YCxcbiAgICAgIGNsczogXCJvYnNpZGlhbi1ibG9nLW11dGVkXCJcbiAgICB9KTtcbiAgICBjb250ZW50RWwuY3JlYXRlRWwoXCJwXCIsIHtcbiAgICAgIHRleHQ6IGluUm9vdFxuICAgICAgICA/IGBcdTVGNTNcdTUyNERcdTY1ODdcdTRFRjZcdTRGNERcdTRFOEVcdTUzNUFcdTVCQTJcdTdBN0FcdTk1RjRcdTUxODVcdUZGMUEke3RoaXMucGx1Z2luLnNldHRpbmdzLmxvY2FsUm9vdFBhdGh9YFxuICAgICAgICA6IGBcdTVGNTNcdTUyNERcdTY1ODdcdTRFRjZcdTRFMERcdTU3MjhcdTUzNUFcdTVCQTJcdTdBN0FcdTk1RjRcdTUxODVcdUZGMUEke3RoaXMucGx1Z2luLnNldHRpbmdzLmxvY2FsUm9vdFBhdGh9YCxcbiAgICAgIGNsczogXCJvYnNpZGlhbi1ibG9nLW11dGVkXCJcbiAgICB9KTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRlbnRFbClcbiAgICAgIC5zZXROYW1lKFwiXHU2M0QyXHU1MTY1XHU2NTg3XHU3QUUwXHU1QzVFXHU2MDI3XCIpXG4gICAgICAuc2V0RGVzYyhoYXNGcm9udG1hdHRlciA/IFwiXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXHU1REYyXHU3RUNGXHU1QjU4XHU1NzI4XHU2NTg3XHU3QUUwXHU1QzVFXHU2MDI3XHUzMDAyXCIgOiBcIlx1NEUzQVx1NUY1M1x1NTI0RFx1NjU4N1x1N0FFMFx1NjNEMlx1NTE2NVx1NjgwN1x1NTFDNlx1NjU4N1x1N0FFMFx1NUM1RVx1NjAyN1x1MzAwMlwiKVxuICAgICAgLmFkZEJ1dHRvbigoYnV0dG9uKSA9PlxuICAgICAgICBidXR0b25cbiAgICAgICAgICAuc2V0QnV0dG9uVGV4dChoYXNGcm9udG1hdHRlciA/IFwiXHU1REYyXHU1QjU4XHU1NzI4XCIgOiBcIlx1NjI2N1x1ODg0Q1wiKVxuICAgICAgICAgIC5zZXREaXNhYmxlZCghaW5Sb290IHx8IGhhc0Zyb250bWF0dGVyKVxuICAgICAgICAgIC5vbkNsaWNrKGFzeW5jICgpID0+IHtcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucnVuQWN0aW9uKCgpID0+IHRoaXMucGx1Z2luLmVuc3VyZVRlbXBsYXRlRnJvbnRtYXR0ZXIoZmlsZSkpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5yZW5kZXIoKTtcbiAgICAgICAgICB9KVxuICAgICAgKTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRlbnRFbClcbiAgICAgIC5zZXROYW1lKFwiXHU1M0QxXHU1RTAzXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXCIpXG4gICAgICAuc2V0RGVzYyhwdWJsaXNoRGVzY3JpcHRpb24pXG4gICAgICAuYWRkQnV0dG9uKChidXR0b24pID0+IHtcbiAgICAgICAgYnV0dG9uLnNldEJ1dHRvblRleHQocHVibGlzaEJ1dHRvblRleHQpLnNldERpc2FibGVkKCFjYW5QdWJsaXNoKTtcblxuICAgICAgICBpZiAoY2FuUHVibGlzaCkge1xuICAgICAgICAgIGJ1dHRvbi5zZXRDdGEoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGJ1dHRvbi5vbkNsaWNrKGFzeW5jICgpID0+IHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnJ1bkFjdGlvbigoKSA9PiB0aGlzLnBsdWdpbi5wdWJsaXNoRmlsZShmaWxlKSk7XG4gICAgICAgICAgYXdhaXQgdGhpcy5yZW5kZXIoKTtcbiAgICAgICAgfSk7XG4gICAgICB9KTtcblxuICAgIG5ldyBTZXR0aW5nKGNvbnRlbnRFbClcbiAgICAgIC5zZXROYW1lKFwiXHU0RTBCXHU3RUJGXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXCIpXG4gICAgICAuc2V0RGVzYyhcIlx1NUMwNlx1NUY1M1x1NTI0RFx1NURGMlx1NTNEMVx1NUUwM1x1NjU4N1x1N0FFMFx1NEVDRVx1NjcwRFx1NTJBMVx1N0FFRlx1NEUwQlx1N0VCRlx1MzAwMlwiKVxuICAgICAgLmFkZEJ1dHRvbigoYnV0dG9uKSA9PiB7XG4gICAgICAgIGJ1dHRvbi5zZXRCdXR0b25UZXh0KFwiXHU0RTBCXHU3RUJGXCIpLnNldERpc2FibGVkKCFjYW5VbnB1Ymxpc2gpO1xuXG4gICAgICAgIGlmIChjYW5VbnB1Ymxpc2gpIHtcbiAgICAgICAgICBidXR0b24uc2V0V2FybmluZygpO1xuICAgICAgICB9XG5cbiAgICAgICAgYnV0dG9uLm9uQ2xpY2soYXN5bmMgKCkgPT4ge1xuICAgICAgICAgIGF3YWl0IHRoaXMucnVuQWN0aW9uKCgpID0+IHRoaXMucGx1Z2luLnVucHVibGlzaEZpbGUoZmlsZSkpO1xuICAgICAgICAgIGF3YWl0IHRoaXMucmVuZGVyKCk7XG4gICAgICAgIH0pO1xuICAgICAgfSk7XG5cbiAgICBuZXcgU2V0dGluZyhjb250ZW50RWwpXG4gICAgICAuc2V0TmFtZShcIlx1NjI1M1x1NUYwMFx1N0VCRlx1NEUwQVx1NjU4N1x1N0FFMFwiKVxuICAgICAgLnNldERlc2MoY2FuT3Blbk9ubGluZSA/IFwiXHU1NzI4XHU2RDRGXHU4OUM4XHU1NjY4XHU0RTJEXHU2MjUzXHU1RjAwXHU1RjUzXHU1MjREXHU2NTg3XHU3QUUwXHUzMDAyXCIgOiBcIlx1NUY1M1x1NTI0RFx1NjU4N1x1N0FFMFx1NkNBMVx1NjcwOVx1NTNFRlx1NjI1M1x1NUYwMFx1NzY4NFx1N0VCRlx1NEUwQVx1OTg3NVx1OTc2Mlx1MzAwMlwiKVxuICAgICAgLmFkZEJ1dHRvbigoYnV0dG9uKSA9PlxuICAgICAgICBidXR0b25cbiAgICAgICAgICAuc2V0QnV0dG9uVGV4dChcIlx1NjI1M1x1NUYwMFwiKVxuICAgICAgICAgIC5zZXREaXNhYmxlZCghY2FuT3Blbk9ubGluZSlcbiAgICAgICAgICAub25DbGljaygoKSA9PiB2b2lkIHRoaXMucGx1Z2luLm9wZW5QdWJsaXNoZWRVcmxGb3JGaWxlKGZpbGUpKVxuICAgICAgKTtcbiAgfVxuXG4gIGFzeW5jIHJ1bkFjdGlvbihhY3Rpb246ICgpID0+IFByb21pc2U8dm9pZD4pIHtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgYWN0aW9uKCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnN0IG1lc3NhZ2UgPSBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFwiXHU2NzJBXHU3N0U1XHU5NTE5XHU4QkVGXCI7XG4gICAgICBuZXcgTm90aWNlKG1lc3NhZ2UpO1xuICAgIH1cbiAgfVxufVxuXG5jbGFzcyBQbHVnaW5WZXJzaW9uTW9kYWwgZXh0ZW5kcyBNb2RhbCB7XG4gIHBsdWdpbjogT2JzaWRpYW5CbG9nUGx1Z2luO1xuXG4gIGNvbnN0cnVjdG9yKGFwcDogQXBwLCBwbHVnaW46IE9ic2lkaWFuQmxvZ1BsdWdpbikge1xuICAgIHN1cGVyKGFwcCk7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gIH1cblxuICBvbk9wZW4oKSB7XG4gICAgY29uc3QgeyBjb250ZW50RWwgfSA9IHRoaXM7XG4gICAgY29udGVudEVsLmVtcHR5KCk7XG4gICAgY29udGVudEVsLmNyZWF0ZUVsKFwiaDJcIiwgeyB0ZXh0OiBcIlx1NjNEMlx1NEVGNlx1NzI0OFx1NjcyQ1x1NEZFMVx1NjA2RlwiIH0pO1xuICAgIGNvbnRlbnRFbC5jcmVhdGVFbChcInBcIiwgeyB0ZXh0OiBgXHU1NDBEXHU3OUYwXHVGRjFBJHt0aGlzLnBsdWdpbi5tYW5pZmVzdC5uYW1lfWAgfSk7XG4gICAgY29udGVudEVsLmNyZWF0ZUVsKFwicFwiLCB7IHRleHQ6IGBcdTcyNDhcdTY3MkNcdUZGMUEke3RoaXMucGx1Z2luLm1hbmlmZXN0LnZlcnNpb259YCB9KTtcbiAgICBjb250ZW50RWwuY3JlYXRlRWwoXCJwXCIsIHsgdGV4dDogYFx1NjNEMlx1NEVGNiBJRFx1RkYxQSR7dGhpcy5wbHVnaW4ubWFuaWZlc3QuaWR9YCB9KTtcbiAgICBjb250ZW50RWwuY3JlYXRlRWwoXCJwXCIsIHsgdGV4dDogYFx1NjcwMFx1NEY0RSBPYnNpZGlhbiBcdTcyNDhcdTY3MkNcdUZGMUEke3RoaXMucGx1Z2luLm1hbmlmZXN0Lm1pbkFwcFZlcnNpb259YCB9KTtcbiAgfVxufVxuXG5jbGFzcyBCbG9nU2V0dGluZ1RhYiBleHRlbmRzIFBsdWdpblNldHRpbmdUYWIge1xuICBwbHVnaW46IE9ic2lkaWFuQmxvZ1BsdWdpbjtcbiAgYWN0aXZlU2VjdGlvbjogXCJnZW5lcmFsXCIgfCBcInJlbW90ZVwiIHwgXCJzeW5jXCIgfCBcIm1lZGlhXCIgfCBcImRlYnVnXCIgPSBcImdlbmVyYWxcIjtcbiAgc2VhcmNoUXVlcnkgPSBcIlwiO1xuICByb290RWw6IEhUTUxFbGVtZW50IHwgbnVsbCA9IG51bGw7XG4gIG5hdkVsOiBIVE1MRWxlbWVudCB8IG51bGwgPSBudWxsO1xuICBwYW5lbEVsOiBIVE1MRWxlbWVudCB8IG51bGwgPSBudWxsO1xuXG4gIGNvbnN0cnVjdG9yKGFwcDogQXBwLCBwbHVnaW46IE9ic2lkaWFuQmxvZ1BsdWdpbikge1xuICAgIHN1cGVyKGFwcCwgcGx1Z2luKTtcbiAgICB0aGlzLnBsdWdpbiA9IHBsdWdpbjtcbiAgfVxuXG4gIGdldFNlY3Rpb25zKCkge1xuICAgIHJldHVybiBbXG4gICAgICB7XG4gICAgICAgIGlkOiBcImdlbmVyYWxcIiBhcyBjb25zdCxcbiAgICAgICAgbGFiZWw6IFwiXHU5MDFBXHU3NTI4XHU4QkJFXHU3RjZFXCIsXG4gICAgICAgIHRpdGxlOiBcIlx1OTAxQVx1NzUyOFx1OEJCRVx1N0Y2RVwiLFxuICAgICAgICBkZXNjcmlwdGlvbjogXCJcdTdCQTFcdTc0MDZcdTY3MkNcdTU3MzBcdTUxODVcdTVCQjlcdTc2RUVcdTVGNTVcdUZGMENcdTRFRTVcdTUzQ0FcdTU0MEVcdTdFRURcdTRGMUFcdTYzMDFcdTdFRURcdTg4NjVcdTUxNDVcdTc2ODRcdTdBRDlcdTcwQjlcdTU3RkFcdTc4NDBcdTkxNERcdTdGNkVcdTMwMDJcIlxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgaWQ6IFwicmVtb3RlXCIgYXMgY29uc3QsXG4gICAgICAgIGxhYmVsOiBcIlx1OEZEQ1x1N0FFRlx1OTE0RFx1N0Y2RVwiLFxuICAgICAgICB0aXRsZTogXCJcdThGRENcdTdBRUZcdTkxNERcdTdGNkVcIixcbiAgICAgICAgZGVzY3JpcHRpb246IFwiXHU5MTREXHU3RjZFXHU2NzBEXHU1MkExXHU3QUVGXHU4RkRFXHU2M0E1XHU0RkUxXHU2MDZGXHVGRjBDXHU1RTc2XHU5QThDXHU4QkMxXHU1RjUzXHU1MjREIEJsb2cgXHU2NzBEXHU1MkExXHU2NjJGXHU1NDI2XHU1M0VGXHU4QkJGXHU5NUVFXHUzMDAyXCJcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIGlkOiBcInN5bmNcIiBhcyBjb25zdCxcbiAgICAgICAgbGFiZWw6IFwiXHU1NDBDXHU2QjY1XHU2M0E3XHU1MjM2XCIsXG4gICAgICAgIHRpdGxlOiBcIlx1NTQwQ1x1NkI2NVx1NjNBN1x1NTIzNlwiLFxuICAgICAgICBkZXNjcmlwdGlvbjogXCJcdTdCQTFcdTc0MDZcdTY1ODdcdTdBRTBcdTcyQjZcdTYwMDFcdTU0MENcdTZCNjVcdTc2ODRcdTU0N0RcdTU0MERcdTdBN0FcdTk1RjRcdTU0OENcdTdBRDlcdTcwQjlcdTdFRjRcdTVFQTZcdTY4MDdcdThCQzZcdTMwMDJcIlxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgaWQ6IFwibWVkaWFcIiBhcyBjb25zdCxcbiAgICAgICAgbGFiZWw6IFwiXHU5NjQ0XHU0RUY2XHU0RTkxXHU5ODg0XHU4OUM4XCIsXG4gICAgICAgIHRpdGxlOiBcIlx1OTY0NFx1NEVGNlx1NEU5MVx1OTg4NFx1ODlDOFwiLFxuICAgICAgICBkZXNjcmlwdGlvbjogXCJcdThGRDlcdTkxQ0NcdTRGMUFcdTdFRTdcdTdFRURcdTYyN0ZcdTYzQTVcdTU2RkVcdTcyNDdcdTRFMEFcdTRGMjBcdTMwMDFcdTk2NDRcdTRFRjZcdTYyNThcdTdCQTFcdTU0OENcdThENDRcdTZFOTBcdTVGMTVcdTc1MjhcdTkxQ0RcdTUxOTlcdTc2RjhcdTUxNzNcdTkxNERcdTdGNkVcdTMwMDJcIlxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgaWQ6IFwiZGVidWdcIiBhcyBjb25zdCxcbiAgICAgICAgbGFiZWw6IFwiXHU4QzAzXHU4QkQ1XCIsXG4gICAgICAgIHRpdGxlOiBcIlx1OEMwM1x1OEJENVx1NEUwRVx1NjVFNVx1NUZEN1wiLFxuICAgICAgICBkZXNjcmlwdGlvbjogXCJcdTY3RTVcdTc3MEJcdTYzRDJcdTRFRjZcdTcyNDhcdTY3MkNcdTMwMDFcdTY1RTVcdTVGRDdcdTg5QzRcdTUyMTJcdTU0OENcdTU0MEVcdTdFRURcdTc2ODRcdThCQ0FcdTY1QURcdTgwRkRcdTUyOUJcdTUxNjVcdTUzRTNcdTMwMDJcIlxuICAgICAgfVxuICAgIF07XG4gIH1cblxuICBnZXRGaWx0ZXJUZXh0KC4uLnBhcnRzOiBBcnJheTxzdHJpbmcgfCB1bmRlZmluZWQ+KSB7XG4gICAgcmV0dXJuIHBhcnRzXG4gICAgICAuZmlsdGVyKChwYXJ0KTogcGFydCBpcyBzdHJpbmcgPT4gQm9vbGVhbihwYXJ0KSlcbiAgICAgIC5qb2luKFwiIFwiKVxuICAgICAgLnRvTG93ZXJDYXNlKCk7XG4gIH1cblxuICBjcmVhdGVTZWFyY2hhYmxlU2V0dGluZyhjb250YWluZXJFbDogSFRNTEVsZW1lbnQsIC4uLnBhcnRzOiBBcnJheTxzdHJpbmcgfCB1bmRlZmluZWQ+KSB7XG4gICAgY29uc3Qgc2V0dGluZyA9IG5ldyBTZXR0aW5nKGNvbnRhaW5lckVsKTtcbiAgICBzZXR0aW5nLnNldHRpbmdFbC5kYXRhc2V0LmZpbHRlclRleHQgPSB0aGlzLmdldEZpbHRlclRleHQoLi4ucGFydHMpO1xuICAgIHJldHVybiBzZXR0aW5nO1xuICB9XG5cbiAgcmVuZGVyU2VhcmNoQmFyKGNvbnRhaW5lckVsOiBIVE1MRWxlbWVudCkge1xuICAgIGNvbnN0IHNlYXJjaFNldHRpbmcgPSBuZXcgU2V0dGluZyhjb250YWluZXJFbCkuc2V0Q2xhc3MoXCJvYnNpZGlhbi1ibG9nLXNldHRpbmdzLXNlYXJjaC1yb3dcIik7XG4gICAgc2VhcmNoU2V0dGluZy5pbmZvRWwucmVtb3ZlKCk7XG4gICAgc2VhcmNoU2V0dGluZy5hZGRTZWFyY2goKHNlYXJjaCkgPT5cbiAgICAgIHNlYXJjaC5zZXRQbGFjZWhvbGRlcihcIlx1NjQxQ1x1N0QyMlx1OTc2Mlx1Njc3Rlx1OEJCRVx1N0Y2RS4uLlwiKS5zZXRWYWx1ZSh0aGlzLnNlYXJjaFF1ZXJ5KS5vbkNoYW5nZSgodmFsdWUpID0+IHtcbiAgICAgICAgdGhpcy5zZWFyY2hRdWVyeSA9IHZhbHVlO1xuICAgICAgICBjb25zdCBwYW5lbEVsID0gdGhpcy5jb250YWluZXJFbC5xdWVyeVNlbGVjdG9yPEhUTUxFbGVtZW50PihcIi5vYnNpZGlhbi1ibG9nLXNldHRpbmdzLXBhbmVsXCIpO1xuICAgICAgICBpZiAocGFuZWxFbCkge1xuICAgICAgICAgIHRoaXMuYXBwbHlTZWFyY2hGaWx0ZXIocGFuZWxFbCk7XG4gICAgICAgIH1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIHJlbmRlclNlY3Rpb25UYWJzKGNvbnRhaW5lckVsOiBIVE1MRWxlbWVudCkge1xuICAgIGNvbnN0IG5hdkVsID0gY29udGFpbmVyRWwuY3JlYXRlRGl2KHsgY2xzOiBcIm9ic2lkaWFuLWJsb2ctc2V0dGluZ3MtbmF2XCIgfSk7XG4gICAgdGhpcy5uYXZFbCA9IG5hdkVsO1xuXG4gICAgdGhpcy5nZXRTZWN0aW9ucygpLmZvckVhY2goKHNlY3Rpb24pID0+IHtcbiAgICAgIGNvbnN0IGJ1dHRvbiA9IG5hdkVsLmNyZWF0ZUVsKFwiYnV0dG9uXCIsIHtcbiAgICAgICAgY2xzOiBgb2JzaWRpYW4tYmxvZy1zZXR0aW5ncy1uYXYtaXRlbSR7dGhpcy5hY3RpdmVTZWN0aW9uID09PSBzZWN0aW9uLmlkID8gXCIgaXMtYWN0aXZlXCIgOiBcIlwifWAsXG4gICAgICAgIHRleHQ6IHNlY3Rpb24ubGFiZWxcbiAgICAgIH0pO1xuICAgICAgYnV0dG9uLnR5cGUgPSBcImJ1dHRvblwiO1xuICAgICAgYnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLmFjdGl2ZVNlY3Rpb24gPT09IHNlY3Rpb24uaWQpIHtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICB0aGlzLmFjdGl2ZVNlY3Rpb24gPSBzZWN0aW9uLmlkO1xuICAgICAgICB0aGlzLnN5bmNUYWJTdGF0ZSgpO1xuICAgICAgICBpZiAodGhpcy5wYW5lbEVsKSB7XG4gICAgICAgICAgdGhpcy5yZW5kZXJQYW5lbCh0aGlzLnBhbmVsRWwpO1xuICAgICAgICB9XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIHN5bmNUYWJTdGF0ZSgpIHtcbiAgICBpZiAoIXRoaXMubmF2RWwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBpdGVtcyA9IEFycmF5LmZyb20odGhpcy5uYXZFbC5xdWVyeVNlbGVjdG9yQWxsPEhUTUxFbGVtZW50PihcIi5vYnNpZGlhbi1ibG9nLXNldHRpbmdzLW5hdi1pdGVtXCIpKTtcbiAgICBpdGVtcy5mb3JFYWNoKChpdGVtLCBpbmRleCkgPT4ge1xuICAgICAgY29uc3Qgc2VjdGlvbiA9IHRoaXMuZ2V0U2VjdGlvbnMoKVtpbmRleF07XG4gICAgICBpdGVtLmNsYXNzTGlzdC50b2dnbGUoXCJpcy1hY3RpdmVcIiwgc2VjdGlvbj8uaWQgPT09IHRoaXMuYWN0aXZlU2VjdGlvbik7XG4gICAgfSk7XG4gIH1cblxuICByZW5kZXJQbGFjZWhvbGRlclNldHRpbmcoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50LCB0aXRsZTogc3RyaW5nLCBkZXNjcmlwdGlvbjogc3RyaW5nLCBiYWRnZSA9IFwiXHU4OUM0XHU1MjEyXHU0RTJEXCIpIHtcbiAgICB0aGlzLmNyZWF0ZVNlYXJjaGFibGVTZXR0aW5nKGNvbnRhaW5lckVsLCB0aXRsZSwgZGVzY3JpcHRpb24sIGJhZGdlKVxuICAgICAgLnNldE5hbWUodGl0bGUpXG4gICAgICAuc2V0RGVzYyhgJHtkZXNjcmlwdGlvbn1cdUZGMDgke2JhZGdlfVx1RkYwOWApO1xuICB9XG5cbiAgcmVuZGVyU2VjdGlvblN1YmhlYWRpbmcoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50LCB0ZXh0OiBzdHJpbmcpIHtcbiAgICBuZXcgU2V0dGluZyhjb250YWluZXJFbCkuc2V0TmFtZSh0ZXh0KS5zZXRIZWFkaW5nKCk7XG4gIH1cblxuICByZW5kZXJHZW5lcmFsU2V0dGluZ3MoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgY29uc3QgbG9jYWxSb290RGVzY3JpcHRpb24gPSB0aGlzLnBsdWdpbi5nZXRFeGlzdGluZ0ZvbGRlcih0aGlzLnBsdWdpbi5zZXR0aW5ncy5sb2NhbFJvb3RQYXRoKVxuICAgICAgPyBgXHU1RjUzXHU1MjREXHU3NkVFXHU1RjU1XHU2NzA5XHU2NTQ4XHVGRjFBJHt0aGlzLnBsdWdpbi5zZXR0aW5ncy5sb2NhbFJvb3RQYXRofWBcbiAgICAgIDogXCJcdTUzRUFcdTY3MDlcdThCRTVcdTc2RUVcdTVGNTVcdTUxODVcdTc2ODQgTWFya2Rvd24gXHU2MjREXHU1MTQxXHU4QkI4XHU1M0QxXHU1RTAzXHUzMDAyXHU1RjUzXHU1MjREXHU1MDNDXHU2NUUwXHU2NTQ4XHU2NUY2XHU4QkY3XHU5MUNEXHU2NUIwXHU5MDA5XHU2MkU5XHU3NkVFXHU1RjU1XHUzMDAyXCI7XG5cbiAgICB0aGlzLmNyZWF0ZVNlYXJjaGFibGVTZXR0aW5nKGNvbnRhaW5lckVsLCBcIkxvY2FsIFJvb3QgUGF0aFwiLCBsb2NhbFJvb3REZXNjcmlwdGlvbiwgdGhpcy5wbHVnaW4uc2V0dGluZ3MubG9jYWxSb290UGF0aClcbiAgICAgIC5zZXROYW1lKFwiTG9jYWwgUm9vdCBQYXRoXCIpXG4gICAgICAuc2V0RGVzYyhsb2NhbFJvb3REZXNjcmlwdGlvbilcbiAgICAgIC5hZGRUZXh0KCh0ZXh0KSA9PlxuICAgICAgICB0ZXh0LnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLmxvY2FsUm9vdFBhdGgpLm9uQ2hhbmdlKGFzeW5jICh2YWx1ZSkgPT4ge1xuICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLmxvY2FsUm9vdFBhdGggPSBub3JtYWxpemVQYXRoKHZhbHVlLnRyaW0oKSk7XG4gICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgdGhpcy5kaXNwbGF5KCk7XG4gICAgICAgIH0pXG4gICAgICApXG4gICAgICAuYWRkQnV0dG9uKChidXR0b24pID0+XG4gICAgICAgIGJ1dHRvbi5zZXRCdXR0b25UZXh0KFwiXHU5MDA5XHU2MkU5XHU3NkVFXHU1RjU1XCIpLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIG5ldyBGb2xkZXJTZWxlY3RNb2RhbCh0aGlzLmFwcCwgdGhpcy5wbHVnaW4sIGFzeW5jIChmb2xkZXIpID0+IHtcbiAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNldExvY2FsUm9vdFBhdGgoZm9sZGVyLnBhdGgpO1xuICAgICAgICAgICAgICBuZXcgTm90aWNlKGBcdTVERjJcdThCQkVcdTdGNkUgTG9jYWwgUm9vdCBQYXRoXHVGRjFBJHtmb2xkZXIucGF0aH1gKTtcbiAgICAgICAgICAgICAgdGhpcy5kaXNwbGF5KCk7XG4gICAgICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgICBjb25zdCBtZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBcIlx1OEJCRVx1N0Y2RVx1NTkzMVx1OEQyNVwiO1xuICAgICAgICAgICAgICBuZXcgTm90aWNlKG1lc3NhZ2UpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH0pLm9wZW4oKTtcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICB0aGlzLnJlbmRlclBsYWNlaG9sZGVyU2V0dGluZyhjb250YWluZXJFbCwgXCJcdTdBRDlcdTcwQjlcdTRGRTFcdTYwNkZcIiwgXCJcdTU0MEVcdTdFRURcdTc1MjhcdTRFOEVcdTkxNERcdTdGNkVcdTdBRDlcdTcwQjlcdTU0MERcdTc5RjBcdTMwMDFcdTdCODBcdTRFQ0JcdTMwMDFcdTU5MzRcdTUwQ0ZcdTU0OENcdTdBRDlcdTcwQjlcdTdFQTdcdTVDNTVcdTc5M0FcdTRGRTFcdTYwNkZcdTMwMDJcIik7XG4gICAgdGhpcy5yZW5kZXJQbGFjZWhvbGRlclNldHRpbmcoY29udGFpbmVyRWwsIFwiXHU0RTJBXHU0RUJBXHU4RDQ0XHU2NTk5XCIsIFwiXHU1NDBFXHU3RUVEXHU3NTI4XHU0RThFXHU5MTREXHU3RjZFXHU0RjVDXHU4MDA1XHU2NjM1XHU3OUYwXHUzMDAxXHU3OTNFXHU0RUE0XHU5NEZFXHU2M0E1XHUzMDAxXHU1OTM0XHU1MENGXHU1NDhDXHU1MTczXHU0RThFXHU5ODc1XHU1QzU1XHU3OTNBXHU0RkUxXHU2MDZGXHUzMDAyXCIpO1xuICAgIHRoaXMucmVuZGVyUGxhY2Vob2xkZXJTZXR0aW5nKGNvbnRhaW5lckVsLCBcIlx1OUVEOFx1OEJBNFx1NTNEMVx1NUUwM1x1OTAwOVx1OTg3OVwiLCBcIlx1NTQwRVx1N0VFRFx1NzUyOFx1NEU4RVx1OTE0RFx1N0Y2RVx1OUVEOFx1OEJBNFx1NTNFRlx1ODlDMVx1NjAyN1x1MzAwMVx1OEJDNFx1OEJCQVx1NUYwMFx1NTE3M1x1NTQ4Q1x1NjU4N1x1N0FFMFx1NUM1RVx1NjAyN1x1OUVEOFx1OEJBNFx1NTAzQ1x1MzAwMlwiKTtcblxuICAgIHRoaXMucmVuZGVyU2VjdGlvblN1YmhlYWRpbmcoY29udGFpbmVyRWwsIFwiXHU1RTJFXHU1MkE5XHU0RTBFXHU2NTJGXHU2MzAxXCIpO1xuXG4gICAgdGhpcy5jcmVhdGVTZWFyY2hhYmxlU2V0dGluZyhjb250YWluZXJFbCwgXCJcdTYzRDJcdTRFRjZcdTcyNDhcdTY3MkNcIiwgXCJcdTY3RTVcdTc3MEJcdTVGNTNcdTUyNERcdTYzRDJcdTRFRjZcdTcyNDhcdTY3MkNcdTMwMDFcdTYzRDJcdTRFRjYgSUQgXHU0RTBFXHU1MTdDXHU1QkI5XHU2MDI3XHU0RkUxXHU2MDZGXHUzMDAyXCIpXG4gICAgICAuc2V0TmFtZShcIlx1NjNEMlx1NEVGNlx1NzI0OFx1NjcyQ1wiKVxuICAgICAgLnNldERlc2MoXCJcdTY3RTVcdTc3MEJcdTVGNTNcdTUyNERcdTYzRDJcdTRFRjZcdTcyNDhcdTY3MkNcdTMwMDFcdTYzRDJcdTRFRjYgSUQgXHU0RTBFXHU1MTdDXHU1QkI5XHU2MDI3XHU0RkUxXHU2MDZGXHUzMDAyXCIpXG4gICAgICAuYWRkQnV0dG9uKChidXR0b24pID0+XG4gICAgICAgIGJ1dHRvbi5zZXRCdXR0b25UZXh0KFwiXHU2N0U1XHU3NzBCXCIpLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIG5ldyBQbHVnaW5WZXJzaW9uTW9kYWwodGhpcy5hcHAsIHRoaXMucGx1Z2luKS5vcGVuKCk7XG4gICAgICAgIH0pXG4gICAgICApO1xuICB9XG5cbiAgcmVuZGVyUmVtb3RlU2V0dGluZ3MoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgdGhpcy5jcmVhdGVTZWFyY2hhYmxlU2V0dGluZyhjb250YWluZXJFbCwgXCJTZXJ2ZXIgVVJMXCIsIFwiXHU0RjhCXHU1OTgyIGh0dHA6Ly8xMjcuMC4wLjE6MzAwMVwiLCB0aGlzLnBsdWdpbi5zZXR0aW5ncy5zZXJ2ZXJVcmwpXG4gICAgICAuc2V0TmFtZShcIlNlcnZlciBVUkxcIilcbiAgICAgIC5zZXREZXNjKFwiXHU0RjhCXHU1OTgyIGh0dHA6Ly8xMjcuMC4wLjE6MzAwMVwiKVxuICAgICAgLmFkZFRleHQoKHRleHQpID0+XG4gICAgICAgIHRleHRcbiAgICAgICAgICAuc2V0UGxhY2Vob2xkZXIoXCJodHRwOi8vMTI3LjAuMC4xOjMwMDFcIilcbiAgICAgICAgICAuc2V0VmFsdWUodGhpcy5wbHVnaW4uc2V0dGluZ3Muc2VydmVyVXJsKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLnNlcnZlclVybCA9IHZhbHVlLnRyaW0oKTtcbiAgICAgICAgICAgIGF3YWl0IHRoaXMucGx1Z2luLnNhdmVTZXR0aW5ncygpO1xuICAgICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgdGhpcy5jcmVhdGVTZWFyY2hhYmxlU2V0dGluZyhjb250YWluZXJFbCwgXCJBY2Nlc3MgVG9rZW5cIiwgXCJcdTRFMEVcdTY3MERcdTUyQTFcdTdBRUYgUFVCTElTSF9UT0tFTiBcdTRGRERcdTYzMDFcdTRFMDBcdTgxRjRcdTMwMDJcIiwgdGhpcy5wbHVnaW4uc2V0dGluZ3MuYWNjZXNzVG9rZW4pXG4gICAgICAuc2V0TmFtZShcIkFjY2VzcyBUb2tlblwiKVxuICAgICAgLnNldERlc2MoXCJcdTRFMEVcdTY3MERcdTUyQTFcdTdBRUYgUFVCTElTSF9UT0tFTiBcdTRGRERcdTYzMDFcdTRFMDBcdTgxRjRcdTMwMDJcIilcbiAgICAgIC5hZGRUZXh0KCh0ZXh0KSA9PlxuICAgICAgICB0ZXh0XG4gICAgICAgICAgLnNldFBsYWNlaG9sZGVyKFwiZGV2LXRva2VuXCIpXG4gICAgICAgICAgLnNldFZhbHVlKHRoaXMucGx1Z2luLnNldHRpbmdzLmFjY2Vzc1Rva2VuKVxuICAgICAgICAgIC5vbkNoYW5nZShhc3luYyAodmFsdWUpID0+IHtcbiAgICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLmFjY2Vzc1Rva2VuID0gdmFsdWUudHJpbSgpO1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5wbHVnaW4uc2F2ZVNldHRpbmdzKCk7XG4gICAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICB0aGlzLmNyZWF0ZVNlYXJjaGFibGVTZXR0aW5nKGNvbnRhaW5lckVsLCBcIlx1NkQ0Qlx1OEJENVx1OEZERVx1NjNBNVwiLCBcIlx1OUE4Q1x1OEJDMVx1NUY1M1x1NTI0RCBTZXJ2ZXIgVVJMIFx1NjYyRlx1NTQyNlx1NTNFRlx1OEJCRlx1OTVFRVx1MzAwMlwiKVxuICAgICAgLnNldE5hbWUoXCJcdTZENEJcdThCRDVcdThGREVcdTYzQTVcIilcbiAgICAgIC5zZXREZXNjKFwiXHU5QThDXHU4QkMxXHU1RjUzXHU1MjREIFNlcnZlciBVUkwgXHU2NjJGXHU1NDI2XHU1M0VGXHU4QkJGXHU5NUVFXHUzMDAyXCIpXG4gICAgICAuYWRkQnV0dG9uKChidXR0b24pID0+XG4gICAgICAgIGJ1dHRvbi5zZXRCdXR0b25UZXh0KFwiXHU2RDRCXHU4QkQ1XHU4RkRFXHU2M0E1XCIpLm9uQ2xpY2soYXN5bmMgKCkgPT4ge1xuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICBhd2FpdCB0aGlzLnBsdWdpbi50ZXN0Q29ubmVjdGlvbigpO1xuICAgICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgICBjb25zdCBtZXNzYWdlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBcIlx1OEZERVx1NjNBNVx1NTkzMVx1OEQyNVwiO1xuICAgICAgICAgICAgbmV3IE5vdGljZShtZXNzYWdlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pXG4gICAgICApO1xuICB9XG5cbiAgcmVuZGVyU3luY1NldHRpbmdzKGNvbnRhaW5lckVsOiBIVE1MRWxlbWVudCkge1xuICAgIHRoaXMuY3JlYXRlU2VhcmNoYWJsZVNldHRpbmcoY29udGFpbmVyRWwsIFwiU2l0ZSBJRFwiLCBcIlx1NTM1NVx1N0FEOVx1NzBCOVx1NTczQVx1NjY2Rlx1NTNFRlx1NEVFNVx1NEZERFx1NjMwMVx1OUVEOFx1OEJBNFx1NTAzQ1x1MzAwMlwiLCB0aGlzLnBsdWdpbi5zZXR0aW5ncy5zaXRlSWQsIFwiXHU3MkI2XHU2MDAxXHU1NDBDXHU2QjY1XCIpXG4gICAgICAuc2V0TmFtZShcIlNpdGUgSURcIilcbiAgICAgIC5zZXREZXNjKFwiXHU1MzU1XHU3QUQ5XHU3MEI5XHU1NzNBXHU2NjZGXHU1M0VGXHU0RUU1XHU0RkREXHU2MzAxXHU5RUQ4XHU4QkE0XHU1MDNDXHUzMDAyXCIpXG4gICAgICAuYWRkVGV4dCgodGV4dCkgPT5cbiAgICAgICAgdGV4dC5zZXRWYWx1ZSh0aGlzLnBsdWdpbi5zZXR0aW5ncy5zaXRlSWQpLm9uQ2hhbmdlKGFzeW5jICh2YWx1ZSkgPT4ge1xuICAgICAgICAgIHRoaXMucGx1Z2luLnNldHRpbmdzLnNpdGVJZCA9IHZhbHVlLnRyaW0oKTtcbiAgICAgICAgICBhd2FpdCB0aGlzLnBsdWdpbi5zYXZlU2V0dGluZ3MoKTtcbiAgICAgICAgfSlcbiAgICAgICk7XG5cbiAgICB0aGlzLnJlbmRlclBsYWNlaG9sZGVyU2V0dGluZyhcbiAgICAgIGNvbnRhaW5lckVsLFxuICAgICAgXCJcdTU0MENcdTZCNjVcdThCRjRcdTY2MEVcIixcbiAgICAgIFwiXHU2NTg3XHU3QUUwXHU3MkI2XHU2MDAxXHU0RUU1XHU2NzBEXHU1MkExXHU3QUVGXHU0RTNBXHU1MUM2XHVGRjBDXHU2M0QyXHU0RUY2XHU2NzJDXHU1NzMwXHU0RUM1XHU0RkREXHU3NTU5XHU3RjEzXHU1QjU4XHUzMDAyXHU1RjUzXHU1MjREXHU2MzA5IFNpdGUgSURcdTMwMDFMb2NhbCBSb290IFBhdGggXHU1NDhDXHU3NkY4XHU1QkY5XHU4REVGXHU1Rjg0XHU4RkRCXHU4ODRDXHU1NDBDXHU2QjY1XHUzMDAyXCIsXG4gICAgICBcIlx1OEJGNFx1NjYwRVwiXG4gICAgKTtcbiAgfVxuXG4gIHJlbmRlck1lZGlhU2V0dGluZ3MoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgdGhpcy5yZW5kZXJQbGFjZWhvbGRlclNldHRpbmcoXG4gICAgICBjb250YWluZXJFbCxcbiAgICAgIFwiXHU5NjQ0XHU0RUY2XHU0RTBFXHU1NkZFXHU3MjQ3XCIsXG4gICAgICBcIlx1OEZEOVx1OTFDQ1x1NUMwNlx1NzUyOFx1NEU4RVx1OTE0RFx1N0Y2RVx1NTZGRVx1NzI0N1x1NEUwQVx1NEYyMFx1N0I1Nlx1NzU2NVx1MzAwMVx1OTY0NFx1NEVGNlx1NzZFRVx1NUY1NVx1NjYyMFx1NUMwNFx1MzAwMVx1OEZEQ1x1N0EwQlx1OEQ0NFx1NkU5MFx1NTczMFx1NTc0MFx1NEUwRVx1NUYxNVx1NzUyOFx1OTFDRFx1NTE5OVx1ODlDNFx1NTIxOVx1MzAwMlwiXG4gICAgKTtcbiAgfVxuXG4gIHJlbmRlckRlYnVnU2V0dGluZ3MoY29udGFpbmVyRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgdGhpcy5yZW5kZXJQbGFjZWhvbGRlclNldHRpbmcoXG4gICAgICBjb250YWluZXJFbCxcbiAgICAgIFwiXHU4QzAzXHU4QkQ1XHU0RTBFXHU2NUU1XHU1RkQ3XCIsXG4gICAgICBcIlx1OEZEOVx1OTFDQ1x1NUMwNlx1NzUyOFx1NEU4RVx1NjdFNVx1NzcwQlx1NTNEMVx1NUUwM1x1NjVFNVx1NUZEN1x1MzAwMVx1NTQwQ1x1NkI2NVx1NjVFNVx1NUZEN1x1MzAwMVx1OEJGN1x1NkM0Mlx1N0VEM1x1Njc5Q1x1NTQ4Q1x1OTUxOVx1OEJFRlx1NjM5Mlx1NjdFNVx1NEZFMVx1NjA2Rlx1MzAwMlwiXG4gICAgKTtcblxuICAgIHRoaXMuY3JlYXRlU2VhcmNoYWJsZVNldHRpbmcoY29udGFpbmVyRWwsIFwiXHU2M0QyXHU0RUY2XHU3MjQ4XHU2NzJDXHU0RkUxXHU2MDZGXCIsIFwiXHU2N0U1XHU3NzBCXHU3MjQ4XHU2NzJDXHUzMDAxXHU2M0QyXHU0RUY2IElEIFx1NTQ4Q1x1NjcwMFx1NEY0RVx1NTE3Q1x1NUJCOVx1NzI0OFx1NjcyQ1x1MzAwMlwiKVxuICAgICAgLnNldE5hbWUoXCJcdTYzRDJcdTRFRjZcdTcyNDhcdTY3MkNcdTRGRTFcdTYwNkZcIilcbiAgICAgIC5zZXREZXNjKFwiXHU2N0U1XHU3NzBCXHU3MjQ4XHU2NzJDXHUzMDAxXHU2M0QyXHU0RUY2IElEIFx1NTQ4Q1x1NjcwMFx1NEY0RVx1NTE3Q1x1NUJCOVx1NzI0OFx1NjcyQ1x1MzAwMlwiKVxuICAgICAgLmFkZEJ1dHRvbigoYnV0dG9uKSA9PlxuICAgICAgICBidXR0b24uc2V0QnV0dG9uVGV4dChcIlx1NjI1M1x1NUYwMFwiKS5vbkNsaWNrKCgpID0+IHtcbiAgICAgICAgICBuZXcgUGx1Z2luVmVyc2lvbk1vZGFsKHRoaXMuYXBwLCB0aGlzLnBsdWdpbikub3BlbigpO1xuICAgICAgICB9KVxuICAgICAgKTtcbiAgfVxuXG4gIGFwcGx5U2VhcmNoRmlsdGVyKHBhbmVsRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgY29uc3QgcXVlcnkgPSB0aGlzLnNlYXJjaFF1ZXJ5LnRyaW0oKS50b0xvd2VyQ2FzZSgpO1xuICAgIGNvbnN0IGl0ZW1zID0gQXJyYXkuZnJvbShwYW5lbEVsLnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KFwiLnNldHRpbmctaXRlbVtkYXRhLWZpbHRlci10ZXh0XVwiKSk7XG4gICAgbGV0IHZpc2libGVDb3VudCA9IDA7XG5cbiAgICBpdGVtcy5mb3JFYWNoKChpdGVtRWwpID0+IHtcbiAgICAgIGNvbnN0IG1hdGNoZXMgPSAhcXVlcnkgfHwgKGl0ZW1FbC5kYXRhc2V0LmZpbHRlclRleHQgPz8gXCJcIikuaW5jbHVkZXMocXVlcnkpO1xuICAgICAgaXRlbUVsLmNsYXNzTGlzdC50b2dnbGUoXCJpcy1oaWRkZW5cIiwgIW1hdGNoZXMpO1xuICAgICAgaWYgKG1hdGNoZXMpIHtcbiAgICAgICAgdmlzaWJsZUNvdW50ICs9IDE7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBjb25zdCBlbXB0eVN0YXRlRWwgPSBwYW5lbEVsLnF1ZXJ5U2VsZWN0b3I8SFRNTEVsZW1lbnQ+KFwiLm9ic2lkaWFuLWJsb2ctc2V0dGluZ3MtZW1wdHlcIik7XG4gICAgaWYgKGVtcHR5U3RhdGVFbCkge1xuICAgICAgZW1wdHlTdGF0ZUVsLmNsYXNzTGlzdC50b2dnbGUoXCJpcy1oaWRkZW5cIiwgdmlzaWJsZUNvdW50ID4gMCk7XG4gICAgfVxuICB9XG5cbiAgcmVuZGVyQWN0aXZlU2VjdGlvbihjb250YWluZXJFbDogSFRNTEVsZW1lbnQpIHtcbiAgICBzd2l0Y2ggKHRoaXMuYWN0aXZlU2VjdGlvbikge1xuICAgICAgY2FzZSBcImdlbmVyYWxcIjpcbiAgICAgICAgdGhpcy5yZW5kZXJHZW5lcmFsU2V0dGluZ3MoY29udGFpbmVyRWwpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgXCJyZW1vdGVcIjpcbiAgICAgICAgdGhpcy5yZW5kZXJSZW1vdGVTZXR0aW5ncyhjb250YWluZXJFbCk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSBcInN5bmNcIjpcbiAgICAgICAgdGhpcy5yZW5kZXJTeW5jU2V0dGluZ3MoY29udGFpbmVyRWwpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgXCJtZWRpYVwiOlxuICAgICAgICB0aGlzLnJlbmRlck1lZGlhU2V0dGluZ3MoY29udGFpbmVyRWwpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgXCJkZWJ1Z1wiOlxuICAgICAgICB0aGlzLnJlbmRlckRlYnVnU2V0dGluZ3MoY29udGFpbmVyRWwpO1xuICAgICAgICBicmVhaztcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIGJyZWFrO1xuICAgIH1cbiAgfVxuXG4gIHJlbmRlclBhbmVsKHBhbmVsRWw6IEhUTUxFbGVtZW50KSB7XG4gICAgcGFuZWxFbC5lbXB0eSgpO1xuICAgIHRoaXMucmVuZGVyQWN0aXZlU2VjdGlvbihwYW5lbEVsKTtcbiAgICBwYW5lbEVsLmNyZWF0ZURpdih7XG4gICAgICBjbHM6IFwib2JzaWRpYW4tYmxvZy1zZXR0aW5ncy1lbXB0eSBpcy1oaWRkZW5cIixcbiAgICAgIHRleHQ6IFwiXHU2Q0ExXHU2NzA5XHU1MzM5XHU5MTREXHU1MjMwXHU1RjUzXHU1MjREXHU3QjVCXHU5MDA5XHU2NzYxXHU0RUY2XHU3Njg0XHU4QkJFXHU3RjZFXHU5ODc5XHUzMDAyXCJcbiAgICB9KTtcbiAgICB0aGlzLmFwcGx5U2VhcmNoRmlsdGVyKHBhbmVsRWwpO1xuICB9XG5cbiAgZGlzcGxheSgpOiB2b2lkIHtcbiAgICBjb25zdCB7IGNvbnRhaW5lckVsIH0gPSB0aGlzO1xuICAgIGNvbnRhaW5lckVsLnF1ZXJ5U2VsZWN0b3JBbGwoXCIub2JzaWRpYW4tYmxvZy1zZXR0aW5ncy1yb290XCIpLmZvckVhY2goKGVsZW1lbnQpID0+IGVsZW1lbnQucmVtb3ZlKCkpO1xuICAgIHRoaXMucm9vdEVsID0gY29udGFpbmVyRWwuY3JlYXRlRGl2KHsgY2xzOiBcIm9ic2lkaWFuLWJsb2ctc2V0dGluZ3Mtcm9vdFwiIH0pO1xuICAgIHRoaXMubmF2RWwgPSBudWxsO1xuICAgIHRoaXMucGFuZWxFbCA9IG51bGw7XG5cbiAgICB0aGlzLnJlbmRlclNlYXJjaEJhcih0aGlzLnJvb3RFbCk7XG4gICAgdGhpcy5yZW5kZXJTZWN0aW9uVGFicyh0aGlzLnJvb3RFbCk7XG5cbiAgICBjb25zdCBzZWN0aW9uRWwgPSB0aGlzLnJvb3RFbC5jcmVhdGVEaXYoeyBjbHM6IFwib2JzaWRpYW4tYmxvZy1zZXR0aW5ncy1wYW5lbFwiIH0pO1xuICAgIHRoaXMucGFuZWxFbCA9IHNlY3Rpb25FbDtcbiAgICB0aGlzLnJlbmRlclBhbmVsKHNlY3Rpb25FbCk7XG4gIH1cbn1cblxuY2xhc3MgRm9sZGVyU2VsZWN0TW9kYWwgZXh0ZW5kcyBGdXp6eVN1Z2dlc3RNb2RhbDxURm9sZGVyPiB7XG4gIHBsdWdpbjogT2JzaWRpYW5CbG9nUGx1Z2luO1xuICBvbkNob29zZUZvbGRlcjogKGZvbGRlcjogVEZvbGRlcikgPT4gUHJvbWlzZTx2b2lkPiB8IHZvaWQ7XG5cbiAgY29uc3RydWN0b3IoXG4gICAgYXBwOiBBcHAsXG4gICAgcGx1Z2luOiBPYnNpZGlhbkJsb2dQbHVnaW4sXG4gICAgb25DaG9vc2VGb2xkZXI6IChmb2xkZXI6IFRGb2xkZXIpID0+IFByb21pc2U8dm9pZD4gfCB2b2lkXG4gICkge1xuICAgIHN1cGVyKGFwcCk7XG4gICAgdGhpcy5wbHVnaW4gPSBwbHVnaW47XG4gICAgdGhpcy5vbkNob29zZUZvbGRlciA9IG9uQ2hvb3NlRm9sZGVyO1xuICAgIHRoaXMuc2V0UGxhY2Vob2xkZXIoXCJcdTkwMDlcdTYyRTkgTG9jYWwgUm9vdCBQYXRoIFx1NzZFRVx1NUY1NVwiKTtcbiAgfVxuXG4gIGdldEl0ZW1zKCk6IFRGb2xkZXJbXSB7XG4gICAgcmV0dXJuIHRoaXMucGx1Z2luLmdldEFsbFZhdWx0Rm9sZGVycygpO1xuICB9XG5cbiAgZ2V0SXRlbVRleHQoZm9sZGVyOiBURm9sZGVyKTogc3RyaW5nIHtcbiAgICByZXR1cm4gZm9sZGVyLnBhdGg7XG4gIH1cblxuICBhc3luYyBvbkNob29zZUl0ZW0oZm9sZGVyOiBURm9sZGVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgYXdhaXQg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
