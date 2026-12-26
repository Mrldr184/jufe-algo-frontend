/**
 * F03：路由守卫测试（内存 history，直接跑真实路由表 + 真实守卫）。
 *
 * 覆盖：未登录跳登录并带 redirect、public 页放行、admin/staff 角色拦截到 /403、
 * 初始密码强制改密，以及本轮新增的 /culture/review（staff）、/me/exports（登录）、
 * /dashboard/*（requiresRole=admin，旧 /admin/* 走 redirect）、/bulletins/new（staff）可见性。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, type Router } from "vue-router"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { createAppRouter } from "@/app/router"

/** 真实路由表 + 真实 beforeEach/afterEach（换内存 history，不启动整个 app） */
const buildRouter = (): Router => createAppRouter(createMemoryHistory())

const SESSION = (role: string, mustChangePassword = false) => ({
  user: {
    id: "01930000-0000-7000-8000-00000000000" + (role === "ADMIN" ? "3" : "4"),
    username: "u",
    name: "用户",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "d".repeat(64),
  must_change_password: mustChangePassword,
})

const mockSession = (role: string, mustChangePassword = false): void => {
  server.use(
    http.get("/api/auth/session", () => HttpResponse.json(SESSION(role, mustChangePassword))),
  )
}

describe("后台 requiresRole=admin（W6：统一 /dashboard/*）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("非管理员访问 /admin/* → /403（显式页，不静默回首页）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/admin/operation-logs")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("admin")
  })

  it("教师/助教访问后台同样 403（后台只放管理员）", async () => {
    mockSession("TEACHER")
    const router = buildRouter()
    await router.push("/dashboard/system")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("管理员访问 /dashboard/system 放行", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/dashboard/system")
    expect(router.currentRoute.value.name).toBe("AdminSystem")
  })

  it("未登录访问旧 /admin/* → redirect 到 /dashboard/* 后再跳登录（不给 403）", async () => {
    const router = buildRouter()
    await router.push("/admin/operation-logs")
    expect(router.currentRoute.value.name).toBe("Login")
    // redirect 先于守卫：原始路径换成 A11 的 /dashboard/system?tab=logs
    expect(router.currentRoute.value.query.redirect).toBe("/dashboard/system?tab=logs")
  })

  it("管理员访问 /dashboard → A01 后台首页（不是重定向/404）", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("AdminHome")
    expect(router.currentRoute.value.path).toBe("/dashboard")
  })

  it("非管理员访问 /dashboard → /403（requiresRole=admin 生效）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("admin")
  })

  it("ADMIN / ASSISTANT / TEACHER 访问 /content/reports 放行并保留 period/anchor", async () => {
    for (const role of ["ADMIN", "ASSISTANT", "TEACHER"] as const) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/content/reports?period=MONTH&anchor=2026-12-14")
      expect(router.currentRoute.value.name, role).toBe("ContentReports")
      expect(router.currentRoute.value.path, role).toBe("/content/reports")
      expect(router.currentRoute.value.query, role).toEqual({
        period: "MONTH",
        anchor: "2026-12-14",
      })
    }
  })

  it("STUDENT 访问 /content/reports → /403（requiresRole=staff），不扩大权限", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/content/reports?period=MONTH&anchor=2026-12-14")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("staff")
    expect(String(router.currentRoute.value.query.from)).toContain("/content/reports")
  })

  it("旧 /dashboard/reports 永久重定向到 /content/reports，只保留 period/anchor 与 hash", async () => {
    for (const role of ["ADMIN", "ASSISTANT", "TEACHER"] as const) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/dashboard/reports?period=MONTH&anchor=2026-12-14&x=1#top")
      expect(router.currentRoute.value.name, role).toBe("ContentReports")
      expect(router.currentRoute.value.path, role).toBe("/content/reports")
      expect(router.currentRoute.value.query, role).toEqual({
        period: "MONTH",
        anchor: "2026-12-14",
      })
      expect(router.currentRoute.value.hash, role).toBe("#top")
    }
  })

  it("STUDENT 走旧 /dashboard/reports 最终 /403 reason=staff", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/dashboard/reports?period=MONTH&anchor=2026-12-14")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("staff")
  })

  it("未登录访问规范页 / 旧链接 → 登录页，redirect 指向规范页并保留 period/anchor", async () => {
    const direct = buildRouter()
    await direct.push("/content/reports?period=MONTH&anchor=2026-12-14")
    expect(direct.currentRoute.value.name).toBe("Login")
    expect(direct.currentRoute.value.query.redirect).toBe(
      "/content/reports?period=MONTH&anchor=2026-12-14",
    )
    const legacy = buildRouter()
    await legacy.push("/dashboard/reports?period=MONTH&anchor=2026-12-14&x=1")
    expect(legacy.currentRoute.value.name).toBe("Login")
    expect(legacy.currentRoute.value.query.redirect).toBe(
      "/content/reports?period=MONTH&anchor=2026-12-14",
    )
  })
})

describe("初始密码强制改密守卫（W2-17）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("must_change_password=true 时访问其它私有页 → /me/profile", async () => {
    mockSession("ADMIN", true)
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("Profile")
    expect(router.currentRoute.value.query.mustChange).toBe("1")
  })

  it("must_change_password=true 时 /me/profile 本身放行", async () => {
    mockSession("STUDENT", true)
    const router = buildRouter()
    await router.push("/me/profile")
    expect(router.currentRoute.value.name).toBe("Profile")
  })

  it("must_change_password=false 时不影响正常路由", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("AdminUsersRoster")
  })
})

describe("文化审核 staff 守卫（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("学生访问 /culture/review → /403（requiresRole=staff）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/culture/review")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("助教 / 教师 / 管理员访问 /culture/review 放行", async () => {
    for (const role of ["ASSISTANT", "TEACHER", "ADMIN"]) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/culture/review")
      expect(router.currentRoute.value.name).toBe("CultureReview")
    }
  })

  it("未登录访问 /culture/review → 登录页并带 redirect", async () => {
    const router = buildRouter()
    await router.push("/culture/review")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/culture/review")
  })
})

describe("比赛赛历并入比赛页（旧链接不留死链）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("/contest-calendar → /contests?tab=calendar", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/contest-calendar")
    expect(router.currentRoute.value.name).toBe("Contests")
    expect(router.currentRoute.value.path).toBe("/contests")
    expect(router.currentRoute.value.query.tab).toBe("calendar")
  })

  it("未登录访问 /contest-calendar 也先完成合并再跳登录（redirect 指回比赛页）", async () => {
    const router = buildRouter()
    await router.push("/contest-calendar")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/contests?tab=calendar")
  })
})

describe("我的导出（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问 /me/exports → 登录页并带 redirect", async () => {
    const router = buildRouter()
    await router.push("/me/exports")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/me/exports")
  })

  it("学生登录后可进 /me/exports", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/me/exports")
    expect(router.currentRoute.value.name).toBe("MyExports")
  })
})

describe("路由守卫（F03）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问私有页 → /login?redirect=<原路径>", async () => {
    const router = buildRouter()
    await router.push("/culture")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/culture")
  })

  it("未登录访问他人主页 /users/:id → 登录页并带 redirect", async () => {
    const target = "/users/01930000-0000-7000-8000-000000000701"
    const router = buildRouter()
    await router.push(target)
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe(target)
  })

  it("学生、助教、教师、管理员登录后都能进入他人主页（不要求 staff）", async () => {
    for (const role of ["STUDENT", "ASSISTANT", "TEACHER", "ADMIN"]) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/users/01930000-0000-7000-8000-000000000701")
      expect(router.currentRoute.value.name, role).toBe("UserProfile")
    }
  })

  it("公开页未登录直接放行", async () => {
    const router = buildRouter()
    await router.push("/login")
    expect(router.currentRoute.value.name).toBe("Login")
  })

  it("学生访问 /admin/users → /403（显式页，不静默回首页）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("管理员访问 /admin/users 放行", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("AdminUsersRoster")
  })

  it("发布公告 staff 守卫：学生 403，教师放行；学生仍可投稿 /culture/new", async () => {
    mockSession("STUDENT")
    const studentRouter = buildRouter()
    await studentRouter.push("/bulletins/new")
    expect(studentRouter.currentRoute.value.name).toBe("Forbidden")

    setActivePinia(createPinia())
    mockSession("STUDENT")
    const editorRouter = buildRouter()
    await editorRouter.push("/culture/new")
    expect(editorRouter.currentRoute.value.name).toBe("CultureNew")

    setActivePinia(createPinia())
    mockSession("TEACHER")
    const teacherRouter = buildRouter()
    await teacherRouter.push("/bulletins/new")
    expect(teacherRouter.currentRoute.value.name).toBe("BulletinNew")
  })
})

describe("群发下线：旧链接不留死链", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("/messages/notifications → 公告页（登录即可访问）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/messages/notifications")
    expect(router.currentRoute.value.name).toBe("BulletinList")
    expect(router.currentRoute.value.path).toBe("/bulletins")
  })

  it("/broadcasts/new → 发布公告：仍是 staff 守卫（学生 403，教师放行）", async () => {
    mockSession("STUDENT")
    const studentRouter = buildRouter()
    await studentRouter.push("/broadcasts/new")
    expect(studentRouter.currentRoute.value.name).toBe("Forbidden")
    expect(studentRouter.currentRoute.value.query.reason).toBe("staff")

    setActivePinia(createPinia())
    mockSession("TEACHER")
    const teacherRouter = buildRouter()
    await teacherRouter.push("/broadcasts/new")
    expect(teacherRouter.currentRoute.value.name).toBe("BulletinNew")
  })

  it("未登录访问旧链接 → 登录页，redirect 指向新地址", async () => {
    const router = buildRouter()
    await router.push("/messages/notifications")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/bulletins")
  })
})

describe("任务与团队路由（W4）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问 /tasks 与 /teams → 登录页并带 redirect", async () => {
    const tasksRouter = buildRouter()
    await tasksRouter.push("/tasks")
    expect(tasksRouter.currentRoute.value.name).toBe("Login")
    expect(tasksRouter.currentRoute.value.query.redirect).toBe("/tasks")

    const teamsRouter = buildRouter()
    await teamsRouter.push("/teams")
    expect(teamsRouter.currentRoute.value.name).toBe("Login")
    expect(teamsRouter.currentRoute.value.query.redirect).toBe("/teams")
  })

  it("学生可进 /teams/applications 与 /teams/:id（登录即可）", async () => {
    mockSession("STUDENT")
    const applicationsRouter = buildRouter()
    await applicationsRouter.push("/teams/applications")
    expect(applicationsRouter.currentRoute.value.name).toBe("TeamApplications")

    setActivePinia(createPinia())
    mockSession("STUDENT")
    const detailRouter = buildRouter()
    await detailRouter.push("/teams/0193e000-0000-7000-8000-000000000001")
    expect(detailRouter.currentRoute.value.name).toBe("TeamDetail")
  })

  it("学生访问 /tasks/new 与 /tasks/:id/edit → /403（requiresRole=staff）", async () => {
    for (const path of ["/tasks/new", "/tasks/0193e000-0000-7000-8000-000000000001/edit"]) {
      setActivePinia(createPinia())
      mockSession("STUDENT")
      const router = buildRouter()
      await router.push(path)
      expect(router.currentRoute.value.name).toBe("Forbidden")
      expect(router.currentRoute.value.query.reason).toBe("staff")
    }
  })

  it("助教 / 教师 / 管理员可进 /tasks/new 与 /tasks/:id/edit（staff 能力不变）", async () => {
    const cases = [
      ["/tasks/new", "TaskNew"],
      ["/tasks/0193e000-0000-7000-8000-000000000001/edit", "TaskEdit"],
    ] as const
    for (const role of ["ASSISTANT", "TEACHER", "ADMIN"]) {
      for (const [path, name] of cases) {
        setActivePinia(createPinia())
        mockSession(role)
        const router = buildRouter()
        await router.push(path)
        expect(router.currentRoute.value.name).toBe(name)
      }
    }
  })

  it("学生 / 教师访问 /admin/tasks 与 /admin/teams → /403（后台只放管理员）", async () => {
    for (const role of ["STUDENT", "TEACHER"]) {
      for (const path of ["/admin/tasks", "/admin/teams"]) {
        setActivePinia(createPinia())
        mockSession(role)
        const router = buildRouter()
        await router.push(path)
        expect(router.currentRoute.value.name).toBe("Forbidden")
        expect(router.currentRoute.value.query.reason).toBe("admin")
      }
    }
  })

  it("管理员可进 /admin/tasks 与 /admin/teams", async () => {
    mockSession("ADMIN")
    const tasksRouter = buildRouter()
    await tasksRouter.push("/admin/tasks")
    expect(tasksRouter.currentRoute.value.name).toBe("AdminTasks")

    setActivePinia(createPinia())
    mockSession("ADMIN")
    const teamsRouter = buildRouter()
    await teamsRouter.push("/admin/teams")
    expect(teamsRouter.currentRoute.value.name).toBe("AdminTeams")
  })
})

describe("插件授权与 OJ 绑定（W3）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问 /plugin/authorize 与 /me/oj → 登录页并带 redirect", async () => {
    const authorizeRouter = buildRouter()
    await authorizeRouter.push("/plugin/authorize")
    expect(authorizeRouter.currentRoute.value.name).toBe("Login")
    expect(authorizeRouter.currentRoute.value.query.redirect).toBe("/plugin/authorize")

    const ojRouter = buildRouter()
    await ojRouter.push("/me/oj")
    expect(ojRouter.currentRoute.value.name).toBe("Login")
    expect(ojRouter.currentRoute.value.query.redirect).toBe("/me/oj")
  })

  it("学生登录后可进 /plugin/authorize 与 /me/oj", async () => {
    mockSession("STUDENT")
    const authorizeRouter = buildRouter()
    await authorizeRouter.push("/plugin/authorize")
    expect(authorizeRouter.currentRoute.value.name).toBe("PluginAuthorize")

    setActivePinia(createPinia())
    mockSession("STUDENT")
    const ojRouter = buildRouter()
    await ojRouter.push("/me/oj")
    expect(ojRouter.currentRoute.value.name).toBe("MeOj")
  })
})

describe("内容编排 staff 守卫与后台审计（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("学生访问 /bulletins/:id/edit → /403；管理员放行", async () => {
    mockSession("STUDENT")
    const editRouter = buildRouter()
    await editRouter.push("/bulletins/0193b000-0000-7000-8000-000000000001/edit")
    expect(editRouter.currentRoute.value.name).toBe("Forbidden")

    setActivePinia(createPinia())
    mockSession("ADMIN")
    const adminRouter = buildRouter()
    await adminRouter.push("/bulletins/0193b000-0000-7000-8000-000000000001/edit")
    expect(adminRouter.currentRoute.value.name).toBe("BulletinEdit")
  })

  it("旧 /admin/operation-logs 与 /admin/system-configs redirect 到 A11（带 tab）", async () => {
    mockSession("ADMIN")
    const logsRouter = buildRouter()
    await logsRouter.push("/admin/operation-logs")
    expect(logsRouter.currentRoute.value.name).toBe("AdminSystem")
    expect(logsRouter.currentRoute.value.query.tab).toBe("logs")

    setActivePinia(createPinia())
    mockSession("ADMIN")
    const configRouter = buildRouter()
    await configRouter.push("/admin/system-configs")
    expect(configRouter.currentRoute.value.name).toBe("AdminSystem")
    expect(configRouter.currentRoute.value.query.tab).toBe("config")
  })
})

describe("全组状态并入公开排行榜「班级总览」", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("所有登录角色访问 /coach/overview → /rank?tab=classes（不再要求 staff）", async () => {
    for (const role of ["STUDENT", "ASSISTANT", "TEACHER", "ADMIN"]) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/coach/overview")
      expect(router.currentRoute.value.name, role).toBe("Rank")
      expect(router.currentRoute.value.path, role).toBe("/rank")
      expect(router.currentRoute.value.query.tab, role).toBe("classes")
    }
  })

  it("未登录访问 /coach/overview → 登录页，redirect 指向合并后的公开路径", async () => {
    const router = buildRouter()
    await router.push("/coach/overview")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/rank?tab=classes")
  })

  it("学生访问 /rank 与 /rank?tab=classes 放行", async () => {
    mockSession("STUDENT")
    const plain = buildRouter()
    await plain.push("/rank")
    expect(plain.currentRoute.value.name).toBe("Rank")

    setActivePinia(createPinia())
    mockSession("STUDENT")
    const overview = buildRouter()
    await overview.push("/rank?tab=classes")
    expect(overview.currentRoute.value.name).toBe("Rank")
    expect(overview.currentRoute.value.query.tab).toBe("classes")
  })
})

describe("后台「用户与名单」合并路由", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("管理员直链 /dashboard/users-roster → AdminUsersRoster", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/dashboard/users-roster")
    expect(router.currentRoute.value.name).toBe("AdminUsersRoster")
    expect(router.currentRoute.value.meta.title).toBe("用户与名单")
  })

  it("非管理员访问统一页与旧名单深链 → /403（后台只放管理员）", async () => {
    for (const role of ["STUDENT", "TEACHER", "ASSISTANT"]) {
      for (const path of [
        "/dashboard/users-roster",
        "/dashboard/roster?status=FAILED",
        "/admin/users",
      ]) {
        setActivePinia(createPinia())
        mockSession(role)
        const router = buildRouter()
        await router.push(path)
        expect(router.currentRoute.value.name, role + " " + path).toBe("Forbidden")
        expect(router.currentRoute.value.query.reason).toBe("admin")
      }
    }
  })

  it("旧 /dashboard/users 与 /admin/users → 用户管理页签，丢弃旧 query", async () => {
    mockSession("ADMIN")
    for (const from of [
      "/dashboard/users",
      "/dashboard/users?role=ADMIN&keyword=x",
      "/admin/users",
    ]) {
      setActivePinia(createPinia())
      const router = buildRouter()
      await router.push(from)
      expect(router.currentRoute.value.name, from).toBe("AdminUsersRoster")
      expect(router.currentRoute.value.path, from).toBe("/dashboard/users-roster")
      expect(router.currentRoute.value.query.tab, from).toBe("users")
      expect(router.currentRoute.value.query.role, from).toBeUndefined()
      expect(router.currentRoute.value.query.keyword, from).toBeUndefined()
    }
  })

  it("旧 /dashboard/roster 与 /admin/roster* → 对应页签并保留合法 status，忽略 batchId 与非法值", async () => {
    mockSession("ADMIN")
    const cases: Array<{
      from: string
      tab: string
      status?: string
    }> = [
      { from: "/dashboard/roster", tab: "import" },
      { from: "/dashboard/roster?status=FAILED", tab: "import", status: "FAILED" },
      { from: "/dashboard/roster?status=SUCCEEDED", tab: "import", status: "SUCCEEDED" },
      { from: "/dashboard/roster?status=UNKNOWN", tab: "import" },
      { from: "/dashboard/roster?tab=students", tab: "students" },
      { from: "/dashboard/roster?tab=students&status=FAILED", tab: "students" },
      { from: "/dashboard/roster?tab=import&status=FAILED", tab: "import", status: "FAILED" },
      { from: "/dashboard/roster/batch-123", tab: "import" },
      { from: "/dashboard/roster/batch-123?status=FAILED", tab: "import", status: "FAILED" },
      { from: "/admin/roster", tab: "import" },
      { from: "/admin/roster?status=SUCCEEDED", tab: "import", status: "SUCCEEDED" },
      { from: "/admin/roster/batch-123", tab: "import" },
    ]
    for (const item of cases) {
      setActivePinia(createPinia())
      const router = buildRouter()
      await router.push(item.from)
      expect(router.currentRoute.value.name, item.from).toBe("AdminUsersRoster")
      expect(router.currentRoute.value.path, item.from).toBe("/dashboard/users-roster")
      expect(router.currentRoute.value.query.tab, item.from).toBe(item.tab)
      expect(router.currentRoute.value.query.status, item.from).toBe(item.status)
    }
  })

  it("未登录访问旧名单深链 → 先合并到统一页再跳登录并带最终 redirect", async () => {
    const router = buildRouter()
    await router.push("/dashboard/roster?status=FAILED")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe(
      "/dashboard/users-roster?tab=import&status=FAILED",
    )
  })
})
