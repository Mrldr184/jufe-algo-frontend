/**
 * 单次异步请求的共享状态骨架：loading / errorText / data + 请求序号 + 卸载清理。
 *
 * 适用：无轮询、无游标分页、无去抖或乐观更新的普通取数。轮询（页面隐藏暂停）、
 * 游标翻页与表单提交状态各有状态机，不强行套用本骨架。
 *
 * 约定：
 * - 每次 run 递增请求序号；晚到的旧响应不写状态、不触发回调，返回 stale=true；
 * - 刷新期间保留旧 data，直到新响应落地（调用方可按 loading 标 aria-busy）；
 * - 失败默认把 data 清回 initialData（clearOnError=false 可保留上一次成功值）；
 * - 作用域销毁（组件卸载 / effectScope.stop）后作废在途请求且不再写任何状态；
 * - 无作用域时（单测/脚本）跳过卸载清理，行为与普通 composable 一致。
 */
import { getCurrentScope, onScopeDispose, ref, type Ref } from "vue"
import { problemMessage, type Problem } from "@/shared/api/problem"

/** 与 shared/api/call 的 ApiResult 同形；这里不反向依赖传输层实现 */
export interface RequestResult<T> {
  data: T | null
  problem: Problem | null
}

export interface RequestOutcome<T> extends RequestResult<T> {
  /** 响应到达前已被更新的请求、reset/fail 或作用域销毁作废 */
  stale: boolean
}

export interface UseRequestOptions<T> {
  /** reset 与失败清理时恢复的数据（默认 null） */
  initialData?: T | null
  /** 初始 loading（首屏即加载的 composable 传 true；默认 false） */
  initialLoading?: boolean
  /** 失败时是否清空 data（默认 true）；false 时保留上一次成功值 */
  clearOnError?: boolean
  /** 失败文案映射；默认 problemMessage。返回空串表示不写文案（由调用方用标志位表达状态） */
  errorTextOf?: (problem: Problem) => string
  /** 最新请求成功时调用（此时 data 已写入） */
  onSuccess?: (data: T | null) => void
  /** 最新请求失败时调用（此时 loading/errorText/data 已按规则落地） */
  onError?: (problem: Problem) => void
}

export interface RequestController<T> {
  data: Ref<T | null>
  loading: Ref<boolean>
  errorText: Ref<string>
  /** 执行 task；作废之前在途请求并清空 errorText。stale=true 表示本次结果已被丢弃 */
  run: (task: () => Promise<RequestResult<T>>) => Promise<RequestOutcome<T>>
  /** 重新执行最近一次 run 的 task；尚未 run 或已 reset/fail 时返回 stale */
  refresh: () => Promise<RequestOutcome<T>>
  /** 作废在途请求并恢复初始状态（data/loading/errorText） */
  reset: () => void
  /** 作废在途请求并直接落错误态（参数校验失败等不发请求的路径）；默认同失败路径清理 data，keepData 可保留旧值 */
  fail: (message?: string, keepData?: boolean) => void
}

const staleOutcome = <T>(): RequestOutcome<T> => ({
  data: null,
  problem: null,
  stale: true,
})

const networkProblem = (error: unknown): Problem => ({
  type: "about:blank",
  title: "请求失败",
  status: 0,
  code: "NETWORK",
  trace_id: "",
  detail: error instanceof Error && error.message ? error.message : "请求失败，请稍后重试",
})

export const useRequest = <T>(options: UseRequestOptions<T> = {}): RequestController<T> => {
  const initialData: T | null = options.initialData ?? null
  const initialLoading = options.initialLoading === true
  const clearOnError = options.clearOnError !== false
  const errorTextOf = options.errorTextOf ?? problemMessage

  const data = ref(initialData) as Ref<T | null>
  const loading = ref(initialLoading)
  const errorText = ref("")

  let seq = 0
  let disposed = false
  let lastTask: (() => Promise<RequestResult<T>>) | null = null

  const isActive = (ticket: number): boolean => !disposed && ticket === seq

  const run = async (task: () => Promise<RequestResult<T>>): Promise<RequestOutcome<T>> => {
    if (disposed) return staleOutcome<T>()
    const ticket = ++seq
    lastTask = task
    loading.value = true
    errorText.value = ""

    let result: RequestResult<T>
    try {
      result = await task()
    } catch (error) {
      if (!isActive(ticket)) return staleOutcome<T>()
      const problem = networkProblem(error)
      loading.value = false
      errorText.value = errorTextOf(problem)
      if (clearOnError) data.value = initialData
      options.onError?.(problem)
      return { data: null, problem, stale: false }
    }

    if (!isActive(ticket)) return staleOutcome<T>()
    loading.value = false
    if (result.problem) {
      const problem = result.problem
      errorText.value = errorTextOf(problem)
      if (clearOnError) data.value = initialData
      options.onError?.(problem)
      return { data: null, problem, stale: false }
    }

    data.value = result.data
    options.onSuccess?.(result.data)
    return { data: result.data, problem: null, stale: false }
  }

  const refresh = async (): Promise<RequestOutcome<T>> => {
    if (disposed || !lastTask) return staleOutcome<T>()
    return run(lastTask)
  }

  const reset = (): void => {
    if (disposed) return
    seq += 1
    lastTask = null
    data.value = initialData
    loading.value = initialLoading
    errorText.value = ""
  }

  const fail = (message = "", keepData = false): void => {
    if (disposed) return
    seq += 1
    lastTask = null
    loading.value = false
    errorText.value = message
    if (!keepData && clearOnError) data.value = initialData
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      seq += 1
      lastTask = null
    })
  }

  return { data, loading, errorText, run, refresh, reset, fail }
}
