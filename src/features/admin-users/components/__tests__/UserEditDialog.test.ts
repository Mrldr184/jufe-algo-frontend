/**
 * W6-06：用户设置弹窗（只改 role/status，不碰学号；失败展示 problem.detail）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import UserEditDialog from "../UserEditDialog.vue"
import { ADMIN_USER_ROW, problemResponse } from "@/test/msw/handlers"

const mountDialog = (user = ADMIN_USER_ROW) =>
  mount(UserEditDialog, {
    attachTo: document.body,
    props: { open: true, user },
  })

const selectValue = async (testid: string, value: string): Promise<void> => {
  const select = document.querySelector("[data-testid='" + testid + "']") as HTMLSelectElement
  expect(select).toBeTruthy()
  select.value = value
  select.dispatchEvent(new Event("change"))
  await nextTick()
}

describe("用户设置弹窗（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("保存只提交 role/status（不含 student_id/email），成功派发 saved", async () => {
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...ADMIN_USER_ROW, role: "ASSISTANT", status: "DISABLED" })
      }),
    )
    const wrapper = mountDialog()
    await nextTick()
    expect(document.body.textContent).toContain("张三")
    expect(document.body.textContent).toContain("学号不可修改")

    await selectValue("role-select", "ASSISTANT")
    await selectValue("status-select", "DISABLED")
    ;(document.querySelector("[data-testid='save-user']") as HTMLButtonElement).click()

    await vi.waitFor(() => expect(wrapper.emitted("saved")).toHaveLength(1))
    expect(patchBody).toEqual({ role: "ASSISTANT", status: "DISABLED" })
    const serialized = JSON.stringify(patchBody)
    expect(serialized).not.toContain("student_id")
    expect(serialized).not.toContain("email")
    wrapper.unmount()
  })

  it("后端 403（不能改其他管理员 / 自己）时展示 detail，不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(403, "FORBIDDEN", "不能修改其他管理员的角色或状态。"),
      ),
    )
    const wrapper = mountDialog()
    await nextTick()
    ;(document.querySelector("[data-testid='save-user']") as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("不能修改其他管理员的角色或状态"),
    )
    expect(wrapper.emitted("saved")).toBeUndefined()
    // 弹窗不自动关闭，管理员可改选后重试
    expect(document.querySelector("[data-testid='save-user']")).toBeTruthy()
    wrapper.unmount()
  })

  it("弹窗打开时角色/状态回填当前用户值（不会误把管理员改成学生）", async () => {
    const wrapper = mountDialog({ ...ADMIN_USER_ROW, role: "ADMIN", status: "LEFT" })
    await nextTick()
    const role = document.querySelector("[data-testid='role-select']") as HTMLSelectElement
    const status = document.querySelector("[data-testid='status-select']") as HTMLSelectElement
    expect(role.value).toBe("ADMIN")
    expect(status.value).toBe("LEFT")
    wrapper.unmount()
  })
})
