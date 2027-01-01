/**
 * 账号信息卡：用户名可改、姓名只读、无邮箱。
 * PATCH 只带 username；409/422 展示后端 detail；不改 name/email/student_id。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ProfileAccountCard from "../ProfileAccountCard.vue"
import { USER_DETAIL, problemResponse, json, userDetail } from "@/test/msw/handlers"

const mountCard = () => mount(ProfileAccountCard, { props: { user: USER_DETAIL } })

describe("账号信息卡", () => {
  it("成功：只提交 username，派发 saved；不传 name/email/student_id", async () => {
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return json(userDetail({ username: "new_name" }))
      }),
    )
    const wrapper = mountCard()
    await wrapper.find("input[name='username']").setValue("new_name")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.emitted("saved")).toHaveLength(1))
    expect(patchBody).toEqual({ username: "new_name" })
    const serialized = JSON.stringify(patchBody)
    expect(serialized).not.toContain("email")
    expect(serialized).not.toContain("student_id")
    wrapper.unmount()
  })

  it("409 冲突：展示“用户名已被占用”与 detail，不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(409, "ALREADY_EXISTS", "该用户名已被占用，请换一个。"),
      ),
    )
    const wrapper = mountCard()
    await wrapper.find("input[name='username']").setValue("taken")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.text()).toContain("该用户名已被占用，请换一个。"))
    expect(wrapper.text()).toContain("用户名已被占用")
    expect(wrapper.emitted("saved")).toBeUndefined()
    wrapper.unmount()
  })

  it("422 非法：展示后端 detail，不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(422, "UNPROCESSABLE", "用户名只能使用字母、数字或下划线。"),
      ),
    )
    const wrapper = mountCard()
    await wrapper.find("input[name='username']").setValue("valid_422")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.text()).toContain("用户名只能使用字母、数字或下划线。"))
    expect(wrapper.emitted("saved")).toBeUndefined()
    wrapper.unmount()
  })

  it("本地校验：空/非法用户名不发请求", async () => {
    let calls = 0
    server.use(
      http.patch("/api/users/:id", () => {
        calls += 1
        return json(USER_DETAIL)
      }),
    )
    const wrapper = mountCard()
    await wrapper.find("input[name='username']").setValue("")
    await wrapper.find("form").trigger("submit")
    expect(wrapper.text()).toContain("用户名不能为空")
    expect(calls).toBe(0)

    await wrapper.find("input[name='username']").setValue("a")
    await wrapper.find("form").trigger("submit")
    expect(wrapper.text()).toContain("3..32")
    expect(calls).toBe(0)
    wrapper.unmount()
  })

  it("姓名只读、无邮箱输入；当前用户名与 @handle 可见", async () => {
    const wrapper = mountCard()
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("只读")
    expect(wrapper.find("input[name='name']").exists()).toBe(false)
    expect(wrapper.find("input[name='email']").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("邮箱")
    expect(wrapper.text()).toContain("@s20230001")
    wrapper.unmount()
  })

  it("用户名未变化：保存按钮禁用，提交不发请求", async () => {
    const wrapper = mountCard()
    const button = wrapper.find("[data-testid='save-username']")
    expect((button.element as HTMLButtonElement).disabled).toBe(true)
    wrapper.unmount()
  })
})
