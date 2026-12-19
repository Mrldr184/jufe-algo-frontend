/**
 * /rank KeepAlive 缓存实例的 query watcher 回归：离开 /rank 后不得改写目的路由 query。
 * 使用真实 createRouter + createMemoryHistory 与 App 同构的 KeepAlive 宿主，不 mock vue-router。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { KeepAlive, defineComponent, h, nextTick, type VNode } from "vue"
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter, RouterView, type Router } from "vue-router"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import {
  CACHED_PAGE_COMPONENT_NAMES,
  PAGE_CACHE_MAX,
  cachedPageKey,
  isCachedPageRoute,
} from "@/app/routePageCache"
import { CLASS_STATS, USER_DETAIL, rankingsPage } from "@/test/msw/handlers"
import { teamsPage } from "@/test/msw/teamHandlers"
import { useAuthStore } from "@/shared/stores/auth"

const CLASS_A = {
  id: "cls-a",
  type: "ADMIN",
  name: "计算机 2401 班",
  college: "",
  major: "",
  status: "ACTIVE",
  member_count: 2,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}

const classesPage = () => ({
  items: [CLASS_A],
  self: "/api/classes?limit=100&status=ACTIVE",
  first: "/api/classes?limit=100&status=ACTIVE",
  prev: null,
  next: null,
  last: "/api/classes?limit=100&status=ACTIVE",
})

const statsA = () => ({ ...CLASS_STATS, class_id: CLASS_A.id, class_name: CLASS_A.name })

const Dest = (name: string, text: string) =>
  defineComponent({
    name,
    setup: () => () => h("div", { "data-testid": "dest-" + name.toLowerCase() }, text),
  })

/** 与 App.vue:185-198 相同的结构：KeepAlive 常驻 + 仅白名单路由进缓存 */
const KeepAliveHost = defineComponent({
  name: "KeepAliveHost",
  setup() {
    return () =>
      h(RouterView, null, {
        default: ({
          Component,
          route: viewRoute,
        }: {
          Component?: VNode
          route: { name?: unknown }
        }) => {
          const cached = isCachedPageRoute(viewRoute.name as string | symbol | null | undefined)
          const key = cachedPageKey(
            viewRoute.name as string | symbol | null | undefined,
            "test-session",
          )
          return [
            h(
              KeepAlive,
              { include: CACHED_PAGE_COMPONENT_NAMES, max: PAGE_CACHE_MAX },
              {
                default: () => (cached && Component ? h(Component as Component, { key }) : null),
              },
            ),
            !cached && Component
              ? h(Component as Component, { key: String(viewRoute.name ?? "") })
              : null,
          ]
        },
      })
  },
})

const settle = async (): Promise<void> => {
  await nextTick()
  await flushPromises()
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
  await flushPromises()
}

const seedStudent = (): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

interface Mounted {
  router: Router
  wrapper: VueWrapper
}

const mountAt = async (path: string): Promise<Mounted> => {
  const pinia = createPinia()
  setActivePinia(pinia)
  seedStudent()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/rank", name: "Rank", component: RankPage },
      { path: "/classes/:id", name: "ClassDetail", component: Dest("ClassDetail", "班级详情") },
      { path: "/contests", name: "Contests", component: Dest("Contests", "比赛页") },
      {
        path: "/dashboard/users-roster",
        name: "AdminUsersRoster",
        component: Dest("UsersRoster", "用户与名单"),
      },
      { path: "/dashboard/system", name: "AdminSystem", component: Dest("System", "运维与系统") },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(KeepAliveHost, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: { "font-awesome-icon": true },
    },
  })
  await flushPromises()
  return { router, wrapper }
}

const installApis = (): void => {
  server.use(
    http.get("/api/users/:id", () =>
      HttpResponse.json({ ...USER_DETAIL, admin_class: null, elective_class: null }),
    ),
    http.get("/api/teams", () => HttpResponse.json(teamsPage([]))),
    http.get("/api/rankings", () => HttpResponse.json(rankingsPage(false))),
    http.get("/api/classes", () => HttpResponse.json(classesPage())),
    http.get("/api/classes/:id/statistics", () => HttpResponse.json(statsA())),
  )
}

describe("排行榜 KeepAlive 跨页 query 隔离（真实 Router + KeepAlive）", () => {
  beforeEach(() => {
    installApis()
  })

  it("离开 /rank 到 /contests?tab=calendar 等目的页保留 query；回 /rank 仍能按外部 query 同步", async () => {
    const { router, wrapper } = await mountAt("/rank")
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(router.currentRoute.value.fullPath).toBe("/rank")

    await router.push("/contests?tab=calendar")
    await settle()
    expect(router.currentRoute.value.name).toBe("Contests")
    expect(router.currentRoute.value.fullPath).toBe("/contests?tab=calendar")
    expect(router.currentRoute.value.query).toEqual({ tab: "calendar" })
    expect(wrapper.find('[data-testid="dest-contests"]').exists()).toBe(true)

    await router.push("/dashboard/users-roster?tab=import")
    await settle()
    expect(router.currentRoute.value.fullPath).toBe("/dashboard/users-roster?tab=import")
    expect(router.currentRoute.value.query).toEqual({ tab: "import" })

    await router.push("/dashboard/system?tab=logs")
    await settle()
    expect(router.currentRoute.value.fullPath).toBe("/dashboard/system?tab=logs")
    expect(router.currentRoute.value.query).toEqual({ tab: "logs" })

    // 缓存的 RankPage 再次激活：外部 query 仍能驱动班级总览并回写 class
    await router.push("/rank?tab=classes")
    await vi.waitFor(() => expect(router.currentRoute.value.query.tab).toBe("classes"))
    await vi.waitFor(() => expect(router.currentRoute.value.query.class).toBe(CLASS_A.id))
    expect(router.currentRoute.value.path).toBe("/rank")
    await vi.waitFor(() => expect(wrapper.text()).toContain(CLASS_A.name))
    wrapper.unmount()
  })

  it("/rank 内仍归一 ranking/非法 tab 与失效 class，离开后目的 query 不被清", async () => {
    const { router, wrapper } = await mountAt("/rank?tab=ranking&class=stale")
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe("/rank"))

    await router.push("/rank?tab=classes&class=not-exist")
    await vi.waitFor(() => expect(router.currentRoute.value.query.class).toBe(CLASS_A.id))
    expect(router.currentRoute.value.query.tab).toBe("classes")

    await router.push("/rank?tab=nonsense&class=other")
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe("/rank"))

    await router.push("/contests?tab=calendar")
    await settle()
    expect(router.currentRoute.value.fullPath).toBe("/contests?tab=calendar")
    expect(router.currentRoute.value.query).toEqual({ tab: "calendar" })
    wrapper.unmount()
  })

  it("班级列表在离开 /rank 后才返回：不改写目的页 query，也不触发班级统计/班内榜请求", async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let classesCalls = 0
    let statsCalls = 0
    let classRankCalls = 0
    server.use(
      http.get("/api/classes", async () => {
        classesCalls += 1
        await gate
        return HttpResponse.json(classesPage())
      }),
      http.get("/api/classes/:id/statistics", () => {
        statsCalls += 1
        return HttpResponse.json(statsA())
      }),
      http.get("/api/rankings", ({ request }) => {
        if (new URL(request.url).searchParams.get("scope") === "CLASS") classRankCalls += 1
        return HttpResponse.json(rankingsPage(false))
      }),
    )
    const { router, wrapper } = await mountAt("/rank?tab=classes")
    await vi.waitFor(() => expect(classesCalls).toBe(1))
    await router.push("/contests?tab=calendar")
    await settle()
    release()
    await settle()
    expect(router.currentRoute.value.fullPath).toBe("/contests?tab=calendar")
    expect(router.currentRoute.value.query).toEqual({ tab: "calendar" })
    expect(statsCalls).toBe(0)
    expect(classRankCalls).toBe(0)
    wrapper.unmount()
  })
})
