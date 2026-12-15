/**
 * 团队列表跨页状态：成员身份是用户级事实，不因当前页、翻页或搜索而改变（PR #90 回归）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { useTeamList } from "@/features/team"
import { MY_TEAM_ID, installTeamsCrossPageServer } from "@/test/msw/teamsCrossPage"

const idsOf = (rows: { id: string }[]): string[] => rows.map((row) => row.id)

describe("团队列表跨页状态", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("我的团队在后续页：刷新后任意页都置顶且只出现一次", async () => {
    installTeamsCrossPageServer({ viewer: { id: MY_TEAM_ID, role: "MEMBER" } })
    const state = useTeamList()
    await state.refresh()

    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.rows.value.some((row) => row.id === MY_TEAM_ID)).toBe(false)
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.filter((row) => row.id === MY_TEAM_ID)).toHaveLength(1)
    expect(idsOf(state.sortedRows.value).slice(1)).toEqual(idsOf(state.rows.value))

    await state.goNext()
    expect(state.rows.value.some((row) => row.id === MY_TEAM_ID)).toBe(true)
    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.filter((row) => row.id === MY_TEAM_ID)).toHaveLength(1)
    expect(state.sortedRows.value).toHaveLength(state.rows.value.length)

    await state.goPrev()
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.filter((row) => row.id === MY_TEAM_ID)).toHaveLength(1)

    await state.refresh()
    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
  })

  it("搜索：成员状态保持，不命中不置顶，命中置顶且只出现一次，清除后恢复", async () => {
    installTeamsCrossPageServer({ viewer: { id: MY_TEAM_ID, role: "LEADER" } })
    const state = useTeamList()
    await state.refresh()

    state.keyword.value = "训练"
    await state.search()
    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.some((row) => row.id === MY_TEAM_ID)).toBe(false)

    state.keyword.value = "星火"
    await state.search()
    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.filter((row) => row.id === MY_TEAM_ID)).toHaveLength(1)

    await state.clearSearch()
    expect(state.myTeam.value?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value[0]?.id).toBe(MY_TEAM_ID)
    expect(state.sortedRows.value.filter((row) => row.id === MY_TEAM_ID)).toHaveLength(1)
  })

  it("未加入：任意页都没有我的团队，行序保持后端顺序", async () => {
    installTeamsCrossPageServer({ viewer: null })
    const state = useTeamList()
    await state.refresh()

    expect(state.myTeam.value).toBeNull()
    expect(idsOf(state.sortedRows.value)).toEqual(idsOf(state.rows.value))

    await state.goNext()
    expect(state.myTeam.value).toBeNull()
    expect(idsOf(state.sortedRows.value)).toEqual(idsOf(state.rows.value))
  })

  it("扫描只在刷新时发生：limit=100、不带 keyword，翻页与搜索不重扫", async () => {
    const { requests } = installTeamsCrossPageServer({
      viewer: { id: MY_TEAM_ID, role: "MEMBER" },
    })
    const state = useTeamList()
    await state.refresh()

    const scans = requests.filter((request) => request.limit === 100)
    expect(scans).toHaveLength(1)
    expect(scans[0]).toMatchObject({ keyword: "", cursor: null })
    expect(requests.some((request) => request.limit === 20 && request.keyword === "")).toBe(true)

    await state.goNext()
    await state.goPrev()
    state.keyword.value = "训练"
    await state.search()
    await state.clearSearch()
    expect(requests.filter((request) => request.limit === 100)).toHaveLength(1)

    await state.refresh()
    expect(requests.filter((request) => request.limit === 100)).toHaveLength(2)
  })
})
