/**
 * 统一 OJ 同步总览 → 行/弹层视图模型（纯函数，无 Vue/DOM/请求）。
 *
 * 所有事实（渠道、有效绑定、可执行动作、同步状态与失败码）都来自后端 overview；
 * 这里只把稳定码/时间翻成界面文案，不按平台或渠道推导绑定，也不按浏览器时间判断授权是否过期。
 */
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { getOjPlatform, platformColorVarOf, platformLabelOf } from "@/shared/oj/catalog"
import { syncFailureReason } from "./failureText"
import { authStatusText, syncModeText, type StatusTone } from "./statusText"
import { unbindConfirmMessage } from "./confirmText"
import type {
  OjBindingState,
  OjSyncAction,
  OjSyncPlatform,
  OjSyncSummary,
  Platform,
  PluginAuthorization,
  SyncMode,
} from "./api"

export interface OjSyncActionView {
  id: OjSyncAction
  label: string
  variant: "primary" | "ghost"
  testId: string
  danger: boolean
}

export interface OjSyncRowView {
  platform: Platform
  channel: SyncMode
  channelLabel: string
  label: string
  colorVar: string
  description: string
  bound: boolean
  stateText: string
  stateTone: StatusTone
  publicAccount: string
  publicAccountHint: string
  legacyAccountLabel: string
  authorizationLine: string
  syncLine: string
  /** 中性同步说明（中断/授权撤销等），不表示失败 */
  syncHint: string
  failureText: string
  failureCode: string
  needsRebindHint: string
  pendingFullSync: boolean
  submissionCount: number
  actions: OjSyncActionView[]
  unbindMessage: string
  raw: OjSyncPlatform
}

const BINDING_STATE_TEXT: Record<OjBindingState, { text: string; tone: StatusTone }> = {
  BOUND: { text: "已绑定", tone: "ok" },
  UNBOUND: { text: "未绑定", tone: "none" },
  AUTH_PENDING: { text: "待完成授权", tone: "wait" },
  // 历史兼容值：永久授权新逻辑不再因时间产生 AUTH_EXPIRED。
  AUTH_EXPIRED: { text: "授权已失效", tone: "bad" },
  AUTH_REVOKED: { text: "授权已撤销", tone: "bad" },
  LEGACY_ACCOUNT: { text: "历史账号（不可用）", tone: "none" },
}

const ACTION_META: Record<OjSyncAction, Omit<OjSyncActionView, "id">> = {
  VIEW_SYNC: { label: "同步状态", variant: "ghost", testId: "oj-sync-state", danger: false },
  MANAGE_AUTHORIZATION: {
    label: "管理授权",
    variant: "ghost",
    testId: "oj-manage-auth",
    danger: false,
  },
  REBIND_ACCOUNT: { label: "换绑", variant: "ghost", testId: "oj-rebind", danger: false },
  BIND_ACCOUNT: { label: "绑定", variant: "primary", testId: "oj-bind", danger: false },
  PLUGIN_GUIDE: { label: "如何绑定", variant: "ghost", testId: "oj-plugin-guide", danger: false },
  UNBIND: { label: "解绑", variant: "ghost", testId: "oj-unbind", danger: true },
}

/** 绑定状态胶囊：只翻译后端 binding_state，过期/撤销/历史账号不显示成可用。 */
export const bindingStatePresentation = (
  state: OjBindingState,
): { text: string; tone: StatusTone } => BINDING_STATE_TEXT[state]

/** 最近一次同步摘要行。 */
export const syncSummaryLine = (sync: OjSyncSummary): string => {
  switch (sync.status) {
    case "NEVER":
      return "尚未同步"
    case "QUEUED":
      return "排队中"
    case "RUNNING":
      return "同步中"
    case "SUCCEEDED":
      return sync.last_success_at
        ? "上次同步 " + formatMonthDayTime(sync.last_success_at)
        : "同步成功"
    case "FAILED":
      return "上次同步失败"
    default:
      return "尚未同步"
  }
}

/** 授权摘要行：状态只读 effective_status；永久授权不展示有效期。 */
export const authorizationSummaryLine = (authorization: PluginAuthorization): string => {
  const status = authStatusText(authorization.effective_status)
  if (authorization.effective_status === "ACTIVE") {
    const parts = [status]
    if (authorization.last_used_at) {
      parts.push("上次使用 " + formatMonthDayTime(authorization.last_used_at))
    }
    return parts.join(" · ")
  }
  if (authorization.effective_status === "REVOKED") {
    const parts = [status]
    if (authorization.revoked_at) {
      parts.push("撤销于 " + formatMonthDayTime(authorization.revoked_at))
    }
    return parts.join(" · ")
  }
  return status
}

const actionViews = (actions: OjSyncAction[], bound: boolean): OjSyncActionView[] =>
  actions.map((action) => {
    const meta = ACTION_META[action]
    if (action === "PLUGIN_GUIDE") {
      return { id: action, ...meta, label: bound ? "如何同步" : "如何绑定" }
    }
    return { id: action, ...meta }
  })

/** 单平台总览 → 行视图（顺序、动作、按钮外观全部以入参为准，不补不删）。 */
export const toOjSyncRowView = (item: OjSyncPlatform): OjSyncRowView => {
  const meta = bindingStatePresentation(item.binding_state)
  const label = platformLabelOf(item.platform)
  const failed = item.sync.status === "FAILED"
  const reason = failed
    ? syncFailureReason(item.failure_code, item.failure_message)
    : { text: "", code: "" }
  const failureText = failed ? reason.text || "同步失败，请稍后重试。" : ""
  const plugin = item.channel === "PLUGIN"
  const authRevoked =
    plugin &&
    !item.bound &&
    (item.binding_state === "AUTH_REVOKED" || item.authorization?.effective_status === "REVOKED")
  const interrupted = plugin && Boolean(item.sync.interrupted)
  let syncHint = ""
  if (!failed) {
    if (authRevoked) {
      syncHint = "授权已撤销，同步已停止；重新连接即可恢复，已同步数据保留。"
    } else if (interrupted) {
      syncHint = `上次同步未完成，不影响授权；下次打开${label}页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。`
    }
  }
  const publicAccount = item.public_account ?? ""
  const publicAccountHint =
    item.channel === "PLUGIN" && item.bound && !publicAccount
      ? "主页未显示 · 更新插件并同步一次"
      : ""
  const legacyAccountLabel =
    item.channel === "PLUGIN" && !item.bound && !publicAccount ? (item.account?.username ?? "") : ""
  return {
    platform: item.platform,
    channel: item.channel,
    channelLabel: syncModeText(item.channel),
    label,
    colorVar: platformColorVarOf(item.platform),
    description: getOjPlatform(item.platform)?.description ?? "",
    bound: item.bound,
    stateText: meta.text,
    stateTone: meta.tone,
    publicAccount,
    publicAccountHint,
    legacyAccountLabel,
    authorizationLine: item.authorization ? authorizationSummaryLine(item.authorization) : "",
    syncLine: syncSummaryLine(item.sync),
    syncHint,
    failureText,
    failureCode: reason.code,
    needsRebindHint: item.sync.needs_rebind ? "账号可能已改名或失效，建议换绑后再同步。" : "",
    pendingFullSync: item.channel === "SERVER" && item.sync.pending_full_sync,
    submissionCount: item.submission_count,
    actions: actionViews(item.actions, item.bound),
    unbindMessage: unbindConfirmMessage({
      platform: item.platform,
      channel: item.channel,
      username: item.account?.username ?? null,
      submits: item.submission_count,
    }),
    raw: item,
  }
}
