/**
 * 共享异步请求骨架：loading/error 终态、请求序号丢弃晚到响应、刷新保留旧数据、卸载清理。
 */
import { describe, expect, it, vi } from "vitest"
import { effectScope } from "vue"
import type { Problem } from "@/shared/api/problem"
import { useRequest, type RequestResult } from "../useRequest"

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const failure = (detail: string, status = 500): Problem => ({
  type: "about:blank",
  title: "请求失败",
  status,
  code: "INTERNAL",
  trace_id: "",
  detail,
})

describe("useRequest", () => {
  it("成功与失败终态：loading 落地、错误文案统一、默认失败清空数据", async () => {
    const request = useRequest<string[]>({ initialLoading: false })
    const onSuccess = vi.fn()
    const onError = vi.fn()
    const tracked = useRequest<string[]>({
      initialData: [],
      onSuccess,
      onError,
    })
    expect(tracked.loading.value).toBe(false)
    expect(tracked.data.value).toEqual([])

    const pending = tracked.run(async () => {
      expect(tracked.loading.value).toBe(true)
      return { data: ["甲"], problem: null }
    })
    const outcome = await pending
    expect(outcome).toEqual({ data: ["甲"], problem: null, stale: false })
    expect(tracked.data.value).toEqual(["甲"])
    expect(tracked.loading.value).toBe(false)
    expect(tracked.errorText.value).toBe("")
    expect(onSuccess).toHaveBeenCalledWith(["甲"])

    await tracked.run(async () => ({ data: null, problem: failure("服务暂时不可用") }))
    expect(tracked.loading.value).toBe(false)
    expect(tracked.errorText.value).toBe("服务暂时不可用")
    expect(tracked.data.value).toEqual([])
    expect(onError).toHaveBeenCalledTimes(1)

    await request.run(async () => ({ data: ["乙"], problem: null }))
    expect(request.data.value).toEqual(["乙"])
    expect(request.errorText.value).toBe("")
  })

  it("刷新期间保留旧数据；clearOnError=false 失败也保留上一次成功值", async () => {
    const request = useRequest<string>({ clearOnError: false })
    await request.run(async () => ({ data: "旧值", problem: null }))

    const gate = deferred<RequestResult<string>>()
    const refreshing = request.run(() => gate.promise)
    expect(request.loading.value).toBe(true)
    expect(request.data.value).toBe("旧值")

    gate.resolve({ data: null, problem: failure("刷新失败") })
    await refreshing
    expect(request.loading.value).toBe(false)
    expect(request.errorText.value).toBe("刷新失败")
    expect(request.data.value).toBe("旧值")
  })

  it("请求序号：后发请求先返回时，先发的晚到响应不写状态也不触发回调", async () => {
    const onSuccess = vi.fn()
    const onError = vi.fn()
    const request = useRequest<string>({ onSuccess, onError })
    const staleGate = deferred<RequestResult<string>>()
    const first = request.run(() => staleGate.promise)
    const second = request.run(async () => ({ data: "新值", problem: null }))

    expect(await second).toEqual({ data: "新值", problem: null, stale: false })
    expect(request.loading.value).toBe(false)
    expect(request.data.value).toBe("新值")

    staleGate.resolve({ data: "旧值", problem: null })
    expect((await first).stale).toBe(true)
    expect(request.data.value).toBe("新值")
    expect(request.loading.value).toBe(false)
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(onSuccess).toHaveBeenCalledWith("新值")

    const staleErrorGate = deferred<RequestResult<string>>()
    const stale = request.run(() => staleErrorGate.promise)
    await request.run(async () => ({ data: "再新值", problem: null }))
    staleErrorGate.resolve({ data: null, problem: failure("旧请求失败") })
    expect((await stale).stale).toBe(true)
    expect(request.errorText.value).toBe("")
    expect(request.data.value).toBe("再新值")
    expect(onError).not.toHaveBeenCalled()
  })

  it("refresh 重跑最近一次任务；reset 作废在途并恢复初始状态；fail 直接进入错误态", async () => {
    const request = useRequest<string>({
      initialData: "初值",
      initialLoading: true,
    })
    expect(request.loading.value).toBe(true)
    expect(request.data.value).toBe("初值")

    await request.run(async () => ({ data: "第一次", problem: null }))
    expect(request.loading.value).toBe(false)
    expect(await request.refresh()).toEqual({ data: "第一次", problem: null, stale: false })

    const gate = deferred<RequestResult<string>>()
    const pending = request.run(() => gate.promise)
    request.reset()
    expect(request.loading.value).toBe(true)
    expect(request.data.value).toBe("初值")
    expect(request.errorText.value).toBe("")
    gate.resolve({ data: "迟到", problem: null })
    expect((await pending).stale).toBe(true)
    expect(request.data.value).toBe("初值")
    expect((await request.refresh()).stale).toBe(true)

    await request.run(async () => ({ data: "第二次", problem: null }))
    request.fail("缺少参数")
    expect(request.loading.value).toBe(false)
    expect(request.errorText.value).toBe("缺少参数")
    expect(request.data.value).toBe("初值")

    await request.run(async () => ({ data: "第三次", problem: null }))
    request.fail("暂不可用", true)
    expect(request.data.value).toBe("第三次")
  })

  it("作用域销毁后作废在途请求且不再写状态，之后 run/refresh 直接 no-op", async () => {
    const scope = effectScope()
    const gate = deferred<RequestResult<string>>()
    let request!: ReturnType<typeof useRequest<string>>
    let pending!: ReturnType<typeof request.run>
    const task = vi.fn(() => gate.promise)

    scope.run(() => {
      request = useRequest<string>()
      pending = request.run(task)
    })
    expect(request.loading.value).toBe(true)
    expect(task).toHaveBeenCalledTimes(1)

    scope.stop()
    gate.resolve({ data: "卸载后到达", problem: null })
    expect((await pending).stale).toBe(true)
    expect(request.data.value).toBeNull()
    expect(request.loading.value).toBe(true)
    expect(request.errorText.value).toBe("")

    expect((await request.run(task)).stale).toBe(true)
    expect((await request.refresh()).stale).toBe(true)
    expect(task).toHaveBeenCalledTimes(1)
    request.reset()
    request.fail("不应写入")
    expect(request.errorText.value).toBe("")
  })

  it("任务抛异常也收敛到错误态，不让 loading 卡住", async () => {
    const request = useRequest<string>()
    const outcome = await request.run(async () => {
      throw new Error("网络断开")
    })
    expect(outcome.stale).toBe(false)
    expect(request.loading.value).toBe(false)
    expect(request.errorText.value).toBe("网络断开")
    expect(request.data.value).toBeNull()
  })
})
