/** 首页全站排行榜窗口：行内身份链接目标与缺失 id 回落。 */
import { beforeEach, describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import HomeRankingCard from "../HomeRankingCard.vue"

const RouterLinkStub = {
  props: ["to"],
  template: '<a :href="String(to)"><slot /></a>',
}

const rankingPage = (items: unknown[]) => ({
  items,
  scope: "GLOBAL",
  period: "CAREER",
  generated_at: "2026-12-08T03:00:00Z",
  expires_at: "2026-12-08T04:00:00Z",
  self: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  first: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  prev: null,
  next: null,
  last: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
})

describe("首页全站排行榜窗口 · 主页入口", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("行内有 user_id 时整行进入该用户主页；user_id 缺失或空白时回落 /rank；底部仍去完整榜单", async () => {
    const ghostName = "无号同学"
    const namedUserName = "有号同学"
    server.use(
      http.get("/api/rankings", () =>
        json(
          rankingPage([
            {
              rank: 1,
              user_id: "   ",
              username: "ghost",
              name: ghostName,
              role: "STUDENT",
              score: 5,
            },
            {
              rank: 2,
              user_id: "01930000-0000-7000-8000-000000000701",
              username: "rank_second",
              name: namedUserName,
              role: "STUDENT",
              score: 4,
            },
          ]),
        ),
      ),
    )
    const wrapper = mount(HomeRankingCard, { global: { stubs: { RouterLink: RouterLinkStub } } })
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="home-ranking-row"]')).toHaveLength(2),
    )
    const rows = wrapper.findAll('[data-testid="home-ranking-row"]')
    expect(rows[0]!.attributes("href")).toBe("/rank")
    expect(rows[0]!.attributes("href")).not.toContain("/users/")
    expect(rows[0]!.text()).toContain(ghostName)
    expect(rows[1]!.attributes("href")).toBe("/users/01930000-0000-7000-8000-000000000701")
    expect(rows[1]!.text()).toContain(namedUserName)
    expect(wrapper.get('[data-testid="home-ranking-all"]').attributes("href")).toBe("/rank")
    wrapper.unmount()
  })
})
