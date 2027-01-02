import { Buffer } from "node:buffer"
import { createHash, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import type { APIRequestContext, APIResponse, Page } from "@playwright/test"
import {
  test,
  expect,
  apiLogin,
  csrfHeaders,
  loginAdminApi,
  newIsolatedPage,
  BACKEND,
} from "./fixtures"

/**
 * W5-14 / W6-07 e2e：W5（CUL / EXP）两条业务链路的真栈走查。
 *
 * 真栈口径（与 chain.spec / w4-task-team.spec 一致）：真后端二进制 + 真 PostgreSQL 16 +
 * 真 scs 会话 / CSRF / River worker；本文件不 route.fulfill 任何业务响应，/api 代理只是把
 * 浏览器流量转到随机端口后端（见 e2e/fixtures.ts）。
 *
 * 覆盖：
 *   ① 文化：学生投稿（编辑器）→ 教师审核台通过 → 详情页点赞（计数 0→1，API 复核 PUBLISHED/liked）
 *   ② 导出：学生 /me/exports 创建 USER/CSV → 轮询到 SUCCEEDED → 点下载拿到非空 CSV（BOM+表头）
 *
 * 群发（消息中心）已从产品下线，不在覆盖范围。
 *
 * 账号策略（《用户与登录》：栈只 seed 管理员，没有预置学生/教师）：
 *   beforeAll 里用**真实接口**造数据 —— 管理员 API 登录 → 写教师邀请码配置 →
 *   roster-imports 上传 CSV（即时导入）→ claim-registrations 认领学生 →
 *   teacher-registrations 邀请码注册教师。
 *   注册时账号已设 password_changed_at（不强制改密）；这里仍用真实的
 *   PATCH /api/auth/password 把口令改为测试最终口令，测试里的 UI 与 API 复核共用同一口令。
 *   之后所有业务动作都走 UI。
 */

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`
const SUFFIX = RUN.slice(-6)

const STUDENT = {
  id: "",
  // 10 位学号格式：^220[0-9]{2}0[0-9]{4}$（第 3 位固定 0、第 6 位固定 0，见 internal/studentid）。
  studentId: `220${String(Date.now()).slice(-2)}0${String(Date.now()).slice(-4)}`,
  name: `W5学生${SUFFIX}`,
  username: `w5_student_${RUN}`,
  // 认领时设的初始口令 → 改密后的最终口令（UI 与 API 复核共用）。
  password: "w5StudentPass123!",
  finalPassword: "w5StudentPass456!",
}
const TEACHER = {
  username: `w5_teacher_${RUN}`,
  name: `W5真栈教师${SUFFIX}`,
  password: "w5TeacherPass123!",
  finalPassword: "w5TeacherPass456!",
}
const INVITE_CODE = `w5-e2e-invite-${RUN}`
const CLASS_NAME = `W5真栈${RUN}`

const ARTICLE_TITLE = `W5 真栈投稿 ${RUN}`
const ARTICLE_SUMMARY = "真栈 e2e：投稿 → 审核 → 点赞"
const ARTICLE_BODY = "## 真栈 e2e 正文\n\n**算法心得**：这条链路真的写进了 PostgreSQL。"

interface AdminSetup {
  ctx: APIRequestContext
  csrf: string
}

interface StudentFixture {
  id: string
  api: APIRequestContext
  csrf: string
}

let admin: AdminSetup
let student: StudentFixture

test.describe.configure({ mode: "serial" })

/** 状态码断言：失败时把响应体带出来，避免只看到 "expected 201, got 422"。 */
async function expectStatus(response: APIResponse, want: number, what: string): Promise<void> {
  const body = await response.text()
  expect(response.status(), `${what} → ${response.status()}：${body.slice(0, 600)}`).toBe(want)
}

/** UI 登录：失败时断言信息里带 URL，便于定位是 401 还是守卫重定向。 */
async function uiLogin(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page, `${username} 登录后应离开 /login（实际 ${page.url()}）`).not.toHaveURL(
    /\/login/,
    { timeout: 20_000 },
  )
}

/**
 * 用真实 API 把注册时的初始口令改为测试最终口令（显式测试步骤，非强制改密流程），
 * 返回改后重新登录的 CSRF（给后续 API 复核用）。
 */
async function settleInitialPassword(
  request: APIRequestContext,
  username: string,
  initial: string,
  finalPassword: string,
): Promise<string> {
  const csrf = await apiLogin(request, username, initial)
  const changed = await request.patch("/api/auth/password", {
    headers: csrfHeaders(csrf),
    data: { current_password: initial, new_password: finalPassword },
  })
  await expectStatus(changed, 204, `PATCH /api/auth/password（${username} 改密）`)
  const logout = await request.delete("/api/auth/session", { headers: csrfHeaders(csrf) })
  await expectStatus(logout, 204, `DELETE /api/auth/session（${username} 改密后重登）`)
  return apiLogin(request, username, finalPassword)
}

/** 管理员写教师邀请码配置（值 = {salt, hash}，hash = SHA-256(saltBytes ‖ 邀请码)，《用户与登录》）。 */
async function configureTeacherInvite(session: AdminSetup): Promise<void> {
  const salt = randomBytes(16).toString("hex")
  const hash = createHash("sha256")
    .update(Buffer.concat([Buffer.from(salt, "hex"), Buffer.from(INVITE_CODE, "utf8")]))
    .digest("hex")
  const response = await session.ctx.patch("/api/system-configs/register.invite_code.teacher", {
    headers: csrfHeaders(session.csrf),
    data: { value: { salt, hash } },
  })
  await expectStatus(response, 200, "PATCH /api/system-configs/register.invite_code.teacher")
}

/** 管理员上传 CSV 名单（上传即导入，《班级与名单》），导入后学生才能 claim-register。 */
async function importRoster(session: AdminSetup): Promise<void> {
  const csv =
    "学号,姓名,学院,专业,班级\n" +
    `${STUDENT.studentId},${STUDENT.name},信息学院,软件工程,${CLASS_NAME}\n`
  const upload = await session.ctx.post("/api/roster-imports", {
    headers: { "X-CSRF-Token": session.csrf },
    multipart: {
      kind: "ADMIN",
      file: {
        name: `w5-e2e-${RUN}.csv`,
        mimeType: "text/csv",
        buffer: Buffer.from(csv, "utf8"),
      },
    },
  })
  const uploadBody = await upload.text()
  expect(
    upload.status(),
    `POST /api/roster-imports → ${upload.status()}：${uploadBody.slice(0, 600)}`,
  ).toBe(201)
  const imported = JSON.parse(uploadBody) as {
    id: string
    status: string
    inserted_rows: number
  }
  expect(imported.id).toBeTruthy()
  expect(imported.status, "上传即导入完成").toBe("SUCCEEDED")
  expect(imported.inserted_rows).toBeGreaterThanOrEqual(1)
}

test.beforeAll(async ({ playwright }) => {
  // 管理员会话：候选口令 + 强制改密处理都在 fixtures.loginAdminApi 里（多 spec 串行共用一栈）。
  const adminCtx = await playwright.request.newContext({ baseURL: BACKEND })
  admin = { ctx: adminCtx, csrf: await loginAdminApi(adminCtx) }
  await configureTeacherInvite(admin)
  await importRoster(admin)

  const anonymous = await playwright.request.newContext({ baseURL: BACKEND })
  try {
    const claim = await anonymous.post("/api/auth/claim-registrations", {
      data: {
        student_id: STUDENT.studentId,
        name: STUDENT.name,
        username: STUDENT.username,
        password: STUDENT.password,
      },
    })
    const claimBody = await claim.text()
    expect(
      claim.status(),
      `POST /api/auth/claim-registrations → ${claim.status()}：${claimBody.slice(0, 600)}`,
    ).toBe(201)
    STUDENT.id = (JSON.parse(claimBody) as { id: string }).id

    const teacher = await anonymous.post("/api/auth/teacher-registrations", {
      data: {
        invite_code: INVITE_CODE,
        username: TEACHER.username,
        name: TEACHER.name,
        password: TEACHER.password,
      },
    })
    const teacherBody = await teacher.text()
    expect(
      teacher.status(),
      `POST /api/auth/teacher-registrations → ${teacher.status()}：${teacherBody.slice(0, 600)}`,
    ).toBe(201)
  } finally {
    await anonymous.dispose()
  }

  // 学生 API 会话：只用于「后端事实」复核（页面断言之外的第二条证据）。
  // 先用真实 PATCH /api/auth/password 把初始口令改为最终口令。
  const studentApi = await playwright.request.newContext({ baseURL: BACKEND })
  const studentCsrf = await settleInitialPassword(
    studentApi,
    STUDENT.username,
    STUDENT.password,
    STUDENT.finalPassword,
  )
  student = { id: STUDENT.id, api: studentApi, csrf: studentCsrf }

  // 教师没有 API 复核，但同样先把初始口令改为最终口令，UI 才能用它登录 staff 页面。
  const teacherApi = await playwright.request.newContext({ baseURL: BACKEND })
  try {
    await settleInitialPassword(
      teacherApi,
      TEACHER.username,
      TEACHER.password,
      TEACHER.finalPassword,
    )
  } finally {
    await teacherApi.dispose()
  }
})

test.afterAll(async () => {
  await student?.api.dispose()
  await admin?.ctx.dispose()
})

test("① 文化：学生编辑器投稿 → 教师审核台通过 → 详情页点赞（0→1）", async ({
  page,
  browser,
  serverErrors,
}) => {
  const studentSession = await newIsolatedPage(browser)
  const studentErrors = studentSession.serverErrors
  try {
    await uiLogin(page, TEACHER.username, TEACHER.finalPassword)
    await uiLogin(studentSession.page, STUDENT.username, STUDENT.finalPassword)

    // ---- 段 1：学生投稿（UI 编辑器，落库后 201 + PENDING） ----
    await studentSession.page.goto("/culture/new")
    await expect(studentSession.page.getByTestId("editor-form")).toBeVisible()
    await studentSession.page.getByTestId("editor-category").selectOption("NOTE")
    await studentSession.page.getByTestId("editor-title").fill(ARTICLE_TITLE)
    await studentSession.page.getByTestId("editor-summary").fill(ARTICLE_SUMMARY)
    await studentSession.page.getByTestId("markdown-editor").fill(ARTICLE_BODY)
    await studentSession.page.getByTestId("editor-submit").click()

    await expect(studentSession.page).toHaveURL(/\/culture\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    const articleId = new URL(studentSession.page.url()).pathname.split("/").pop() ?? ""
    expect(articleId).toMatch(/^[0-9a-f-]{36}$/)
    await expect(studentSession.page.getByTestId("crumb-current")).toHaveText(ARTICLE_TITLE)
    // 学生自己的待审文章：详情页必须显示「待审核」状态徽标（作者可见，《文化与公告》）。
    await expect(studentSession.page.getByTestId("detail-status")).toHaveText("待审核")

    // ---- 段 2：教师审核台通过（UI 点按 → PATCH status=PUBLISHED） ----
    await page.goto("/culture/review")
    await expect(page.getByRole("heading", { name: "文化审核台" })).toBeVisible()
    const reviewRow = page.getByTestId("review-row").filter({ hasText: ARTICLE_TITLE })
    await expect(reviewRow).toBeVisible({ timeout: 20_000 })
    await reviewRow.getByRole("button", { name: "通过" }).click()
    await page.getByTestId("review-dialog-submit").click()
    await expect(page.getByTestId("review-notice")).toContainText("已通过")
    await expect(reviewRow).toHaveCount(0, { timeout: 20_000 })

    // ---- 段 3：后端事实（不是只有 UI 变了） ----
    const published = await student.api.get(`/api/culture/articles/${articleId}`)
    await expectStatus(published, 200, `GET /api/culture/articles/${articleId}`)
    const article = (await published.json()) as {
      status: string
      published_at: string | null
      liked: boolean
      like_count: number
    }
    expect(article.status, "教师通过后文章必须真的 PUBLISHED").toBe("PUBLISHED")
    expect(article.published_at, "发布必须有 published_at").toBeTruthy()
    expect(article).toMatchObject({ liked: false, like_count: 0 })

    // ---- 段 4：详情页点赞（UI 点按 → PUT /likes） ----
    await studentSession.page.goto(`/culture/${articleId}`)
    await expect(studentSession.page.getByTestId("crumb-current")).toHaveText(ARTICLE_TITLE)
    await expect(studentSession.page.getByTestId("detail-like-count")).toHaveText("点赞 0")
    const likeButton = studentSession.page.getByTestId("detail-like")
    await expect(likeButton).toHaveText(/点赞 0/)
    const likeResponse = studentSession.page.waitForResponse(
      (response) =>
        response.url().includes(`/api/culture/articles/${articleId}/likes`) &&
        response.request().method() === "PUT",
    )
    await likeButton.click()
    expect((await likeResponse).status(), "PUT likes 应 200").toBe(200)
    await expect(likeButton).toHaveText(/已点赞 1/)
    await expect(likeButton).toHaveAttribute("aria-pressed", "true")
    await expect(studentSession.page.getByTestId("detail-like-count")).toHaveText("点赞 1")

    // ---- 段 5：点赞结果真的落库（详情接口回读） ----
    const liked = await student.api.get(`/api/culture/articles/${articleId}`)
    await expectStatus(liked, 200, "GET /api/culture/articles/{id}（点赞后）")
    expect(await liked.json()).toMatchObject({ status: "PUBLISHED", liked: true, like_count: 1 })
  } finally {
    await studentSession.context.close()
  }

  expect(serverErrors.entries, serverErrors.entries.join("\n")).toEqual([])
  expect(studentErrors.entries, studentErrors.entries.join("\n")).toEqual([])
})

test("② 导出：学生 /me/exports 创建 USER/CSV → 轮询 SUCCEEDED → 下载非空文件", async ({
  page,
  serverErrors,
}) => {
  await uiLogin(page, STUDENT.username, STUDENT.finalPassword)
  await page.goto("/me/exports")
  await expect(page.getByRole("heading", { name: "我的导出" })).toBeVisible()
  await expect(page.getByText(/导出记录与文件保留 24 小时/)).toBeVisible()
  await expect(page.getByText(/到期自动清理/)).toBeVisible()

  // ---- 段 1：新建导出（模态框默认 USER/CSV，学生本人记录） ----
  await page.getByTestId("exports-new").click()
  const dialog = page.getByRole("dialog", { name: "新建导出" })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText("导出记录与文件保留 24 小时，到期自动清理")
  await expect(page.getByTestId("export-target-type")).toHaveValue("USER")
  await page.getByTestId("export-submit").click()
  await expect(dialog).toHaveCount(0, { timeout: 20_000 })

  // ---- 段 2：页面轮询到可下载（QUEUED/RUNNING → SUCCEEDED） ----
  const downloadButton = page.getByTestId("download").first()
  await expect(downloadButton).toBeVisible({ timeout: 90_000 })
  const doneStatus = page.getByTestId("export-status").filter({ hasText: "已完成" }).first()
  await expect(doneStatus).toBeVisible()
  await expect(doneStatus).toHaveText("已完成")
  await expect(page.getByRole("columnheader", { name: "过期时间" })).toHaveCount(0)
  await expect(page.getByRole("columnheader", { name: "完成时间" })).toBeVisible()

  // ---- 段 3：后端事实：作业 SUCCEEDED、可下载、字节数 > 0 ----
  interface ExportJobRow {
    id: string
    target_type: string
    format: string
    status: string
    rows: number
    bytes: number
    downloadable: boolean
  }
  let exportJob: ExportJobRow | null = null
  await expect
    .poll(
      async () => {
        const response = await student.api.get("/api/export-jobs?limit=20")
        if (response.status() !== 200) return `HTTP ${response.status()}`
        const body = (await response.json()) as { items: ExportJobRow[] }
        exportJob = body.items.find((item) => item.target_type === "USER") ?? null
        return exportJob?.status ?? "missing"
      },
      { message: "导出作业必须由 River worker 跑到终态", timeout: 90_000, intervals: [1000, 2000] },
    )
    .toBe("SUCCEEDED")
  expect(exportJob, "必须能在导出列表里找到刚创建的作业").not.toBeNull()
  const finishedJob = exportJob as unknown as ExportJobRow
  expect(finishedJob.format).toBe("CSV")
  expect(finishedJob.bytes).toBeGreaterThan(0)
  expect(finishedJob.downloadable).toBe(true)

  // ---- 段 4：点「下载」拿到真实文件（Playwright download 事件） ----
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 })
  await downloadButton.click()
  const download = await downloadPromise
  expect(await download.failure()).toBeNull()
  expect(download.suggestedFilename()).toMatch(/\.csv$/)
  const filePath = await download.path()
  expect(filePath, "下载必须有落盘文件").toBeTruthy()
  const bytes = await readFile(filePath as string)
  expect(bytes.byteLength, "下载文件不能是空文件").toBeGreaterThan(0)
  // CSV 含 UTF-8 BOM 与固定表头（《导出》 / W5-14 导出契约）。
  expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf")
  expect(bytes.toString("utf8")).toContain("提交时间,平台,题号,题名,题目链接,状态")

  // ---- 段 5：同一文件走后端下载接口复核（200 + 非空） ----
  const fileResponse = await student.api.get(`/api/export-jobs/${finishedJob.id}/file`)
  await expectStatus(fileResponse, 200, "GET /api/export-jobs/{id}/file")
  expect((await fileResponse.body()).byteLength).toBeGreaterThan(0)

  expect(serverErrors.entries, serverErrors.entries.join("\n")).toEqual([])
})
