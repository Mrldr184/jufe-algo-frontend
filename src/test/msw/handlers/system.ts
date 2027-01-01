// 后台系统健康快照 fixture 与 builder。
import type { SystemHealth } from "@/features/admin-ops"

type HealthSource = NonNullable<SystemHealth["sources"]>[number]

/** 健康快照基准 fixture：五字段全 ok */
export const ADMIN_HEALTH: SystemHealth = {
  status: "ok",
  db: "ok",
  migration: { version: 20261201000000, ok: true },
  river: { queued: 3 },
  version: "v0.4.0",
}

export const adminHealth = (overrides: Partial<SystemHealth> = {}): SystemHealth => ({
  ...ADMIN_HEALTH,
  ...overrides,
})

const HEALTH_SOURCE_DEFAULTS: Record<string, Partial<HealthSource>> = {
  CODEFORCES: { status: "ok" },
  ATCODER: { status: "stale" },
  LUOGU: { status: "unknown" },
}

/** 上游数据源新鲜度行：默认按平台给出合理状态，测试按需覆盖 */
export const healthSource = (
  platform: string,
  overrides: Partial<HealthSource> = {},
): HealthSource => ({
  platform,
  status: "ok",
  last_upstream_at: null,
  checked_at: null,
  consecutive_empty: 0,
  last_error: null,
  ...(HEALTH_SOURCE_DEFAULTS[platform] ?? {}),
  ...overrides,
})
