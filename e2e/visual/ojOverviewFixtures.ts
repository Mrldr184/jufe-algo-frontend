/**
 * /me/oj 多状态视觉验收 fixture（直接按后端 overview 契约构造，不经过页面逻辑推导）。
 * 状态矩阵：server、AtCoder 纯授权成功、洛谷历史账号+授权、插件同步中断（中性）、
 * 插件真失败（红色原因）、历史 EXPIRED 兼容、授权已撤销、全部未绑定。
 */
import type { components } from "../../src/api/gen/types"
import { OJ_PLATFORM_CODES, PLUGIN_PLATFORMS } from "../../packages/oj-protocol/src/index"

type Overview = components["schemas"]["OjSyncOverview"]
type Item = components["schemas"]["OjSyncPlatform"]
type Auth = components["schemas"]["PluginAuthorization"]
type Sync = components["schemas"]["OjSyncSummary"]
type Platform = Item["platform"]
type Action = Item["actions"][number]

const GENERATED_AT = "2026-12-09T02:00:00Z"

const isPlugin = (platform: string): boolean =>
  (PLUGIN_PLATFORMS as readonly string[]).includes(platform)

const emptySync = (): Sync => ({
  status: "NEVER",
  last_success_at: null,
  last_attempt_at: null,
  last_finished_at: null,
  pending_full_sync: false,
  needs_rebind: false,
  interrupted: false,
})

const sync = (status: Sync["status"], over: Partial<Sync> = {}): Sync => ({
  ...emptySync(),
  status,
  last_attempt_at: status === "NEVER" ? null : "2026-12-08T22:00:00Z",
  last_finished_at: ["SUCCEEDED", "FAILED"].includes(status) ? "2026-12-08T22:00:30Z" : null,
  ...over,
})

const account = (id: string, username: string) => ({
  id: "0192f0c4-0000-7000-8000-000000000" + id,
  username,
  bound_at: "2026-09-05T00:00:00Z",
})

const auth = (
  platform: string,
  effective: Auth["effective_status"],
  over: Partial<Auth> = {},
): Auth => ({
  id: "0192f0c4-0000-7600-8000-0000000000" + String(10 + platform.length),
  platform: platform as Auth["platform"],
  status: effective === "EXPIRED" ? "ACTIVE" : effective,
  effective_status: effective,
  scope: "oj.sync",
  created_at: "2026-09-01T02:00:00Z",
  // 永久授权：历史兼容字段恒为 null，不参与状态判断。
  expires_at: null,
  last_used_at: null,
  revoked_at: effective === "REVOKED" ? "2026-12-02T02:00:00Z" : null,
  client_kind: "userscript",
  client_version: "0.1.5",
  risk_version: null,
  ...over,
})

const makeItem = (platform: string, over: Partial<Item>): Item => {
  const plugin = isPlugin(platform)
  return {
    platform: platform as Platform,
    channel: plugin ? "PLUGIN" : "SERVER",
    bound: false,
    binding_state: "UNBOUND",
    account: null,
    public_account: null,
    authorization: null,
    sync: emptySync(),
    failure_code: null,
    failure_message: null,
    submission_count: 0,
    actions: (plugin ? ["PLUGIN_GUIDE"] : ["BIND_ACCOUNT"]) as Action[],
    ...over,
  }
}

const makeOverview = (overrides: Partial<Record<Platform, Partial<Item>>> = {}): Overview => {
  const items = OJ_PLATFORM_CODES.map((code) => makeItem(code, overrides[code] ?? {}))
  return {
    items,
    bound_count: items.filter((item) => item.bound).length,
    total_count: items.length,
    generated_at: GENERATED_AT,
  }
}

const serverOverview = makeOverview({
  CODEFORCES: {
    bound: true,
    binding_state: "BOUND",
    account: account("501", "jufe_linxiao"),
    sync: sync("SUCCEEDED", { last_success_at: "2026-12-08T22:00:00Z" }),
    submission_count: 379,
    actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
  },
  NOWCODER: {
    bound: true,
    binding_state: "BOUND",
    account: account("503", "jufe_lx_nc"),
    sync: sync("FAILED", {
      last_success_at: "2026-12-07T18:00:00Z",
      last_attempt_at: "2026-12-09T01:00:00Z",
      last_finished_at: "2026-12-09T01:00:20Z",
      needs_rebind: true,
    }),
    failure_code: "FETCH_HANDLE_NOT_FOUND",
    submission_count: 88,
    actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
  },
  LEETCODE: {
    bound: true,
    binding_state: "BOUND",
    account: account("504", "linxiao_lc"),
    sync: sync("RUNNING", {
      last_success_at: "2026-12-08T20:00:00Z",
      last_attempt_at: "2026-12-09T01:30:00Z",
      pending_full_sync: true,
    }),
    submission_count: 70,
    actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
  },
})

const atcoderOverview = makeOverview({
  ATCODER: {
    bound: true,
    binding_state: "BOUND",
    authorization: auth("ATCODER", "ACTIVE", {
      last_used_at: "2026-12-08T21:10:00Z",
    }),
    sync: sync("SUCCEEDED", { last_success_at: "2026-12-08T21:10:00Z" }),
    submission_count: 156,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const luoguLegacyOverview = makeOverview({
  LUOGU: {
    bound: true,
    binding_state: "BOUND",
    account: account("305", "linxiao_lg"),
    authorization: auth("LUOGU", "ACTIVE", {
      last_used_at: "2026-12-08T21:30:00Z",
    }),
    sync: sync("SUCCEEDED", { last_success_at: "2026-12-08T21:30:00Z" }),
    submission_count: 412,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const interruptedOverview = makeOverview({
  LUOGU: {
    bound: true,
    binding_state: "BOUND",
    authorization: auth("LUOGU", "ACTIVE", {
      last_used_at: "2026-12-08T21:30:00Z",
    }),
    sync: sync("SUCCEEDED", {
      last_success_at: "2026-12-08T21:30:00Z",
      last_attempt_at: "2026-12-09T01:00:00Z",
      last_finished_at: "2026-12-09T01:05:00Z",
      interrupted: true,
    }),
    submission_count: 412,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
  ATCODER: {
    bound: true,
    binding_state: "BOUND",
    authorization: auth("ATCODER", "ACTIVE", {
      last_used_at: "2026-12-08T20:00:00Z",
    }),
    sync: sync("NEVER", {
      last_attempt_at: "2026-12-09T01:00:00Z",
      last_finished_at: "2026-12-09T01:02:00Z",
      interrupted: true,
    }),
    submission_count: 0,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const pluginFailedOverview = makeOverview({
  ATCODER: {
    bound: true,
    binding_state: "BOUND",
    authorization: auth("ATCODER", "ACTIVE", {
      last_used_at: "2026-12-08T21:10:00Z",
    }),
    sync: sync("FAILED", {
      last_success_at: "2026-12-07T20:00:00Z",
      last_attempt_at: "2026-12-09T01:00:00Z",
      last_finished_at: "2026-12-09T01:00:30Z",
    }),
    failure_code: "restart_exceeded",
    failure_message: null,
    submission_count: 156,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const expiredOverview = makeOverview({
  ATCODER: {
    binding_state: "AUTH_EXPIRED",
    authorization: auth("ATCODER", "EXPIRED", {
      created_at: "2026-09-01T02:00:00Z",
      last_used_at: "2026-11-29T10:00:00Z",
    }),
    sync: sync("SUCCEEDED", { last_success_at: "2026-11-29T10:00:00Z" }),
    submission_count: 120,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
  LUOGU: {
    binding_state: "LEGACY_ACCOUNT",
    account: account("305", "linxiao_lg"),
    sync: sync("SUCCEEDED", { last_success_at: "2026-11-20T10:00:00Z" }),
    submission_count: 98,
    actions: ["VIEW_SYNC", "PLUGIN_GUIDE", "UNBIND"],
  },
  QOJ: {
    binding_state: "AUTH_PENDING",
    authorization: auth("QOJ", "PENDING", { last_used_at: null }),
    actions: ["MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const revokedOverview = makeOverview({
  QOJ: {
    binding_state: "AUTH_REVOKED",
    authorization: auth("QOJ", "REVOKED", {
      last_used_at: "2026-12-01T09:00:00Z",
      revoked_at: "2026-12-02T02:00:00Z",
    }),
    sync: sync("SUCCEEDED", {
      last_success_at: "2026-12-01T09:00:00Z",
      last_attempt_at: "2026-12-02T02:00:00Z",
      last_finished_at: "2026-12-02T02:00:01Z",
      interrupted: true,
    }),
    failure_code: null,
    failure_message: null,
    submission_count: 21,
    actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
  },
})

const unboundOverview = makeOverview()

export interface OjOverviewScenario {
  name: string
  note: string
  overview: Overview
  /** 该场景下验证一次按平台解绑（请求路径/确认文案）；没有则不点解绑。 */
  unbind?: { platform: string; count: number }
  /** 该场景下验证一次 PLUGIN_GUIDE 页内引导弹窗（平台按行绑定态决定标题）。 */
  guide?: string
}

export const OJ_OVERVIEW_SCENARIOS: readonly OjOverviewScenario[] = [
  {
    name: "server",
    note: "服务端绑定：成功、失败需换绑、运行中等待全量；插件行未绑定",
    overview: serverOverview,
    unbind: { platform: "CODEFORCES", count: 379 },
  },
  {
    name: "atcoder-auth",
    note: "AtCoder 纯插件授权（无账号行）：已生效的永久授权摘要、统一动作与页内引导",
    overview: atcoderOverview,
    guide: "ATCODER",
  },
  {
    name: "luogu-legacy",
    note: "洛谷历史账号 + 有效授权：同一行骨架同时显示用户名、历史账号说明与授权",
    overview: luoguLegacyOverview,
  },
  {
    name: "interrupted",
    note: "插件同步中断（有历史成功/从未成功）：中性提示、不显示红色失败",
    overview: interruptedOverview,
  },
  {
    name: "plugin-failed",
    note: "插件真失败：红色失败原因与下一步，不伪装成中断",
    overview: pluginFailedOverview,
  },
  {
    name: "expired",
    note: "历史兼容：EXPIRED 授权、仅历史账号、待完成授权如实不可用，无账号绑定入口",
    overview: expiredOverview,
  },
  {
    name: "revoked",
    note: "授权已撤销：同步中断为中性说明，不显示红色失败，未绑定",
    overview: revokedOverview,
  },
  {
    name: "unbound",
    note: "全部未绑定：服务端行给绑定入口，插件行只给插件引导（如何绑定）",
    overview: unboundOverview,
    guide: "LUOGU",
  },
]

export const OJ_OVERVIEW_DEFAULT = OJ_OVERVIEW_SCENARIOS[0]!.overview

export const OJ_SCENARIO_BY_NAME: Readonly<Record<string, OjOverviewScenario>> = Object.fromEntries(
  OJ_OVERVIEW_SCENARIOS.map((item) => [item.name, item]),
)
