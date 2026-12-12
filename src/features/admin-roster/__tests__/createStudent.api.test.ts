/**
 * 单条新增学生的传输层状态流转（private.yaml#postRosterStudent）：
 * 201 返回新行；409 学号已在名单；422 班级缺失/类型不符。错误一律按 problem 透传。
 *
 * 独立用例：只锁请求体与数据语义（status/code/detail），不连真实后端、不锁 UI。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { createRosterStudent } from "../api"

const ADMIN_CLASS_ID = "01930000-0000-7000-8000-000000000301"

const ROW = {
  student_id: "2205910001",
  name: "甲一",
  college: "信息管理学院",
  major: "计算机科学与技术",
  admin_class: { id: ADMIN_CLASS_ID, name: "2202 班" },
  elective_class: null,
  claimed: false,
  account: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}

const input = {
  student_id: ROW.student_id,
  name: ROW.name,
  college: ROW.college,
  major: ROW.major,
  admin_class_id: ADMIN_CLASS_ID,
  elective_class_id: null,
}

describe("新增名单学生（POST /api/roster-students）", () => {
  it("201：请求体只带契约字段，返回的新行原样带回", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/roster-students", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(ROW, { status: 201 })
      }),
    )

    const result = await createRosterStudent(input)

    expect(result.problem).toBeNull()
    expect(result.data?.student_id).toBe(ROW.student_id)
    expect(result.data?.claimed).toBe(false)
    expect(body).toEqual(input)
  })

  it("409：学号已在名单 -> ALREADY_EXISTS，不伪造成功", async () => {
    const detail = "名单中已有学号 2205910001 的记录"
    server.use(
      http.post("/api/roster-students", () => problemResponse(409, "ALREADY_EXISTS", detail)),
    )

    const result = await createRosterStudent(input)

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(409)
    expect(result.problem?.code).toBe("ALREADY_EXISTS")
    expect(result.problem?.detail).toBe(detail)
  })

  it("422：班级类型不符 -> UNPROCESSABLE，detail 原样透出（页面据此给下一步）", async () => {
    const detail = "班级「算法选班A」的类型是 ELECTIVE，不能作为 ADMIN 归属"
    server.use(
      http.post("/api/roster-students", () => problemResponse(422, "UNPROCESSABLE", detail)),
    )

    const result = await createRosterStudent({
      ...input,
      admin_class_id: null,
      elective_class_id: null,
    })

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(422)
    expect(result.problem?.code).toBe("UNPROCESSABLE")
    expect(result.problem?.detail).toBe(detail)
  })
})
