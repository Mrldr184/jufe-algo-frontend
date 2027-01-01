/**
 * shared/api/call：统一调用包装的语义锁（成功/失败互斥、空成功归一、状态码接口、会话原样）。
 */
import { describe, expect, it } from "vitest"
import { call, callNoContent, callRaw, fail, ok } from "@/shared/api/call"
import type { Problem } from "@/shared/api/problem"

const PROBLEM: Problem = {
  type: "about:blank",
  title: "Conflict",
  status: 409,
  detail: "已存在。",
  code: "ALREADY_EXISTS",
  trace_id: "trace-1",
}

const failure = (status: number) =>
  ({
    error: PROBLEM,
    response: new Response(null, { status }),
  }) as const

const success = <T>(data: T, status = 200) =>
  ({
    data,
    response: new Response(null, { status }),
  }) as const

describe("shared/api/call", () => {
  it("call：成功只给 data，problem 为 null", () => {
    expect(call(success({ id: "1" }))).toEqual({ data: { id: "1" }, problem: null })
  })

  it("call：失败透传原 problem（同一对象，不吞字段），data 为 null", () => {
    const result = call(failure(409))
    expect(result.data).toBeNull()
    expect(result.problem).toBe(PROBLEM)
  })

  it("call：成功但无响应体按旧语义归一成 problem", () => {
    const result = call({ response: new Response(null, { status: 200 }) })
    expect(result.data).toBeNull()
    expect(result.problem).toMatchObject({ status: 200, code: "INTERNAL" })
  })

  it("callNoContent：默认 204 成功；可指定 201/200；状态码不符或 problem 均失败", () => {
    expect(callNoContent({ response: new Response(null, { status: 204 }) })).toEqual({
      data: true,
      problem: null,
    })
    expect(callNoContent({ response: new Response(null, { status: 201 }) }, 201).data).toBe(true)
    const mismatch = callNoContent({ response: new Response(null, { status: 200 }) })
    expect(mismatch.data).toBeNull()
    expect(mismatch.problem?.status).toBe(200)
    expect(callNoContent(failure(409)).problem).toBe(PROBLEM)
  })

  it("callRaw：成功空体保持 { data: null, problem: null }；problem 原样透传", () => {
    expect(callRaw<null>({ response: new Response(null, { status: 204 }) })).toEqual({
      data: null,
      problem: null,
    })
    expect(callRaw(success({ user: "a" }))).toEqual({ data: { user: "a" }, problem: null })
    expect(callRaw(failure(401)).problem).toBe(PROBLEM)
  })

  it("ok/fail：构造互斥结果", () => {
    expect(ok(1)).toEqual({ data: 1, problem: null })
    expect(fail(PROBLEM)).toEqual({ data: null, problem: PROBLEM })
  })
})
