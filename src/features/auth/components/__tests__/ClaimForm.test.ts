/**
 * W2-16：学生认领表单（成功/失败/校验 三类 + 7→10 位归一）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ClaimForm from "../ClaimForm.vue"
import { CLAIMED_USER, problemResponse } from "@/test/msw/handlers"

const replace = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace, currentRoute: { value: { name: "Register" } } }),
  }
})

const mountForm = () =>
  mount(ClaimForm, { global: { stubs: { RouterLink: { template: "<a><slot /></a>" } } } })

const fill = async (wrapper: ReturnType<typeof mountForm>, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.find('input[name="' + name + '"]').setValue(value)
  }
}

const VALID = {
  student_no: "0256853",
  name: "张三",
  username: "s20230001",
  password: "correct-horse-battery-staple",
  confirm: "correct-horse-battery-staple",
}

describe("学生认领表单（W2-16）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("成功：7 位学号归一为 10 位提交，终点跳登录页", async () => {
    let submitted: Record<string, unknown> | null = null
    server.use(
      http.post("/api/auth/claim-registrations", async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(CLAIMED_USER, { status: 201 })
      }),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(replace).toHaveBeenCalled())
    expect(submitted?.student_id).toBe("2202506853")
    expect(replace.mock.calls[0]?.[0]).toMatchObject({ path: "/login" })
  })

  it("失败：名单无记录 → 提示后端 detail（404 NOT_FOUND）", async () => {
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(404, "NOT_FOUND", "名单中未找到该学号。"),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.text()).toContain("名单中未找到该学号"))
    expect(replace).not.toHaveBeenCalled()
  })

  it("校验：密码短于 10 位 / 两次不一致 / 学号非法 都就地拦截", async () => {
    const wrapper = mountForm()
    await fill(wrapper, {
      student_no: "123",
      name: "",
      username: "ab",
      password: "short",
      confirm: "different",
    })
    await wrapper.find("form").trigger("submit")
    expect(wrapper.text()).toContain("学号必须是 7 位或 10 位数字")
    expect(wrapper.text()).toContain("姓名不能为空")
    expect(wrapper.text()).toContain("用户名须为 3..32 位字母、数字或下划线")
    expect(wrapper.text()).toContain("密码至少 10 位")
    expect(wrapper.text()).toContain("两次输入的密码不一致")
  })

  it("教师入口指向 /register?tab=teacher（不再指向不存在的 /register/teacher）", () => {
    const wrapper = mount(ClaimForm, {
      global: {
        stubs: {
          RouterLink: {
            props: ["to"],
            template: '<a :data-to="to"><slot /></a>',
          },
        },
      },
    })
    const targets = wrapper.findAll("a[data-to]").map((link) => link.attributes("data-to"))
    expect(targets).toContain("/register?tab=teacher")
    expect(targets).not.toContain("/register/teacher")
  })
})
