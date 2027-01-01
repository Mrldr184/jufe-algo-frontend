/**
 * 团队红点 composable：组长待审批 / 申请人未读两种口径；教师恒 0 且不请求。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useTeamBadge } from "@/features/team"
import { useAuthStore } from "@/shared/stores/auth"

const session = (role: "STUDENT" | "TEACHER") => ({
  user: {
    id: "01930000-0000-7000-8000-000000000001",
    username: "s20230001",
    name: "张三",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "a".repeat(64),
  must_change_password: false,
})

describe("团队红点（W4-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("组长口径：pending_applications 计入总数", async () => {
    server.use(
      http.get("/api/team-badge-counts", () =>
        HttpResponse.json({ pending_applications: 2, application_updates: 0 }),
      ),
    )
    useAuthStore().setSession(session("STUDENT"))
    const badge = useTeamBadge()
    await badge.refresh()
    expect(badge.total.value).toBe(2)
    expect(badge.counts.value?.pending_applications).toBe(2)
  })

  it("申请人口径：application_updates 计入总数", async () => {
    server.use(
      http.get("/api/team-badge-counts", () =>
        HttpResponse.json({ pending_applications: 0, application_updates: 3 }),
      ),
    )
    useAuthStore().setSession(session("STUDENT"))
    const badge = useTeamBadge()
    await badge.refresh()
    expect(badge.total.value).toBe(3)
  })

  it("教师恒 0 且不请求接口", async () => {
    let calls = 0
    server.use(
      http.get("/api/team-badge-counts", () => {
        calls += 1
        return HttpResponse.json({ pending_applications: 9, application_updates: 9 })
      }),
    )
    useAuthStore().setSession(session("TEACHER"))
    const badge = useTeamBadge()
    await badge.refresh()
    expect(badge.total.value).toBe(0)
    expect(calls).toBe(0)
  })
})
