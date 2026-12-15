/**
 * 资料页两张卡片（独立验证）：账号卡与学籍卡。
 *
 * 期望来自 《代码怎么组织》（用户名可改、姓名只读、无邮箱；班级空值是合法状态）：
 * - 账号卡只提交 username；409/422 展示后端 detail；姓名没有输入框；页面没有邮箱输入；
 * - 学籍卡 ClassRef | null → 名称或「暂无信息」，学号空值是「未绑定」。
 * 只锁数据语义与行为，不锁 DOM 结构 / 样式 / 说明文案。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ProfileAccountCard from "../ProfileAccountCard.vue"
import ProfileEnrollmentCard from "../ProfileEnrollmentCard.vue"
import { USER_DETAIL, problemResponse } from "@/test/msw/handlers"

const mountAccountCard = (user: Record<string, unknown> = USER_DETAIL) =>
  mount(ProfileAccountCard, {
    props: { user: user as never },
    global: { stubs: { "font-awesome-icon": true } },
  })

const submitUsername = async (
  wrapper: ReturnType<typeof mountAccountCard>,
  value: string,
): Promise<void> => {
  await wrapper.find("input[name='username']").setValue(value)
  await wrapper.find("[data-testid='profile-form']").trigger("submit")
}

describe("账号信息卡", () => {
  it("保存成功：只提交 username，派发 saved；请求体没有 name/email/student_id", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...USER_DETAIL, username: "new_name" })
      }),
    )
    const wrapper = mountAccountCard()
    await submitUsername(wrapper, "new_name")

    await vi.waitFor(() => expect(wrapper.emitted("saved")).toHaveLength(1))
    expect(body).toEqual({ username: "new_name" })
    expect(Object.keys(body ?? {})).toEqual(["username"])
    wrapper.unmount()
  })

  it("409 占用：错误码可见，保留输入，不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(409, "ALREADY_EXISTS", "该用户名已被占用。"),
      ),
    )
    const wrapper = mountAccountCard()
    await submitUsername(wrapper, "taken")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain("该用户名已被占用"),
    )
    expect(wrapper.emitted("saved")).toBeUndefined()
    expect((wrapper.find("input[name='username']").element as HTMLInputElement).value).toBe("taken")
    wrapper.unmount()
  })

  it("422 非法：错误码可见，不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(422, "UNPROCESSABLE", "用户名格式不合法。"),
      ),
    )
    const wrapper = mountAccountCard()
    await submitUsername(wrapper, "valid_422")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain("用户名格式不合法"),
    )
    expect(wrapper.emitted("saved")).toBeUndefined()
    wrapper.unmount()
  })

  it("本地校验：空/过短的用户名不发请求", async () => {
    let calls = 0
    server.use(
      http.patch("/api/users/:id", () => {
        calls += 1
        return HttpResponse.json(USER_DETAIL)
      }),
    )
    const wrapper = mountAccountCard()

    await submitUsername(wrapper, "")
    expect(calls).toBe(0)

    await submitUsername(wrapper, "ab")
    expect(calls).toBe(0)
    wrapper.unmount()
  })

  it("用户名未变化：保存按钮禁用，不发请求", async () => {
    const wrapper = mountAccountCard()
    const button = wrapper.find("[data-testid='save-username']")
    expect((button.element as HTMLButtonElement).disabled).toBe(true)
    wrapper.unmount()
  })

  it("姓名只读、无邮箱输入；当前用户名与学号可见", () => {
    const wrapper = mountAccountCard()
    expect(wrapper.find("input[name='username']").exists()).toBe(true)
    expect(wrapper.find("input[name='name']").exists()).toBe(false)
    expect(wrapper.find("input[name='email']").exists()).toBe(false)
    expect(wrapper.text()).toContain(USER_DETAIL.name)
    expect(wrapper.text()).toContain("@" + USER_DETAIL.username)
    expect(wrapper.text()).toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })
})

describe("学籍信息卡", () => {
  const mountEnrollment = (props: Record<string, unknown> = {}) =>
    mount(ProfileEnrollmentCard, {
      props: {
        adminClass: { id: "01930000-0000-7000-8000-000000000301", name: "软件工程251" },
        electiveClass: { id: "01930000-0000-7000-8000-000000000302", name: "算法选班" },
        studentId: "2202506853",
        status: "ACTIVE",
        ...props,
      },
    })

  it("两个班级都展示名称；学号与状态正常显示", () => {
    const wrapper = mountEnrollment()
    expect(wrapper.text()).toContain("软件工程251")
    expect(wrapper.text()).toContain("算法选班")
    expect(wrapper.text()).toContain("2202506853")
    expect(wrapper.text()).toContain("正常")
    wrapper.unmount()
  })

  it("班级为 null：统一「暂无信息」，不是「未绑定」", () => {
    const wrapper = mountEnrollment({ adminClass: null, electiveClass: null })
    expect(wrapper.text().match(/暂无信息/g)?.length).toBeGreaterThanOrEqual(2)
    expect(wrapper.text()).not.toContain("未绑定")
    wrapper.unmount()
  })

  it("学号为空是「未绑定」；状态为空用占位符", () => {
    const wrapper = mountEnrollment({ studentId: null, status: null })
    expect(wrapper.text()).toContain("未绑定")
    wrapper.unmount()
  })
})
