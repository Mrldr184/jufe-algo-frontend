import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data, headers: {} })

describe("后台接口契约（B1/B6 openapi）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("user.classes.list：v1 扁平 list 解析（无学期/年级，只按 type 过滤）", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        list: [
          {
            id: 3,
            type: "admin",
            name: "软件 2401",
            college: "软件学院",
            major: "软件工程",
            members: 30,
          },
        ],
      }),
    )
    const response = await API.user.classes.list({ type: "admin" })
    expect(mocks.get).toHaveBeenCalledWith("/api/user/classes", {
      params: { type: "admin" },
    })
    expect(response.success).toBe(true)
    expect(response.data.list[0]?.members).toBe(30)
    expect(response.data.list[0]?.name).toBe("软件 2401")
  })

  it("team.ofUser：有团队 / 未加入团队两种形态", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, team: { teamId: 5, teamName: "算法一队" } }))
    const joined = await API.user.team.ofUser(7)
    expect(mocks.get).toHaveBeenCalledWith("/api/user/team/of-user", { params: { userId: 7 } })
    expect(joined.data.team).toEqual({ teamId: 5, teamName: "算法一队" })

    mocks.get.mockResolvedValue(ok({ code: 0, team: null }))
    const none = await API.user.team.ofUser(8)
    expect(none.data.team).toBeNull()
  })

  it("admin.user.list：筛选参数与行解析", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        page: 2,
        pageSize: 20,
        total: 1,
        list: [
          {
            userId: 11,
            username: "teacher01",
            name: "张老师",
            roleId: 3,
            roleName: "教师",
            roleIdLabel: "",
            status: "active",
            isTest: false,
            studentId7: "",
            classId: 0,
          },
        ],
      }),
    )
    const response = await API.admin.user.list({
      keyword: " 张 ",
      roleId: "3",
      status: "active",
      page: 2,
      pageSize: 20,
    })
    expect(mocks.get).toHaveBeenCalledWith("/api/user/admin/user/list", {
      params: { page: 2, pageSize: 20, keyword: "张", roleId: "3", status: "active" },
    })
    expect(response.data.page).toBe(2)
    expect(response.data.list[0]?.name).toBe("张老师")
    expect(response.data.list[0]?.roleId).toBe(3)
  })

  it("admin.user.updateOrg：只提交出现的字段并 trim 学号", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "更新成功" }))
    const response = await API.admin.user.updateOrg({
      userId: 11,
      studentId7: " 0256853 ",
      classId: 0,
      status: "disabled",
      isTest: true,
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/user/update-org", {
      userId: 11,
      studentId7: "0256853",
      classId: 0,
      status: "disabled",
      isTest: true,
    })
    expect(response.success).toBe(true)
  })

  it("admin.user.resetPassword：返回一次性临时密码", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "密码已重置", tempPassword: "abc123" }))
    const response = await API.admin.user.resetPassword(11)
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/user/reset-password", { userId: 11 })
    expect(response.data.tempPassword).toBe("abc123")
  })

  it("admin.classes 四个写接口路径与请求体", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, classId: 21, message: "ok" }))
    await API.admin.classes.create({
      type: "admin",
      name: " 软件 2401 ",
      college: " 软件学院 ",
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/classes/create", {
      type: "admin",
      name: "软件 2401",
      college: "软件学院",
      major: "",
    })

    await API.admin.classes.update({ classId: 21, name: "软件 2402" })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/classes/update", {
      classId: 21,
      name: "软件 2402",
    })

    mocks.post.mockResolvedValue(ok({ code: 0, message: "已归档" }))
    await API.admin.classes.remove(21)
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/classes/delete", { classId: 21 })

    mocks.post.mockResolvedValue(ok({ code: 0, classId: 22, movedUsers: 12 }))
    const merged = await API.admin.classes.merge(21, 22)
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/classes/merge", {
      sourceClassId: 21,
      targetClassId: 22,
    })
    expect(merged.data.movedUsers).toBe(12)
  })

  it("roster.preview：multipart file/kind 与 v1 差异解析（无学期/移除字段）", async () => {
    mocks.post.mockResolvedValue(
      ok({
        code: 0,
        batchId: 4,
        kind: "admin",
        fileName: "roster.xlsx",
        total: 3,
        added: 1,
        updated: 1,
        unchanged: 1,
        duplicates: [],
        addedRows: [
          {
            rowNo: 2,
            studentId7: "0256853",
            studentId10: "2202506853",
            name: "李明",
            className: "软件 2401",
          },
        ],
        updatedRows: [
          {
            rowNo: 3,
            studentId7: "0256854",
            studentId10: "2202506854",
            name: "张三",
            className: "软件 2402",
            oldClassName: "软件 2401",
          },
        ],
      }),
    )
    const file = new File([new Uint8Array([1, 2, 3])], "roster.xlsx")
    const response = await API.admin.roster.preview(file, "admin")
    expect(mocks.post).toHaveBeenCalledTimes(1)
    const [url, body] = mocks.post.mock.calls[0] || []
    expect(url).toBe("/api/user/admin/roster/preview")
    expect(body).toBeInstanceOf(FormData)
    expect(response.data.batchId).toBe(4)
    expect(response.data.unchanged).toBe(1)
    expect(response.data.addedRows[0]?.name).toBe("李明")
    expect(response.data.addedRows[0]?.studentId10).toBe("2202506853")
    expect(response.data.updatedRows[0]?.oldClassName).toBe("软件 2401")
  })

  it("roster.commit / batches：v1 只传 batchId、返回 added/updated/unchanged", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, added: 1, updated: 2, unchanged: 3 }))
    const committed = await API.admin.roster.commit({ batchId: 4 })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/roster/commit", { batchId: 4 })
    expect(committed.data).toEqual({ added: 1, updated: 2, unchanged: 3 })

    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        page: 1,
        pageSize: 10,
        total: 1,
        list: [
          {
            id: 4,
            kind: "admin",
            fileName: "roster.xlsx",
            status: "failed",
            totalRows: 3,
            addedRows: 1,
            updatedRows: 2,
          },
        ],
      }),
    )
    const batches = await API.admin.roster.batches({ status: "failed", page: 1, pageSize: 10 })
    expect(mocks.get).toHaveBeenCalledWith("/api/user/admin/roster/batches", {
      params: { page: 1, pageSize: 10, status: "failed" },
    })
    expect(batches.data.list[0]?.status).toBe("failed")
    expect(batches.data.list[0]?.kind).toBe("admin")
  })

  it("roster.batches：kind 只发白名单值（admin/elective），空/非法值不下发", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, message: "ok", page: 1, pageSize: 10, total: 0, list: [] }),
    )
    await API.admin.roster.batches({ kind: "admin", page: 1, pageSize: 10 })
    expect(mocks.get).toHaveBeenLastCalledWith("/api/user/admin/roster/batches", {
      params: { page: 1, pageSize: 10, kind: "admin" },
    })

    mocks.get.mockClear()
    await API.admin.roster.batches({ kind: "elective", status: "previewed", page: 2, pageSize: 10 })
    expect(mocks.get).toHaveBeenLastCalledWith("/api/user/admin/roster/batches", {
      params: { page: 2, pageSize: 10, status: "previewed", kind: "elective" },
    })

    mocks.get.mockClear()
    await API.admin.roster.batches({ kind: "", page: 1, pageSize: 10 })
    expect(mocks.get).toHaveBeenLastCalledWith("/api/user/admin/roster/batches", {
      params: { page: 1, pageSize: 10 },
    })
  })

  it("roster.batch：批次详情回读（diff 有/无两态）", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        message: "OK",
        data: {
          batch: {
            id: 4,
            kind: "elective",
            fileName: "roster.xlsx",
            fileSha256: "a".repeat(64),
            templateVersion: "v1",
            parserVersion: "v1",
            status: "previewed",
            total: 3,
            added: 1,
            updated: 1,
            unchanged: 1,
            createdAt: 1764990000,
            committedAt: 0,
          },
          diff: {
            addedRows: [
              {
                rowNo: 2,
                studentId7: "0256853",
                studentId10: "2202506853",
                name: "李明",
                className: "算法 1 班",
              },
            ],
            updatedRows: [],
          },
        },
      }),
    )
    const detail = await API.admin.roster.batch(4)
    expect(mocks.get).toHaveBeenCalledWith("/api/user/admin/roster/batch", {
      params: { batchId: 4 },
    })
    expect(detail.success).toBe(true)
    expect(detail.data.batch.kind).toBe("elective")
    expect(detail.data.batch.unchanged).toBe(1)
    expect(detail.data.diff?.addedRows[0]?.studentId10).toBe("2202506853")

    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: { batch: { id: 5, kind: "admin", status: "committed" }, diff: null },
      }),
    )
    const noDiff = await API.admin.roster.batch(5)
    expect(noDiff.success).toBe(true)
    expect(noDiff.data.diff).toBeNull()
  })

  it("roster.template：Blob 下载并解析 Content-Disposition 文件名", async () => {
    mocks.get.mockResolvedValue({
      status: 200,
      data: new Blob(["a,b\n1,2"], { type: "text/csv" }),
      headers: { "content-disposition": "attachment; filename=roster-admin-template.csv" },
    })
    const response = await API.admin.roster.template("admin")
    expect(mocks.get).toHaveBeenCalledWith("/api/user/admin/roster/template", {
      params: { kind: "admin" },
      responseType: "blob",
    })
    expect(response.success).toBe(true)
    expect(response.data.filename).toBe("roster-admin-template.csv")
  })

  it("roster.template：失败时从 Blob 错误体解析后端 message", async () => {
    mocks.get.mockRejectedValue({
      response: {
        status: 403,
        data: new Blob([JSON.stringify({ message: "仅管理员可下载模板" })]),
      },
      message: "Request failed",
    })
    const response = await API.admin.roster.template("elective")
    expect(response.success).toBe(false)
    expect(response.message).toBe("仅管理员可下载模板")
  })

  it("task.targetSummary：班级/团队汇总参数与行解析", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          targetType: "class",
          targetId: 3,
          targetName: "软件 2401",
          total: 1,
          list: [
            {
              taskId: 9,
              title: "第 12 周题单",
              startAt: 1,
              dueAt: 2,
              status: "active",
              itemCount: 3,
              totalMembers: 30,
              doneMembers: 18,
              completionRate: 60,
            },
          ],
        },
      }),
    )
    const response = await API.core.task.targetSummary({
      targetType: "class",
      targetId: 3,
      status: "active",
    })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/target-summary", {
      params: { targetType: "class", targetId: 3, status: "active" },
    })
    expect(response.data.targetName).toBe("软件 2401")
    expect(response.data.list[0]?.completionRate).toBe(60)
  })
})
