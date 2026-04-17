import {
  App,
  FuzzySuggestModal,
  Menu,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  setIcon,
  TFile,
  TFolder,
  normalizePath,
  requestUrl
} from "obsidian";

interface PublishResponse {
  id: string;
  status: string;
  publishedUrl: string;
}

interface HealthResponse {
  ok: boolean;
  service: string;
  timestamp: string;
}

interface RemotePostStatusResponse {
  found: boolean;
  id?: string;
  status?: "published" | "unpublished";
  lastPublishedAt?: string;
  contentHash?: string;
}

interface BlogPluginSettings {
  serverUrl: string;
  accessToken: string;
  siteId: string;
  localRootPath: string;
}

interface LocalPostState {
  postId?: string;
  status: "draft" | "published" | "modified" | "unpublished" | "failed";
  lastPublishedAt?: string;
  lastPublishedHash?: string;
}

interface PersistedData {
  posts: Record<string, LocalPostState>;
}

interface ApiErrorPayload {
  error?: string;
}

interface ArticleActionContext {
  file: TFile;
  inRoot: boolean;
  hasTitle: boolean;
  hasProperties: boolean;
  state: LocalPostState;
  publishTitle: string;
  canPublish: boolean;
  canUnpublish: boolean;
  canOpenOnline: boolean;
  canInsertProperties: boolean;
}

const DEFAULT_SETTINGS: BlogPluginSettings = {
  serverUrl: "http://127.0.0.1:3001",
  accessToken: "dev-token",
  siteId: "default-site",
  localRootPath: "content/blog"
};

const DEFAULT_DATA: PersistedData = {
  posts: {}
};

function escapeYaml(input: string): string {
  return input.replace(/"/g, '\\"');
}

function parseFrontmatter(content: string): { data: Record<string, string>; body: string } {
  if (!content.startsWith("---\n")) {
    return { data: {}, body: content };
  }

  const end = content.indexOf("\n---\n", 4);
  if (end === -1) {
    return { data: {}, body: content };
  }

  const raw = content.slice(4, end).split("\n");
  const data: Record<string, string> = {};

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

function buildFrontmatter(file: TFile, title?: string): string {
  const today = new Date().toISOString().slice(0, 10);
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

function padDateNumber(value: number): string {
  return String(value).padStart(2, "0");
}

function formatDateTime(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;

  if (Number.isNaN(date.getTime())) {
    return typeof input === "string" ? input : "";
  }

  return [
    `${date.getFullYear()}-${padDateNumber(date.getMonth() + 1)}-${padDateNumber(date.getDate())}`,
    `${padDateNumber(date.getHours())}:${padDateNumber(date.getMinutes())}:${padDateNumber(date.getSeconds())}`
  ].join(" ");
}

function hashContent(input: string): string {
  let hash = 0;

  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) | 0;
  }

  return `h${Math.abs(hash)}`;
}

function toStatusLabel(status: LocalPostState["status"]): string {
  switch (status) {
    case "published":
      return "已发布";
    case "modified":
      return "已修改";
    case "unpublished":
      return "已下线";
    case "failed":
      return "发布失败";
    case "draft":
    default:
      return "未发布";
  }
}

function toStatusClass(status: LocalPostState["status"]): string {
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

function toStatusIcon(status: LocalPostState["status"]): string {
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

export default class ObsidianBlogPlugin extends Plugin {
  settings: BlogPluginSettings = DEFAULT_SETTINGS;
  data: PersistedData = DEFAULT_DATA;
  statusBarEl!: HTMLElement;
  statusBarIconEl!: HTMLElement;
  statusBarTextEl!: HTMLElement;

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
        if (file instanceof TFile && file === this.getCurrentFile()) {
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
    const saved = (await this.loadData()) as { settings?: Partial<BlogPluginSettings>; data?: PersistedData } | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(saved?.settings ?? {}) };
    this.data = { ...DEFAULT_DATA, ...(saved?.data ?? {}) };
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

  getExistingFolder(path: string): TFolder | null {
    const normalized = normalizePath(path).replace(/\/$/, "");
    const target = this.app.vault.getAbstractFileByPath(normalized);
    return target instanceof TFolder ? target : null;
  }

  getAllVaultFolders(): TFolder[] {
    const folders: TFolder[] = [];

    this.app.vault.getAllLoadedFiles().forEach((entry) => {
      if (entry instanceof TFolder && entry.path) {
        folders.push(entry);
      }
    });

    return folders.sort((a, b) => a.path.localeCompare(b.path, "zh-CN"));
  }

  getCurrentFileFolder(): TFolder | null {
    const file = this.getCurrentFile();
    if (!file || !(file.parent instanceof TFolder)) {
      return null;
    }

    return file.parent;
  }

  async setLocalRootPath(path: string) {
    const normalized = normalizePath(path.trim()).replace(/\/$/, "");

    if (!normalized) {
      throw new Error("Local Root Path 不能为空。");
    }

    const folder = this.getExistingFolder(normalized);
    if (!folder) {
      throw new Error("该目录不存在，请从 Vault 中选择已有目录。");
    }

    this.settings.localRootPath = folder.path;
    await this.saveSettings();
  }

  getCurrentFile(): TFile | null {
    const file = this.app.workspace.getActiveFile();
    return file instanceof TFile && file.extension === "md" ? file : null;
  }

  isInsideRoot(file: TFile): boolean {
    const root = normalizePath(this.settings.localRootPath).replace(/\/$/, "");
    return file.path === root || file.path.startsWith(`${root}/`);
  }

  relativePath(file: TFile): string {
    const root = normalizePath(this.settings.localRootPath).replace(/\/$/, "");
    const fullPath = normalizePath(file.path);

    if (fullPath === root) {
      return "";
    }

    if (fullPath.startsWith(`${root}/`)) {
      return fullPath.slice(root.length + 1);
    }

    return fullPath;
  }

  getState(file: TFile): LocalPostState {
    return this.data.posts[file.path] ?? { status: "draft" };
  }

  async cacheEffectiveState(file: TFile, state: LocalPostState) {
    const current = this.data.posts[file.path];

    if (
      current?.postId === state.postId &&
      current?.status === state.status &&
      current?.lastPublishedAt === state.lastPublishedAt &&
      current?.lastPublishedHash === state.lastPublishedHash
    ) {
      return;
    }

    this.data.posts[file.path] = state;
    await this.saveAllData();
  }

  async getEffectiveState(file: TFile): Promise<LocalPostState> {
    let state = this.getState(file);

    try {
      state = await this.syncFileState(file);
    } catch {
      // Fall back to local cache when the service is temporarily unavailable.
    }

    if (state.status !== "published" || !state.lastPublishedHash) {
      return state;
    }

    const content = await this.app.vault.read(file);
    const currentHash = hashContent(content);

    if (currentHash !== state.lastPublishedHash) {
      const nextState = { ...state, status: "modified" as const };
      await this.cacheEffectiveState(file, nextState);
      return nextState;
    }

    await this.cacheEffectiveState(file, state);
    return state;
  }

  async setState(file: TFile, patch: Partial<LocalPostState>) {
    this.data.posts[file.path] = { ...this.getState(file), ...patch };
    await this.saveAllData();
    await this.refreshStatusBar();
  }

  setStatusBarState(statusClass: string | null) {
    this.statusBarEl.removeClass("is-draft", "is-published", "is-modified", "is-unpublished", "is-failed", "is-inactive");

    if (statusClass) {
      this.statusBarEl.addClass(statusClass);
    }
  }

  async refreshStatusBar() {
    const file = this.getCurrentFile();

    if (!file) {
      this.setStatusBarState("is-inactive");
      setIcon(this.statusBarIconEl, "send");
      this.statusBarTextEl.setText("无活动文章");
      return;
    }

    if (!this.isInsideRoot(file)) {
      this.setStatusBarState("is-inactive");
      setIcon(this.statusBarIconEl, "send");
      this.statusBarTextEl.setText("不在博客目录");
      return;
    }

    const state = await this.getEffectiveState(file);
    const label = toStatusLabel(state.status);
    this.setStatusBarState(toStatusClass(state.status));

    setIcon(this.statusBarIconEl, toStatusIcon(state.status));
    this.statusBarTextEl.setText(label);
  }

  async ensureTemplateFrontmatter(file: TFile) {
    if (!this.isInsideRoot(file)) {
      throw new Error("当前文章不在 Local Root Path 内。");
    }

    const content = await this.app.vault.read(file);
    const parsed = parseFrontmatter(content);

    if (Object.keys(parsed.data).length > 0) {
      new Notice("当前文章已经存在文章属性。");
      return;
    }

    const nextContent = `${buildFrontmatter(file)}${content}`;
    await this.app.vault.modify(file, nextContent);
    new Notice("文章属性已插入。");
  }

  getPublishMenuTitle(state: LocalPostState): string {
    switch (state.status) {
      case "modified":
      case "unpublished":
        return "重新发布";
      case "failed":
        return "再次发布";
      case "published":
        return "已发布";
      case "draft":
      default:
        return "发布";
    }
  }

  buildActionContext(file: TFile, state: LocalPostState, hasProperties: boolean, hasTitle: boolean): ArticleActionContext {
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

  async getActionContext(file: TFile): Promise<ArticleActionContext> {
    const [state, content] = await Promise.all([this.getEffectiveState(file), this.app.vault.read(file)]);
    const properties = parseFrontmatter(content).data;
    return this.buildActionContext(file, state, Object.keys(properties).length > 0, Boolean(properties.title));
  }

  getCachedActionContext(file: TFile): ArticleActionContext {
    const properties = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
    const state = this.getState(file);
    return this.buildActionContext(file, state, Object.keys(properties).length > 0, Boolean(properties.title));
  }

  async showRibbonMenu(evt: MouseEvent) {
    const menu = new Menu();
    const currentFile = this.getCurrentFile();
    const context = currentFile ? await this.getActionContext(currentFile) : null;

    menu.setUseNativeMenu(true);
    menu.addItem((item) =>
      item
        .setTitle(context?.publishTitle ?? "发布")
        .setIcon("cloud-upload")
        .setDisabled(!context?.canPublish)
        .onClick(() => {
          if (context) {
            void this.runWithNotice(() => this.publishFile(context.file));
          }
        })
    );
    menu.addItem((item) =>
      item
        .setTitle("打开线上")
        .setIcon("external-link")
        .setDisabled(!context?.canOpenOnline)
        .onClick(() => {
          if (context) {
            void this.runWithNotice(() => this.openPublishedUrlForFile(context.file));
          }
        })
    );
    menu.addItem((item) =>
      item
        .setTitle("详情")
        .setIcon("send")
        .setDisabled(!context)
        .onClick(() => this.openActionModal(context?.file))
    );
    menu.addItem((item) =>
      item
        .setTitle("插入文章属性")
        .setIcon("file-plus-2")
        .setDisabled(!context?.canInsertProperties)
        .onClick(() => {
          if (context) {
            void this.runWithNotice(() => this.ensureTemplateFrontmatter(context.file));
          }
        })
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle(context?.state.status === "unpublished" ? "已下线" : "下线")
        .setIcon("cloud-off")
        .setWarning(true)
        .setDisabled(!context?.canUnpublish)
        .onClick(() => {
          if (context) {
            void this.runWithNotice(() => this.unpublishFile(context.file));
          }
        })
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle("设置")
        .setIcon("settings")
        .onClick(() => this.openPluginSettings())
    );
    menu.addItem((item) =>
      item
        .setTitle(`版本 v${this.manifest.version}`)
        .setIcon("info")
        .onClick(() => this.openVersionInfo())
    );
    menu.showAtMouseEvent(evt);
  }

  addArticleContextMenuItems(menu: Menu, file: TFile) {
    const context = this.getCachedActionContext(file);

    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle(context.publishTitle)
        .setIcon("cloud-upload")
        .setDisabled(!context.canPublish)
        .onClick(() => void this.runWithNotice(() => this.publishFile(context.file)))
    );
    menu.addItem((item) =>
      item
        .setTitle("打开线上")
        .setIcon("external-link")
        .setDisabled(!context.canOpenOnline)
        .onClick(() => void this.runWithNotice(() => this.openPublishedUrlForFile(context.file)))
    );
    menu.addItem((item) =>
      item
        .setTitle("详情")
        .setIcon("send")
        .onClick(() => this.openActionModal(context.file))
    );
    menu.addItem((item) =>
      item
        .setTitle("插入文章属性")
        .setIcon("file-plus-2")
        .setDisabled(!context.canInsertProperties)
        .onClick(() => void this.runWithNotice(() => this.ensureTemplateFrontmatter(context.file)))
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle(context.state.status === "unpublished" ? "已下线" : "下线")
        .setIcon("cloud-off")
        .setWarning(true)
        .setDisabled(!context.canUnpublish)
        .onClick(() => void this.runWithNotice(() => this.unpublishFile(context.file)))
    );
  }

  openActionModal(file?: TFile | null) {
    new BlogActionModal(this.app, this, file ?? this.getCurrentFile()).open();
  }

  openPluginSettings() {
    const internalApp = this.app as App & {
      setting?: {
        open: () => void;
        openTabById?: (id: string) => void;
      };
    };

    if (!internalApp.setting) {
      new Notice("当前环境不支持直接跳转插件设置。");
      return;
    }

    internalApp.setting.open();
    internalApp.setting.openTabById?.(this.manifest.id);
  }

  openVersionInfo() {
    new PluginVersionModal(this.app, this).open();
  }

  async runWithNotice(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知错误";
      new Notice(message);
    }
  }

  buildApiUrl(path: string): string {
    return `${this.settings.serverUrl.replace(/\/$/, "")}${path}`;
  }

  buildQueryUrl(path: string, params: Record<string, string | undefined>): string {
    const url = new URL(this.buildApiUrl(path));

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        url.searchParams.set(key, value);
      }
    });

    return url.toString();
  }

  async postJson<TResponse>(path: string, payload: unknown): Promise<TResponse> {
    const response = await requestUrl({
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
        const parsed = JSON.parse(response.text) as ApiErrorPayload;
        if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch {
        // Keep raw response text when it is not JSON.
      }

      throw new Error(errorMessage || `HTTP ${response.status}`);
    }

    return response.json as TResponse;
  }

  async getJsonWithAuth<TResponse>(path: string, params: Record<string, string | undefined>): Promise<TResponse> {
    const response = await requestUrl({
      url: this.buildQueryUrl(path, params),
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.settings.accessToken}`
      }
    });

    if (response.status >= 400) {
      let errorMessage = response.text;

      try {
        const parsed = JSON.parse(response.text) as ApiErrorPayload;
        if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch {
        // Keep raw response text when it is not JSON.
      }

      throw new Error(errorMessage || `HTTP ${response.status}`);
    }

    return response.json as TResponse;
  }

  async syncFileState(file: TFile): Promise<LocalPostState> {
    if (!this.isInsideRoot(file)) {
      return { status: "draft" };
    }

    const remote = await this.getJsonWithAuth<RemotePostStatusResponse>("/api/posts/status", {
      siteId: this.settings.siteId,
      relativeFilePath: this.relativePath(file),
      localRootPath: normalizePath(this.settings.localRootPath)
    });
    const nextState: LocalPostState = remote.found
      ? {
          postId: remote.id,
          status: remote.status === "unpublished" ? "unpublished" : "published",
          lastPublishedAt: remote.lastPublishedAt ? formatDateTime(remote.lastPublishedAt) : undefined,
          lastPublishedHash: remote.contentHash
        }
      : { status: "draft" };

    this.data.posts[file.path] = nextState;
    await this.saveAllData();
    return nextState;
  }

  async getJson<TResponse>(path: string): Promise<TResponse> {
    const response = await requestUrl({
      url: this.buildApiUrl(path),
      method: "GET"
    });

    if (response.status >= 400) {
      throw new Error(response.text || `HTTP ${response.status}`);
    }

    return response.json as TResponse;
  }

  async testConnection() {
    const result = await this.getJson<HealthResponse>("/api/health");

    if (!result.ok) {
      throw new Error("服务端健康检查未通过。");
    }

    new Notice(`连接成功：${result.service}`);
  }

  async publishFile(file: TFile) {
    if (!this.isInsideRoot(file)) {
      throw new Error("当前文章不在 Local Root Path 内。");
    }

    const content = await this.app.vault.read(file);
    const { data } = parseFrontmatter(content);

    if (!data.title) {
      throw new Error("请先插入文章属性，或至少补齐 title。");
    }

    try {
      const currentHash = hashContent(content);
      const result = await this.postJson<PublishResponse>("/api/posts/publish", {
        siteId: this.settings.siteId,
        title: data.title,
        summary: data.summary ?? "",
        markdown: content,
        contentHash: currentHash,
        relativeFilePath: this.relativePath(file),
        localRootPath: normalizePath(this.settings.localRootPath)
      });

      await this.setState(file, {
        postId: result.id,
        status: "published",
        lastPublishedAt: formatDateTime(new Date()),
        lastPublishedHash: currentHash
      });

      new Notice(`发布成功：${result.publishedUrl}`);
    } catch (error) {
      await this.setState(file, { status: "failed" });
      throw error;
    }
  }

  async publishCurrentNote() {
    const file = this.getCurrentFile();

    if (!file) {
      throw new Error("当前没有激活的 Markdown 文件。");
    }

    await this.publishFile(file);
  }

  async unpublishFile(file: TFile) {
    const state = await this.getEffectiveState(file);
    if (!state.postId) {
      throw new Error("当前文章还没有发布记录。");
    }

    await this.postJson<{ id: string; status: string }>("/api/posts/unpublish", {
      id: state.postId
    });

    await this.setState(file, { status: "unpublished" });
    new Notice("文章已下线。");
  }

  async unpublishCurrentNote() {
    const file = this.getCurrentFile();

    if (!file) {
      throw new Error("当前没有激活的 Markdown 文件。");
    }

    await this.unpublishFile(file);
  }

  async openPublishedUrlForFile(file: TFile) {
    const state = await this.getEffectiveState(file);
    if (!state.postId) {
      new Notice("当前文章还没有线上地址。");
      return;
    }

    window.open(`${this.settings.serverUrl}/posts/${encodeURIComponent(state.postId)}`, "_blank");
  }

  async openPublishedUrl() {
    const file = this.getCurrentFile();
    if (!file) {
      new Notice("当前没有激活文件。");
      return;
    }

    await this.openPublishedUrlForFile(file);
  }
}

class BlogActionModal extends Modal {
  plugin: ObsidianBlogPlugin;
  targetFile: TFile | null;

  constructor(app: App, plugin: ObsidianBlogPlugin, targetFile?: TFile | null) {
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
      contentEl.createEl("p", { text: "当前没有激活的 Markdown 文件。" });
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
    const publishButtonText =
      state.status === "modified"
        ? "更新发布"
        : state.status === "unpublished"
          ? "重新发布"
          : state.status === "failed"
            ? "再次发布"
            : state.status === "published"
              ? "已发布"
              : "发布";
    const publishDescription =
      !inRoot
        ? "当前文章不在 Local Root Path 内。"
        : !hasTitle
          ? "请先插入文章属性，至少补齐 title。"
          : state.status === "published"
            ? "当前线上版本已经是最新状态。"
            : "主动上传当前笔记到 vault-blog-web。";
    const badge = contentEl.createDiv({
      cls: `obsidian-blog-status-badge ${toStatusClass(state.status)}`
    });
    badge.setText(toStatusLabel(state.status));

    contentEl.createEl("p", { text: `当前文件：${file.path}` });
    contentEl.createEl("p", {
      text: `状态：${toStatusLabel(state.status)}${state.lastPublishedAt ? ` · 最近发布 ${state.lastPublishedAt}` : ""}`,
      cls: "obsidian-blog-muted"
    });
    contentEl.createEl("p", {
      text: inRoot
        ? `当前文件位于博客空间内：${this.plugin.settings.localRootPath}`
        : `当前文件不在博客空间内：${this.plugin.settings.localRootPath}`,
      cls: "obsidian-blog-muted"
    });

    new Setting(contentEl)
      .setName("插入文章属性")
      .setDesc(hasFrontmatter ? "当前文章已经存在文章属性。" : "为当前文章插入标准文章属性。")
      .addButton((button) =>
        button
          .setButtonText(hasFrontmatter ? "已存在" : "执行")
          .setDisabled(!inRoot || hasFrontmatter)
          .onClick(async () => {
            await this.runAction(() => this.plugin.ensureTemplateFrontmatter(file));
            await this.render();
          })
      );

    new Setting(contentEl)
      .setName("发布当前文章")
      .setDesc(publishDescription)
      .addButton((button) => {
        button.setButtonText(publishButtonText).setDisabled(!canPublish);

        if (canPublish) {
          button.setCta();
        }

        button.onClick(async () => {
          await this.runAction(() => this.plugin.publishFile(file));
          await this.render();
        });
      });

    new Setting(contentEl)
      .setName("下线当前文章")
      .setDesc("将当前已发布文章从服务端下线。")
      .addButton((button) => {
        button.setButtonText("下线").setDisabled(!canUnpublish);

        if (canUnpublish) {
          button.setWarning();
        }

        button.onClick(async () => {
          await this.runAction(() => this.plugin.unpublishFile(file));
          await this.render();
        });
      });

    new Setting(contentEl)
      .setName("打开线上文章")
      .setDesc(canOpenOnline ? "在浏览器中打开当前文章。" : "当前文章没有可打开的线上页面。")
      .addButton((button) =>
        button
          .setButtonText("打开")
          .setDisabled(!canOpenOnline)
          .onClick(() => void this.plugin.openPublishedUrlForFile(file))
      );
  }

  async runAction(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知错误";
      new Notice(message);
    }
  }
}

class PluginVersionModal extends Modal {
  plugin: ObsidianBlogPlugin;

  constructor(app: App, plugin: ObsidianBlogPlugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "插件版本信息" });
    contentEl.createEl("p", { text: `名称：${this.plugin.manifest.name}` });
    contentEl.createEl("p", { text: `版本：${this.plugin.manifest.version}` });
    contentEl.createEl("p", { text: `插件 ID：${this.plugin.manifest.id}` });
    contentEl.createEl("p", { text: `最低 Obsidian 版本：${this.plugin.manifest.minAppVersion}` });
  }
}

class BlogSettingTab extends PluginSettingTab {
  plugin: ObsidianBlogPlugin;
  activeSection: "general" | "remote" | "sync" | "media" | "debug" = "general";
  searchQuery = "";
  rootEl: HTMLElement | null = null;
  navEl: HTMLElement | null = null;
  panelEl: HTMLElement | null = null;

  constructor(app: App, plugin: ObsidianBlogPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSections() {
    return [
      {
        id: "general" as const,
        label: "通用设置",
        title: "通用设置",
        description: "管理本地内容目录，以及后续会持续补充的站点基础配置。"
      },
      {
        id: "remote" as const,
        label: "远端配置",
        title: "远端配置",
        description: "配置服务端连接信息，并验证当前 Blog 服务是否可访问。"
      },
      {
        id: "sync" as const,
        label: "同步控制",
        title: "同步控制",
        description: "管理文章状态同步的命名空间和站点维度标识。"
      },
      {
        id: "media" as const,
        label: "附件云预览",
        title: "附件云预览",
        description: "这里会继续承接图片上传、附件托管和资源引用重写相关配置。"
      },
      {
        id: "debug" as const,
        label: "调试",
        title: "调试与日志",
        description: "查看插件版本、日志规划和后续的诊断能力入口。"
      }
    ];
  }

  getFilterText(...parts: Array<string | undefined>) {
    return parts
      .filter((part): part is string => Boolean(part))
      .join(" ")
      .toLowerCase();
  }

  createSearchableSetting(containerEl: HTMLElement, ...parts: Array<string | undefined>) {
    const setting = new Setting(containerEl);
    setting.settingEl.dataset.filterText = this.getFilterText(...parts);
    return setting;
  }

  renderSearchBar(containerEl: HTMLElement) {
    const searchSetting = new Setting(containerEl).setClass("obsidian-blog-settings-search-row");
    searchSetting.infoEl.remove();
    searchSetting.addSearch((search) =>
      search.setPlaceholder("搜索面板设置...").setValue(this.searchQuery).onChange((value) => {
        this.searchQuery = value;
        const panelEl = this.containerEl.querySelector<HTMLElement>(".obsidian-blog-settings-panel");
        if (panelEl) {
          this.applySearchFilter(panelEl);
        }
      })
    );
  }

  renderSectionTabs(containerEl: HTMLElement) {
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

    const items = Array.from(this.navEl.querySelectorAll<HTMLElement>(".obsidian-blog-settings-nav-item"));
    items.forEach((item, index) => {
      const section = this.getSections()[index];
      item.classList.toggle("is-active", section?.id === this.activeSection);
    });
  }

  renderPlaceholderSetting(containerEl: HTMLElement, title: string, description: string, badge = "规划中") {
    this.createSearchableSetting(containerEl, title, description, badge)
      .setName(title)
      .setDesc(`${description}（${badge}）`);
  }

  renderSectionSubheading(containerEl: HTMLElement, text: string) {
    new Setting(containerEl).setName(text).setHeading();
  }

  renderGeneralSettings(containerEl: HTMLElement) {
    const localRootDescription = this.plugin.getExistingFolder(this.plugin.settings.localRootPath)
      ? `当前目录有效：${this.plugin.settings.localRootPath}`
      : "只有该目录内的 Markdown 才允许发布。当前值无效时请重新选择目录。";

    this.createSearchableSetting(containerEl, "Local Root Path", localRootDescription, this.plugin.settings.localRootPath)
      .setName("Local Root Path")
      .setDesc(localRootDescription)
      .addText((text) =>
        text.setValue(this.plugin.settings.localRootPath).onChange(async (value) => {
          this.plugin.settings.localRootPath = normalizePath(value.trim());
          await this.plugin.saveSettings();
          this.display();
        })
      )
      .addButton((button) =>
        button.setButtonText("选择目录").onClick(() => {
          new FolderSelectModal(this.app, this.plugin, async (folder) => {
            try {
              await this.plugin.setLocalRootPath(folder.path);
              new Notice(`已设置 Local Root Path：${folder.path}`);
              this.display();
            } catch (error) {
              const message = error instanceof Error ? error.message : "设置失败";
              new Notice(message);
            }
          }).open();
        })
      );

    this.renderPlaceholderSetting(containerEl, "站点信息", "后续用于配置站点名称、简介、头像和站点级展示信息。");
    this.renderPlaceholderSetting(containerEl, "个人资料", "后续用于配置作者昵称、社交链接、头像和关于页展示信息。");
    this.renderPlaceholderSetting(containerEl, "默认发布选项", "后续用于配置默认可见性、评论开关和文章属性默认值。");

    this.renderSectionSubheading(containerEl, "帮助与支持");

    this.createSearchableSetting(containerEl, "插件版本", "查看当前插件版本、插件 ID 与兼容性信息。")
      .setName("插件版本")
      .setDesc("查看当前插件版本、插件 ID 与兼容性信息。")
      .addButton((button) =>
        button.setButtonText("查看").onClick(() => {
          new PluginVersionModal(this.app, this.plugin).open();
        })
      );
  }

  renderRemoteSettings(containerEl: HTMLElement) {
    this.createSearchableSetting(containerEl, "Server URL", "例如 http://127.0.0.1:3001", this.plugin.settings.serverUrl)
      .setName("Server URL")
      .setDesc("例如 http://127.0.0.1:3001")
      .addText((text) =>
        text
          .setPlaceholder("http://127.0.0.1:3001")
          .setValue(this.plugin.settings.serverUrl)
          .onChange(async (value) => {
            this.plugin.settings.serverUrl = value.trim();
            await this.plugin.saveSettings();
          })
      );

    this.createSearchableSetting(containerEl, "Access Token", "与服务端 PUBLISH_TOKEN 保持一致。", this.plugin.settings.accessToken)
      .setName("Access Token")
      .setDesc("与服务端 PUBLISH_TOKEN 保持一致。")
      .addText((text) =>
        text
          .setPlaceholder("dev-token")
          .setValue(this.plugin.settings.accessToken)
          .onChange(async (value) => {
            this.plugin.settings.accessToken = value.trim();
            await this.plugin.saveSettings();
          })
      );

    this.createSearchableSetting(containerEl, "测试连接", "验证当前 Server URL 是否可访问。")
      .setName("测试连接")
      .setDesc("验证当前 Server URL 是否可访问。")
      .addButton((button) =>
        button.setButtonText("测试连接").onClick(async () => {
          try {
            await this.plugin.testConnection();
          } catch (error) {
            const message = error instanceof Error ? error.message : "连接失败";
            new Notice(message);
          }
        })
      );
  }

  renderSyncSettings(containerEl: HTMLElement) {
    this.createSearchableSetting(containerEl, "Site ID", "单站点场景可以保持默认值。", this.plugin.settings.siteId, "状态同步")
      .setName("Site ID")
      .setDesc("单站点场景可以保持默认值。")
      .addText((text) =>
        text.setValue(this.plugin.settings.siteId).onChange(async (value) => {
          this.plugin.settings.siteId = value.trim();
          await this.plugin.saveSettings();
        })
      );

    this.renderPlaceholderSetting(
      containerEl,
      "同步说明",
      "文章状态以服务端为准，插件本地仅保留缓存。当前按 Site ID、Local Root Path 和相对路径进行同步。",
      "说明"
    );
  }

  renderMediaSettings(containerEl: HTMLElement) {
    this.renderPlaceholderSetting(
      containerEl,
      "附件与图片",
      "这里将用于配置图片上传策略、附件目录映射、远程资源地址与引用重写规则。"
    );
  }

  renderDebugSettings(containerEl: HTMLElement) {
    this.renderPlaceholderSetting(
      containerEl,
      "调试与日志",
      "这里将用于查看发布日志、同步日志、请求结果和错误排查信息。"
    );

    this.createSearchableSetting(containerEl, "插件版本信息", "查看版本、插件 ID 和最低兼容版本。")
      .setName("插件版本信息")
      .setDesc("查看版本、插件 ID 和最低兼容版本。")
      .addButton((button) =>
        button.setButtonText("打开").onClick(() => {
          new PluginVersionModal(this.app, this.plugin).open();
        })
      );
  }

  applySearchFilter(panelEl: HTMLElement) {
    const query = this.searchQuery.trim().toLowerCase();
    const items = Array.from(panelEl.querySelectorAll<HTMLElement>(".setting-item[data-filter-text]"));
    let visibleCount = 0;

    items.forEach((itemEl) => {
      const matches = !query || (itemEl.dataset.filterText ?? "").includes(query);
      itemEl.classList.toggle("is-hidden", !matches);
      if (matches) {
        visibleCount += 1;
      }
    });

    const emptyStateEl = panelEl.querySelector<HTMLElement>(".obsidian-blog-settings-empty");
    if (emptyStateEl) {
      emptyStateEl.classList.toggle("is-hidden", visibleCount > 0);
    }
  }

  renderActiveSection(containerEl: HTMLElement) {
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

  renderPanel(panelEl: HTMLElement) {
    panelEl.empty();
    this.renderActiveSection(panelEl);
    panelEl.createDiv({
      cls: "obsidian-blog-settings-empty is-hidden",
      text: "没有匹配到当前筛选条件的设置项。"
    });
    this.applySearchFilter(panelEl);
  }

  display(): void {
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
}

class FolderSelectModal extends FuzzySuggestModal<TFolder> {
  plugin: ObsidianBlogPlugin;
  onChooseFolder: (folder: TFolder) => Promise<void> | void;

  constructor(
    app: App,
    plugin: ObsidianBlogPlugin,
    onChooseFolder: (folder: TFolder) => Promise<void> | void
  ) {
    super(app);
    this.plugin = plugin;
    this.onChooseFolder = onChooseFolder;
    this.setPlaceholder("选择 Local Root Path 目录");
  }

  getItems(): TFolder[] {
    return this.plugin.getAllVaultFolders();
  }

  getItemText(folder: TFolder): string {
    return folder.path;
  }

  async onChooseItem(folder: TFolder): Promise<void> {
    await this.onChooseFolder(folder);
  }
}
