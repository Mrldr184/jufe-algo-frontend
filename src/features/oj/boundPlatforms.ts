/**
 * 平台「已绑定」的联合口径（《用户与登录》）：
 * 服务端绑定（oj.platform_accounts）或生效中的插件授权（ACTIVE、未撤销、未过期）任一成立即算已绑定；
 * 同一平台两处都有只算一个。页面只给这一个结论，不按渠道拆开计数。
 *
 * 插件授权的「生效中」与后端 PluginAuthorization.Syncable 同口径：
 * status=ACTIVE、revoked_at 为空、expires_at 非空且晚于当前时间。
 */
import type { OJAccount, PluginAuthorization } from "./api"
import { OJ_PLATFORM_CATALOG } from "@/shared/oj/catalog"

type BoundAccount = Pick<OJAccount, "platform">
type BoundAuthorization = Pick<
  PluginAuthorization,
  "platform" | "status" | "revoked_at" | "expires_at"
>

const KNOWN_PLATFORMS = new Set<string>(OJ_PLATFORM_CATALOG.map((meta) => meta.code))

/** 一条插件授权现在是否仍可发起同步（后端 Syncable 的前端镜像） */
export const isSyncableAuthorization = (
  authorization: BoundAuthorization,
  now: Date = new Date(),
): boolean => {
  if (authorization.status !== "ACTIVE") return false
  if (authorization.revoked_at) return false
  if (!authorization.expires_at) return false
  const expiresAt = new Date(authorization.expires_at).getTime()
  return Number.isFinite(expiresAt) && expiresAt > now.getTime()
}

/** 已绑定平台数：服务端绑定 ∪ 生效中的插件授权，按平台去重，只统计 6 个已知平台。 */
export const boundPlatformCount = (
  accounts: ReadonlyArray<BoundAccount>,
  authorizations: ReadonlyArray<BoundAuthorization>,
  now: Date = new Date(),
): number => {
  const bound = new Set<string>()
  for (const account of accounts) {
    if (KNOWN_PLATFORMS.has(account.platform)) bound.add(account.platform)
  }
  for (const authorization of authorizations) {
    if (
      KNOWN_PLATFORMS.has(authorization.platform) &&
      isSyncableAuthorization(authorization, now)
    ) {
      bound.add(authorization.platform)
    }
  }
  return bound.size
}
