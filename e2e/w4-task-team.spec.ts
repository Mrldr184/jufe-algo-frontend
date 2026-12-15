import { test, expect, apiLogin, attemptLogin, loginAdminUI, newIsolatedPage } from "./fixtures"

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
 *     栈只 seed 管理员，学生账号需名单导入 + 认领后由 env 提供，故缺账号时 skip 并写明原因。
 *
 * 真栈运行：本机由批次 B 的 C7 跑一次留证据，CI（.github/workflows/e2e.yml）是最终门禁。
 */

const BASE = process.env.E2E_BASE_URL ?? ""
const BACKEND = process.env.E2E_BACKEND_URL ?? ""
const READY = Boolean(BASE && BACKEND)

const ADMIN_USER = process.env.E2E_ADMIN_USER ?? "jufe_admin"

/** 团队链路要求的预置学生账号（栈当前不 seed 学生；需名单导入 + 认领后提供）。 */
const TEAM_LEADER = process.env.E2E_TEAM_LEADER ?? ""
const TEAM_APPLICANT = process.env.E2E_TEAM_APPLICANT ?? ""
const TEAM_PASSWORD = process.env.E2E_TEAM_PASSWORD ?? ""

test.describe.configure({ mode: "serial" })

test("① 任务链路：表单+粘贴解析 → 保存 → 详情人工确认 → 成员进度 1/2", async ({
  page,
  api,
  serverErrors,
}) => {
  test.skip(
    !READY,
    "需要 e2e 栈：先 bash juxfe-algo-backend/scripts/e2e-stack.sh up，并导出 E2E_BASE_URL/E2E_BACKEND_URL",
  )

  const adminPassword = await loginAdminUI(page)

  // 任务表单（《任务》）：给自己布置，题项 = 1 MANUAL（页面手填）+ 1 PROBLEM（粘贴解析）。
  await page.goto("/tasks/new")
  await expect(page.getByRole("heading", { name: "新建任务" })).toBeVisible()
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
  await apiLogin(api, ADMIN_USER, adminPassword)
  const progressResponse = await api.get(`/api/tasks/${taskId}/progress`)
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

  const statistics = await api.get(`/api/tasks/${taskId}/statistics`)
  expect(statistics.status(), await statistics.text()).toBe(200)
  const body = (await statistics.json()) as {
    done_members: number
    total_members: number
    from_snapshot: boolean
  }
  expect(body).toMatchObject({ done_members: 0, total_members: 1, from_snapshot: false })

  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("② 团队链路：申请 → 审批 → 团队统计与排行榜一致", async ({
  browser,
  page,
  api,
  playwright,
  serverErrors,
}) => {
  test.skip(
    !READY,
    "需要 e2e 栈：bash juxfe-algo-backend/scripts/e2e-stack.sh up + E2E_BASE_URL/E2E_BACKEND_URL",
  )

  test.skip(
    !TEAM_LEADER || !TEAM_APPLICANT || !TEAM_PASSWORD,
    "团队链路需要预置学生账号与口令：E2E_TEAM_LEADER / E2E_TEAM_APPLICANT / E2E_TEAM_PASSWORD" +
      "（当前 e2e 栈只 seed 管理员）",
  )

  const adminPassword = await loginAdminUI(page)

  // 数据准备走 API（两条真实接口），UI 只驱动「审批」这个待验收动作。
  const leaderAPI = await playwright.request.newContext({ baseURL: BACKEND })
  const applicantAPI = await playwright.request.newContext({ baseURL: BACKEND })
  const leaderCSRF = await apiLogin(leaderAPI, TEAM_LEADER, TEAM_PASSWORD)
  const applicantCSRF = await apiLogin(applicantAPI, TEAM_APPLICANT, TEAM_PASSWORD)

  const teamName = `W4 E2E 战队 ${Date.now()}`
  const teamResponse = await leaderAPI.post("/api/teams", {
    data: { name: teamName },
    headers: { "X-CSRF-Token": leaderCSRF },
  })
  expect(teamResponse.status(), await teamResponse.text()).toBe(201)
  const team = (await teamResponse.json()) as { id: string }

  const applicationResponse = await applicantAPI.post("/api/team-applications", {
    data: { team_id: team.id, reason: "W4 e2e 申请" },
    headers: { "X-CSRF-Token": applicantCSRF },
  })
  expect(applicationResponse.status(), await applicationResponse.text()).toBe(201)

  // UI：组长在团队详情页审批通过。
  const leaderSession = await newIsolatedPage(browser)
  try {
    expect(await attemptLogin(leaderSession.page, TEAM_LEADER, TEAM_PASSWORD)).toBe(true)
    await leaderSession.page.goto(`/teams/${team.id}`)
    await leaderSession.page.getByTestId("approve-application").first().click()
    // 点「通过」只打开二次确认；确认后才 PATCH 申请状态（产品行为，不是测试放宽）。
    const approveConfirm = leaderSession.page.getByTestId("confirm-ok")
    await expect(approveConfirm).toBeVisible({ timeout: 10_000 })
    await approveConfirm.click()
    await expect(leaderSession.page.getByText(TEAM_APPLICANT).first()).toBeVisible({
      timeout: 20_000,
    })
  } finally {
    await leaderSession.context.close()
  }

  // 断言（与后端 e2e 同一口径）：成员落库、团队统计 = 排行榜 TEAM 榜行 count/sum（《统计怎么算》）。
  await apiLogin(api, ADMIN_USER, adminPassword)
  const members = await api.get(`/api/teams/${team.id}/members`)
  expect(members.status(), await members.text()).toBe(200)
  const memberList = (await members.json()) as { items: Array<{ user_id: string }> }
  expect(memberList.items.length, "审批通过后成员数必须为 2").toBe(2)

  await expect
    .poll(
      async () => {
        const statistics = await (await api.get(`/api/teams/${team.id}/statistics`)).json()
        const rankings = await (
          await api.get(`/api/rankings?scope=TEAM&scope_id=${team.id}`)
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

  await applicantAPI.dispose()
  await leaderAPI.dispose()
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})
