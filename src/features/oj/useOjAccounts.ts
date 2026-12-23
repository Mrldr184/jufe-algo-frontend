/**
 * OJ 绑定页数据编排（W3e-01/02）：列表 + 绑定/换绑/解绑 + 五态。
 *
 * 只做数据；Toast/路由由页面决定。
 */
import { computed, ref, type Ref } from "vue"
import {
  createOjAccount,
  deleteOjAccount,
  listOjAccounts,
  updateOjAccount,
  type OJAccount,
  type Platform,
  type PluginAuthorization,
} from "./api"
import { boundPlatformCount, isSyncableAuthorization } from "./boundPlatforms"
import { OJ_PLATFORM_CATALOG } from "@/shared/oj/catalog"
import { problemMessage } from "@/shared/api/problem"

/**
 * @param authorizations 插件授权列表（调用方已加载）；与服务端绑定取并集算「已绑定」。
 *   不传时只按服务端绑定计数（仅用于不需要联合结论的场景）。
 */
export const useOjAccounts = (authorizations?: Ref<PluginAuthorization[]>) => {
  const accounts = ref<OJAccount[]>([])
  const loading = ref(true)
  const errorText = ref("")
  const forbidden = ref(false)

  /**
   * 按 6 平台固定顺序排列（未绑定的平台也要出现，方便学生知道还有哪些可绑）。
   * `authorizationActive` = 无服务端绑定、但有生效中的插件授权（行内三态的第二态）。
   */
  const rows = computed(() =>
    OJ_PLATFORM_CATALOG.map((meta) => {
      const account = accounts.value.find((item) => item.platform === meta.code) ?? null
      const authorizationActive =
        account === null &&
        (authorizations?.value ?? []).some(
          (item) => item.platform === meta.code && isSyncableAuthorization(item),
        )
      return { meta, account, authorizationActive }
    }),
  )

  /** 《用户与登录》：服务端绑定 ∪ 生效中的插件授权，按平台去重 */
  const boundCount = computed(() => boundPlatformCount(accounts.value, authorizations?.value ?? []))

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listOjAccounts()
    loading.value = false
    if (result.problem) {
      accounts.value = []
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    accounts.value = result.data?.items ?? []
  }

  /** 绑定；返回错误文案（空串 = 成功） */
  const bind = async (platform: Platform, username: string): Promise<string> => {
    const result = await createOjAccount({ platform, username })
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      return problemMessage(result.problem)
    }
    await load()
    return ""
  }

  /** 换绑（绑定版本 +1，服务端可抓平台会重跑全量） */
  const rebind = async (id: string, username: string): Promise<string> => {
    const result = await updateOjAccount(id, { username })
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  /** 解绑（同事务清同步态与该平台数据） */
  const unbind = async (id: string): Promise<string> => {
    const result = await deleteOjAccount(id)
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  return { accounts, rows, boundCount, loading, errorText, forbidden, load, bind, rebind, unbind }
}
