/**
 * 插件授权状态编排（W3e-02 / W3d-07）。
 *
 * 关键约束（契约 + 《数据从哪里来》）：
 * - create 返回的 claim_code **只出现一次**，不回填、不持久化、不写日志；
 * - 领取以 claim-code 轮询为主通道，所以页面要轮询「列表里是否已 ACTIVE」；
 * - PKCE verifier 由授权页生成，只能交给**打开本页的插件窗口**（洛谷/QOJ/AtCoder opener）：
 *   targetOrigin 必须是 pluginBridge 的 opener 白名单，用本站 origin 会被浏览器静默丢弃（I-172）；
 * - 从插件弹窗进入时（opener 存在）以「等待插件确认」为主路径；拿不到 opener/超时才走手动兜底。
 */
import { computed, ref } from "vue"
import {
  createPluginAuthorization,
  revokePluginAuthorization,
  listPluginAuthorizations,
  type PluginAuthorization,
  type PluginAuthorizationGrant,
  type PluginPlatform,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { createPkcePair } from "./pkce"
import {
  buildPluginClaimMessage,
  buildPluginPkceMessage,
  postPluginMessagesToOpener,
  resolvePluginOpenerOriginsFromContext,
  type PluginMessageTarget,
  type PluginOpenerPostResult,
} from "@/shared/oj/pluginBridge"

/** 授权页能拿到的 opener 上下文（window 在测试里可缺省）。 */
export interface OpenerContext {
  opener: PluginMessageTarget | null
  search: string
  referrer: string
}

const readOpenerContext = (): OpenerContext => {
  if (typeof window === "undefined") return { opener: null, search: "", referrer: "" }
  const opener = window.opener as unknown as PluginMessageTarget | null
  const referrer = typeof document !== "undefined" ? document.referrer : ""
  return { opener, search: window.location.search, referrer }
}

export interface NotifyOpenerInput extends OpenerContext {
  platform: PluginPlatform
  /** 授权页自己生成的 PKCE verifier（只经 postMessage 交接，不落存储/URL/日志）。 */
  verifier: string
  grant: PluginAuthorizationGrant
}

/**
 * 把「PKCE verifier + 领取码」发给打开授权页的插件窗口（I-172 修复点）。
 *
 * targetOrigin 只取 pluginBridge 白名单里的 opener origin（query.origin → referrer → 平台候选），
 * 绝不使用 window.location.origin（本站与洛谷/QOJ/AtCoder 跨域，传错会被静默丢弃）。
 * 没有 opener（直接访问本页）时不发任何消息，避免 verifier 外泄。
 */
export const notifyOpenerAuthorization = (input: NotifyOpenerInput): PluginOpenerPostResult => {
  const resolution = resolvePluginOpenerOriginsFromContext({
    search: input.search,
    referrer: input.referrer,
    platform: input.platform,
  })
  const messages = [
    buildPluginPkceMessage(input.platform, input.verifier),
    buildPluginClaimMessage(
      input.platform,
      input.grant.claim_code,
      input.grant.claim_code_expires_at,
    ),
  ]
  return postPluginMessagesToOpener(input.opener, messages, resolution.candidates)
}

export const usePluginAuthorizations = () => {
  const items = ref<PluginAuthorization[]>([])
  const loading = ref(true)
  const errorText = ref("")
  const forbidden = ref(false)

  /** 当前正在领取的授权（含一次性 claim_code，只存内存） */
  const grant = ref<PluginAuthorizationGrant | null>(null)
  const granting = ref(false)
  const grantError = ref("")
  /** 非致命提示（例如 opener 被浏览器拦截导致插件收不到 verifier） */
  const grantWarning = ref("")

  const activeItems = computed(() => items.value.filter((item) => item.status === "ACTIVE"))
  const pendingItems = computed(() => items.value.filter((item) => item.status === "PENDING"))

  const load = async (silent = false): Promise<void> => {
    if (!silent) loading.value = true
    errorText.value = ""
    const result = await listPluginAuthorizations()
    if (!silent) loading.value = false
    if (result.problem) {
      items.value = []
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    items.value = result.data?.items ?? []
  }

  /**
   * 发起授权：本地生成 PKCE（S256），只提交 challenge；
   * verifier 与 claim_code 通过 postMessage 交给打开本页的插件（opener），
   * **不落存储、不写日志、不进 URL**；插件仍以 claim 轮询为主通道，手工粘贴是兜底。
   * 成功返回一次性 grant（含 claim_code），失败返回文案。
   */
  const create = async (platform: PluginPlatform): Promise<string> => {
    granting.value = true
    grantError.value = ""
    grantWarning.value = ""
    let challenge: string
    let verifier: string
    try {
      const pair = await createPkcePair()
      challenge = pair.challenge
      verifier = pair.verifier
    } catch {
      granting.value = false
      grantError.value = "当前浏览器版本过旧，无法完成授权，请更换浏览器后重试。"
      return grantError.value
    }
    const result = await createPluginAuthorization(platform, challenge)
    granting.value = false
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      grantError.value = problemMessage(result.problem)
      return grantError.value
    }
    grant.value = result.data
    if (result.data) {
      const posted = notifyOpenerAuthorization({
        ...readOpenerContext(),
        platform,
        verifier,
        grant: result.data,
      })
      if (posted.attemptedOrigins.length === 0) {
        grantWarning.value = "请从浏览器插件面板点「连接」打开本页，否则无法完成授权。"
      } else if (posted.postedOrigins.length === 0) {
        grantWarning.value = "请从插件面板重新打开本页完成授权。"
      }
    }
    await load()
    return ""
  }

  /** 关闭领取面板并清掉内存里的一次性 claim_code */
  const dismissGrant = (): void => {
    grant.value = null
    grantError.value = ""
    grantWarning.value = ""
  }

  const revoke = async (id: string): Promise<string> => {
    const result = await revokePluginAuthorization(id)
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  /** 领取状态（列表里对应条目是否已 ACTIVE），用于轮询停条件 */
  const isClaimed = (authorizationId?: string | null): boolean => {
    if (!authorizationId) return false
    return items.value.some((item) => item.id === authorizationId && item.status === "ACTIVE")
  }

  return {
    items,
    activeItems,
    pendingItems,
    loading,
    errorText,
    forbidden,
    grant,
    granting,
    grantError,
    grantWarning,
    load,
    create,
    dismissGrant,
    revoke,
    isClaimed,
  }
}
