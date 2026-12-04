import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data, headers: {} })

describe("API.core.task 契约（openapi Task）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("list：mine 默认参数不带 status；解析 data 包装与 dataSyncedAt", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        message: "获取任务列表成功",
        data: {
          page: 1,
          pageSize: 10,
          total: 2,
          dataSyncedAt: 1767225600,
          list: [
            {
              id: 1,
              title: "第 12 周题单",
              status: "active",
              expired: false,
              itemCount: 2,
              targetCount: 1,
              targets: [{ targetType: "class", targetId: 3, targetName: "软件 2401", members: 30 }],
              myProgress: { totalItems: 2, doneItems: 1, done: false, items: [] },
              startAt: 1767139200,
              dueAt: 1767744000,
            },
          ],
        },
      }),
    )
    const response = await API.core.task.list({ scope: "mine" })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/list", {
      params: { scope: "mine", page: 1, pageSize: 10 },
    })
    expect(response.success).toBe(true)
    expect(response.data.total).toBe(2)
    expect(response.data.dataSyncedAt).toBe(1767225600)
    expect(response.data.list[0]?.myProgress?.doneItems).toBe(1)
  })

  it("list：created 带状态筛选与页码，pageSize 收敛到 ≤50", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, data: { page: 2, pageSize: 50, total: 0, dataSyncedAt: 0, list: [] } }),
    )
    await API.core.task.list({ scope: "created", status: "archived", page: 2, pageSize: 999 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/list", {
      params: { scope: "created", status: "archived", page: 2, pageSize: 50 },
    })
  })

  it("detail：items / targets / myProgress / 权限动作归一化", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          task: { id: 7, title: "任务", status: "active", creatorName: "张老师" },
          items: [{ id: 11, itemType: "problem", title: "CodeForces 1850A", sort: 0 }],
          targets: [{ targetType: "team", targetId: 2, targetName: "A 队", members: 4 }],
          myProgress: {
            totalItems: 1,
            doneItems: 0,
            done: false,
            items: [{ itemId: 11, done: false, source: "none" }],
          },
          isCreator: true,
          canManage: true,
          canManualCheck: true,
          dataSyncedAt: 100,
        },
      }),
    )
    const response = await API.core.task.detail(7)
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/detail", { params: { id: 7 } })
    expect(response.data.task.title).toBe("任务")
    expect(response.data.targets[0]?.targetName).toBe("A 队")
    expect(response.data.myProgress?.items[0]?.itemId).toBe(11)
    expect(response.data.canManualCheck).toBe(true)
  })

  it("detail：空响应时给安全默认值（myProgress=null）", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, data: {} }))
    const response = await API.core.task.detail(9)
    expect(response.success).toBe(true)
    expect(response.data.myProgress).toBeNull()
    expect(response.data.items).toEqual([])
    expect(response.data.targets).toEqual([])
  })

  it("create：trim 文本，按 itemType 只提交对应字段，targets 去展示字段", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "任务创建成功", data: { taskId: 21 } }))
    const response = await API.core.task.create({
      title: "  第 12 周题单 ",
      description: " 说明 ",
      startAt: 100,
      dueAt: 200,
      targets: [{ targetType: "class", targetId: 3, targetName: "软件 2401" } as any],
      items: [
        {
          itemType: "problem",
          platform: " LuoGu ",
          problemKey: " P1001 ",
          problemName: " A+B ",
          problemUrl: " https://www.luogu.com.cn/problem/P1001 ",
          targetCount: 5,
        },
        { itemType: "count", targetCount: 5, platform: "LeetCode" },
        { itemType: "manual", manualTitle: " 作业 ", manualDesc: " 线下 " },
      ],
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/task/create", {
      title: "第 12 周题单",
      description: "说明",
      startAt: 100,
      dueAt: 200,
      targets: [{ targetType: "class", targetId: 3 }],
      items: [
        {
          itemType: "problem",
          platform: "LuoGu",
          problemKey: "P1001",
          problemName: "A+B",
          problemUrl: "https://www.luogu.com.cn/problem/P1001",
        },
        { itemType: "count", targetCount: 5 },
        { itemType: "manual", manualTitle: "作业", manualDesc: "线下" },
      ],
    })
    expect(response.data.taskId).toBe(21)
  })

  it("update：带 taskId；响应含 archivedTaskId / 新 taskId", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: { archivedTaskId: 7, taskId: 8 } }))
    const response = await API.core.task.update({
      taskId: 7,
      title: "新标题",
      description: "",
      startAt: 100,
      dueAt: 200,
      targets: [{ targetType: "user", targetId: 1 }],
      items: [{ itemType: "count", targetCount: 3 }],
    })
    expect(mocks.post).toHaveBeenCalledWith(
      "/api/core/task/update",
      expect.objectContaining({ taskId: 7, title: "新标题" }),
    )
    expect(response.data.archivedTaskId).toBe(7)
    expect(response.data.taskId).toBe(8)
  })

  it("archive / manualCheck / badge 请求路径与字段", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: { taskId: 7, alreadyArchived: true } }))
    const archived = await API.core.task.archive(7)
    expect(mocks.post).toHaveBeenCalledWith("/api/core/task/archive", { taskId: 7 })
    expect(archived.data.alreadyArchived).toBe(true)

    mocks.post.mockResolvedValue(
      ok({ code: 0, data: { taskId: 7, itemId: 3, userId: 5, done: true, source: "manual" } }),
    )
    const checked = await API.core.task.manualCheck({
      taskId: 7,
      itemId: 3,
      userId: 5,
      done: true,
      note: " 线下完成 ",
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/task/manual-check", {
      taskId: 7,
      itemId: 3,
      userId: 5,
      done: true,
      note: "线下完成",
    })
    expect(checked.data.source).toBe("manual")

    mocks.get.mockResolvedValue(ok({ code: 0, data: { count: 4 } }))
    const badge = await API.core.task.badge()
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/badge")
    expect(badge.data.count).toBe(4)
  })

  it("stats：数组缺省给空数组，完成率等数值归一化", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          taskId: 7,
          title: "任务",
          status: "active",
          totalMembers: 10,
          completedMembers: 4,
          completionRate: 40,
          items: [{ itemId: 1, itemType: "problem", title: "题", doneCount: 4 }],
          unfinished: [
            {
              userId: 5,
              name: "张三",
              doneItems: 0,
              totalItems: 1,
              missingItems: [{ itemId: 1, itemType: "problem", title: "题" }],
            },
          ],
          byTarget: [
            {
              targetType: "class",
              targetId: 3,
              targetName: "班",
              members: 10,
              completed: 4,
              completionRate: 40,
            },
          ],
        },
      }),
    )
    const response = await API.core.task.stats({ taskId: 7 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/stats", { params: { taskId: 7 } })
    expect(response.data.completedMembers).toBe(4)
    expect(response.data.unfinished[0]?.missingItems[0]?.title).toBe("题")
    expect(response.data.byTarget[0]?.completionRate).toBe(40)
  })

  it("stats：可带 targetType/targetId 过滤", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, data: {} }))
    await API.core.task.stats({ taskId: 7, targetType: "class", targetId: 3 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/stats", {
      params: { taskId: 7, targetType: "class", targetId: 3 },
    })
  })

  it("archiveDetail：快照 summary/member 归一化", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          task: { id: 7, title: "归档任务", status: "archived" },
          archivedAt: 1767225600,
          snapshot: {
            version: 1,
            archivedAt: 1767225600,
            task: { id: 7, title: "归档任务" },
            items: [{ id: 1, itemType: "manual", title: "作业" }],
            targets: [{ targetType: "class", targetId: 3, targetName: "班", members: 2 }],
            summary: { totalMembers: 2, completedMembers: 1, completionRate: 50, items: [] },
            member: { userId: 5, name: "张三", done: true, doneItems: 1, totalItems: 1, items: [] },
          },
        },
      }),
    )
    const response = await API.core.task.archiveDetail(7)
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/archive/detail", { params: { id: 7 } })
    expect(response.data.snapshot.summary.completionRate).toBe(50)
    expect(response.data.snapshot.member?.done).toBe(true)
    expect(response.data.snapshot.members).toEqual([])
  })

  it("admin.task.list：走后台路径并支持状态/关键词", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, data: { page: 1, pageSize: 20, total: 0, dataSyncedAt: 0, list: [] } }),
    )
    await API.admin.task.list({ status: "archived", keyword: " 周 ", page: 1 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/admin/task/list", {
      params: { page: 1, pageSize: 20, status: "archived", keyword: "周" },
    })
  })

  it("export：Blob 下载成功时解析 Content-Disposition 文件名", async () => {
    mocks.get.mockResolvedValue({
      status: 200,
      data: new Blob(["a,b\n1,2"], { type: "text/csv" }),
      headers: { "content-disposition": 'attachment; filename="task-7.csv"' },
    })
    const response = await API.core.task.export({ taskId: 7 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/task/export", {
      params: { taskId: 7 },
      responseType: "blob",
    })
    expect(response.success).toBe(true)
    expect(response.data.filename).toBe("task-7.csv")
  })

  it("export：失败时从 Blob 错误体解析后端中文 message", async () => {
    mocks.get.mockRejectedValue({
      response: {
        status: 403,
        data: new Blob([JSON.stringify({ message: "只有教师/助教/管理员可以导出" })]),
      },
      message: "Request failed with status code 403",
    })
    const response = await API.core.task.export({ taskId: 7 })
    expect(response.success).toBe(false)
    expect(response.message).toBe("只有教师/助教/管理员可以导出")
  })
})
