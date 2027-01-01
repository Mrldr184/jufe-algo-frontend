import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import type { BrowserContext, Page } from "@playwright/test"
import {
  test,
  expect,
  apiLogin,
  csrfHeaders,
  loginAdminUI,
  newIsolatedPage,
  STACK,
} from "./fixtures"
import type { ServerErrorLog } from "./fixtures"

/**
 * W2-20 / W3e-07 e2e：seed 管理员 → 名单导入 → 学生认领 → 管理员禁用 → 学生 401。
 *
 * 覆盖方式（②④ 已按 W3e-07 要求改成 **UI 驱动**）：
 *   ① 管理员首次登录 + 强制改密                  → UI
 *   ② 名单上传（API 级）→ UI 导入日志计数        → UI（/dashboard/roster 看日志）+ API 断言后端 SUCCEEDED/inserted_rows
 *   ③ 学生认领 + 登录                            → UI（独立浏览器上下文）
 *   ④ 管理员禁用学生 → 学生下一次请求 401        → **UI（/dashboard/users 点设置→改状态→保存）** + API 断言 status=DISABLED
 *   ⑤ 全程无 5xx                                 → 两侧汇总
 */

const ADMIN_NEW_PASS = "e2eAdminPass456!"
const STUDENT = {
  studentId: "2202509001",
  name: "张三",
  username: "e2e_student_1",
  password: "studentPass123!",
}

const rosterFixture = fileURLToPath(new URL("./fixtures/roster-admin.xlsx", import.meta.url))

let studentSession: {
  context: BrowserContext
  page: Page
  serverErrors: ServerErrorLog
} | null = null

test.describe.configure({ mode: "serial" })

/** UI 登录：失败时断言信息里带 URL，便于定位 */
async function uiLogin(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 })
}

test("① UI：seed 管理员首次登录 → 强制改密 → 回到可用状态", async ({ page, serverErrors }) => {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(STACK.adminUser)
  await page.locator('input[name="password"]').fill(STACK.adminPass)
  await page.getByRole("button", { name: "登录" }).click()

  await expect(page).toHaveURL(/\/me\/profile/)
  await expect(page.getByText(/首次登录或密码被重置/)).toBeVisible()
  await expect(page.locator('input[name="current_password"]')).toBeVisible()

  await page.locator('input[name="current_password"]').fill(STACK.adminPass)
  await page.locator('input[name="new_password"]').fill(ADMIN_NEW_PASS)
  await page.locator('input[name="confirm_password"]').fill(ADMIN_NEW_PASS)
  await page.getByRole("button", { name: "修改密码" }).click()
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })

  await uiLogin(page, STACK.adminUser, ADMIN_NEW_PASS)
  await expect(page.getByText(/首次登录或密码被重置/)).toHaveCount(0)

  const privateResponse = page.waitForResponse(
    (response) => response.url().includes("/api/users/") && response.request().method() === "GET",
  )
  await page.goto("/me/profile")
  expect(
    (await privateResponse).status(),
    "改密后资料接口应恢复 200（不再 FAILED_PRECONDITION）",
  ).toBe(200)
  await expect(page.getByText("账号信息")).toBeVisible({ timeout: 20_000 })
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("② API 上传名单 → UI 日志显示计数，后端确实写入名单", async ({ page, api, serverErrors }) => {
  // 随机端口栈下浏览器 multipart 上传不可用（vite 的 /api 代理写死 127.0.0.1:8000，
  // 见 fixtures.ts installApiProxy）；上传走 API，导入日志仍从页面读出来。
  const adminPassword = await loginAdminUI(page)
  const csrf = await apiLogin(api, STACK.adminUser, adminPassword)
  const upload = await api.post("/api/roster-imports", {
    headers: csrfHeaders(csrf),
    multipart: {
      kind: "ADMIN",
      file: {
        name: "roster-admin.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: readFileSync(rosterFixture),
      },
    },
  })
  const uploadBody = await upload.text()
  expect(upload.status(), `上传名单 → ${upload.status()}：${uploadBody.slice(0, 300)}`).toBe(201)
  const imported = JSON.parse(uploadBody) as {
    id: string
    kind: string
    status: string
    file_name: string
    total_rows: number
    inserted_rows: number
    updated_rows: number
    unchanged_rows: number
  }
  expect(imported.status, "上传即导入，201 就是成功日志").toBe("SUCCEEDED")
  expect(imported.total_rows).toBe(2)
  expect(imported.inserted_rows).toBe(2)
  expect(imported.updated_rows).toBe(0)
  expect(imported.unchanged_rows).toBe(0)

  // UI：导入日志里能看到刚导入的文件与计数（按表格列语义定位「新增」列）
  await page.goto("/dashboard/roster")
  await expect(page.getByRole("heading", { name: "用户与名单" })).toBeVisible()
  const logTable = page.getByTestId("roster-log-list")
  await expect(logTable.getByRole("columnheader", { name: "新增" })).toBeVisible()
  const insertedColumn = await logTable
    .locator('th[data-column-key="inserted_rows"]')
    .evaluate((header) => Array.from(header.parentElement?.children ?? []).indexOf(header))
  expect(insertedColumn, "导入日志表应有「新增」列").toBeGreaterThanOrEqual(0)
  const logRow = logTable
    .locator('[data-testid="data-row"]')
    .filter({ hasText: imported.file_name })
    .first()
  await expect(logRow, "UI 导入日志应能看到刚导入的文件").toBeVisible({ timeout: 30_000 })
  await expect(logRow.getByTestId("roster-log-status")).toHaveText("成功")
  await expect(logRow.locator("td").nth(insertedColumn)).toContainText("2")

  // ★ 后端状态真的变了（不是只有 UI 变了）：用管理员会话查导入日志
  const list = await api.get("/api/roster-imports?kind=ADMIN")
  expect(list.status(), await list.text()).toBe(200)
  const body = (await list.json()) as {
    items: Array<{ id: string; status: string; kind: string; inserted_rows: number }>
  }
  const logged = body.items.filter(
    (item) => item.id === imported.id && item.status === "SUCCEEDED" && item.inserted_rows === 2,
  )
  expect(
    logged.length,
    "后端必须存在本次 SUCCEEDED 且 inserted_rows=2 的导入日志（写库成功）",
  ).toBe(1)

  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("③ UI：学生用 10 位学号 + 姓名认领 → 登录成功（独立上下文）", async ({ browser }) => {
  studentSession = await newIsolatedPage(browser)
  const page = studentSession.page

  await page.goto("/register")
  await page.locator('input[name="student_no"]').fill(STUDENT.studentId)
  await page.locator('input[name="name"]').fill(STUDENT.name)
  await page.locator('input[name="username"]').fill(STUDENT.username)
  await page.locator('input[name="password"]').fill(STUDENT.password)
  await page.locator('input[name="confirm"]').fill(STUDENT.password)
  await page
    .getByRole("button", { name: /认领|注册/ })
    .first()
    .click()

  await expect(page.getByText(/认领成功|注册成功/)).toBeVisible({ timeout: 20_000 })
  await uiLogin(page, STUDENT.username, STUDENT.password)
  expect(studentSession.serverErrors.clean, studentSession.serverErrors.entries.join("\n")).toBe(
    true,
  )
})

test("④ UI：管理员在后台用户页点按禁用 → 后端 status=DISABLED → 学生下一次请求 401", async ({
  page,
  api,
  serverErrors,
}) => {
  const adminPassword = await loginAdminUI(page)

  // UI：用户管理 → 搜索学生 → 设置 → 状态改「已禁用」→ 保存
  await page.goto("/dashboard/users")
  await expect(page.getByRole("heading", { name: "用户与名单" })).toBeVisible()
  const keyword = page.locator('input[type="search"]')
  await keyword.fill(STUDENT.username)
  await keyword.press("Enter")
  await expect(page.getByText(STUDENT.username)).toBeVisible({ timeout: 20_000 })

  await page.locator('[data-testid="edit-user"]').first().click()
  const statusSelect = page.locator('[data-testid="status-select"]')
  await expect(statusSelect).toBeVisible()
  await statusSelect.selectOption("DISABLED")
  await page.locator('[data-testid="save-user"]').click()
  // 保存成功后弹窗关闭（列表刷新）
  await expect(statusSelect).toHaveCount(0, { timeout: 20_000 })

  // ★ 后端状态真的变了：查用户列表确认 status=DISABLED
  await apiLogin(api, STACK.adminUser, adminPassword)
  const list = await api.get("/api/users?keyword=" + encodeURIComponent(STUDENT.username))
  expect(list.status(), await list.text()).toBe(200)
  const body = (await list.json()) as { items: Array<{ username: string; status: string }> }
  const student = body.items.find((item) => item.username === STUDENT.username)
  expect(student, "用户列表里应能找到 " + STUDENT.username).toBeTruthy()
  expect(student!.status, "UI 点按保存后后端用户状态必须是 DISABLED").toBe("DISABLED")

  // 学生会话：刷新私有页 → 会话失效（session_version+1）→ 401 → 跳登录
  expect(studentSession, "③ 必须已经建立了学生上下文").toBeTruthy()
  const studentPage = studentSession!.page
  const responses: number[] = []
  studentPage.on("response", (response) => {
    if (response.url().includes("/api/")) responses.push(response.status())
  })
  await studentPage.goto("/me/profile")
  await expect(studentPage).toHaveURL(/\/login/, { timeout: 20_000 })
  expect(responses, "学生被禁用后应出现 401").toContain(401)

  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
  expect(studentSession!.serverErrors.clean, studentSession!.serverErrors.entries.join("\n")).toBe(
    true,
  )
})

test("⑤ 全程无 5xx：管理员与学生两侧汇总", async ({ serverErrors }) => {
  expect(serverErrors.entries, "管理员侧不应出现任何 5xx").toEqual([])
  if (studentSession) {
    expect(studentSession.serverErrors.entries, "学生侧不应出现任何 5xx").toEqual([])
    await studentSession.context.close()
    studentSession = null
  }
  void csrfHeaders
})
