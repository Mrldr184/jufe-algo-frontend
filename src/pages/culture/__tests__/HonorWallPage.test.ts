/**
 * 荣誉墙：成员 name=null 显示「未知用户」/ 证书图 / 关联长文；
 * staff 新增荣誉的 422 映射到表单错误。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import {
  STUDENT_USER as STUDENT,
  cultureHonor,
  json,
  pageOf as pageWith,
  problemResponse,
} from "@/test/msw/handlers"
import HonorWallPage from "@/pages/culture/HonorWallPage.vue"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, { push: routerPush })
})

const TEACHER = {
  ...STUDENT,
  id: "01930000-0000-7000-8000-000000000002",
  username: "t",
  name: "李老师",
  role: "TEACHER",
  student_id: null,
}

const HONOR = cultureHonor({ link: "https://example.com/icpc" })

const pageOf = (items: unknown[]) => pageWith(items, "/api/culture/honors?limit=20")

const bodyEl = <T extends Element>(testid: string): T | null =>
  document.body.querySelector<T>('[data-testid="' + testid + '"]')

const setInput = async (testid: string, value: string): Promise<void> => {
  const input = bodyEl<HTMLInputElement>(testid)
  expect(input).toBeTruthy()
  input!.value = value
  input!.dispatchEvent(new Event("input", { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("荣誉墙（W5-09）", () => {
  beforeEach(() => {
    createTestPinia()
    routerPush.mockClear()
    signIn("STUDENT", { user: STUDENT, csrfToken: "csrf-token" })
  })

  it("正常：赛事/奖项/日期/成员（name=null → 未知用户）/证书图/相关长文", async () => {
    server.use(http.get("/api/culture/honors", () => json(pageOf([HONOR]))))
    const wrapper = mountPage(HonorWallPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(HONOR.contest_name))

    expect(wrapper.find('[data-testid="honor-card"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(HONOR.award_level)
    expect(wrapper.text()).toContain("2026-11-20")
    expect(wrapper.text()).toContain(HONOR.members[0]!.name)
    // members[1].name = null
    const members = wrapper.findAll('[data-testid="honor-member"]')
    expect(members).toHaveLength(HONOR.members.length)
    expect(members[1]!.text().trim().length).toBeGreaterThan(0)
    expect(members[1]!.text()).not.toBe(HONOR.members[0]!.name)
    expect(wrapper.find('[data-testid="honor-certificate"]').attributes("src")).toBe(
      "/api/culture/assets/" + HONOR.certificate_asset_id,
    )
    const articleLink = wrapper.find('[data-testid="honor-article-link"]')
    expect(articleLink.exists()).toBe(true)
    expect(articleLink.text().trim().length).toBeGreaterThan(0)
    // 学生没有维护入口
    expect(wrapper.find('[data-testid="honor-add"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="honor-edit"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("空态：没有荣誉记录时给出来因与维护入口判断", async () => {
    server.use(http.get("/api/culture/honors", () => json(pageOf([]))))
    const wrapper = mountPage(HonorWallPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="honor-add"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("staff 新增：搜索成员并加入（GET /api/users?keyword=），提交体带 member_user_ids", async () => {
    signIn("TEACHER", { user: TEACHER, csrfToken: "csrf-token" })
    const MEMBER = {
      id: "01930000-0000-7000-8000-000000000971",
      username: "s20230002",
      name: "李四",
      role: "STUDENT",
      status: "ACTIVE",
      student_id: null,
      email: null,
      avatar_url: "",
    }
    let keywordSeen: string | null = null
    let postBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/culture/honors", () => json(pageOf([]))),
      http.get("/api/users", ({ request }) => {
        keywordSeen = new URL(request.url).searchParams.get("keyword")
        return json({
          items: [MEMBER],
          self: "/api/users?keyword=" + (keywordSeen ?? ""),
          first: "/api/users",
          prev: null,
          next: null,
          last: "",
        })
      }),
      http.post("/api/culture/honors", async ({ request }) => {
        postBody = (await request.json()) as Record<string, unknown>
        return json(HONOR, { status: 201 })
      }),
    )
    const wrapper = mountPage(HonorWallPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    await wrapper.find('[data-testid="honor-add"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("honor-contest-name")).toBeTruthy())

    await setInput("honor-contest-name", "2026 校赛")
    await setInput("honor-member-keyword", MEMBER.name)
    bodyEl<HTMLButtonElement>("honor-member-search")!.click()
    await vi.waitFor(() => expect(bodyEl("honor-member-result")).toBeTruthy())
    expect(keywordSeen).toBe(MEMBER.name)
    bodyEl<HTMLButtonElement>("honor-member-result")!.click()
    await vi.waitFor(() =>
      expect(
        document.body.querySelector('[data-testid="honor-selected-member"]')?.textContent ?? "",
      ).toContain(MEMBER.name),
    )

    bodyEl<HTMLButtonElement>("honor-submit")!.click()
    await vi.waitFor(() => expect(postBody).toBeTruthy())
    expect(postBody).toMatchObject({
      contest_name: "2026 校赛",
      member_user_ids: [MEMBER.id],
    })
    await new Promise((resolve) => setTimeout(resolve, 30))
    wrapper.unmount()
  })

  it("staff 新增：422（关联长文不存在）映射到表单错误区", async () => {
    signIn("TEACHER", { user: TEACHER, csrfToken: "csrf-token" })
    let postBody: Record<string, unknown> | null = null
    const articleMissingDetail = "关联的荣誉长文不存在。"
    server.use(
      http.get("/api/culture/honors", () => json(pageOf([]))),
      http.post("/api/culture/honors", async ({ request }) => {
        postBody = (await request.json()) as Record<string, unknown>
        return problemResponse(422, "UNPROCESSABLE", articleMissingDetail)
      }),
    )
    const wrapper = mountPage(HonorWallPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    await wrapper.find('[data-testid="honor-add"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("honor-contest-name")).toBeTruthy())

    await setInput("honor-contest-name", "2026 校赛")
    await setInput("honor-award-level", "校级特等奖")
    bodyEl<HTMLButtonElement>("honor-submit")!.click()

    await vi.waitFor(() =>
      expect(bodyEl("honor-server-error")?.textContent ?? "").toContain(articleMissingDetail),
    )
    expect(postBody).toMatchObject({
      contest_name: "2026 校赛",
      award_level: "校级特等奖",
      member_user_ids: [],
      awarded_on: null,
      certificate_asset_id: null,
      article_id: null,
      link: null,
    })
    wrapper.unmount()
  })
})
