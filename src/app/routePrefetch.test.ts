/**
 * 路由 chunk 预热：初始化空闲预取、角色过滤、hover/focus 触发、Promise 去重、失败静默与空闲调度回退。
 * 使用假路由 + spy loader，不实际加载页面模块，也不产生任何 API 请求。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { flushPromises } from "@vue/test-utils"
import { createMemoryHistory, createRouter, type RouteRecordRaw, type Router } from "vue-router"
import {
  installRoutePrefetch,
  prefetchRouteLoader,
  scheduleIdleTask,
  type RoutePrefetchContext,
} from "@/app/routePrefetch"

type Loader = ReturnType<typeof vi.fn<() => Promise<{ template: string }>>>

interface Fixture {
  router: Router
  loaders: {
    home: Loader
    taskDetail: Loader
    staff: Loader
    admin: Loader
    login: Loader
    notFound: Loader
  }
}

const buildFixture = (): Fixture => {
  const loaders = {
    home: vi.fn(async () => ({ template: "<div />" })),
    taskDetail: vi.fn(async () => ({ template: "<div />" })),
    staff: vi.fn(async () => ({ template: "<div />" })),
    admin: vi.fn(async () => ({ template: "<div />" })),
    login: vi.fn(async () => ({ template: "<div />" })),
    notFound: vi.fn(async () => ({ template: "<div />" })),
  }
  const routes = [
    { path: "/home", name: "Home", component: loaders.home },
    { path: "/tasks/:id", name: "TaskDetail", component: loaders.taskDetail },
    {
      path: "/culture/review",
      name: "CultureReview",
      component: loaders.staff,
      meta: { requiresRole: "staff" },
    },
    {
      path: "/dashboard",
      name: "AdminHome",
      component: loaders.admin,
      meta: { requiresRole: "admin" },
    },
    { path: "/login", name: "Login", component: loaders.login, meta: { public: true } },
    { path: "/old", redirect: "/home" },
    {
      path: "/:pathMatch(.*)*",
      name: "NotFound",
      component: loaders.notFound,
      meta: { public: true },
    },
  ] as RouteRecordRaw[]
  return { router: createRouter({ history: createMemoryHistory(), routes }), loaders }
}

const CONTEXT: Record<"guest" | "student" | "staff" | "admin", RoutePrefetchContext> = {
  guest: { isLogin: false, isStaff: false, isAdmin: false },
  student: { isLogin: true, isStaff: false, isAdmin: false },
  staff: { isLogin: true, isStaff: true, isAdmin: false },
  admin: { isLogin: true, isStaff: true, isAdmin: true },
}

const buildScheduler = () => {
  const tasks: Array<() => void> = []
  const cancel = new Map<() => void, () => void>()
  const scheduleIdle = (task: () => void): (() => void) => {
    tasks.push(task)
    const stop = (): void => {
      const index = tasks.indexOf(task)
      if (index >= 0) tasks.splice(index, 1)
    }
    cancel.set(task, stop)
    return stop
  }
  const runAll = (): void => {
    while (tasks.length > 0) {
      const task = tasks.shift()
      task?.()
    }
  }
  return { scheduleIdle, tasks, runAll }
}

const createRoot = (): HTMLElement => document.createElement("div")

const hover = (root: HTMLElement, href: string): void => {
  const anchor = document.createElement("a")
  anchor.setAttribute("href", href)
  const child = document.createElement("span")
  anchor.appendChild(child)
  root.appendChild(anchor)
  child.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
}

const focus = (root: HTMLElement, href: string): void => {
  const anchor = document.createElement("a")
  anchor.setAttribute("href", href)
  root.appendChild(anchor)
  anchor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
}

const called = (loader: Loader): boolean => loader.mock.calls.length > 0

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.innerHTML = ""
})

describe("路由 chunk 预热", () => {
  it("安装后只安排空闲任务；空闲执行时只预取当前角色可访问的路由", async () => {
    const cases: Array<{
      role: keyof typeof CONTEXT
      expected: Array<keyof Fixture["loaders"]>
    }> = [
      { role: "guest", expected: ["login", "notFound"] },
      { role: "student", expected: ["home", "taskDetail"] },
      { role: "staff", expected: ["home", "taskDetail", "staff"] },
      { role: "admin", expected: ["home", "taskDetail", "staff", "admin"] },
    ]

    for (const { role, expected } of cases) {
      const { router, loaders } = buildFixture()
      const scheduler = buildScheduler()
      const handle = installRoutePrefetch(router, {
        getContext: () => CONTEXT[role],
        eventRoot: createRoot(),
        scheduleIdle: scheduler.scheduleIdle,
      })

      // 初始化只排队，不阻塞首屏/不立即加载
      expect(scheduler.tasks.length).toBe(1)
      for (const name of Object.keys(loaders) as Array<keyof Fixture["loaders"]>) {
        const earlyLoadReason = role + "/" + name + " 不应在空闲前加载"
        expect(called(loaders[name]), earlyLoadReason).toBe(false)
      }

      scheduler.runAll()
      await flushPromises()
      for (const name of Object.keys(loaders) as Array<keyof Fixture["loaders"]>) {
        expect(called(loaders[name]), role + "/" + name).toBe(expected.includes(name))
      }
      handle.dispose()
    }
  })

  it("初始化只排队不是立即加载：空闲任务执行前 loader 不被调用", async () => {
    const { router, loaders } = buildFixture()
    const scheduler = buildScheduler()
    const handle = installRoutePrefetch(router, {
      getContext: () => CONTEXT.student,
      eventRoot: createRoot(),
      scheduleIdle: scheduler.scheduleIdle,
    })
    expect(scheduler.tasks.length).toBe(1)
    expect(called(loaders.home)).toBe(false)
    scheduler.runAll()
    await vi.waitFor(() => expect(called(loaders.home)).toBe(true))
    expect(called(loaders.taskDetail)).toBe(true)
    expect(called(loaders.staff)).toBe(false)
    expect(called(loaders.admin)).toBe(false)
    expect(called(loaders.login)).toBe(false)
    handle.dispose()
  })

  it("会话未初始化（上下文为空）时不安排加载；hover/focus 预取目标且同一 loader 只 import 一次", async () => {
    const { router, loaders } = buildFixture()
    const scheduler = buildScheduler()
    const root = createRoot()
    let ctx: RoutePrefetchContext | null = null
    const handle = installRoutePrefetch(router, {
      getContext: () => ctx,
      eventRoot: root,
      scheduleIdle: scheduler.scheduleIdle,
    })
    scheduler.runAll()
    await Promise.resolve()
    for (const loader of Object.values(loaders)) expect(called(loader)).toBe(false)

    ctx = CONTEXT.student
    hover(root, "/tasks/abc")
    await vi.waitFor(() => expect(called(loaders.taskDetail)).toBe(true))
    hover(root, "/tasks/abc")
    focus(root, "/tasks/abc")
    await Promise.resolve()
    expect(loaders.taskDetail.mock.calls.length).toBe(1)

    // 无权限的目标与站外链接不预取
    hover(root, "/culture/review")
    hover(root, "https://example.com/dashboard")
    await Promise.resolve()
    expect(called(loaders.staff)).toBe(false)
    expect(called(loaders.admin)).toBe(false)

    // 焦点进入导航链接同样触发
    focus(root, "/home")
    await vi.waitFor(() => expect(called(loaders.home)).toBe(true))
    expect(loaders.home.mock.calls.length).toBe(1)
    handle.dispose()
  })

  it("重复的空闲预取不会重复调用同一动态 import", async () => {
    const { router, loaders } = buildFixture()
    const scheduler = buildScheduler()
    const handle = installRoutePrefetch(router, {
      getContext: () => CONTEXT.student,
      eventRoot: createRoot(),
      scheduleIdle: scheduler.scheduleIdle,
    })
    scheduler.runAll()
    await vi.waitFor(() => expect(called(loaders.home)).toBe(true))
    handle.prefetchAccessible()
    expect(scheduler.tasks.length).toBe(1)
    scheduler.runAll()
    await Promise.resolve()
    handle.prefetchTarget("/home")
    await Promise.resolve()
    expect(loaders.home.mock.calls.length).toBe(1)
    expect(loaders.taskDetail.mock.calls.length).toBe(1)
    handle.dispose()
  })

  it("预取失败被吞掉，不影响其它路由，后续可重试", async () => {
    const { router, loaders } = buildFixture()
    loaders.home.mockRejectedValueOnce(new Error("chunk load failed"))
    const scheduler = buildScheduler()
    const handle = installRoutePrefetch(router, {
      getContext: () => CONTEXT.student,
      eventRoot: createRoot(),
      scheduleIdle: scheduler.scheduleIdle,
    })
    scheduler.runAll()
    await flushPromises()
    expect(called(loaders.home)).toBe(true)
    expect(called(loaders.taskDetail)).toBe(true)

    // 失败不缓存：再次触发允许重试（第一次拒绝已消费，不产生未处理拒绝）
    await expect(prefetchRouteLoader(loaders.home)).resolves.toBeUndefined()
    expect(loaders.home.mock.calls.length).toBe(2)

    // 独立 loader 的失败同样只吞掉不抛出
    const failing = vi
      .fn<() => Promise<{ template: string }>>()
      .mockRejectedValueOnce(new Error("chunk load failed"))
      .mockResolvedValueOnce({ template: "<div />" })
    await expect(prefetchRouteLoader(failing)).resolves.toBeUndefined()
    expect(failing).toHaveBeenCalledTimes(1)
    await expect(prefetchRouteLoader(failing)).resolves.toBeUndefined()
    expect(failing).toHaveBeenCalledTimes(2)
    handle.dispose()
  })

  it("预取不发出任何 fetch/API 请求", async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    const { router } = buildFixture()
    const scheduler = buildScheduler()
    const root = createRoot()
    const handle = installRoutePrefetch(router, {
      getContext: () => CONTEXT.admin,
      eventRoot: root,
      scheduleIdle: scheduler.scheduleIdle,
    })
    scheduler.runAll()
    hover(root, "/tasks/abc")
    await Promise.resolve()
    expect(fetchSpy).not.toHaveBeenCalled()
    handle.dispose()
  })

  it("dispose 取消待执行的空闲任务并移除 hover/focus 监听", async () => {
    const { router, loaders } = buildFixture()
    const scheduler = buildScheduler()
    const root = createRoot()
    const handle = installRoutePrefetch(router, {
      getContext: () => CONTEXT.student,
      eventRoot: root,
      scheduleIdle: scheduler.scheduleIdle,
    })
    handle.dispose()
    expect(scheduler.tasks.length).toBe(0)
    hover(root, "/home")
    focus(root, "/home")
    handle.prefetchAccessible()
    handle.prefetchTarget("/home")
    await Promise.resolve()
    expect(called(loaders.home)).toBe(false)
    expect(scheduler.tasks.length).toBe(0)
  })
})

describe("空闲调度回退", () => {
  it("requestIdleCallback 存在时优先使用并支持取消", () => {
    let idleOptions: { timeout?: number } | undefined
    const idle = vi.fn((task: () => void, options?: { timeout?: number }) => {
      idleOptions = options
      task()
      return 7
    })
    const cancelIdle = vi.fn()
    vi.stubGlobal("requestIdleCallback", idle)
    vi.stubGlobal("cancelIdleCallback", cancelIdle)
    const task = vi.fn()
    const cancel = scheduleIdleTask(task)
    expect(idle).toHaveBeenCalledTimes(1)
    expect(idleOptions).toEqual({ timeout: 2000 })
    expect(task).toHaveBeenCalledTimes(1)
    cancel()
    expect(cancelIdle).toHaveBeenCalledWith(7)
  })

  it("requestIdleCallback 不存在时退回 setTimeout，可取消", () => {
    vi.useFakeTimers()
    vi.stubGlobal("requestIdleCallback", undefined)
    vi.stubGlobal("cancelIdleCallback", undefined)
    const task = vi.fn()
    const cancel = scheduleIdleTask(task)
    expect(task).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(task).toHaveBeenCalledTimes(1)

    const canceled = vi.fn()
    const stop = scheduleIdleTask(canceled)
    vi.advanceTimersByTime(199)
    expect(canceled).not.toHaveBeenCalled()
    stop()
    vi.advanceTimersByTime(200)
    expect(canceled).not.toHaveBeenCalled()
    cancel()
  })
})
