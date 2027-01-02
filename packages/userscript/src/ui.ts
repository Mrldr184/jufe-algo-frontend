// =============================================================================
// packages/userscript/src/ui.ts — 同步进度面板（Shadow DOM，无第三方依赖）
//
// 职责：把 SyncProgress + 授权状态渲染成贴边胶囊 + 展开卡片；把用户点击转成 SyncPanelAction
//       交给 index.ts。首次未连接展示三步引导与隐私说明；已连接展示进度/主按钮/自动同步设置。
// 不负责：联网、读存储、碰凭据、状态机判定（index/auth/sync 负责）、底层错误分类。
// 依赖：autosync 的间隔档位/上限与标签、sync 的 SyncProgress 类型、copy.ts 的面板主流程文案
//       （协议/抓取层细节错误消息由对应模块返回）。
// 约束：胶囊/卡片全部在 Shadow DOM 内；错误态用颜色+原因+下一步；同步中提示保持本页打开；
//       未连接时隐藏并禁用自动同步设置；文案不写「凭据有效至」或设备凭据有效期。
// =============================================================================

import {
  AUTO_SYNC_DAILY_LIMIT,
  AUTO_SYNC_MINUTE_OPTIONS,
  DEFAULT_AUTO_SYNC_MINUTES,
  autoSyncIntervalLabel,
  normalizeAutoSyncMinutes,
} from "./autosync"
import { copy } from "./copy"
import type { SyncProgress } from "./sync"

/**
 * 面板里那句「自动同步什么时候发生」：必须诚实——页面关掉就不会同步。
 * 0=关闭时直接说明只有手动。
 */
export function autoSyncNoteText(minutes: number): string {
  if (minutes === 0) return copy.settings.noteOff
  return copy.settings.noteOn(autoSyncIntervalLabel(minutes), AUTO_SYNC_DAILY_LIMIT)
}

/** 面板动作：index.ts 负责执行（面板只发意图）。 */
export type SyncPanelAction =
  "connect" | "sync" | "pause" | "resume" | "retry" | "cancel" | "close" | "forget" | "check-update"

export interface SyncPanelView {
  progress: SyncProgress
  /** 本机是否已保存 device token（设备授权永久有效，是否失效以服务端 401 清理为准）。 */
  authorized: boolean
  /** 当前平台展示名（洛谷 / QOJ / AtCoder）。 */
  platformLabel?: string
  /** 上次成功同步时间（epoch ms）；无记录时面板隐藏「上次同步」行。 */
  lastSuccessAt?: number
  /** 自动同步为什么停了（例如当日次数达上限）；空/缺失=不显示。 */
  autoSyncNotice?: string
}

/** 面板位置（胶囊吸附在左侧或右侧，offsetY 为距顶部像素）。 */
export interface PanelPosition {
  side: "left" | "right"
  offsetY: number
}

export interface SyncPanelOptions {
  document: Document
  onAction: (action: SyncPanelAction) => void
  onAutoSyncChange?: (minutes: number) => void
  autoSyncMinutes?: number
  /** 检查更新（可注入；返回给用户看的结果文案，抛错=检查失败）。 */
  onCheckUpdate?: () => Promise<string>
  /** 面板标题里的脚本版本（排障用）。 */
  version?: string
  /** 冷却倒计时的时钟（默认 Date.now；测试注入固定值）。 */
  now?: () => number
  /** 每秒重绘冷却倒计时（默认 true；测试可关掉）。 */
  countdown?: boolean
  /** 面板位置持久化（GM 存储由 index 注入；面板自身不读存储）。 */
  position?: {
    get: () => unknown
    set: (position: PanelPosition) => void | Promise<void>
  }
}

export interface SyncPanelHandle {
  update(view: SyncPanelView): void
  isOpen(): boolean
  toggle(open?: boolean): void
  destroy(): void
  /** 挂载的 host 节点（测试/排障用）。 */
  readonly host: HTMLElement
}

const PANEL_STYLES = [
  ":host{all:initial;color-scheme:light dark}",
  ".root{position:fixed;left:0;top:0;z-index:2147483000;font:13px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;color:#18212f;touch-action:none;will-change:transform}",
  ".root.is-snapping{transition:transform 140ms cubic-bezier(.23,1,.32,1)}",
  ".root[data-dragging] .capsule{cursor:grabbing}",
  "button{font:inherit;cursor:pointer;border:0}",
  "[hidden]{display:none !important}",
  ".capsule{box-sizing:border-box;display:flex;min-width:40px;min-height:96px;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:12px 9px;color:#fff;background:#2563eb;border-radius:14px 0 0 14px;box-shadow:0 8px 24px rgb(15 23 42/20%);white-space:nowrap;cursor:grab}",
  ".root[data-side=left] .capsule{border-radius:0 14px 14px 0}",
  ".capsule-label{writing-mode:vertical-rl;letter-spacing:.04em}",
  ".capsule-status{box-sizing:border-box;width:12px;height:12px;flex:none;border:2px solid rgb(255 255 255/58%);border-radius:50%;background:rgb(255 255 255/92%)}",
  ".capsule-status[data-state=syncing],.capsule-status[data-state=starting],.capsule-status[data-state=restarting]{border-color:rgb(255 255 255/38%);border-top-color:#fff;border-radius:50%;background:transparent;animation:jufe-spin .7s linear infinite}",
  ".capsule-status[data-state=error]{border-radius:2px;background:transparent;transform:rotate(45deg)}",
  ".capsule-status[data-state=cooldown]{border-style:dashed;background:transparent}",
  ".capsule-status[data-state=completed]{border-radius:50% 50% 3px 50%;background:#fff;transform:rotate(45deg)}",
  ".capsule-status[data-state=interrupted],.capsule-status[data-state=paused]{border-radius:50%;background:rgb(255 255 255/92%)}",
  "@keyframes jufe-spin{to{transform:rotate(360deg)}}",
  ".card{box-sizing:border-box;position:absolute;top:0;right:0;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow-y:auto;padding:14px;border:1px solid rgb(148 163 184/35%);border-radius:14px;background:rgb(255 255 255/97%);box-shadow:0 18px 50px rgb(15 23 42/22%);opacity:0;transform:translateY(4px) scale(.98);transition:opacity 140ms ease,transform 140ms ease;pointer-events:none}",
  ".root[data-side=left] .card{right:auto;left:0}",
  ".card.is-visible{opacity:1;transform:none;pointer-events:auto}",
  ".card.is-closing{opacity:0;transform:translateY(4px) scale(.96);transition-duration:180ms}",
  ".heading{margin:0 0 2px;font-weight:700}",
  ".version{margin:0 0 8px;font-size:11px;color:#64748b}",
  ".status{min-height:42px;margin:0 0 6px;color:#475569}",
  ".status[data-tone=error]{color:#b91c1c}",
  ".status[data-tone=warn]{color:#b45309}",
  ".status[data-tone=success]{color:#047857}",
  ".next-step{margin:0 0 8px;font-size:12px;color:#334155}",
  ".hint{margin:0 0 8px;font-size:11px;color:#64748b}",
  ".guide{margin:0 0 10px;padding:10px;border:1px solid rgb(148 163 184/35%);border-radius:10px;background:rgb(248 250 252/80%)}",
  ".guide-steps{margin:0 0 8px;padding-left:18px;font-size:12px;line-height:1.6;color:#334155}",
  ".guide-steps li{margin:0 0 3px}",
  ".trust{margin:0;font-size:11px;line-height:1.5;color:#475569}",
  ".last-sync{margin:0 0 6px;font-size:11px;color:#64748b}",
  ".meta{margin:0 0 10px;font-size:11px;color:#64748b}",
  ".forget-note{margin:0 0 10px;font-size:11px;line-height:1.5;color:#64748b}",
  ".progress{display:block;width:100%;height:6px;margin:0 0 12px;accent-color:#2563eb}",
  ".settings{display:flex;flex-direction:column;gap:4px;margin:0 0 10px;font-size:12px;color:#475569}",
  ".settings-note{margin:0;font-size:11px;line-height:1.5;color:#64748b}",
  ".settings-note-warn{color:#b45309}",
  ".settings-label{display:flex;align-items:center;justify-content:space-between;gap:12px}",
  ".settings-select{min-width:92px;padding:5px 7px;border:1px solid rgb(148 163 184/45%);border-radius:7px;background:transparent;color:inherit}",
  ".actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}",
  ".action{border-radius:9px;padding:7px 12px;background:#2563eb;color:#fff}",
  ".action:disabled{opacity:.55;cursor:default}",
  ".link{background:transparent;color:#475569;padding:7px 4px}",
  "@media (prefers-reduced-motion:reduce){.capsule-status{animation:none}}",
].join("")

function createElement<T extends HTMLElement>(
  document: Document,
  tag: string,
  className?: string,
  text?: string,
): T {
  const element = document.createElement(tag) as T
  if (className) element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

/** 依据状态给主按钮（面板只表达意图，实际执行在 index）。 */
export function primaryActionFor(
  view: SyncPanelView,
  nowMs: number = Date.now(),
): {
  action: SyncPanelAction
  label: string
  disabled: boolean
} {
  const { progress, authorized } = view
  switch (progress.phase) {
    case "starting":
    case "syncing":
    case "restarting":
      return { action: "pause", label: copy.buttons.pause, disabled: false }
    case "paused":
    case "interrupted":
      return {
        action: authorized ? "resume" : "connect",
        label: authorized ? copy.buttons.resume : copy.buttons.connect,
        disabled: false,
      }
    case "cooldown": {
      // 冷却倒计时期间按钮禁用并显示「稍后重试」；倒计时结束后恢复「重试」可点。
      const cooling = progress.retryAt === undefined || progress.retryAt > nowMs
      return cooling
        ? { action: "retry", label: copy.buttons.cooldown, disabled: true }
        : { action: "retry", label: copy.buttons.retry, disabled: false }
    }
    case "error":
      return {
        action: authorized ? "retry" : "connect",
        label: authorized ? copy.buttons.retry : copy.buttons.connect,
        disabled: false,
      }
    case "completed":
      return {
        action: authorized ? "sync" : "connect",
        label: authorized ? copy.buttons.syncAgain : copy.buttons.connect,
        disabled: false,
      }
    case "idle":
    default:
      return {
        action: authorized ? "sync" : "connect",
        label: authorized ? copy.buttons.sync : copy.buttons.connect,
        disabled: false,
      }
  }
}

/** 冷却倒计时文案（无 retryAt 时返回空串）。 */
export function cooldownText(retryAt: number | undefined, now: number): string {
  if (!retryAt || retryAt <= now) return ""
  const seconds = Math.ceil((retryAt - now) / 1000)
  if (seconds >= 60) return copy.meta.cooldownMinutes(Math.ceil(seconds / 60))
  return copy.meta.cooldownSeconds(seconds)
}

/** 校验 GM 里读出的位置形状。 */
export function isPanelPosition(value: unknown): value is PanelPosition {
  if (!value || typeof value !== "object") return false
  const position = value as { side?: unknown; offsetY?: unknown }
  return (
    (position.side === "left" || position.side === "right") &&
    typeof position.offsetY === "number" &&
    Number.isFinite(position.offsetY)
  )
}

/** 相对时间（上次同步）：刚刚 / N 分钟前 / N 小时前 / N 天前。 */
export function formatRelativeTime(timestamp: number, current: number): string {
  const minutes = Math.floor(Math.max(0, current - timestamp) / 60_000)
  if (minutes < 1) return copy.meta.justNow
  if (minutes < 60) return copy.meta.minutesAgo(minutes)
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return copy.meta.hoursAgo(hours)
  return copy.meta.daysAgo(Math.floor(hours / 24))
}

/** 当前视图下错误/成功/警告的视觉语气；与文案表一起决定错误态颜色。 */
export function statusToneFor(
  phase: SyncProgress["phase"],
): "error" | "warn" | "success" | "neutral" {
  if (phase === "error") return "error"
  if (phase === "cooldown") return "warn"
  if (phase === "completed") return "success"
  return "neutral"
}

/** 面板状态文案：初始 idle 按是否已连接换成对应引导句，其它状态直接用 progress.message。 */
export function statusTextFor(view: SyncPanelView): string {
  const { progress, authorized } = view
  if (progress.phase === "idle" && progress.message === copy.sync.initial) {
    return authorized ? copy.status.connectedIdle : copy.auth.idle
  }
  return progress.message
}

/** 面板 meta 行：平台、页码、已上传条数、重扫次数与冷却倒计时（不含凭据有效期）。 */
export function metaTextFor(view: SyncPanelView, now: number): string {
  const state = view.progress
  const pieces: string[] = []
  if (view.platformLabel) pieces.push(copy.meta.platform(view.platformLabel))
  const activePhases: ReadonlyArray<SyncProgress["phase"]> = [
    "starting",
    "syncing",
    "restarting",
    "paused",
    "interrupted",
    "cooldown",
    "error",
  ]
  if (activePhases.includes(state.phase)) {
    pieces.push(copy.meta.page(state.nextPage, state.totalPages))
  }
  if (
    activePhases.includes(state.phase) ||
    state.phase === "completed" ||
    state.pagesReceived > 0 ||
    state.recordsReceived > 0
  ) {
    pieces.push(copy.meta.uploaded(state.pagesReceived, state.recordsReceived))
  }
  if (state.restarts > 0) pieces.push(copy.meta.restarts(state.restarts))
  const cooldown = cooldownText(state.retryAt, now)
  if (cooldown) pieces.push(cooldown)
  return pieces.join(" · ")
}

/**
 * 挂载浮动面板。
 *
 * 返回的 handle 只有 update/toggle/destroy，方便 index 在状态机回调里驱动；
 * 所有按钮事件都走 onAction，面板自身不持有业务状态。
 */
export function mountSyncPanel(options: SyncPanelOptions): SyncPanelHandle {
  const document = options.document
  const now = options.now ?? (() => Date.now())
  const host = createElement<HTMLElement>(document, "div")
  host.dataset.jufeAlgoSync = ""
  const shadow = host.attachShadow({ mode: "open" })
  const style = createElement<HTMLStyleElement>(document, "style")
  style.textContent = PANEL_STYLES
  shadow.append(style)

  const root = createElement<HTMLElement>(document, "div", "root")
  const capsule = createElement<HTMLButtonElement>(document, "button", "capsule")
  capsule.type = "button"
  capsule.setAttribute("aria-expanded", "false")
  const capsuleLabel = createElement<HTMLElement>(
    document,
    "span",
    "capsule-label",
    copy.panel.capsuleLabel,
  )
  const capsuleStatus = createElement<HTMLElement>(document, "span", "capsule-status")
  capsuleStatus.setAttribute("aria-hidden", "true")
  capsule.append(capsuleLabel, capsuleStatus)

  const card = createElement<HTMLElement>(document, "section", "card")
  card.hidden = true
  card.setAttribute("aria-label", copy.panel.title)
  const heading = createElement<HTMLElement>(document, "h2", "heading", copy.panel.title)
  const versionLine = createElement<HTMLElement>(
    document,
    "p",
    "version",
    options.version ? copy.panel.version(options.version) : "",
  )
  const guide = createElement<HTMLElement>(document, "div", "guide")
  guide.dataset.testid = "connect-guide"
  guide.setAttribute("aria-label", copy.guide.ariaLabel)
  const guideSteps = createElement<HTMLElement>(document, "ol", "guide-steps")
  const guideStepLogin = createElement<HTMLElement>(document, "li")
  const guideStepConnect = createElement<HTMLElement>(
    document,
    "li",
    undefined,
    copy.guide.stepConnect,
  )
  const guideStepBack = createElement<HTMLElement>(document, "li", undefined, copy.guide.stepBack)
  guideSteps.append(guideStepLogin, guideStepConnect, guideStepBack)
  const trust = createElement<HTMLElement>(document, "p", "trust", copy.guide.trust)
  trust.dataset.testid = "trust-note"
  guide.append(guideSteps, trust)
  const status = createElement<HTMLElement>(document, "p", "status")
  status.setAttribute("aria-live", "polite")
  status.dataset.testid = "sync-status"
  const nextStep = createElement<HTMLElement>(document, "p", "next-step")
  nextStep.dataset.testid = "sync-next-step"
  nextStep.hidden = true
  const hint = createElement<HTMLElement>(document, "p", "hint")
  hint.dataset.testid = "sync-hint"
  hint.hidden = true
  const lastSync = createElement<HTMLElement>(document, "p", "last-sync")
  lastSync.dataset.testid = "last-sync"
  lastSync.hidden = true
  const meta = createElement<HTMLElement>(document, "p", "meta")
  meta.dataset.testid = "sync-meta"
  const progress = document.createElement("progress") as HTMLProgressElement
  progress.className = "progress"
  progress.setAttribute("aria-label", copy.panel.progressAria)
  progress.hidden = true

  const settings = createElement<HTMLElement>(document, "div", "settings")
  const settingsLabel = createElement<HTMLElement>(
    document,
    "label",
    "settings-label",
    copy.settings.label,
  )
  const autoSync = document.createElement("select") as HTMLSelectElement
  autoSync.className = "settings-select"
  autoSync.dataset.setting = "auto-sync-minutes"
  autoSync.setAttribute("aria-label", copy.settings.ariaLabel)
  // 0=关闭；最短 30 分钟（服务端没有按小时配额，请求速率由页间隔兜底）。
  for (const minutes of AUTO_SYNC_MINUTE_OPTIONS) {
    const option = document.createElement("option") as HTMLOptionElement
    option.value = String(minutes)
    option.textContent = autoSyncIntervalLabel(minutes)
    autoSync.append(option)
  }
  autoSync.value = String(
    normalizeAutoSyncMinutes(options.autoSyncMinutes ?? DEFAULT_AUTO_SYNC_MINUTES),
  )
  autoSync.addEventListener("change", () => {
    if (autoSync.disabled) return
    const minutes = normalizeAutoSyncMinutes(Number(autoSync.value))
    note.textContent = autoSyncNoteText(minutes)
    options.onAutoSyncChange?.(minutes)
  })
  settingsLabel.append(autoSync)
  const note = createElement<HTMLElement>(document, "p", "settings-note")
  note.dataset.testid = "auto-sync-note"
  note.textContent = autoSyncNoteText(Number(autoSync.value))
  // 自动同步停摆的原因要说出来：用户被「每天最多 24 次」限住时得知道为什么。
  const pauseNote = createElement<HTMLElement>(document, "p", "settings-note settings-note-warn")
  pauseNote.dataset.testid = "auto-sync-paused"
  pauseNote.hidden = true
  settings.append(settingsLabel, note, pauseNote)

  const updateNote = createElement<HTMLElement>(document, "p", "meta")
  updateNote.dataset.testid = "update-note"
  updateNote.hidden = true
  const forgetNote = createElement<HTMLElement>(
    document,
    "p",
    "forget-note",
    copy.settings.forgetNote,
  )
  forgetNote.dataset.testid = "forget-note"
  forgetNote.hidden = true

  const actions = createElement<HTMLElement>(document, "div", "actions")
  const updateButton = createElement<HTMLButtonElement>(
    document,
    "button",
    "link",
    copy.buttons.checkUpdate,
  )
  updateButton.type = "button"
  updateButton.dataset.action = "check-update"
  updateButton.addEventListener("click", () => {
    if (!options.onCheckUpdate || updateButton.disabled) return
    updateButton.disabled = true
    updateButton.textContent = copy.buttons.checkingUpdate
    updateNote.hidden = false
    updateNote.textContent = copy.update.checking
    void options
      .onCheckUpdate()
      .then((message) => {
        updateNote.textContent = message
      })
      .catch(() => {
        updateNote.textContent = copy.update.failure
      })
      .finally(() => {
        updateButton.disabled = false
        updateButton.textContent = copy.buttons.checkUpdate
      })
  })
  const forgetButton = createElement<HTMLButtonElement>(
    document,
    "button",
    "link",
    copy.buttons.forget,
  )
  forgetButton.type = "button"
  forgetButton.dataset.action = "forget"
  forgetButton.addEventListener("click", () => options.onAction("forget"))
  const closeButton = createElement<HTMLButtonElement>(
    document,
    "button",
    "link",
    copy.buttons.close,
  )
  closeButton.type = "button"
  closeButton.dataset.action = "close"
  closeButton.addEventListener("click", () => toggle(false))
  const primary = createElement<HTMLButtonElement>(document, "button", "action")
  primary.type = "button"
  primary.dataset.action = "primary"
  primary.addEventListener("click", () => {
    const action = primary.dataset.intent as SyncPanelAction | undefined
    if (action) options.onAction(action)
  })
  actions.append(updateButton, forgetButton, closeButton, primary)
  card.append(
    heading,
    versionLine,
    guide,
    status,
    nextStep,
    hint,
    lastSync,
    meta,
    progress,
    settings,
    updateNote,
    forgetNote,
    actions,
  )
  root.append(capsule, card)
  shadow.append(root)
  document.body.append(host)

  const ANIMATION_OPEN_MS = 140
  const ANIMATION_CLOSE_MS = 180
  const AUTO_COLLAPSE_MS = 2500
  const RELATIVE_REFRESH_MS = 60_000
  const CAPSULE_FALLBACK = { width: 40, height: 96 }

  const viewport = () => ({
    width: document.defaultView?.innerWidth ?? 1024,
    height: document.defaultView?.innerHeight ?? 768,
  })
  const capsuleSize = () => {
    const rect = capsule.getBoundingClientRect()
    return {
      width: rect.width || capsule.offsetWidth || CAPSULE_FALLBACK.width,
      height: rect.height || capsule.offsetHeight || CAPSULE_FALLBACK.height,
    }
  }
  const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value))

  let currentPosition: PanelPosition = { side: "right", offsetY: viewport().height * 0.42 }
  let hasExplicitPosition = false
  let hasDragged = false

  const setPosition = (position: PanelPosition): PanelPosition => {
    const size = viewport()
    const dimensions = capsuleSize()
    const offsetY = clamp(position.offsetY, 0, Math.max(0, size.height - dimensions.height))
    host.dataset.side = position.side
    root.dataset.side = position.side
    root.style.transform =
      position.side === "left"
        ? "translate3d(0, " + offsetY + "px, 0)"
        : "translate3d(" + Math.max(0, size.width - dimensions.width) + "px, " + offsetY + "px, 0)"
    currentPosition = { side: position.side, offsetY }
    hasExplicitPosition = true
    return currentPosition
  }
  const handleResize = (): void => {
    if (hasExplicitPosition) setPosition(currentPosition)
  }
  document.defaultView?.addEventListener("resize", handleResize)
  setPosition({ side: "right", offsetY: viewport().height * 0.42 })
  if (options.position) {
    void Promise.resolve(options.position.get()).then((saved) => {
      if (hasDragged) return
      if (isPanelPosition(saved)) setPosition(saved)
    })
  }

  interface DragState {
    startX: number
    startY: number
    startLeft: number
    startTop: number
    width: number
    height: number
    moved: boolean
    lastLeft: number
    lastTop: number
    position: PanelPosition
  }
  let drag: DragState | null = null
  let suppressClick = false
  let snapTimer: ReturnType<typeof setTimeout> | undefined

  const stopDragListeners = (): void => {
    document.removeEventListener("pointermove", onMouseMove)
    document.removeEventListener("pointerup", onMouseUp)
    document.removeEventListener("mousemove", onMouseMove)
    document.removeEventListener("mouseup", onMouseUp)
  }
  const onMouseMove = (event: MouseEvent): void => {
    if (!drag) return
    const size = viewport()
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    drag.moved ||= Math.abs(dx) > 4 || Math.abs(dy) > 4
    drag.lastLeft = clamp(drag.startLeft + dx, 0, Math.max(0, size.width - drag.width))
    drag.lastTop = clamp(drag.startTop + dy, 0, Math.max(0, size.height - drag.height))
    drag.position = {
      side: drag.lastLeft + drag.width / 2 < size.width / 2 ? "left" : "right",
      offsetY: drag.lastTop,
    }
    root.dataset.dragging = "true"
    root.classList.remove("is-snapping")
    root.style.transform = "translate3d(" + drag.lastLeft + "px, " + drag.lastTop + "px, 0)"
  }
  const onMouseUp = (): void => {
    if (!drag) return
    const moved = drag.moved
    const position = drag.position
    stopDragListeners()
    drag = null
    delete root.dataset.dragging
    if (!moved) {
      setPosition(currentPosition)
      return
    }
    suppressClick = true
    hasDragged = true
    root.classList.add("is-snapping")
    const saved = setPosition(position)
    if (snapTimer !== undefined) clearTimeout(snapTimer)
    snapTimer = setTimeout(() => root.classList.remove("is-snapping"), ANIMATION_OPEN_MS)
    void options.position?.set(saved)
  }
  const startDrag = (event: MouseEvent): void => {
    if (event.button !== 0 || drag) return
    const size = viewport()
    const dimensions = capsuleSize()
    const rect = capsule.getBoundingClientRect()
    const startLeft =
      rect.width > 0
        ? rect.left
        : currentPosition.side === "left"
          ? 0
          : Math.max(0, size.width - dimensions.width)
    const startTop = rect.height > 0 ? rect.top : currentPosition.offsetY
    drag = {
      startX: event.clientX,
      startY: event.clientY,
      startLeft,
      startTop,
      width: dimensions.width,
      height: dimensions.height,
      moved: false,
      lastLeft: startLeft,
      lastTop: startTop,
      position: currentPosition,
    }
    document.addEventListener("pointermove", onMouseMove)
    document.addEventListener("pointerup", onMouseUp)
    document.addEventListener("mousemove", onMouseMove)
    document.addEventListener("mouseup", onMouseUp)
  }
  // 鼠标与触屏都走同一套拖动状态；真实浏览器 pointerdown 先触发，mousedown 因 drag 已存在而忽略。
  capsule.addEventListener("pointerdown", startDrag)
  capsule.addEventListener("mousedown", startDrag)

  let openTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let autoCollapseTimer: ReturnType<typeof setTimeout> | undefined
  let relativeTimer: ReturnType<typeof setInterval> | undefined

  const isOpen = (): boolean => !card.hidden && !card.classList.contains("is-closing")

  const toggle = (open?: boolean): void => {
    const next = open === undefined ? !isOpen() : open
    if (next) {
      if (closeTimer !== undefined) {
        clearTimeout(closeTimer)
        closeTimer = undefined
      }
      card.hidden = false
      card.classList.remove("is-closing")
      card.classList.remove("is-visible")
      if (openTimer !== undefined) clearTimeout(openTimer)
      openTimer = setTimeout(() => {
        card.classList.add("is-visible")
        openTimer = undefined
      }, 0)
    } else {
      if (openTimer !== undefined) {
        clearTimeout(openTimer)
        openTimer = undefined
      }
      card.classList.remove("is-visible")
      card.classList.add("is-closing")
      if (closeTimer !== undefined) clearTimeout(closeTimer)
      closeTimer = setTimeout(() => {
        card.hidden = true
        card.classList.remove("is-closing")
        closeTimer = undefined
      }, ANIMATION_CLOSE_MS)
    }
    capsule.setAttribute("aria-expanded", next ? "true" : "false")
  }
  capsule.addEventListener("click", () => {
    if (suppressClick) {
      suppressClick = false
      return
    }
    toggle()
  })

  let timer: ReturnType<typeof setInterval> | undefined
  let lastView: SyncPanelView | null = null

  const renderLastSync = (): void => {
    const timestamp = lastView?.lastSuccessAt
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
      lastSync.hidden = true
      return
    }
    lastSync.hidden = false
    lastSync.textContent = copy.meta.lastSync(formatRelativeTime(timestamp, now()))
  }

  const render = (): void => {
    const view = lastView
    if (!view) return
    const { progress: state } = view
    const action = primaryActionFor(view, now())
    const tone = statusToneFor(state.phase)
    capsuleStatus.dataset.state = state.phase
    capsule.dataset.state = state.phase
    card.dataset.tone = tone
    status.dataset.tone = tone
    status.textContent = statusTextFor(view)
    nextStep.hidden = !state.nextStep
    nextStep.textContent = state.nextStep ?? ""
    const syncing =
      state.phase === "starting" || state.phase === "syncing" || state.phase === "restarting"
    hint.hidden = !syncing
    hint.textContent = syncing ? copy.status.keepOpen : ""
    meta.textContent = metaTextFor(view, now())
    if (state.totalPages > 0) {
      progress.hidden = false
      progress.max = state.totalPages
      progress.value = Math.min(state.pagesReceived, state.totalPages)
    } else {
      progress.hidden = true
      progress.max = 1
      progress.value = 0
    }
    primary.textContent = action.label
    primary.disabled = action.disabled
    primary.dataset.intent = action.action

    guide.hidden = view.authorized
    guideStepLogin.textContent = copy.guide.stepLogin(view.platformLabel)
    settings.hidden = !view.authorized
    autoSync.disabled = !view.authorized
    forgetButton.hidden = !view.authorized
    forgetNote.hidden = !view.authorized

    const autoSyncNotice = view.autoSyncNotice ?? ""
    pauseNote.hidden = autoSyncNotice === ""
    pauseNote.textContent = autoSyncNotice
    renderLastSync()
  }

  relativeTimer = setInterval(renderLastSync, RELATIVE_REFRESH_MS)

  const handle: SyncPanelHandle = {
    host,
    update(view) {
      const enteredCompleted =
        lastView?.progress.phase !== "completed" && view.progress.phase === "completed"
      lastView = view
      render()
      if (autoCollapseTimer !== undefined) {
        clearTimeout(autoCollapseTimer)
        autoCollapseTimer = undefined
      }
      if (enteredCompleted) {
        autoCollapseTimer = setTimeout(() => {
          autoCollapseTimer = undefined
          toggle(false)
        }, AUTO_COLLAPSE_MS)
      }
      if (options.countdown !== false && !timer) {
        timer = setInterval(render, 1000)
      }
    },
    isOpen() {
      return isOpen()
    },
    toggle(open) {
      toggle(open)
    },
    destroy() {
      if (timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
      if (relativeTimer !== undefined) {
        clearInterval(relativeTimer)
        relativeTimer = undefined
      }
      if (openTimer !== undefined) clearTimeout(openTimer)
      if (closeTimer !== undefined) clearTimeout(closeTimer)
      if (autoCollapseTimer !== undefined) clearTimeout(autoCollapseTimer)
      if (snapTimer !== undefined) clearTimeout(snapTimer)
      stopDragListeners()
      document.defaultView?.removeEventListener("resize", handleResize)
      host.remove()
    },
  }
  return handle
}
