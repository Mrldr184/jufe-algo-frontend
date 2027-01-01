/**
 * 路由/菜单单测共用夹具：真实路由表 + 内存 history + MSW 会话 mock + 菜单上下文矩阵。
 * 配合 routerPageMocks 的页面 stub 使用，避免重复维护 SESSION / NAV / buildRouter。
 */
import { createMemoryHistory, type Router } from "vue-router"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { createAppRouter } from "@/app/router"
import type { NavContext } from "@/app/nav"

/** 真实路由表 + 真实 beforeEach/afterEach（换内存 history，不启动整个 app） */
export const buildRouter = (): Router => createAppRouter(createMemoryHistory())

export const SESSION = (role: string, mustChangePassword = false) => ({
  user: {
    id: "01930000-0000-7000-8000-0000000000" + (role === "ADMIN" ? "31" : "41"),
    username: "u",
    name: "用户",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "d".repeat(64),
  must_change_password: mustChangePassword,
})

export const mockSession = (role: string, mustChangePassword = false): void => {
  server.use(http.get("/api/auth/session", () => json(SESSION(role, mustChangePassword))))
}

export const NAV_CONTEXTS: NavContext[] = [
  { isLogin: false, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: true, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: true },
]
