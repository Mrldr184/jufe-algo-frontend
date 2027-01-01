/**
 * 侧栏任务红点的事件刷新（TASK_BADGE_EVENT）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { defineComponent } from "vue"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import { TASK_BADGE_EVENT, useTaskBadge } from "../badge"

const Probe = defineComponent({
  setup() {
    const { count } = useTaskBadge()
    return { count }
  },
  template: '<span data-testid="badge">{{ count }}</span>',
})

const seed = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_user",
      name: "开发用户",
      role: "STUDENT",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

describe("任务红点（W4-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("进入页面加载红点；事件广播后重新拉取", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/task-badge-counts", () => {
        calls += 1
        return json({ unfinished_count: calls === 1 ? 2 : 5 })
      }),
    )
    const wrapper = mount(Probe)
    await vi.waitFor(() => expect(wrapper.text()).toContain("2"))
    expect(calls).toBe(1)

    window.dispatchEvent(new CustomEvent(TASK_BADGE_EVENT))
    await vi.waitFor(() => expect(wrapper.text()).toContain("5"))
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("未登录不发请求（红点归零）", async () => {
    let calls = 0
    server.use(
      http.get("/api/task-badge-counts", () => {
        calls += 1
        return json({ unfinished_count: 9 })
      }),
    )
    const wrapper = mount(Probe)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(calls).toBe(0)
    expect(wrapper.text()).toContain("0")
    wrapper.unmount()
  })
})
