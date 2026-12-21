// =============================================================================
// packages/userscript/src/ui.ts — 同步进度面板（Shadow DOM，无第三方依赖）
//
// 职责：把 SyncProgress + 授权状态渲染成右下角胶囊 + 展开卡片；把用户点击转成
// SyncPanelAction 交给 index.ts。面板不联网、不读存储、不碰凭据。
//
// 交互：胶囊状态点、进度条、状态文案、自动同步间隔（0=关闭 / 30 分钟 ~ 6 小时，
// 默认 30 分钟）、连接/暂停/继续/重试。自动同步只在页面开着时发生，面板里用一句
// 话讲清「没开页面时不会同步」，不写「每 N 小时自动同步」这种会让人以为后台在跑的话。
// =============================================================================

import {
  AUTO_SYNC_MINUTE_OPTIONS,
  DEFAULT_AUTO_SYNC_MINUTES,
  autoSyncIntervalLabel,
  normalizeAutoSyncMinutes,
} from "./autosync"
import type { SyncProgress } from "./sync"

/**
 * 面板里那句「自动同步什么时候发生」：必须诚实——页面关掉就不会同步。
 * 0=关闭时直接说明只有手动。
 */
export function autoSyncNoteText(minutes: number): string {
  if (minutes === 0) return "已关闭自动同步：只在你点「开始同步」时上传。"
  return (
    "页面开着时每 " +
    autoSyncIntervalLabel(minutes) +
    "检查一次，关闭页面前会补一次；页面没开时不会同步。"
  )
}

/** 面板动作：index.ts 负责执行（面板只发意图）。 */
export type SyncPanelAction =
  "connect" | "sync" | "pause" | "resume" | "retry" | "cancel" | "close" | "forget" | "check-update"

export interface SyncPanelView {
  progress: SyncProgress
  /** 本机是否已保存有效 device token。 */
  authorized: boolean
  /** 已连接时的过期时间（ISO，可选展示）。 */
  expiresAt?: string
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
  ".capsule{box-sizing:border-box;display:flex;min-width:40px;min-height:96px;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:12px 9px;color:#fff;background:#2563eb;border-radius:14px 0 0 14px;box-shadow:0 8px 24px rgb(15 23 42/20%);white-space:nowrap;cursor:grab}",
  ".root[data-side=left] .capsule{border-radius:0 14px 14px 0}",
  ".capsule-label{writing-mode:vertical-rl;letter-spacing:.04em}",
  ".capsule-status{box-sizing:border-box;width:12px;height:12px;flex:none;border:2px solid rgb(255 255 255/58%);border-radius:50%;background:rgb(255 255 255/92%)}",
  ".capsule-status[data-state=syncing],.capsule-status[data-state=starting],.capsule-status[data-state=restarting]{border-color:rgb(255 255 255/38%);border-top-color:#fff;border-radius:50%;background:transparent;animation:jufe-spin .7s linear infinite}",
  ".capsule-status[data-state=error]{border-radius:2px;background:transparent;transform:rotate(45deg)}",
  ".capsule-status[data-state=cooldown]{border-style:dashed;background:transparent}",
  ".capsule-status[data-state=completed]{border-radius:50% 50% 3px 50%;background:#fff;transform:rotate(45deg)}",
  "@keyframes jufe-spin{to{transform:rotate(360deg)}}",
  ".card{box-sizing:border-box;position:absolute;top:0;right:0;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow-y:auto;padding:14px;border:1px solid rgb(148 163 184/35%);border-radius:14px;background:rgb(255 255 255/97%);box-shadow:0 18px 50px rgb(15 23 42/22%);opacity:0;transform:translateY(4px) scale(.98);transition:opacity 140ms ease,transform 140ms ease;pointer-events:none}",
  ".root[data-side=left] .card{right:auto;left:0}",
  ".card.is-visible{opacity:1;transform:none;pointer-events:auto}",
  ".card.is-closing{opacity:0;transform:translateY(4px) scale(.96);transition-duration:180ms}",
  ".card[hidden]{display:none}",
  ".heading{margin:0 0 2px;font-weight:700}",
  ".version{margin:0 0 8px;font-size:11px;color:#64748b}",
  ".status{min-height:42px;margin:0 0 6px;color:#475569}",
  ".last-sync{margin:0 0 6px;font-size:11px;color:#64748b}",
  ".last-sync[hidden]{display:none}",
  ".meta{margin:0 0 10px;font-size:11px;color:#64748b}",
  ".progress{display:block;width:100%;height:6px;margin:0 0 12px;accent-color:#2563eb}",
  ".progress[hidden]{display:none}",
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
export function primaryActionFor(view: SyncPanelView): {
  action: SyncPanelAction
  label: string
  disabled: boolean
} {
  const { progress, authorized } = view
  switch (progress.phase) {
    case "starting":
    case "syncing":
    case "restarting":
      return { action: "pause", label: "暂停", disabled: false }
    case "paused":
      return {
        action: authorized ? "resume" : "connect",
        label: authorized ? "继续同步" : "重新连接",
        disabled: false,
      }
    case "cooldown":
      return { action: "retry", label: "稍后重试", disabled: true }
    case "error":
      return {
        action: authorized ? "retry" : "connect",
        label: authorized ? "重试" : "重新连接",
        disabled: false,
      }
    case "completed":
      return {
        action: authorized ? "sync" : "connect",
        label: authorized ? "再次同步" : "重新连接",
        disabled: false,
      }
    case "idle":
    default:
      return {
        action: authorized ? "sync" : "connect",
        label: authorized ? "开始同步" : "连接 JUFE Algo",
        disabled: false,
      }
  }
}

/** 冷却倒计时文案（无 retryAt 时返回空串）。 */
export function cooldownText(retryAt: number | undefined, now: number): string {
  if (!retryAt || retryAt <= now) return ""
  const seconds = Math.ceil((retryAt - now) / 1000)
  if (seconds >= 60) return "约 " + Math.ceil(seconds / 60) + " 分钟后可重试"
  return "约 " + seconds + " 秒后可重试"
}

function formatTime(iso: string | undefined): string {
  if (!iso) return ""
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return ""
  return new Date(parsed).toLocaleString("zh-CN", { hour12: false })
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
  if (minutes < 1) return "刚刚"
  if (minutes < 60) return minutes + " 分钟前"
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + " 小时前"
  return Math.floor(hours / 24) + " 天前"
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
  const capsuleLabel = createElement<HTMLElement>(document, "span", "capsule-label", "JUFE 同步")
  const capsuleStatus = createElement<HTMLElement>(document, "span", "capsule-status")
  capsuleStatus.setAttribute("aria-hidden", "true")
  capsule.append(capsuleLabel, capsuleStatus)

  const card = createElement<HTMLElement>(document, "section", "card")
  card.hidden = true
  card.setAttribute("aria-label", "JUFE Algo 同步插件")
  const heading = createElement<HTMLElement>(document, "h2", "heading", "JUFE Algo 同步插件")
  const versionLine = createElement<HTMLElement>(
    document,
    "p",
    "version",
    options.version ? "脚本版本 v" + options.version : "",
  )
  const status = createElement<HTMLElement>(document, "p", "status")
  status.setAttribute("aria-live", "polite")
  status.dataset.testid = "sync-status"
  const lastSync = createElement<HTMLElement>(document, "p", "last-sync")
  lastSync.dataset.testid = "last-sync"
  lastSync.hidden = true
  const meta = createElement<HTMLElement>(document, "p", "meta")
  meta.dataset.testid = "sync-meta"
  const progress = document.createElement("progress") as HTMLProgressElement
  progress.className = "progress"
  progress.setAttribute("aria-label", "同步进度")
  progress.hidden = true

  const settings = createElement<HTMLElement>(document, "div", "settings")
  const settingsLabel = createElement<HTMLElement>(document, "label", "settings-label", "自动同步")
  const autoSync = document.createElement("select") as HTMLSelectElement
  autoSync.className = "settings-select"
  autoSync.dataset.setting = "auto-sync-minutes"
  autoSync.setAttribute("aria-label", "自动同步间隔")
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

  const actions = createElement<HTMLElement>(document, "div", "actions")
  const updateButton = createElement<HTMLButtonElement>(document, "button", "close", "检查更新")
  updateButton.type = "button"
  updateButton.dataset.action = "check-update"
  updateButton.addEventListener("click", () => {
    if (!options.onCheckUpdate || updateButton.disabled) return
    updateButton.disabled = true
    updateButton.textContent = "检查中…"
    updateNote.hidden = false
    updateNote.textContent = "正在检查最新版本…"
    void options
      .onCheckUpdate()
      .then((message) => {
        updateNote.textContent = message
      })
      .catch(() => {
        updateNote.textContent = "检查更新失败，请稍后重试"
      })
      .finally(() => {
        updateButton.disabled = false
        updateButton.textContent = "检查更新"
      })
  })
  const forgetButton = createElement<HTMLButtonElement>(document, "button", "link", "忘记授权")
  forgetButton.type = "button"
  forgetButton.dataset.action = "forget"
  forgetButton.addEventListener("click", () => options.onAction("forget"))
  const closeButton = createElement<HTMLButtonElement>(document, "button", "link", "收起")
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
  card.append(heading, versionLine, status, lastSync, meta, updateNote, progress, settings, actions)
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
    lastSync.textContent = "上次同步 " + formatRelativeTime(timestamp, now())
  }

  const render = (): void => {
    const view = lastView
    if (!view) return
    const { progress: state } = view
    const action = primaryActionFor(view)
    capsuleStatus.dataset.state = state.phase
    capsule.dataset.state = state.phase
    status.textContent = state.message
    const pieces: string[] = []
    if (view.platformLabel) pieces.push("平台：" + view.platformLabel)
    pieces.push("已上传 " + state.pagesReceived + " 页 / " + state.recordsReceived + " 条")
    if (state.restarts > 0) pieces.push("重扫 " + state.restarts + " 次")
    if (view.authorized && view.expiresAt) pieces.push("凭据有效至 " + formatTime(view.expiresAt))
    if (!view.authorized) pieces.push("本机未保存有效凭据")
    const cooldown = cooldownText(state.retryAt, now())
    if (cooldown) pieces.push(cooldown)
    meta.textContent = pieces.join(" · ")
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
    forgetButton.hidden = !view.authorized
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
