/**
 * 用户主页参数切换：清旧实体、丢弃晚到旧响应（身份 / 统计）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import { json, userDetail, userStatistics } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const A_ID = "01930000-0000-7000-8000-000000000111"
const B_ID = "01930000-0000-7000-8000-000000000222"

const profileOf = (id: string, name: string, username: string, platform: string, handle: string) =>
  userDetail({
    id,
    name,
    username,
    admin_class: null,
    elective_class: null,
    oj_accounts: [{ platform, username: handle }],
  })

const PROFILE_A = profileOf(A_ID, "甲同学", "a_user", "CODEFORCES", "alice")
const PROFILE_B = profileOf(B_ID, "乙同学", "b_user", "QOJ", "bob")

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const buildRouter = async (id: string): Promise<Router> => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/users/:id", name: "UserProfile", component: { template: "<div />" } },
      { path: "/:pathMatch(.*)*", component: { template: "<div />" } },
    ],
  })
  await router.push("/users/" + id)
  await router.isReady()
  return router
}

const mountPage = (router: Router) =>
  mount(UserProfilePage, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const commonHandlers = () => [
  http.get("/api/users/:id/statistics", ({ params }) =>
    json(
      userStatistics({
        user_id: String(params.id),
        solved_problems: params.id === B_ID ? 77 : 888,
      }),
    ),
  ),
]

describe("用户主页参数切换", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession({
      user: {
        id: "01930000-0000-7000-8000-000000000999",
        username: "viewer",
        name: "查看者",
        role: "STUDENT",
        student_id: null,
        avatar_url: "",
      },
      csrf_token: "a".repeat(64),
      must_change_password: false,
    })
  })

  it("A 的晚到详情响应不会覆盖已切到的 B", async () => {
    const lateA = deferred()
    let aStarted = false
    server.use(
      http.get("/api/users/:id", async ({ params }) => {
        if (params.id === A_ID) {
          aStarted = true
          await lateA.promise
          return json(PROFILE_A)
        }
        return json(PROFILE_B)
      }),
      ...commonHandlers(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(aStarted).toBe(true))

    await router.push("/users/" + B_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_B.name))
    expect(wrapper.text()).not.toContain(PROFILE_A.name)

    lateA.resolve()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(wrapper.text()).toContain(PROFILE_B.name)
    expect(wrapper.text()).not.toContain(PROFILE_A.name)
    expect(wrapper.find('a[href="/users/' + A_ID + '"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("切换用户时先清空旧身份，新详情未返回前不展示旧用户", async () => {
    const gateB = deferred()
    server.use(
      http.get("/api/users/:id", async ({ params }) => {
        if (params.id === B_ID) await gateB.promise
        return json(params.id === A_ID ? PROFILE_A : PROFILE_B)
      }),
      ...commonHandlers(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_A.name))

    await router.push("/users/" + B_ID)
    await flushPromises()
    expect(wrapper.text()).not.toContain(PROFILE_A.name)
    expect(wrapper.text()).not.toContain("a_user")
    expect(wrapper.find('a[href="/users/' + A_ID + '"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("alice")

    gateB.resolve()
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_B.name))
    wrapper.unmount()
  })

  it("A 的晚到统计响应不会覆盖 B 的统计", async () => {
    const lateStatsA = deferred()
    let aStatsStarted = false
    server.use(
      http.get("/api/users/:id", ({ params }) => json(params.id === A_ID ? PROFILE_A : PROFILE_B)),
      http.get("/api/users/:id/statistics", async ({ params }) => {
        if (params.id === A_ID) {
          aStatsStarted = true
          await lateStatsA.promise
          return json(userStatistics({ user_id: A_ID, solved_problems: 999 }))
        }
        return json(userStatistics({ user_id: B_ID, solved_problems: 77 }))
      }),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_A.name))
    await vi.waitFor(() => expect(aStatsStarted).toBe(true))

    await router.push("/users/" + B_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_B.name))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="stat-solved"]').text()).toBe("77"))
    expect(wrapper.text()).not.toContain("999")

    lateStatsA.resolve()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(wrapper.get('[data-testid="stat-solved"]').text()).toBe("77")
    expect(wrapper.text()).not.toContain("999")
    expect(wrapper.text()).toContain(PROFILE_B.name)
    wrapper.unmount()
  })

  it("快速 A → B → A 往返后最终展示 A", async () => {
    server.use(
      http.get("/api/users/:id", ({ params }) => json(params.id === A_ID ? PROFILE_A : PROFILE_B)),
      ...commonHandlers(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_A.name))

    await router.push("/users/" + B_ID)
    await router.push("/users/" + A_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain(PROFILE_A.name))
    expect(wrapper.text()).not.toContain(PROFILE_B.name)
    expect(wrapper.text()).not.toContain("bob")
    wrapper.unmount()
  })
})
