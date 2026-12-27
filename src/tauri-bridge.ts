import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { listen as tauriListen, type EventCallback, type UnlistenFn } from "@tauri-apps/api/event";
import { getLanguage } from "./i18n";
import type {
  AccountKey,
  AccountRecord,
  CommunityQrInfo,
  CueDirectChatRecord,
  CustomProviderRecord,
  ExportSyncBundleResponse,
  ExternalAgentRecord,
  GroupChatMessage,
  GroupChatRecord,
  GroupMemberRole,
  GroupSharedSkill,
  GroupWorkflowMode,
  ImportSyncBundleResponse,
  InstallUpdateOutcome,
  LanSyncShareInfo,
  ManagerSnapshot,
  PromptTemplate,
  ProviderId,
  ProviderInfo,
  ProxyPool,
  ProxyTestResult,
  ScanQrResult,
  SiteAdaptersSnapshot,
  SubscriptionNode,
  UpdateCheckResult,
  WebDavPushResult,
  WebDavTestResult,
} from "./types";

const STORAGE_KEY = "muse_workspace_web_state_v1";

type TauriWindow = Window & {
  __TAURI_INTERNALS__?: {
    invoke?: unknown;
    transformCallback?: unknown;
  };
};

export function isTauriRuntime(): boolean {
  if (typeof window === "undefined") return false;
  const internals = (window as TauriWindow).__TAURI_INTERNALS__;
  return Boolean(internals && typeof internals.invoke === "function" && typeof internals.transformCallback === "function");
}

const listeners = new Map<string, Set<EventCallback<unknown>>>();

function emitWebEvent<T>(eventName: string, payload: T): void {
  const handlers = listeners.get(eventName);
  if (!handlers || handlers.size === 0) return;
  for (const handler of handlers) {
    try {
      handler({
        event: eventName,
        id: Date.now(),
        payload,
      });
    } catch (err) {
      console.error(`[tauri-bridge] listener error for ${eventName}:`, err);
    }
  }
}

function defaultProviders(): ProviderInfo[] {
  return [
    {
      id: "muse",
      name: "Muse · Meta",
      shortName: "Muse",
      enabled: true,
      statusText: "已启用",
      entryUrl: "https://muse.ai/",
      homepageUrl: "https://muse.ai/",
      callbackOrigins: ["https://muse.ai", "https://www.muse.ai"],
      verifiedMethods: ["email", "phone"],
      isCustom: false,
    },
    {
      id: "hark",
      name: "Hark",
      shortName: "Hark",
      enabled: true,
      statusText: "已启用",
      entryUrl: "https://app.hark.com/",
      homepageUrl: "https://hark.com/",
      callbackOrigins: ["https://app.hark.com", "https://hark.com"],
      verifiedMethods: ["email", "phone", "apple"],
      isCustom: false,
    },
    {
      id: "cue",
      name: "Cue · Manus",
      shortName: "Cue",
      enabled: true,
      statusText: "已启用",
      entryUrl: "https://cue.im/",
      homepageUrl: "https://cue.im/",
      callbackOrigins: ["https://cue.im", "https://www.cue.im", "https://manus.im"],
      verifiedMethods: ["email", "google", "apple"],
      isCustom: false,
    },
    {
      id: "xiaodou",
      name: "小豆 · 豆包",
      shortName: "小豆",
      enabled: true,
      statusText: "已启用",
      entryUrl: "https://www.doubao.com/",
      homepageUrl: "https://www.doubao.com/",
      callbackOrigins: ["https://www.doubao.com", "https://doubao.com"],
      verifiedMethods: ["phone", "douyin", "cookie"],
      isCustom: false,
    },
    {
      id: "dot",
      name: "ChatGPT · Dot",
      shortName: "Dot",
      enabled: true,
      statusText: "已启用",
      entryUrl: "https://chatgpt.com/dots",
      homepageUrl: "https://chatgpt.com/dots",
      callbackOrigins: ["https://chatgpt.com", "https://chat.openai.com"],
      verifiedMethods: ["email", "google", "apple", "cookie"],
      isCustom: false,
    },
  ];
}

function buildCustomProviderInfo(rec: CustomProviderRecord): ProviderInfo {
  let origin = rec.entryUrl;
  try {
    origin = new URL(rec.entryUrl).origin;
  } catch {
  }
  return {
    id: rec.id,
    name: rec.name,
    shortName: rec.shortName || rec.name,
    enabled: true,
    statusText: "自定义站点",
    entryUrl: rec.entryUrl,
    homepageUrl: origin,
    callbackOrigins: [origin],
    verifiedMethods: ["email", "cookie"],
    isCustom: true,
  };
}

function createInitialSnapshot(): ManagerSnapshot {
  return {
    platform: "android",
    providers: defaultProviders(),
    accounts: [],
    selectedProviderId: "muse",
    activeAccount: null,
    switchingAccount: null,
    warmAccounts: [],
    lastCommitted: null,
    pendingCleanup: [],
    conflicts: [],
    notice: null,
    modalActive: false,
    settings: {
      minimizeToTray: true,
      globalShortcut: "",
      autoApprove: false,
      isolateSameProxyKeepAlive: false,
      silentSyncIntervalMins: 15,
      enableProtocolTransport: true,
      uiZoomPercent: 100,
      replyNotificationEnabled: true,
      replySoundEnabled: true,
      replySoundPreset: "crystal",
      replySoundVolume: 80,
      replySoundCustomName: null,
      replySoundCustomDataUrl: null,
      notifyOnlyWhenBackground: true,
      relayProxy: {
        enabled: false,
        poolId: null,
        nodeId: null,
        manualUrl: null,
        bypassTun: false,
      },
      webdav: {
        url: "",
        username: "",
        password: "",
        filename: "muse-workspace-sync.json",
        autoSyncEnabled: false,
        autoPullOnStartup: false,
        autoPushIntervalMins: 30,
        autoIncludeProxy: false,
      },
    },
    globalShortcutActive: false,
    globalShortcutError: null,
    groupChats: [],
    activeGroupId: null,
    externalAgents: [],
    cueDirectChats: [],
    proxyPools: [],
    accountErrors: [],
    cueBrowserWaitingUuid: null,
    harkBrowserWaitingUuid: null,
    dotBrowserWaitingUuid: null,
    dotOauthAuthorizeUrl: null,
    officialRelayUrl: null,
    protocolCaptureEnabled: false,
    customProviders: [],
    promptTemplates: [],
  };
}

let webState: ManagerSnapshot | null = null;
let siteAdapterOverrideJson = "";

function cloneSnapshot(s: ManagerSnapshot): ManagerSnapshot {
  return JSON.parse(JSON.stringify(s)) as ManagerSnapshot;
}

function loadWebState(): ManagerSnapshot {
  if (webState) return webState;
  const fallback = createInitialSnapshot();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ManagerSnapshot>;
      const customProviders = Array.isArray(parsed.customProviders) ? parsed.customProviders : [];
      webState = {
        ...fallback,
        ...parsed,
        platform: fallback.platform,
        providers: [...defaultProviders(), ...customProviders.map(buildCustomProviderInfo)],
        settings: {
          ...fallback.settings,
          ...(parsed.settings ?? {}),
        },
        customProviders,
      };
      return webState;
    }
  } catch {
  }
  webState = fallback;
  return webState;
}

function saveWebState(emit = false): ManagerSnapshot {
  const s = loadWebState();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
  }
  const copy = cloneSnapshot(s);
  if (emit) {
    emitWebEvent("manager-state-changed", copy);
  }
  return copy;
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function sameKey(a: AccountKey | null | undefined, b: AccountKey | null | undefined): boolean {
  return Boolean(a && b && a.providerId === b.providerId && a.uuid === b.uuid);
}

function findOrCreateDirectChat(
  state: ManagerSnapshot,
  providerId: ProviderId,
  uuid: string
): CueDirectChatRecord {
  if (!state.cueDirectChats) state.cueDirectChats = [];
  let chat = state.cueDirectChats.find(
    (c) => (c.providerId ?? "cue") === providerId && c.accountUuid === uuid
  );
  if (!chat) {
    chat = {
      providerId,
      accountUuid: uuid,
      activeTopicId: makeId("topic"),
      activeTopicTitle: "New Chat",
      archivedTopics: [],
      messages: [],
    };
    state.cueDirectChats.push(chat);
  }
  return chat;
}

function resolveAccountLabel(state: ManagerSnapshot, key: AccountKey): string {
  if (key.providerId === "api" || key.providerId === "cli") {
    const ext = state.externalAgents.find((e) => e.id === key.uuid);
    return ext ? ext.name : key.uuid;
  }
  const acc = state.accounts.find((a) => a.providerId === key.providerId && a.uuid === key.uuid);
  return acc ? acc.alias : key.uuid;
}

function handleWebInvoke(cmd: string, rawArgs: Record<string, unknown> = {}): unknown {
  const state = loadWebState();
  const args = rawArgs ?? {};

  switch (cmd) {
    case "get_manager_state":
      return cloneSnapshot(state);

    case "select_provider": {
      const providerId = String(args.providerId ?? "muse");
      if (state.providers.some((p) => p.id === providerId)) {
        state.selectedProviderId = providerId;
        state.activeGroupId = null;
      }
      return saveWebState(true);
    }

    case "switch_account": {
      const providerId = String(args.providerId ?? state.selectedProviderId);
      const uuid = String(args.uuid ?? "");
      const key: AccountKey = { providerId, uuid };
      state.activeAccount = key;
      state.activeGroupId = null;
      if (state.providers.some((p) => p.id === providerId)) {
        state.selectedProviderId = providerId;
      }
      if (!state.warmAccounts.some((k) => sameKey(k, key))) {
        state.warmAccounts.push(key);
      }
      state.lastCommitted = key;
      return saveWebState(true);
    }

    case "add_account": {
      const providerId = String(args.providerId ?? state.selectedProviderId);
      const existingCount = state.accounts.filter((a) => a.providerId === providerId).length;
      const aliasInput = String(args.alias ?? "").trim();
      const provider = state.providers.find((p) => p.id === providerId);
      const alias = aliasInput || `${provider?.shortName ?? providerId} #${existingCount + 1}`;
      const uuid = makeId("acc");
      const proxyUrl = String(args.proxyUrl ?? "").trim() || null;
      const proxyPoolId = String(args.proxyPoolId ?? "").trim() || null;
      const proxyPoolNodeId = String(args.proxyPoolNodeId ?? "").trim() || null;
      const timezone = String(args.timezone ?? "").trim() || null;
      const hasCookies = Boolean(String(args.rawCookies ?? "").trim());

      const record: AccountRecord = {
        providerId,
        uuid,
        alias,
        createdAtMs: Date.now(),
        autoAlias: aliasInput.length === 0,
        proxyUrl,
        proxyViaRelay: Boolean(args.proxyViaRelay),
        proxyPoolId,
        proxyPoolNodeId,
        timezone,
        avatarUrl: null,
        quotaText: null,
        quotaPercent: null,
        quotaDetail: null,
        authState: hasCookies ? "authenticated" : "unknown",
        cookieExpiresAtMs: null,
        cookieSessionOnly: false,
        lightweightChat: providerId === "muse" || providerId === "hark" || providerId === "dot",
      };
      state.accounts.push(record);
      state.selectedProviderId = providerId;
      state.activeAccount = { providerId, uuid };
      state.activeGroupId = null;
      state.warmAccounts.push({ providerId, uuid });
      return saveWebState(true);
    }

    case "rename_account": {
      const providerId = String(args.providerId ?? "");
      const uuid = String(args.uuid ?? "");
      const acc = state.accounts.find((a) => a.providerId === providerId && a.uuid === uuid);
      if (acc) {
        const alias = String(args.alias ?? "").trim();
        if (alias) {
          acc.alias = alias;
          acc.autoAlias = false;
        }
        if ("proxyUrl" in args) acc.proxyUrl = String(args.proxyUrl ?? "").trim() || null;
        if ("timezone" in args) acc.timezone = String(args.timezone ?? "").trim() || null;
        if ("proxyPoolId" in args) acc.proxyPoolId = String(args.proxyPoolId ?? "").trim() || null;
        if ("proxyPoolNodeId" in args) acc.proxyPoolNodeId = String(args.proxyPoolNodeId ?? "").trim() || null;
        if ("proxyViaRelay" in args) acc.proxyViaRelay = Boolean(args.proxyViaRelay);
      }
      return saveWebState(true);
    }

    case "remove_account": {
      const providerId = String(args.providerId ?? "");
      const uuid = String(args.uuid ?? "");
      const target: AccountKey = { providerId, uuid };
      state.accounts = state.accounts.filter((a) => !(a.providerId === providerId && a.uuid === uuid));
      state.warmAccounts = state.warmAccounts.filter((k) => !sameKey(k, target));
      if (sameKey(state.activeAccount, target)) {
        const next = state.accounts.find((a) => a.providerId === providerId) ?? state.accounts[0] ?? null;
        state.activeAccount = next ? { providerId: next.providerId, uuid: next.uuid } : null;
      }
      for (const group of state.groupChats) {
        group.members = group.members.filter((m) => !sameKey(m, target));
      }
      return saveWebState(true);
    }

    case "reorder_accounts": {
      const providerId = String(args.providerId ?? "");
      const orderedUuids = Array.isArray(args.orderedUuids) ? (args.orderedUuids as string[]) : [];
      const orderMap = new Map(orderedUuids.map((id, idx) => [id, idx]));
      const others = state.accounts.filter((a) => a.providerId !== providerId);
      const group = state.accounts
        .filter((a) => a.providerId === providerId)
        .sort((a, b) => (orderMap.get(a.uuid) ?? 9999) - (orderMap.get(b.uuid) ?? 9999));
      state.accounts = [...others, ...group];
      return saveWebState(true);
    }

    case "clear_account_data": {
      const providerId = String(args.providerId ?? "");
      const uuid = String(args.uuid ?? "");
      const acc = state.accounts.find((a) => a.providerId === providerId && a.uuid === uuid);
      if (acc) {
        acc.authState = "logged_out";
        acc.quotaText = null;
        acc.quotaPercent = null;
        acc.quotaDetail = null;
      }
      return saveWebState(true);
    }

    case "reload_account":
    case "refresh_cue_account_status":
    case "check_xiaodou_login_status":
    case "trigger_quota_sync": {
      return saveWebState(true);
    }

    case "set_account_lightweight_chat": {
      const providerId = String(args.providerId ?? "");
      const uuid = String(args.uuid ?? "");
      const acc = state.accounts.find((a) => a.providerId === providerId && a.uuid === uuid);
      if (acc) {
        acc.lightweightChat = Boolean(args.enabled);
      }
      return saveWebState(true);
    }

    case "import_account_cookies":
    case "import_cue_token_or_cookies": {
      const providerId = String(args.providerId ?? "cue");
      const uuid = String(args.uuid ?? "");
      const acc = state.accounts.find((a) => a.providerId === providerId && a.uuid === uuid);
      if (acc) {
        acc.authState = "authenticated";
      }
      state.notice = "Web preview: cookies saved locally in session state.";
      return saveWebState(true);
    }

    case "logout_cue_account":
    case "logout_xiaodou_account":
    case "logout_dot_account": {
      const providerId =
        cmd === "logout_cue_account" ? "cue" : cmd === "logout_xiaodou_account" ? "xiaodou" : "dot";
      const uuid = String(args.uuid ?? "");
      const acc = state.accounts.find((a) => a.providerId === providerId && a.uuid === uuid);
      if (acc) acc.authState = "logged_out";
      return saveWebState(true);
    }

    case "start_cue_browser_login":
    case "start_dot_browser_login":
    case "open_xiaodou_sso_login":
    case "reopen_hark_browser_login":
    case "complete_dot_oauth_callback": {
      state.notice = "Native browser login is only available in the desktop/mobile Tauri build.";
      return saveWebState(true);
    }

    case "cancel_cue_browser_waiting":
      state.cueBrowserWaitingUuid = null;
      return saveWebState(true);
    case "cancel_hark_browser_waiting":
      state.harkBrowserWaitingUuid = null;
      return saveWebState(true);
    case "cancel_dot_browser_login":
      state.dotBrowserWaitingUuid = null;
      state.dotOauthAuthorizeUrl = null;
      return saveWebState(true);

    case "send_direct_message": {
      const providerId = String(args.providerId ?? "muse");
      const uuid = String(args.uuid ?? "");
      const content = String(args.content ?? "").trim();
      if (!content) return saveWebState(false);
      const chat = findOrCreateDirectChat(state, providerId, uuid);
      const now = Date.now();
      const userMsg: GroupChatMessage = {
        id: makeId("msg"),
        role: "user",
        sender: null,
        senderName: "You",
        content,
        createdAtMs: now,
        status: "done",
        targets: [{ providerId, uuid }],
        error: null,
      };
      const replyMsg: GroupChatMessage = {
        id: makeId("msg"),
        role: "assistant",
        sender: { providerId, uuid },
        senderName: resolveAccountLabel(state, { providerId, uuid }),
        content:
          "Web preview mode is active. Live provider messaging requires the desktop or Android Tauri runtime with native session cookies.",
        createdAtMs: now + 1,
        status: "done",
        targets: [],
        error: null,
      };
      chat.messages.push(userMsg, replyMsg);
      if (!chat.activeTopicTitle || chat.activeTopicTitle === "New Chat") {
        chat.activeTopicTitle = content.slice(0, 32);
      }
      return saveWebState(true);
    }

    case "clear_direct_chat": {
      const providerId = String(args.providerId ?? "cue");
      const uuid = String(args.uuid ?? "");
      const chat = findOrCreateDirectChat(state, providerId, uuid);
      if (chat.messages.length > 0) {
        const archived = chat.archivedTopics ?? [];
        archived.unshift({
          id: chat.activeTopicId || makeId("topic"),
          title: chat.activeTopicTitle || "Archived Topic",
          updatedAtMs: Date.now(),
          messages: [...chat.messages],
        });
        chat.archivedTopics = archived.slice(0, 20);
      }
      chat.activeTopicId = makeId("topic");
      chat.activeTopicTitle = "New Chat";
      chat.messages = [];
      return saveWebState(true);
    }

    case "switch_direct_chat_topic": {
      const providerId = String(args.providerId ?? "cue");
      const uuid = String(args.uuid ?? "");
      const topicId = String(args.topicId ?? "");
      const chat = findOrCreateDirectChat(state, providerId, uuid);
      const topics = chat.archivedTopics ?? [];
      const idx = topics.findIndex((t) => t.id === topicId);
      if (idx >= 0) {
        const chosen = topics[idx];
        const prev =
          chat.messages.length > 0
            ? {
                id: chat.activeTopicId || makeId("topic"),
                title: chat.activeTopicTitle || "Previous Topic",
                updatedAtMs: Date.now(),
                messages: [...chat.messages],
              }
            : null;
        topics.splice(idx, 1);
        if (prev) topics.unshift(prev);
        chat.activeTopicId = chosen.id;
        chat.activeTopicTitle = chosen.title;
        chat.messages = [...chosen.messages];
        chat.archivedTopics = topics;
      }
      return saveWebState(true);
    }

    case "delete_direct_chat_topic": {
      const providerId = String(args.providerId ?? "cue");
      const uuid = String(args.uuid ?? "");
      const topicId = String(args.topicId ?? "");
      const chat = findOrCreateDirectChat(state, providerId, uuid);
      chat.archivedTopics = (chat.archivedTopics ?? []).filter((t) => t.id !== topicId);
      return saveWebState(true);
    }

    case "cancel_direct_message":
    case "retry_direct_message":
    case "resolve_direct_approval":
    case "sync_cue_agents":
    case "select_cue_agent":
    case "save_cue_custom_role":
    case "delete_cue_custom_role":
      return saveWebState(true);

    case "create_group_chat": {
      const name = String(args.name ?? "").trim() || `Group ${state.groupChats.length + 1}`;
      const members = Array.isArray(args.members) ? (args.members as AccountKey[]) : [];
      const group: GroupChatRecord = {
        id: makeId("grp"),
        name,
        members,
        createdAtMs: Date.now(),
        messages: [],
        sharedContext: "",
        sharedSkills: [],
        memberRoles: [],
        workflowMode: "parallel",
        maxRelayHops: 2,
        threadBindings: [],
      };
      state.groupChats.push(group);
      state.activeGroupId = group.id;
      return saveWebState(true);
    }

    case "update_group_chat": {
      const groupId = String(args.groupId ?? "");
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group) {
        const name = String(args.name ?? "").trim();
        if (name) group.name = name;
        if (Array.isArray(args.members)) group.members = args.members as AccountKey[];
      }
      return saveWebState(true);
    }

    case "delete_group_chat": {
      const groupId = String(args.groupId ?? "");
      state.groupChats = state.groupChats.filter((g) => g.id !== groupId);
      if (state.activeGroupId === groupId) {
        state.activeGroupId = state.groupChats[0]?.id ?? null;
      }
      return saveWebState(true);
    }

    case "select_group_chat": {
      const groupId = args.groupId == null ? null : String(args.groupId);
      state.activeGroupId = groupId;
      return saveWebState(true);
    }

    case "send_group_message": {
      const groupId = String(args.groupId ?? "");
      const content = String(args.content ?? "").trim();
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group && content) {
        const targetMembers = Array.isArray(args.targetMembers) && args.targetMembers.length > 0
          ? (args.targetMembers as AccountKey[])
          : group.members;
        const now = Date.now();
        group.messages.push({
          id: makeId("gmsg"),
          role: "user",
          sender: null,
          senderName: "You",
          content,
          createdAtMs: now,
          status: "done",
          targets: targetMembers,
          error: null,
        });
        for (const [idx, member] of targetMembers.entries()) {
          group.messages.push({
            id: makeId("gmsg"),
            role: "assistant",
            sender: member,
            senderName: resolveAccountLabel(state, member),
            content:
              "Web preview mode: live multi-agent group dispatch runs inside the native Tauri desktop/Android app.",
            createdAtMs: now + idx + 1,
            status: "done",
            targets: [],
            error: null,
          });
        }
      }
      return saveWebState(true);
    }

    case "clear_group_messages": {
      const groupId = String(args.groupId ?? "");
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group) group.messages = [];
      return saveWebState(true);
    }

    case "start_group_new_topic":
    case "reset_group_thread_binding": {
      const groupId = String(args.groupId ?? "");
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group) group.threadBindings = [];
      return saveWebState(true);
    }

    case "update_group_knowledge": {
      const groupId = String(args.groupId ?? "");
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group) {
        group.sharedContext = String(args.sharedContext ?? "");
        if (Array.isArray(args.sharedSkills)) group.sharedSkills = args.sharedSkills as GroupSharedSkill[];
        if (Array.isArray(args.memberRoles)) group.memberRoles = args.memberRoles as GroupMemberRole[];
      }
      return saveWebState(true);
    }

    case "append_group_shared_context": {
      const groupId = String(args.groupId ?? "");
      const snippet = String(args.snippet ?? "").trim();
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group && snippet) {
        group.sharedContext = group.sharedContext ? `${group.sharedContext}\n\n${snippet}` : snippet;
      }
      return saveWebState(true);
    }

    case "update_group_workflow": {
      const groupId = String(args.groupId ?? "");
      const group = state.groupChats.find((g) => g.id === groupId);
      if (group) {
        group.workflowMode = (args.workflowMode as GroupWorkflowMode) || "parallel";
        if (typeof args.maxRelayHops === "number") group.maxRelayHops = args.maxRelayHops;
      }
      return saveWebState(true);
    }

    case "retry_group_message":
    case "sync_group_message_reply":
      return saveWebState(true);

    case "upsert_external_agent": {
      const id = args.id ? String(args.id) : makeId("ext");
      const record: ExternalAgentRecord = {
        id,
        kind: (args.kind as ExternalAgentRecord["kind"]) || "openai_api",
        name: String(args.name ?? "Agent").trim() || "Agent",
        baseUrl: String(args.baseUrl ?? "").trim(),
        apiKey: String(args.apiKey ?? "").trim(),
        model: String(args.model ?? "").trim(),
        command: String(args.command ?? "").trim(),
        args: Array.isArray(args.args) ? (args.args as string[]) : [],
        workdir: args.workdir ? String(args.workdir) : null,
        createdAtMs: Date.now(),
      };
      const idx = state.externalAgents.findIndex((e) => e.id === id);
      if (idx >= 0) {
        record.createdAtMs = state.externalAgents[idx].createdAtMs;
        state.externalAgents[idx] = record;
      } else {
        state.externalAgents.push(record);
      }
      return saveWebState(true);
    }

    case "delete_external_agent": {
      const id = String(args.id ?? "");
      state.externalAgents = state.externalAgents.filter((e) => e.id !== id);
      return saveWebState(true);
    }

    case "add_custom_provider": {
      const name = String(args.name ?? "").trim();
      const entryUrl = String(args.entryUrl ?? "").trim();
      if (!name || !entryUrl) {
        throw new Error("Name and entry URL are required.");
      }
      const slug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 24) || Date.now().toString(36);
      const id = `custom-${slug}`;
      const record: CustomProviderRecord = {
        id,
        name,
        shortName: String(args.shortName ?? "").trim() || name,
        entryUrl,
        allowedHosts: Array.isArray(args.allowedHosts) ? (args.allowedHosts as string[]) : [],
        createdAtMs: Date.now(),
      };
      const customList = (state.customProviders ?? []).filter((p) => p.id !== id);
      customList.push(record);
      state.customProviders = customList;
      state.providers = [...defaultProviders(), ...customList.map(buildCustomProviderInfo)];
      return saveWebState(true);
    }

    case "delete_custom_provider": {
      const providerId = String(args.providerId ?? "");
      state.customProviders = (state.customProviders ?? []).filter((p) => p.id !== providerId);
      state.providers = [...defaultProviders(), ...state.customProviders.map(buildCustomProviderInfo)];
      state.accounts = state.accounts.filter((a) => a.providerId !== providerId);
      if (state.selectedProviderId === providerId) {
        state.selectedProviderId = "muse";
      }
      return saveWebState(true);
    }

    case "save_prompt_template": {
      const id = args.id ? String(args.id) : makeId("tpl");
      const shortcut = String(args.shortcut ?? "").trim().replace(/^\/+/, "");
      const title = String(args.title ?? "").trim() || shortcut || "Template";
      const content = String(args.content ?? "").trim();
      if (!shortcut || !content) {
        throw new Error("Shortcut and content are required.");
      }
      const next: PromptTemplate = { id, shortcut, title, content };
      const list = [...(state.promptTemplates ?? [])];
      const idx = list.findIndex((t) => t.id === id);
      if (idx >= 0) list[idx] = next;
      else list.push(next);
      state.promptTemplates = list;
      return saveWebState(true);
    }

    case "delete_prompt_template": {
      const id = String(args.id ?? "");
      state.promptTemplates = (state.promptTemplates ?? []).filter((t) => t.id !== id);
      return saveWebState(true);
    }

    case "save_proxy_pool": {
      const id = args.id ? String(args.id) : makeId("pool");
      const pool: ProxyPool = {
        id,
        name: String(args.name ?? "").trim() || "Proxy Pool",
        proxies: Array.isArray(args.rawProxies) ? (args.rawProxies as string[]) : [],
        timezone: args.timezone ? String(args.timezone) : null,
        subscriptionUrl: args.subscriptionUrl ? String(args.subscriptionUrl) : null,
        nodeFilter: args.nodeFilter ? String(args.nodeFilter) : null,
        subscriptionNodes: Array.isArray(args.subscriptionNodes)
          ? (args.subscriptionNodes as SubscriptionNode[])
          : [],
        subscriptionUpdatedAtMs: Date.now(),
        bypassTun: Boolean(args.bypassTun),
      };
      const pools = [...(state.proxyPools ?? [])];
      const idx = pools.findIndex((p) => p.id === id);
      if (idx >= 0) pools[idx] = pool;
      else pools.push(pool);
      state.proxyPools = pools;
      if (Array.isArray(args.accountKeys)) {
        const selected = args.accountKeys as AccountKey[];
        for (const acc of state.accounts) {
          if (selected.some((k) => k.providerId === acc.providerId && k.uuid === acc.uuid)) {
            acc.proxyPoolId = id;
          } else if (acc.proxyPoolId === id) {
            acc.proxyPoolId = null;
          }
        }
      }
      return saveWebState(true);
    }

    case "delete_proxy_pool": {
      const poolId = String(args.poolId ?? "");
      state.proxyPools = (state.proxyPools ?? []).filter((p) => p.id !== poolId);
      for (const acc of state.accounts) {
        if (acc.proxyPoolId === poolId) {
          acc.proxyPoolId = null;
          acc.proxyPoolNodeId = null;
        }
      }
      return saveWebState(true);
    }

    case "update_relay_proxy_settings": {
      state.settings.relayProxy = {
        enabled: Boolean(args.enabled),
        poolId: args.poolId ? String(args.poolId) : null,
        nodeId: args.nodeId ? String(args.nodeId) : null,
        manualUrl: args.manualUrl ? String(args.manualUrl) : null,
        bypassTun: Boolean(args.bypassTun),
      };
      return saveWebState(true);
    }

    case "update_app_settings": {
      state.settings = {
        ...state.settings,
        minimizeToTray: Boolean(args.minimizeToTray ?? state.settings.minimizeToTray),
        globalShortcut: String(args.globalShortcut ?? state.settings.globalShortcut),
        autoApprove: Boolean(args.autoApprove ?? state.settings.autoApprove),
        isolateSameProxyKeepAlive: Boolean(
          args.isolateSameProxyKeepAlive ?? state.settings.isolateSameProxyKeepAlive
        ),
        silentSyncIntervalMins: Number(
          args.silentSyncIntervalMins ?? state.settings.silentSyncIntervalMins
        ),
        enableProtocolTransport: Boolean(
          args.enableProtocolTransport ?? state.settings.enableProtocolTransport
        ),
        uiZoomPercent: Number(args.uiZoomPercent ?? state.settings.uiZoomPercent ?? 100),
        replyNotificationEnabled: Boolean(
          args.replyNotificationEnabled ?? state.settings.replyNotificationEnabled
        ),
        replySoundEnabled: Boolean(args.replySoundEnabled ?? state.settings.replySoundEnabled),
        replySoundPreset: String(args.replySoundPreset ?? state.settings.replySoundPreset ?? "crystal"),
        replySoundVolume: Number(args.replySoundVolume ?? state.settings.replySoundVolume ?? 80),
        replySoundCustomName: args.clearReplySoundCustom
          ? null
          : ((args.replySoundCustomName as string | null | undefined) ?? state.settings.replySoundCustomName),
        replySoundCustomDataUrl: args.clearReplySoundCustom
          ? null
          : ((args.replySoundCustomDataUrl as string | null | undefined) ??
            state.settings.replySoundCustomDataUrl),
        notifyOnlyWhenBackground: Boolean(
          args.notifyOnlyWhenBackground ?? state.settings.notifyOnlyWhenBackground
        ),
      };
      return saveWebState(true);
    }

    case "set_ui_zoom": {
      const percent = Number(args.percent ?? 100);
      state.settings.uiZoomPercent = Number.isFinite(percent) ? percent : 100;
      return saveWebState(false);
    }

    case "set_modal_active": {
      state.modalActive = Boolean(args.active);
      return cloneSnapshot(state);
    }

    case "dismiss_notice": {
      state.notice = null;
      return saveWebState(true);
    }

    case "set_protocol_capture_enabled": {
      state.protocolCaptureEnabled = Boolean(args.enabled);
      return saveWebState(true);
    }

    case "resolve_uuid_conflict": {
      const uuid = String(args.uuid ?? "");
      state.conflicts = state.conflicts.filter((c) => c.uuid !== uuid);
      return saveWebState(true);
    }

    case "set_app_language":
    case "set_app_theme":
    case "set_desktop_drawer_open":
    case "set_desktop_left_pane_width":
    case "window_control":
    case "stop_lan_sync_share":
    case "reveal_downloaded_file":
    case "copy_account_cookie":
      return undefined;

    case "open_workspace_vpn": {
      state.notice =
        getLanguage() === "id"
          ? "Layar VPN WireGuard (Proton) menggunakan modul native Android dan hanya aktif saat dijalankan sebagai APK Android."
          : "The WireGuard VPN (Proton) screen uses native Android modules and is only available in the Android APK.";
      saveWebState(true);
      return undefined;
    }

    case "open_workspace_webshare": {
      state.notice =
        getLanguage() === "id"
          ? "Pemilih proxy Webshare menggunakan WebView native Android. Di pratinjau web, tempel URL proxy secara manual."
          : "The Webshare proxy picker uses native Android WebView. In web preview, paste the proxy URL manually.";
      saveWebState(true);
      return { proxyUrl: null };
    }

    case "open_external_url": {
      const url = String(args.url ?? "").trim();
      if (url) {
        state.notice = `External link (web preview): ${url}`;
        saveWebState(true);
      }
      return undefined;
    }

    case "open_official_site": {
      const providerId = String(args.providerId ?? state.selectedProviderId);
      const p = state.providers.find((x) => x.id === providerId);
      if (p) {
        state.notice = `${p.name}: ${p.homepageUrl}`;
        saveWebState(true);
      }
      return undefined;
    }

    case "check_accounts_proxy_health": {
      const providerId = String(args.providerId ?? state.selectedProviderId);
      return state.accounts
        .filter((a) => a.providerId === providerId)
        .map((a) => ({
          providerId: a.providerId,
          uuid: a.uuid,
          configured: Boolean(a.proxyUrl || a.proxyPoolId),
          ok: true,
          latencyMs: null,
          message: "Web preview",
        }));
    }

    case "test_account_proxy": {
      const res: ProxyTestResult = {
        ok: true,
        latencyMs: 0,
        statusCode: 200,
        targetHost: String(args.providerId ?? "muse"),
        usedProxy: Boolean(args.proxyUrl || args.proxyPoolId),
        message: "Proxy testing runs in the native Tauri build.",
      };
      return res;
    }

    case "test_proxy_pool": {
      const rawProxies = Array.isArray(args.rawProxies) ? (args.rawProxies as string[]) : [];
      return rawProxies.map((proxy) => ({
        proxy,
        ok: true,
        latencyMs: 0,
        message: "Web preview",
      }));
    }

    case "fetch_subscription_nodes":
      return [] as SubscriptionNode[];

    case "test_reply_notification": {
      emitWebEvent("ai-reply-notify", {
        kind: "test",
        title: "Muse Workspace",
        body: "Notification test",
        providerId: null,
        accountUuid: null,
        groupId: null,
        playSound: Boolean(args.playSound ?? true),
        showPopup: false,
        onlyWhenBackground: false,
      });
      return undefined;
    }

    case "check_for_updates": {
      const res: UpdateCheckResult = {
        currentVersion: "0.6.5",
        latestVersion: "0.6.5",
        hasUpdate: false,
        releaseNotes: "",
        pubDate: null,
        downloadUrl: null,
        sha256: null,
        filename: null,
        size: null,
        releasePageUrl: "https://github.com",
      };
      return res;
    }

    case "download_and_install_update": {
      const res: InstallUpdateOutcome = {
        status: "unsupported",
        message: "Updates are only installed in the native desktop/mobile app.",
      };
      return res;
    }

    case "get_community_qr": {
      const res: CommunityQrInfo = {
        title: "Muse Workspace Community",
        subtitle: "Feedback & multi-account discussion",
        qrDataUrl: "/community-qr.jpg",
        wechatQrDataUrl: "/community-wechat-qr.jpg",
        wechatId: "1134249277",
        telegramUrl: "https://t.me/+MvesIGdQFGxiODk9",
        groupTip: "Scan QR code or join the community links below.",
        githubUrl: "https://github.com/ldjx7/multi-agent-account-manager/discussions",
        updatedAt: "2026-12-03",
        source: "local",
      };
      return res;
    }

    case "get_site_adapters": {
      const res: SiteAdaptersSnapshot = {
        adapters: [],
        overridePath: "browser-local-storage",
        hasOverrides: siteAdapterOverrideJson.trim().length > 0,
        overrideJson: siteAdapterOverrideJson,
      };
      return res;
    }

    case "save_site_adapter_overrides": {
      siteAdapterOverrideJson = String(args.rawJson ?? "");
      const res: SiteAdaptersSnapshot = {
        adapters: [],
        overridePath: "browser-local-storage",
        hasOverrides: siteAdapterOverrideJson.trim().length > 0,
        overrideJson: siteAdapterOverrideJson,
      };
      return res;
    }

    case "reset_site_adapter_overrides": {
      siteAdapterOverrideJson = "";
      const res: SiteAdaptersSnapshot = {
        adapters: [],
        overridePath: "browser-local-storage",
        hasOverrides: false,
        overrideJson: "",
      };
      return res;
    }

    case "export_chat_markdown":
      return {
        filename: String(args.filename ?? "chat.md"),
        savedPath: null,
        downloadId: null,
      };

    case "export_protocol_capture":
      return {
        filename: "protocol-capture.json",
        savedPath: null,
        appDataPath: "browser-preview",
        entryCount: 0,
        scriptHintCount: 0,
      };

    case "export_sync_bundle": {
      const bundleJson = JSON.stringify(
        {
          version: 1,
          exportedAtMs: Date.now(),
          accounts: state.accounts,
          groupChats: state.groupChats,
          externalAgents: state.externalAgents,
        },
        null,
        2
      );
      const res: ExportSyncBundleResponse = {
        filename: "muse-workspace-sync.json",
        savedPath: null,
        downloadId: null,
        bundleJson,
        accountCount: state.accounts.length,
        cookieAccountCount: 0,
      };
      return res;
    }

    case "import_sync_bundle": {
      const res: ImportSyncBundleResponse = {
        snapshot: cloneSnapshot(state),
        summary: {
          addedAccounts: 0,
          updatedAccounts: 0,
          importedCookieAccounts: 0,
          skippedCookieAccounts: 0,
          mergedGroups: 0,
          mergedExternalAgents: 0,
        },
      };
      return res;
    }

    case "start_lan_sync_share":
    case "start_relay_sync_share": {
      const res: LanSyncShareInfo = {
        mode: cmd === "start_relay_sync_share" ? "relay" : "lan",
        relayUrl: null,
        address: "127.0.0.1:3000",
        passphrase: "preview",
        syncUri: "muse-sync://preview",
        qrSvg: "",
        expiresAtMs: Date.now() + 5 * 60 * 1000,
        maxDownloads: 1,
        accountCount: state.accounts.length,
        cookieAccountCount: 0,
      };
      return res;
    }

    case "scan_sync_qr_code": {
      const res: ScanQrResult = { content: "", cancelled: true };
      return res;
    }
    case "workspace_pc_status":
    case "disconnect_workspace_pc":
      return { paired: false, connected: false, pcName: "", lastSyncAt: 0, message: "Belum terhubung ke PC." };
    case "pair_workspace_pc":
      throw new Error("Pemasangan QR tersedia di APK Muse Workspace Android.");

    case "pull_lan_sync_share":
    case "pull_webdav_sync": {
      const res: ImportSyncBundleResponse = {
        snapshot: cloneSnapshot(state),
        summary: {
          addedAccounts: 0,
          updatedAccounts: 0,
          importedCookieAccounts: 0,
          skippedCookieAccounts: 0,
          mergedGroups: 0,
          mergedExternalAgents: 0,
        },
      };
      return res;
    }

    case "test_webdav_sync": {
      const res: WebDavTestResult = {
        ok: false,
        remoteUrl: String(args.url ?? ""),
        fileExists: false,
        message: "WebDAV sync requires the native Tauri build.",
      };
      return res;
    }

    case "push_webdav_sync": {
      const res: WebDavPushResult = {
        remoteUrl: String(args.url ?? ""),
        accountCount: state.accounts.length,
        cookieAccountCount: 0,
        sizeBytes: 0,
      };
      return res;
    }

    case "update_webdav_auto_sync":
      return saveWebState(true);

    default:
      return cloneSnapshot(state);
  }
}

export async function invoke<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isTauriRuntime()) {
    return tauriInvoke<T>(cmd, args);
  }
  return handleWebInvoke(cmd, args) as T;
}

export async function listen<T = unknown>(
  event: string,
  handler: EventCallback<T>
): Promise<UnlistenFn> {
  if (isTauriRuntime()) {
    return tauriListen<T>(event, handler);
  }
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const wrapped = handler as EventCallback<unknown>;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
  };
}
