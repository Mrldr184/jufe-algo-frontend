/**
 * 比赛排行榜同路由参数切换（/contests/A → /contests/B）：重新按新 id 请求、旧榜立即清空、
 * 晚到的旧响应不能覆盖当前比赛。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { createMemoryHistory, createRouter } from "vue-router"
import { delay, http } from "msw"
import { server } from "@/test/msw/server"
import { CONTEST_MATRIX, problemResponse, json } from "@/test/msw/handlers"
import ContestDetailPage from "@/pages/contests/ContestDetailPage.vue"

const CONTEST_A_ID = "01930000-0000-7000-8000-000000000902"
const CONTEST_B_ID = "01930000-0000-7000-8000-000000000903"

const matrixOf = (id: string, player: string) => ({
  ...CONTEST_MATRIX,
  contest_id: id,
  rows: [{ ...CONTEST_MATRIX.rows[0], user_id: id, username: "u_" + id.slice(-2), name: player }],
})
const MATRIX_A = matrixOf(CONTEST_A_ID, "选手甲")
const MATRIX_B = matrixOf(CONTEST_B_ID, "选手乙")

const buildRouter = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/contests", component: { template: "<div />" } },
      { path: "/contests/:id", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

const mountPage = (router: Awaited<ReturnType<typeof buildRouter>>) =>
  mount(ContestDetailPage, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const serveMatrix = (options: { aDelay?: number; bDelay?: number } = {}): string[] => {
  const seen: string[] = []
  server.use(
    http.get("/api/contests/:id/matrix", async ({ params }) => {
      const id = String(params.id)
      seen.push(id)
      if (id === CONTEST_A_ID) {
        if (options.aDelay) await delay(options.aDelay)
        return json(MATRIX_A)
      }
      if (id === CONTEST_B_ID) {
        if (options.bDelay) await delay(options.bDelay)
        return json(MATRIX_B)
      }
      return problemResponse(404, "NOT_FOUND", "比赛不存在。")
    }),
  )
  return seen
}

describe("比赛排行榜：同路由参数切换", () => {
  it("A→B：切换瞬间旧榜立即消失，重新请求 B 并只显示 B", async () => {
    const seen = serveMatrix({ bDelay: 60 })
    const router = await buildRouter("/contests/" + CONTEST_A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(MATRIX_A.rows[0]!.name))
    expect(wrapper.text()).not.toContain(MATRIX_B.rows[0]!.name)

    await router.push("/contests/" + CONTEST_B_ID)
    await nextTick()
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)

    await vi.waitFor(() => expect(wrapper.text()).toContain(MATRIX_B.rows[0]!.name))
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(wrapper.text()).toContain(MATRIX_B.rows[0]!.name)
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)
    expect(seen).toEqual([CONTEST_A_ID, CONTEST_B_ID])
    wrapper.unmount()
  })

  it("A 先发后回：B 已显示后，晚到的 A 响应被丢弃", async () => {
    const seen = serveMatrix({ aDelay: 140, bDelay: 10 })
    const router = await buildRouter("/contests/" + CONTEST_A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(seen).toContain(CONTEST_A_ID))

    await router.push("/contests/" + CONTEST_B_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain(MATRIX_B.rows[0]!.name))
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)

    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(wrapper.text()).toContain(MATRIX_B.rows[0]!.name)
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)
    expect(seen).toEqual([CONTEST_A_ID, CONTEST_B_ID])
    wrapper.unmount()
  })

  it("切到不存在的比赛：显示错误态，不保留上一榜", async () => {
    serveMatrix()
    const router = await buildRouter("/contests/" + CONTEST_A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(MATRIX_A.rows[0]!.name))

    await router.push("/contests/missing")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).not.toContain(MATRIX_A.rows[0]!.name)
    wrapper.unmount()
  })
})
