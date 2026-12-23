/**
 * 荣誉墙（W5-09）：成员 name=null 显示「未知用户」/ 证书图 / 关联长文；
 * staff 新增荣誉的 422 映射到表单错误。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import HonorWallPage from "@/pages/culture/HonorWallPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: routerPush, replace: vi.fn() }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}
const TEACHER = {
  ...STUDENT,
  id: "01930000-0000-7000-8000-000000000002",
  username: "t",
  name: "李老师",
  role: "TEACHER",
  student_id: null,
}

const HONOR = {
  id: "01930000-0000-7000-8000-000000000961",
  contest_name: "2026 年 ICPC 江西省赛",
  award_level: "国家级一等奖",
  member_user_ids: ["01930000-0000-7000-8000-000000000971", "01930000-0000-7000-8000-000000000972"],
  members: [
    { user_id: "01930000-0000-7000-8000-000000000971", name: "张三" },
    // 已删号成员：name 为 null → 页面显示「未知用户」
    { user_id: "01930000-0000-7000-8000-000000000972", name: null },
  ],
  awarded_on: "2026-11-20",
  certificate_asset_id: "01930000-0000-7000-8000-000000000981",
  article_id: "01930000-0000-7000-8000-000000000991",
  link: "https://example.com/icpc",
  created_by: TEACHER.id,
  created_at: "2026-11-21T10:00:00Z",
  updated_at: "2026-11-21T10:00:00Z",
}

const pageOf = (items: unknown[]) => ({
  items,
  self: "/api/culture/honors?limit=20",
  first: "/api/culture/honors?limit=20",
  prev: null,
  next: null,
  last: "",
})

const mountPage = () =>
  mount(HonorWallPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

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
    setActivePinia(createPinia())
    routerPush.mockClear()
    useAuthStore().setSession({
      user: STUDENT,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
  })

  it("正常：赛事/奖项/日期/成员（name=null → 未知用户）/证书图/相关长文", async () => {
    server.use(http.get("/api/culture/honors", () => HttpResponse.json(pageOf([HONOR]))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(HONOR.contest_name))

    expect(wrapper.find('[data-testid="honor-card"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("国家级一等奖")
    expect(wrapper.text()).toContain("2026-11-20")
    expect(wrapper.text()).toContain("张三")
    // members[1].name = null
    expect(wrapper.text()).toContain("未知用户")
    expect(wrapper.find('[data-testid="honor-certificate"]').attributes("src")).toBe(
      "/api/culture/assets/" + HONOR.certificate_asset_id,
    )
    expect(wrapper.find('[data-testid="honor-article-link"]').text()).toContain("相关长文")
    // 学生没有维护入口
    expect(wrapper.find('[data-testid="honor-add"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="honor-edit"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("空态：没有荣誉记录时给出来因与维护入口判断", async () => {
    server.use(http.get("/api/culture/honors", () => HttpResponse.json(pageOf([]))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="honor-add"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("staff 新增：搜索成员并加入（GET /api/users?keyword=），提交体带 member_user_ids", async () => {
    useAuthStore().setSession({
      user: TEACHER,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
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
      http.get("/api/culture/honors", () => HttpResponse.json(pageOf([]))),
      http.get("/api/users", ({ request }) => {
        keywordSeen = new URL(request.url).searchParams.get("keyword")
        return HttpResponse.json({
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
        return HttpResponse.json(HONOR, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    await wrapper.find('[data-testid="honor-add"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("honor-contest-name")).toBeTruthy())

    await setInput("honor-contest-name", "2026 校赛")
    await setInput("honor-member-keyword", "李四")
    bodyEl<HTMLButtonElement>("honor-member-search")!.click()
    await vi.waitFor(() => expect(bodyEl("honor-member-result")).toBeTruthy())
    expect(keywordSeen).toBe("李四")
    bodyEl<HTMLButtonElement>("honor-member-result")!.click()
    await vi.waitFor(() =>
      expect(
        document.body.querySelector('[data-testid="honor-selected-member"]')?.textContent ?? "",
      ).toContain("李四"),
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
    useAuthStore().setSession({
      user: TEACHER,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
    let postBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/culture/honors", () => HttpResponse.json(pageOf([]))),
      http.post("/api/culture/honors", async ({ request }) => {
        postBody = (await request.json()) as Record<string, unknown>
        return problemResponse(422, "UNPROCESSABLE", "关联的荣誉长文不存在。")
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="honor-empty"]').exists()).toBe(true))
    await wrapper.find('[data-testid="honor-add"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("honor-contest-name")).toBeTruthy())

    await setInput("honor-contest-name", "2026 校赛")
    await setInput("honor-award-level", "校级特等奖")
    bodyEl<HTMLButtonElement>("honor-submit")!.click()

    await vi.waitFor(() =>
      expect(bodyEl("honor-server-error")?.textContent ?? "").toContain("关联的荣誉长文不存在"),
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
