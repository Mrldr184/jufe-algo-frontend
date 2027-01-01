/**
 * 路由守卫 / 重定向单测的轻量页面 stub。
 *
 * 路由表里的页面都是懒加载真实页面（含图表、Markdown 等大依赖）；单测只验证路由名、
 * 路径、query 与守卫结果，不需要渲染页面。用 side-effect import 把涉及的页面模块
 * 替换成空组件，避免并行跑单测时懒加载真实页面拖慢甚至超时。
 *
 * 新增需要在这类测试里导航到的页面时，在下面补一条 stub。
 */
import { vi } from "vitest"

const pageStub = vi.hoisted(() => () => ({
  default: { name: "RouterStubPage", template: "<div />" },
}))

vi.mock("@/pages/home/HomePage.vue", pageStub)
vi.mock("@/pages/login/LoginPage.vue", pageStub)
vi.mock("@/pages/plugin-authorize/PluginAuthorizePage.vue", pageStub)
vi.mock("@/pages/user-profile/UserProfilePage.vue", pageStub)
vi.mock("@/pages/me/ProfilePage.vue", pageStub)
vi.mock("@/pages/me/oj/MeOjPage.vue", pageStub)
vi.mock("@/pages/exports/MyExportsPage.vue", pageStub)
vi.mock("@/pages/rank/RankPage.vue", pageStub)
vi.mock("@/pages/teams/TeamApplicationsPage.vue", pageStub)
vi.mock("@/pages/teams/TeamDetailPage.vue", pageStub)
vi.mock("@/pages/tasks/TaskFormPage.vue", pageStub)
vi.mock("@/pages/contests/ContestsPage.vue", pageStub)
vi.mock("@/pages/culture/CultureEditorPage.vue", pageStub)
vi.mock("@/pages/culture/CultureReviewPage.vue", pageStub)
vi.mock("@/pages/content/bulletins/BulletinListPage.vue", pageStub)
vi.mock("@/pages/content/bulletins/BulletinEditorPage.vue", pageStub)
vi.mock("@/pages/content/reports/ContentReportsPage.vue", pageStub)
vi.mock("@/pages/admin/home/AdminHomePage.vue", pageStub)
vi.mock("@/pages/admin/users-roster/AdminUsersRosterPage.vue", pageStub)
vi.mock("@/pages/admin/teams/AdminTeamsPage.vue", pageStub)
vi.mock("@/pages/admin/tasks/AdminTasksPage.vue", pageStub)
vi.mock("@/pages/admin/system/AdminSystemPage.vue", pageStub)
vi.mock("@/pages/forbidden/ForbiddenPage.vue", pageStub)
