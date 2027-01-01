import { Buffer } from "node:buffer"
import { randomInt } from "node:crypto"
import type { APIRequestContext, APIResponse } from "@playwright/test"
import {
  test,
  expect,
  apiLogin,
  attemptLogin,
  csrfHeaders,
  loginAdminApi,
  loginAdminUI,
  newIsolatedPage,
  BACKEND,
} from "./fixtures"

/**
 * W4-13 e2e（次交付）：两条业务链路的**真页面**走查。
 *
 * 前置（与 chain.spec.ts 相同）：后端 + 前端 e2e 栈已起
 *   bash juxfe-algo-backend/scripts/e2e-stack.sh up
 *   E2E_BASE_URL=http://127.0.0.1:<fe> E2E_BACKEND_URL=http://127.0.0.1:<be> npx playwright test e2e/w4-task-team.spec.ts
 *
 * 覆盖：
 *   · ①「任务链路」任务页（pages/tasks/**）：表单 → 粘贴解析 → 保存 →
 *     详情人工确认 → 统计 1/1，并用后端 API 复核「不是只有 UI 变了」。
 *   · ②「团队链路」团队页（pages/teams/**）：申请 → 审批 → 团队统计与排行榜 TEAM 榜一致。
 *
 * 账号策略（与 w5-content-export.spec.ts 同口径）：栈只 seed 管理员，没有预置学生；
 * beforeAll 通过真实接口造数据 —— 管理员名单导入两名学生 → claim-registrations 认领 →
 * 用真实改密接口设置测试口令，之后团队链路用真实账号登录并审批，不再依赖外部
 * E2E_TEAM_* 环境变量，也不会缺账号永久 skip。
 */

const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const SUFFIX = RUN.slice(-6)

/**
 * 10 位学号：^220[0-9]{2}0[0-9]{4}$（第 3 位固定 0、第 6 位固定 0，见 internal/studentid）。
 * 学号段用随机数，避免复用已有数据库时与历史运行或同毫秒运行撞号。
 */
const STUDENT_MID = String(randomInt(0, 100)).padStart(2, "0")
const STUDENT_BASE = randomInt(0, 10000)
const studentIdOf = (index: number): string =>
  `220${STUDENT_MID}0${String((STUDENT_BASE + index) % 10000).padStart(4, "0")}`

interface StudentAccount {
  id: string
  studentId: string
  name: string
  username: string
  password: string
  finalPassword: string
}

const makeStudent = (role: string, index: number): StudentAccount => ({
  id: "",
  studentId: studentIdOf(index),
  name: `${role}${SUFFIX}`,
  username: `w4_${role}_${RUN}`,
  password: "w4StudentPass123!",
  finalPassword: "w4StudentPass456!",
})

const LEADER = makeStudent("leader", 0)
const APPLICANT = makeStudent("applicant", 1)
const CLASS_NAME = `W4真栈${RUN}`

let adminApi: APIRequestContext
let adminCSRF = ""
let leaderApi: APIRequestContext
let leaderCSRF = ""
let applicantApi: APIRequestContext
let applicantCSRF = ""

test.describe.configure({ mode: "serial" })

async function expectStatus(response: APIResponse, want: number, what: string): Promise<void> {
  const body = await response.text()
  expect(response.status(), `${what} → ${response.status()}：${body.slice(0, 600)}`).toBe(want)
}

/** 管理员上传 CSV 名单（上传即导入），两名学生都写入名单后才能认领。 */
async function importRoster(session: APIRequestContext): Promise<void> {
  const csv =
    "学号,姓名,学院,专业,班级\n" +
    `${LEADER.studentId},${LEADER.name},信息学院,软件工程,${CLASS_NAME}\n` +
    `${APPLICANT.studentId},${APPLICANT.name},信息学院,软件工程,${CLASS_NAME}\n`
  const upload = await session.post("/api/roster-imports", {
    headers: { "X-CSRF-Token": adminCSRF },
    multipart: {
      kind: "ADMIN",
      file: {
        name: `w4-e2e-${RUN}.csv`,
        mimeType: "text/csv",
        buffer: Buffer.from(csv, "utf8"),
      },
    },
  })
  await expectStatus(upload, 201, "POST /api/roster-imports")
  const imported = JSON.parse(await upload.text()) as {
    id: string
    status: string
    inserted_rows: number
  }
  expect(imported.id).toBeTruthy()
  expect(imported.status, "上传即导入完成").toBe("SUCCEEDED")
  expect(imported.inserted_rows).toBe(2)
}

/** 认领学生并返回用户 id；口令设置与最终登录交给 settleStudentPassword 处理。 */
async function claimStudent(
  anonymous: APIRequestContext,
  account: StudentAccount,
): Promise<string> {
  const response = await anonymous.post("/api/auth/claim-registrations", {
    data: {
      student_id: account.studentId,
      name: account.name,
      username: account.username,
      password: account.password,
    },
  })
  await expectStatus(response, 201, `POST /api/auth/claim-registrations（${account.username}）`)
  return (JSON.parse(await response.text()) as { id: string }).id
}

/**
 * 用真实 API 把认领时的初始口令改为测试最终口令，并在同一会话重新登录返回最终 CSRF。
 * 认领创建的学生已设 password_changed_at，不会进入强制改密态；改密是显式的测试步骤。
 */
async function settleStudentPassword(
  ctx: APIRequestContext,
  account: StudentAccount,
): Promise<string> {
  const initialCSRF = await apiLogin(ctx, account.username, account.password)
  const changed = await ctx.patch("/api/auth/password", {
    headers: csrfHeaders(initialCSRF),
    data: { current_password: account.password, new_password: account.finalPassword },
  })
  await expectStatus(changed, 204, `PATCH /api/auth/password（${account.username} 改密）`)
  const logout = await ctx.delete("/api/auth/session", { headers: csrfHeaders(initialCSRF) })
  await expectStatus(logout, 204, `DELETE /api/auth/session（${account.username} 改密后重登）`)
  return apiLogin(ctx, account.username, account.finalPassword)
}

test.beforeAll(async ({ playwright }) => {
  // 管理员 API 会话：候选口令 + 强制改密处理都在 fixtures.loginAdminApi 里（多 spec 串行共用一栈）。
  adminApi = await playwright.request.newContext({ baseURL: BACKEND })
  adminCSRF = await loginAdminApi(adminApi)
  await importRoster(adminApi)

  const anonymous = await playwright.request.newContext({ baseURL: BACKEND })
  try {
    LEADER.id = await claimStudent(anonymous, LEADER)
    APPLICANT.id = await claimStudent(anonymous, APPLICANT)
  } finally {
    await anonymous.dispose()
  }

  leaderApi = await playwright.request.newContext({ baseURL: BACKEND })
  leaderCSRF = await settleStudentPassword(leaderApi, LEADER)
  applicantApi = await playwright.request.newContext({ baseURL: BACKEND })
  applicantCSRF = await settleStudentPassword(applicantApi, APPLICANT)
})

test.afterAll(async () => {
  await leaderApi?.dispose()
  await applicantApi?.dispose()
  await adminApi?.dispose()
})

test("① 任务链路：表单+粘贴解析 → 保存 → 详情人工确认 → 成员进度 1/2", async ({
  page,
  serverErrors,
}) => {
  await loginAdminUI(page)

  // 任务表单（《任务》）：给自己布置，题项 = 1 MANUAL（页面手填）+ 1 PROBLEM（粘贴解析）。
  await page.goto("/tasks/new")
  await expect(page.getByRole("heading", { name: /新建作业\/任务/ })).toBeVisible()
  await page.locator('[data-testid="task-title"]').fill("W4 E2E · 页面任务")
  await page.locator('[data-testid="target-self"]').check()

  await page.locator('[data-testid="task-add-manual"]').click()
  await page.locator('[data-testid="item-manual-title-0"]').fill("E2E 人工题")

  // 粘贴解析（《任务》，POST /api/problems/resolve，纯函数零网络）。
  await page
    .locator('[data-testid="paste-input"]')
    .fill("https://codeforces.com/problemset/problem/1845/A")
  await page.locator('[data-testid="paste-parse"]').click()
  await expect(page.locator('[data-testid="paste-summary"]')).toContainText(/成功\s*1\s*行/)
  await page.locator('[data-testid="paste-add-all"]').click()
  await expect(page.locator('[data-testid="task-item-1"]')).toBeVisible()

  await page.locator('[data-testid="task-save"]').click()
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}$/, { timeout: 20_000 })
  await expect(page.locator('[data-testid="crumb-current"]')).toHaveText("W4 E2E · 页面任务")

  // 详情页（《任务》/4）：统计卡实时判定。
  // 任务有 2 个题项（1 人工 + 1 粘贴的指定题），勾选人工题后：该成员完成度 1/2、50%；
  // 整任务「完成人数」仍是 0/1 —— 完成成员的口径是「全部题项完成」，不是一个题项。
  await expect(page.locator('[data-testid="task-stats"]')).toBeVisible()
  await expect(page.locator('[data-testid="task-stats-source"]')).toContainText("实时判定")
  const manualCheck = page.locator('[data-testid="task-check"]').first()
  await expect(manualCheck).toBeVisible()
  await manualCheck.check()
  const progress = page.locator('[data-testid="task-progress"]')
  await expect(progress).toContainText("1/2 · 50.0%")
  await expect(progress).toContainText("实时判定")

  // ★ 后端事实复核（不是只有 UI 变了）：逐题项进度 + 统计口径都来自真实 API。
  const taskId = new URL(page.url()).pathname.split("/").pop() ?? ""
  const progressResponse = await adminApi.get(`/api/tasks/${taskId}/progress`)
  expect(progressResponse.status(), await progressResponse.text()).toBe(200)
  const progressBody = (await progressResponse.json()) as {
    from_snapshot: boolean
    totals: { done: number; total: number }
    members: Array<{
      done: number
      total: number
      percent: number
      completed: boolean
      items: Array<{ done: boolean; checked: boolean | null }>
    }>
  }
  expect(progressBody.from_snapshot).toBe(false)
  expect(progressBody.totals).toMatchObject({ done: 0, total: 1 })
  expect(progressBody.members).toHaveLength(1)
  const member = progressBody.members[0]
  expect(member).toMatchObject({ done: 1, total: 2, percent: 50, completed: false })
  expect(member.items).toHaveLength(2)
  expect(member.items.filter((item) => item.done)).toHaveLength(1)
  expect(
    member.items.some((item) => item.checked === true),
    "人工确认必须真的写进题项 checked",
  ).toBe(true)

  const statistics = await adminApi.get(`/api/tasks/${taskId}/statistics`)
  expect(statistics.status(), await statistics.text()).toBe(200)
  const body = (await statistics.json()) as {
    done_members: number
    total_members: number
    from_snapshot: boolean
  }
  expect(body).toMatchObject({ done_members: 0, total_members: 1, from_snapshot: false })

  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("② 团队链路：申请 → 审批 → 团队统计与排行榜一致", async ({ browser }) => {
  // 数据准备走 API（两条真实接口），UI 只驱动「审批」这个待验收动作。
  const teamName = `W4 E2E 战队 ${Date.now()}`
  const teamResponse = await leaderApi.post("/api/teams", {
    data: { name: teamName },
    headers: csrfHeaders(leaderCSRF),
  })
  await expectStatus(teamResponse, 201, "POST /api/teams")
  const team = (await teamResponse.json()) as { id: string }

  const applicationResponse = await applicantApi.post("/api/team-applications", {
    data: { team_id: team.id, reason: "W4 e2e 申请" },
    headers: csrfHeaders(applicantCSRF),
  })
  await expectStatus(applicationResponse, 201, "POST /api/team-applications")

  // UI：组长在团队详情页审批通过。
  const leaderSession = await newIsolatedPage(browser)
  try {
    expect(await attemptLogin(leaderSession.page, LEADER.username, LEADER.finalPassword)).toBe(true)
    await leaderSession.page.goto(`/teams/${team.id}`)
    await leaderSession.page.getByTestId("approve-application").first().click()
    // 点「通过」只打开二次确认；确认后才 PATCH 申请状态（产品行为，不是测试放宽）。
    const approveConfirm = leaderSession.page.getByTestId("confirm-ok")
    await expect(approveConfirm).toBeVisible({ timeout: 10_000 })
    await approveConfirm.click()
    await expect(leaderSession.page.getByText(APPLICANT.username).first()).toBeVisible({
      timeout: 20_000,
    })
    expect(leaderSession.serverErrors.clean, leaderSession.serverErrors.entries.join("\n")).toBe(
      true,
    )
  } finally {
    await leaderSession.context.close()
  }

  // 断言（与后端 e2e 同一口径）：成员落库、团队统计 = 排行榜 TEAM 榜行 count/sum（《统计怎么算》）。
  const members = await adminApi.get(`/api/teams/${team.id}/members`)
  await expectStatus(members, 200, "GET /api/teams/{id}/members")
  const memberList = (await members.json()) as { items: Array<{ user_id: string }> }
  expect(memberList.items.length, "审批通过后成员数必须为 2").toBe(2)

  await expect
    .poll(
      async () => {
        const statistics = await (await adminApi.get(`/api/teams/${team.id}/statistics`)).json()
        const rankings = await (
          await adminApi.get(`/api/rankings?scope=TEAM&scope_id=${team.id}`)
        ).json()
        const rows = rankings.items as Array<{ score: number; week_score?: number | null }>
        return {
          members: statistics.members,
          totalAC: statistics.total_ac,
          weekAC: statistics.week_ac,
          rankCount: rows.length,
          rankTotal: rows.reduce((sum, row) => sum + row.score, 0),
          rankWeek: rows.reduce((sum, row) => sum + (row.week_score ?? 0), 0),
        }
      },
      {
        message: "团队统计必须与排行榜 TEAM 榜行同源一致（60s 快照时延内轮询）",
        timeout: 90_000,
      },
    )
    .toEqual({
      members: 2,
      totalAC: expect.any(Number) as unknown as number,
      weekAC: expect.any(Number) as unknown as number,
      rankCount: 2,
      rankTotal: expect.any(Number) as unknown as number,
      rankWeek: expect.any(Number) as unknown as number,
    })
})
