// OJ 绑定、同步状态、插件授权与同步作业 fixture。
import { OJ_PLATFORM_CODES } from "@/shared/oj/catalog"

export const OJ_ACCOUNT_CF = {
  id: "01930000-0000-7000-8000-000000000501",
  platform: "CODEFORCES",
  username: "tourist",
  binding_version: 1,
  bound_at: "2026-12-01T02:00:00Z",
  mode: "SERVER",
  status: "SUCCEEDED",
  pending_full_sync: false,
  last_success_at: "2026-12-08T02:00:00Z",
  last_fetched_count: 120,
  consecutive_failure: 0,
}

export const OJ_ACCOUNT_LUOGU = {
  id: "01930000-0000-7000-8000-000000000502",
  platform: "LUOGU",
  username: "s20230001",
  binding_version: 1,
  bound_at: "2026-12-02T02:00:00Z",
  mode: "PLUGIN",
  status: "IDLE",
  pending_full_sync: true,
  last_success_at: null,
  last_fetched_count: null,
  consecutive_failure: 0,
}

export const ojAccountsList = (items = [OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU]) => ({ items })

/** 同步状态 fixture：默认 RUNNING（用于轮询用例） */
export const SYNC_STATE_RUNNING = {
  account_id: OJ_ACCOUNT_CF.id,
  platform: "CODEFORCES",
  mode: "SERVER",
  status: "RUNNING",
  checkpoint: "page-3",
  pending_full_sync: false,
  last_started_at: "2026-12-08T03:00:00Z",
  last_finished_at: null,
  last_success_at: "2026-12-08T02:00:00Z",
  last_error: null,
  last_fetched_count: 40,
  consecutive_failure: 0,
  updated_at: "2026-12-08T03:00:10Z",
}

/** 同步状态 fixture：失败（带 last_error） */
export const SYNC_STATE_FAILED = {
  ...SYNC_STATE_RUNNING,
  status: "FAILED",
  last_error: "平台返回人机验证，已停止自动重试。",
  consecutive_failure: 2,
}
export const PLUGIN_AUTHORIZATIONS = {
  items: [
    {
      id: "01930000-0000-7000-8000-000000000601",
      platform: "LUOGU",
      status: "ACTIVE",
      effective_status: "ACTIVE",
      scope: "oj:sync",
      created_at: "2026-12-05T02:00:00Z",
      // ACTIVE 授权必有 90 天到期时间（后端 Syncable 要求非空且未过期）；固定远期避免时间炸弹。
      expires_at: "2099-12-05T02:00:00Z",
      last_used_at: "2026-12-08T01:00:00Z",
      revoked_at: null,
      client_kind: "userscript",
      client_version: "0.1.5",
      risk_version: null,
    },
    {
      id: "01930000-0000-7000-8000-000000000602",
      platform: "QOJ",
      status: "REVOKED",
      effective_status: "REVOKED",
      scope: "oj:sync",
      created_at: "2026-12-01T02:00:00Z",
      expires_at: null,
      last_used_at: null,
      revoked_at: "2026-12-02T02:00:00Z",
      client_kind: "userscript",
      client_version: "0.1.4",
      risk_version: null,
    },
  ],
}

/**
 * 总览 mock 的每平台默认渠道与动作：这里模拟的是后端权威响应，不从静态目录推断；
 * 测试按场景用 overrides 覆盖。
 */
const OVERVIEW_PLATFORM_DEFAULTS = {
  CODEFORCES: { channel: "SERVER", actions: ["BIND_ACCOUNT"] },
  ATCODER: { channel: "PLUGIN", actions: ["PLUGIN_GUIDE"] },
  NOWCODER: { channel: "SERVER", actions: ["BIND_ACCOUNT"] },
  LUOGU: { channel: "PLUGIN", actions: ["PLUGIN_GUIDE"] },
  QOJ: { channel: "PLUGIN", actions: ["PLUGIN_GUIDE"] },
  LEETCODE: { channel: "SERVER", actions: ["BIND_ACCOUNT"] },
} as const satisfies Record<
  (typeof OJ_PLATFORM_CODES)[number],
  { channel: string; actions: string[] }
>

/** 单平台总览 fixture 的默认形状（未绑定、从未同步、默认动作）；测试按场景覆盖。 */
export const ojSyncPlatform = (
  platform: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => {
  const defaults = OVERVIEW_PLATFORM_DEFAULTS[platform as keyof typeof OVERVIEW_PLATFORM_DEFAULTS]
  const channel = (overrides.channel ?? defaults?.channel ?? "SERVER") as string
  const account = overrides.account as { username?: unknown } | null | undefined
  const publicAccount =
    "public_account" in overrides
      ? overrides.public_account
      : channel === "SERVER" && typeof account?.username === "string"
        ? account.username
        : null
  return {
    platform,
    channel,
    bound: false,
    binding_state: "UNBOUND",
    account: null,
    public_account: publicAccount,
    authorization: null,
    sync: {
      status: "NEVER",
      last_success_at: null,
      last_attempt_at: null,
      last_finished_at: null,
      pending_full_sync: false,
      needs_rebind: false,
    },
    failure_code: null,
    failure_message: null,
    submission_count: 0,
    actions: defaults?.actions ?? ["BIND_ACCOUNT"],
    ...overrides,
  }
}

/** 按规范顺序生成六平台总览（overrides 以平台键给出要覆盖的字段）。 */
export const ojOverview = (
  overrides: Record<string, Record<string, unknown>> = {},
): Record<string, unknown> => {
  const items = OJ_PLATFORM_CODES.map((code) => ojSyncPlatform(code, overrides[code] ?? {}))
  return {
    items,
    bound_count: items.filter((item) => item.bound === true).length,
    total_count: items.length,
    generated_at: "2026-12-09T02:00:00Z",
  }
}

/** 插件授权 fixture：effective_status 由调用方指定（服务端派生值，不按浏览器时钟算）。 */
export const pluginAuthorization = (
  platform: string,
  effectiveStatus: "ACTIVE" | "PENDING" | "EXPIRED" | "REVOKED",
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id: "01930000-0000-7000-8000-0000000006a1",
  platform,
  status: effectiveStatus === "EXPIRED" ? "ACTIVE" : effectiveStatus,
  effective_status: effectiveStatus,
  scope: "oj.sync",
  created_at: "2026-12-05T02:00:00Z",
  expires_at:
    effectiveStatus === "REVOKED" || effectiveStatus === "PENDING" ? null : "2099-12-05T02:00:00Z",
  last_used_at: null,
  revoked_at: effectiveStatus === "REVOKED" ? "2026-12-06T02:00:00Z" : null,
  client_kind: "userscript",
  client_version: "0.1.5",
  risk_version: null,
  ...overrides,
})

/** 授权发起结果 fixture（claim_code 是一次性测试替身，非真实凭据） */
export const PLUGIN_GRANT = {
  id: "01930000-0000-7000-8000-000000000603",
  platform: "LUOGU",
  authorization_url: "http://localhost:3000/plugin/authorize?code=fixture",
  claim_code: "claimcodefixture", // gitleaks:allow
  claim_code_expires_at: "2026-12-08T03:02:00Z",
}
export const SYNC_JOB = {
  id: "01930000-0000-7000-8000-000000001001",
  user_id: "01930000-0000-7000-8000-000000000001",
  username: "zhangsan",
  name: "张三",
  platform: "CODEFORCES",
  kind: "MANUAL",
  status: "QUEUED",
  error_code: null,
  error_message: null,
  created_at: "2026-12-08T03:00:00Z",
  started_at: null,
  finished_at: null,
}

export const SYNC_JOB_SUCCEEDED = {
  ...SYNC_JOB,
  status: "SUCCEEDED",
  started_at: "2026-12-08T03:00:05Z",
  finished_at: "2026-12-08T03:00:45Z",
}

export const SYNC_JOB_FAILED = {
  ...SYNC_JOB,
  status: "FAILED",
  error_code: "PLATFORM_ERROR",
  error_message: "平台返回人机验证，已停止自动重试。",
  started_at: "2026-12-08T03:00:05Z",
  finished_at: "2026-12-08T03:00:20Z",
}

export const syncJobsPage = (
  items: unknown[] = [SYNC_JOB_SUCCEEDED, SYNC_JOB_FAILED],
  next: string | null = null,
) => ({
  items,
  self: "/api/sync-jobs?limit=20",
  first: "/api/sync-jobs?limit=20",
  prev: null,
  next,
  last: "",
})
