/**
 * 高频页面 KeepAlive 缓存与列表刷新语义（t8 的 inScope 单测落点）。
 *
 * - 白名单/真实组件名/会话 key：KeepAlive include 按组件名匹配，名字写错会静默不缓存；
 * - App.vue 的 RouterView+KeepAlive 集成：真实 KeepAlive + 内存路由，验证复用、
 *   非白名单不缓存、退出/换号/角色变化销毁旧缓存、非缓存登录页不被会话 key 重建；
 * - 文化列表后台刷新保留旧内容与请求竞态（KeepAlive 激活刷新的数据层依赖）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { type Component, defineComponent, nextTick, onActivated, onMounted, onUnmounted } from "vue"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import App from "@/App.vue"
import { routes } from "@/app/router"
import { useAuthStore } from "@/shared/stores/auth"
import { useCultureArticles } from "@/features/culture/useCultureArticles"
import HomePage from "@/pages/home/HomePage.vue"
import TasksPage from "@/pages/tasks/TasksPage.vue"
import RankPage from "@/pages/rank/RankPage.vue"
import TeamsPage from "@/pages/teams/TeamsPage.vue"
import ContestsPage from "@/pages/contests/ContestsPage.vue"
import CultureListPage from "@/pages/culture/CultureListPage.vue"
import {
  CACHED_PAGES,
  CACHED_PAGE_COMPONENT_NAMES,
  CACHED_PAGE_ROUTE_NAMES,
  PAGE_CACHE_MAX,
  cachedPageKey,
  isCachedPageRoute,
  pageCacheSessionKey,
} from "./routePageCache"

const badgeState = vi.hoisted(() => ({
  task: { value: 0 },
  team: { value: 0 },
}))

// App.vue 的待办徽标取数用 mock，避免单测发网络；页面组件导入不受影响。
vi.mock("@/features/task/badge", async () => {
  const { computed } = await import("vue")
  return {
    useTaskBadge: () => ({
      count: computed(() => badgeState.task.value),
      loading: { value: false },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team/useTeamBadge", async () => {
  const { computed } = await import("vue")
  return {
    useTeamBadge: () => ({
      counts: { value: null },
      total: computed(() => badgeState.team.value),
      loading: { value: false },
      error: { value: "" },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team/badge", () => ({
  onTeamBadgeUpdated: () => () => {},
}))

/* ------------------------------------------------------------------ *
 * 白名单与真实页面对齐
 * ------------------------------------------------------------------ */

const actualPages: Record<string, unknown> = {
  HomePage,
  TasksPage,
  RankPage,
  TeamsPage,
  ContestsPage,
  CultureListPage,
}

const MSG_MISSING_ROUTE = "路由表缺少："
const MSG_NOT_CACHED = " 不应被缓存"
const MSG_TASKS_CACHE_HIT = "返回 /tasks 应命中缓存而不是重新挂载"
const MSG_LOGIN_NOT_CACHED = "登录页不应被缓存"
const MSG_DETAIL_NOT_CACHED = "详情页不应被缓存"
const MSG_REGISTER_NOT_CACHED = "注册页不应被缓存"
const MSG_LOGIN_KEEP = "登录态变化不应重建正在填写的登录页"
const MSG_RANK_UNMOUNT = "退出后旧缓存实例应被卸载"
const MSG_TASKS_REMOUNT = "退出后当前页按匿名会话重新挂载"
const MSG_RANK_REUSE = "新用户不应复用上一用户的 rank 实例"
const MSG_TASKS_REUSE = "新用户会话内应复用刚缓存的实例"

const OLD_ARTICLE_TITLE = "旧文章"
const NEW_ARTICLE_TITLE = "新文章"
const OLD_CATEGORY_TITLE = "旧栏目文章"
const NEW_CATEGORY_TITLE = "新栏目文章"
const OLD_MORE_TITLE = "旧追加文章"
const FIRST_PAGE_TITLE = "第一页文章"

const componentNameOf = (component: unknown): string => {
  const named = component as { name?: string; __name?: string }
  return named.name ?? named.__name ?? ""
}

describe("routePageCache：白名单", () => {
  it("每个白名单路由都在真实路由表里，组件名与实际页面组件一致", () => {
    const routeNames = new Set(
      routes.map((route) => (typeof route.name === "string" ? route.name : "")),
    )
    expect(CACHED_PAGES.length).toBeGreaterThan(0)
    for (const page of CACHED_PAGES) {
      const missingReason = MSG_MISSING_ROUTE + page.route
      expect(routeNames.has(page.route), missingReason).toBe(true)
      expect(componentNameOf(actualPages[page.component]), page.component).toBe(page.component)
    }
    expect(CACHED_PAGE_COMPONENT_NAMES).toEqual(CACHED_PAGES.map((page) => page.component))
    expect(CACHED_PAGE_ROUTE_NAMES).toEqual(CACHED_PAGES.map((page) => page.route))
  })

  it("缓存上限不超过 8，白名单去重；表单/登录/详情/后台/轮询路由不在白名单", () => {
    expect(PAGE_CACHE_MAX).toBeLessThanOrEqual(8)
    expect(CACHED_PAGES.length).toBeLessThanOrEqual(PAGE_CACHE_MAX)
    expect(new Set(CACHED_PAGE_ROUTE_NAMES).size).toBe(CACHED_PAGES.length)
    expect(new Set(CACHED_PAGE_COMPONENT_NAMES).size).toBe(CACHED_PAGES.length)
    for (const routeName of [
      "Login",
      "Register",
      "TaskNew",
      "TaskEdit",
      "TaskDetail",
      "TeamDetail",
      "CultureDetail",
      "ContestDetail",
      "AdminTasks",
      "MyExports",
      "Profile",
    ]) {
      const notCachedReason = routeName + MSG_NOT_CACHED
      expect(isCachedPageRoute(routeName), notCachedReason).toBe(false)
    }
    expect(isCachedPageRoute(null)).toBe(false)
    expect(isCachedPageRoute(undefined)).toBe(false)
    expect(isCachedPageRoute(Symbol("Tasks"))).toBe(false)
  })
})

describe("routePageCache：会话 key", () => {
  it("包含用户 id 与角色；匿名、换号、角色变化都得到不同 key", () => {
    const userA = pageCacheSessionKey({ id: "user-a", role: "STUDENT" })
    const userB = pageCacheSessionKey({ id: "user-b", role: "STUDENT" })
    const userATeacher = pageCacheSessionKey({ id: "user-a", role: "TEACHER" })
    expect(userA).toContain("user-a")
    expect(userA).toContain("STUDENT")
    expect(userA).not.toBe(userB)
    expect(userA).not.toBe(userATeacher)
    expect(pageCacheSessionKey(null)).toBe("anonymous")
    expect(pageCacheSessionKey(undefined)).toBe("anonymous")
    expect(pageCacheSessionKey({ id: "", role: "STUDENT" })).toBe("anonymous")
    expect(pageCacheSessionKey({ id: "user-a", role: "STUDENT" })).not.toBe("anonymous")
  })

  it("缓存实例 key 只给白名单路由，且带会话；非白名单返回 undefined（不改变原有复用）", () => {
    const session = pageCacheSessionKey({ id: "user-a", role: "STUDENT" })
    expect(cachedPageKey("Tasks", session)).toBe(session + ":Tasks")
    expect(cachedPageKey("Tasks", session)).not.toBe(cachedPageKey("Rank", session))
    expect(cachedPageKey("Tasks", pageCacheSessionKey({ id: "user-b", role: "STUDENT" }))).not.toBe(
      cachedPageKey("Tasks", session),
    )
    expect(cachedPageKey("Login", session)).toBeUndefined()
    expect(cachedPageKey("TaskDetail", session)).toBeUndefined()
    expect(cachedPageKey(undefined, session)).toBeUndefined()
  })
})

/* ------------------------------------------------------------------ *
 * App.vue：RouterView + KeepAlive 集成（真实 KeepAlive + 内存路由）
 * ------------------------------------------------------------------ */

interface PageState {
  mounts: number
  unmounts: number
  activations: number
}

/** 用真实 KeepAlive 的 activated/deactivated 生命周期观察缓存命中（不依赖页面实现） */
const makePage = (name: string): { component: Component; state: PageState } => {
  const state: PageState = { mounts: 0, unmounts: 0, activations: 0 }
  const component = defineComponent({
    name,
    setup() {
      onMounted(() => {
        state.mounts += 1
      })
      onUnmounted(() => {
        state.unmounts += 1
      })
      onActivated(() => {
        state.activations += 1
      })
      return { state }
    },
    template: "<div>{{ state.mounts }}</div>",
  })
  return { component, state }
}

const pages = {
  home: makePage("HomePage"),
  tasks: makePage("TasksPage"),
  rank: makePage("RankPage"),
  teams: makePage("TeamsPage"),
  contests: makePage("ContestsPage"),
  culture: makePage("CultureListPage"),
  login: makePage("LoginPage"),
  register: makePage("RegisterPage"),
  detail: makePage("TaskDetailPage"),
  other: makePage("OtherPage"),
}

const buildRouter = (): Router =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "Home", component: pages.home.component },
      { path: "/tasks", name: "Tasks", component: pages.tasks.component },
      { path: "/rank", name: "Rank", component: pages.rank.component },
      { path: "/teams", name: "Teams", component: pages.teams.component },
      { path: "/contests", name: "Contests", component: pages.contests.component },
      { path: "/culture", name: "CultureList", component: pages.culture.component },
      { path: "/login", name: "Login", component: pages.login.component },
      { path: "/register", name: "Register", component: pages.register.component },
      { path: "/tasks/:id", name: "TaskDetail", component: pages.detail.component },
      { path: "/other", name: "Other", component: pages.other.component },
      // App.vue 会为侧栏全部菜单生成 RouterLink；catch-all 防止测试路由表缺路径时刷警告
      { path: "/:pathMatch(.*)*", name: "NotFound", component: pages.other.component },
    ],
  })

const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: null,
  avatar_url: "",
}

const signIn = (
  role: "STUDENT" | "ASSISTANT" | "ADMIN" | "TEACHER" = "STUDENT",
  id = STUDENT.id,
): void => {
  useAuthStore().setSession({
    user: { ...STUDENT, id, role },
    csrf_token: "csrf-token",
    must_change_password: false,
  })
}

const mountApp = (router: Router) =>
  mount(App, {
    global: {
      plugins: [router],
      stubs: {
        Footer: true,
        LoadingState: true,
        ToastNotification: true,
      },
    },
  })

const go = async (router: Router, path: string): Promise<void> => {
  await router.push(path)
  await flushPromises()
  await nextTick()
}

const resetPages = (): void => {
  for (const page of Object.values(pages)) {
    page.state.mounts = 0
    page.state.unmounts = 0
    page.state.activations = 0
  }
}

describe("App.vue 高频页面 KeepAlive 缓存", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    badgeState.task.value = 0
    badgeState.team.value = 0
    resetPages()
  })

  it("白名单页离开再回来复用实例；非白名单页不缓存（登录/详情每次都重新挂载）", async () => {
    signIn()
    const router = buildRouter()
    const wrapper = mountApp(router)
    await flushPromises()

    await go(router, "/tasks")
    expect(pages.tasks.state.mounts).toBe(1)
    await go(router, "/rank")
    expect(pages.rank.state.mounts).toBe(1)
    await go(router, "/tasks")
    expect(pages.tasks.state.mounts, MSG_TASKS_CACHE_HIT).toBe(1)
    expect(pages.tasks.state.activations).toBeGreaterThanOrEqual(2)

    await go(router, "/login")
    expect(pages.login.state.mounts).toBe(1)
    await go(router, "/tasks")
    await go(router, "/login")
    expect(pages.login.state.mounts, MSG_LOGIN_NOT_CACHED).toBe(2)

    await go(router, "/tasks/01930000-0000-7000-8000-000000000099")
    expect(pages.detail.state.mounts).toBe(1)
    await go(router, "/tasks")
    await go(router, "/tasks/01930000-0000-7000-8000-000000000099")
    expect(pages.detail.state.mounts, MSG_DETAIL_NOT_CACHED).toBe(2)

    await go(router, "/register")
    await go(router, "/tasks")
    await go(router, "/register")
    expect(pages.register.state.mounts, MSG_REGISTER_NOT_CACHED).toBe(2)
    wrapper.unmount()
  })

  it("非缓存页不随会话 key 变化被重建；旧用户缓存仍被销毁", async () => {
    signIn("STUDENT", "user-a")
    const router = buildRouter()
    const wrapper = mountApp(router)
    await flushPromises()

    await go(router, "/tasks")
    expect(pages.tasks.state.mounts).toBe(1)
    await go(router, "/login")
    expect(pages.login.state.mounts).toBe(1)

    // 登录页上发生会话切换（等价于填表提交成功后 setSession）：表单页不能被 Key 变化卸载重挂，
    // 否则登录请求回来后的 success 回调会丢，页面停在 /login。
    signIn("STUDENT", "user-b")
    await flushPromises()
    await nextTick()
    expect(pages.login.state.mounts, MSG_LOGIN_KEEP).toBe(1)

    // 旧用户缓存的 tasks 实例仍要被销毁；换号后进入 /tasks 必须重新挂载
    expect(pages.tasks.state.unmounts).toBe(1)
    await go(router, "/tasks")
    expect(pages.tasks.state.mounts).toBe(2)
    wrapper.unmount()
  })

  it("退出登录 / 切换账号 / 角色变化销毁旧缓存：旧实例卸载，新用户重新挂载", async () => {
    signIn("STUDENT", "user-a")
    const router = buildRouter()
    const wrapper = mountApp(router)
    await flushPromises()

    await go(router, "/tasks")
    await go(router, "/rank")
    await go(router, "/tasks")
    expect(pages.tasks.state.mounts).toBe(1)
    expect(pages.rank.state.mounts).toBe(1)
    expect(pages.rank.state.unmounts).toBe(0)

    // 退出：会话 key 从 user-a 变成 anonymous，KeepAlive 重建，缓存实例卸载
    useAuthStore().clearSession()
    await flushPromises()
    await nextTick()
    expect(pages.rank.state.unmounts, MSG_RANK_UNMOUNT).toBe(1)
    expect(pages.tasks.state.unmounts).toBe(1)
    expect(pages.tasks.state.mounts, MSG_TASKS_REMOUNT).toBe(2)

    // 换号登录：anonymous -> user-b，再次重建；旧用户的 rank 缓存不复用
    signIn("STUDENT", "user-b")
    await flushPromises()
    await nextTick()
    expect(pages.tasks.state.mounts).toBe(3)
    await go(router, "/rank")
    expect(pages.rank.state.mounts, MSG_RANK_REUSE).toBe(2)
    await go(router, "/tasks")
    expect(pages.tasks.state.mounts, MSG_TASKS_REUSE).toBe(3)

    // 角色变化：同一账号角色变化也要重建缓存
    signIn("TEACHER", "user-b")
    await flushPromises()
    await nextTick()
    expect(pages.tasks.state.mounts).toBe(4)
    expect(pages.tasks.state.unmounts).toBe(3)
    wrapper.unmount()
  })
})

/* ------------------------------------------------------------------ *
 * 文化列表：后台刷新保留旧内容与请求竞态
 * ------------------------------------------------------------------ */

const article = (id: string, title: string) => ({
  id,
  category: "NEWS",
  status: "PUBLISHED",
  title,
  summary: "",
  cover_asset_id: null,
  author_id: "01930000-0000-7000-8000-000000000001",
  author_name: "张三",
  pinned: false,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 1,
  like_count: 0,
  favorite_count: 0,
  tags: [],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
})

const pageOf = (items: unknown[]) => ({
  items,
  self: "/api/culture/articles?limit=20",
  first: "/api/culture/articles?limit=20",
  prev: null,
  next: null,
  last: "",
})

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("useCultureArticles：刷新保留旧内容与竞态", () => {
  it("刷新开始时保留旧文章，响应到达后才替换", async () => {
    const gate = deferred<void>()
    let calls = 0
    server.use(
      http.get("/api/culture/articles", async () => {
        calls += 1
        if (calls === 1) return json(pageOf([article("a1", OLD_ARTICLE_TITLE)]))
        await gate.promise
        return json(pageOf([article("a2", NEW_ARTICLE_TITLE)]))
      }),
    )
    const state = useCultureArticles()
    await state.load()
    expect(state.items.value.map((item) => item.title)).toEqual([OLD_ARTICLE_TITLE])

    const refreshing = state.refresh()
    expect(state.loading.value).toBe(true)
    expect(
      state.items.value.map((item) => item.title),
      "刷新中应保留旧文章",
    ).toEqual([OLD_ARTICLE_TITLE])

    gate.resolve()
    await refreshing
    expect(state.loading.value).toBe(false)
    expect(state.items.value.map((item) => item.title)).toEqual([NEW_ARTICLE_TITLE])
  })

  it("并发 load：先发后回的旧响应不能覆盖新栏目的结果", async () => {
    const firstGate = deferred<void>()
    server.use(
      http.get("/api/culture/articles", async ({ request }) => {
        const category = new URL(request.url).searchParams.get("category")
        if (!category) {
          await firstGate.promise
          return json(pageOf([article("old", OLD_CATEGORY_TITLE)]))
        }
        return json(pageOf([article("new", NEW_CATEGORY_TITLE)]))
      }),
    )
    const state = useCultureArticles()
    const first = state.load()
    const second = state.applyCategory("NEWS")
    await second
    expect(state.items.value.map((item) => item.title)).toEqual([NEW_CATEGORY_TITLE])
    expect(state.category.value).toBe("NEWS")

    firstGate.resolve()
    await first
    expect(
      state.items.value.map((item) => item.title),
      "旧响应应被丢弃",
    ).toEqual([NEW_CATEGORY_TITLE])
    expect(state.loading.value).toBe(false)
  })

  it("刷新会作废在途的「加载更多」：旧追加响应不能进入新列表", async () => {
    const moreGate = deferred<void>()
    let calls = 0
    server.use(
      http.get("/api/culture/articles", async ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        calls += 1
        if (cursor) {
          await moreGate.promise
          return json(pageOf([article("more", OLD_MORE_TITLE)]))
        }
        return json({
          ...pageOf([article("first", FIRST_PAGE_TITLE)]),
          next: "/api/culture/articles?limit=20&cursor=page2",
        })
      }),
    )
    const state = useCultureArticles()
    await state.load()
    expect(state.items.value.map((item) => item.title)).toEqual([FIRST_PAGE_TITLE])

    const loadingMore = state.loadMore()
    expect(state.loadingMore.value).toBe(true)
    const refreshing = state.refresh()
    await refreshing
    expect(state.items.value.map((item) => item.title)).toEqual([FIRST_PAGE_TITLE])
    expect(state.loadingMore.value).toBe(false)

    moreGate.resolve()
    await loadingMore
    expect(
      state.items.value.map((item) => item.title),
      "旧加载更多结果不应追加",
    ).toEqual([FIRST_PAGE_TITLE])
    expect(calls).toBeGreaterThanOrEqual(3)
  })
})
