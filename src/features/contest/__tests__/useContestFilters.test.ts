/** 比赛时间筛选：自定义日期未填完时保留已生效时间范围并提示补全，不偷偷清空。 */
import { describe, expect, it } from "vitest"
import { effectScope } from "vue"
import { useContestFilters } from "../useContestFilters"
import type { ContestQueryPatch } from "../filters"

const setup = () => {
  const patches: ContestQueryPatch[] = []
  const scope = effectScope()
  const filters = scope.run(() =>
    useContestFilters((patch) => {
      patches.push(patch)
    }),
  )
  if (!filters) throw new Error("无法创建筛选作用域")
  return { patches, filters, stop: () => scope.stop() }
}

describe("useContestFilters 自定义时间", () => {
  it("切到自定义但起止日期为空：不发送清空请求，并提示需要完整起止日期", () => {
    const { patches, filters, stop } = setup()
    filters.setPreset("7d")
    expect(patches).toHaveLength(1)
    expect(patches[0].from).toBeTruthy()
    expect(patches[0].to).toBeTruthy()

    filters.setPreset("custom")
    expect(filters.preset.value).toBe("custom")
    expect(patches).toHaveLength(1)
    expect(filters.customError.value).toBe("请选择开始和结束日期")
    stop()
  })

  it("自定义只填一个日期：不发请求；起止都填完才发送上海自然日区间", () => {
    const { patches, filters, stop } = setup()
    filters.setPreset("custom")
    filters.setCustomFrom("2026-12-01")
    expect(patches).toHaveLength(0)
    expect(filters.customError.value).toBe("请选择开始和结束日期")

    filters.setCustomTo("2026-12-10")
    expect(patches).toEqual([
      {
        from: "2026-11-30T16:00:00.000Z",
        to: "2026-12-10T15:59:59.000Z",
      },
    ])
    expect(filters.customError.value).toBe("")
    stop()
  })

  it("清空已生效的结束日期：不发新请求，保留上次已应用区间并重新提示", () => {
    const { patches, filters, stop } = setup()
    filters.setPreset("custom")
    filters.setCustomFrom("2026-12-01")
    filters.setCustomTo("2026-12-10")
    expect(patches).toHaveLength(1)
    filters.setCustomTo("")
    expect(patches).toHaveLength(1)
    expect(filters.customError.value).toBe("请选择开始和结束日期")
    stop()
  })

  it("切到不限时间会显式清空 from/to；已填好的自定义日期切回自定义会重新应用", () => {
    const { patches, filters, stop } = setup()
    filters.setPreset("custom")
    filters.setCustomFrom("2026-12-01")
    filters.setCustomTo("2026-12-10")
    expect(patches).toHaveLength(1)

    filters.setPreset("all")
    expect(patches[1]).toEqual({ from: undefined, to: undefined })

    filters.setPreset("custom")
    expect(patches).toHaveLength(3)
    expect(patches[2]).toEqual({
      from: "2026-11-30T16:00:00.000Z",
      to: "2026-12-10T15:59:59.000Z",
    })
    expect(filters.customError.value).toBe("")
    stop()
  })
})
