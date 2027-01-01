/**
 * 团队列表页跨页状态回归：我的团队落在哪一页都不影响成员状态与置顶，
 * 翻页、返回、刷新、搜索与红点清除后保持一致。断言只看行为与状态。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { defineComponent, onMounted, onUnmounted } from "vue"
import { mount, type VueWrapper } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { onTeamBadgeUpdated, useTeamBadge } from "@/features/team"
import { server } from "@/test/msw/server"
import {
  CROSS_PAGE_TEAMS,
  MY_TEAM_ID,
  MY_TEAM_NAME,
  applicationsPageOf,
  installTeamsCrossPageServer,
  myTeamApplication,
  teamNamed,
} from "@/test/msw/teamsCrossPage"
import TeamsPage from "@/pages/teams/TeamsPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}))

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useRoute: () => mocks.route,
}))

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
}

const mountPage = () => mount(TeamsPage, { attachTo: document.body, global: { stubs } })

/** 侧栏红点契约的替身：挂载即拉一次，收到红点事件再拉一次 */
const BadgeProbe = defineComponent({
  setup() {
    const { total, refresh } = useTeamBadge()
    let off = (): void => {}
    onMounted(() => {
      void refresh()
      off = onTeamBadgeUpdated(() => {
        void refresh()
      })
    })
    onUnmounted(() => off())
    return { total }
  },
  template: '<span data-testid="badge-probe">{{ total }}</span>',
})

const mountPageWithBadge = () =>
  mount(
    defineComponent({
      components: { TeamsPage, BadgeProbe },
      template: "<div><BadgeProbe /><TeamsPage /></div>",
    }),
    { attachTo: document.body, global: { stubs } },
  )

const signIn = (role: "STUDENT" | "TEACHER" | "ADMIN" | "ASSISTANT") => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const WAIT = { timeout: 3000 }
const FIRST_TEAM_NAME = CROSS_PAGE_TEAMS[0]!.name
const NEXT_PAGE_TEAM_NAME = CROSS_PAGE_TEAMS[20]!.name
const PENDING_TEAM_NAME = CROSS_PAGE_TEAMS[21]!.name
const TEAM_KEYWORD = FIRST_TEAM_NAME.slice(0, 2)
const MY_TEAM_KEYWORD = MY_TEAM_NAME.slice(0, 2)

const rowTexts = (wrapper: VueWrapper): string[] =>
  wrapper.findAll('[data-testid="data-row"]').map((row) => row.text())

/** 我的团队排在列表第一行，且只出现一次 */
const expectPinnedOnce = (wrapper: VueWrapper): void => {
  const rows = rowTexts(wrapper)
  expect(rows.length).toBeGreaterThan(0)
  expect(rows[0]).toContain(MY_TEAM_NAME)
  expect(rows.filter((text) => text.includes(MY_TEAM_NAME))).toHaveLength(1)
}

/** 一人一队：已在队里时不出现任何申请入口与建队入口 */
const expectNoApplyOrCreate = (wrapper: VueWrapper): void => {
  expect(wrapper.findAll('[data-testid="apply-team"]')).toHaveLength(0)
  expect(wrapper.find('[data-testid="create-team"]').exists()).toBe(false)
}

describe("团队列表页跨页状态", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
  })

  it("未加入：任意页每支团队都保留申请加入，建队入口可见", async () => {
    installTeamsCrossPageServer({ viewer: null })
    signIn("STUDENT")
    const wrapper = mountPage()

    const expectEveryRowCanApply = (): void => {
      const rows = wrapper.findAll('[data-testid="data-row"]')
      expect(rows.length).toBeGreaterThan(0)
      expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(rows.length)
      expect(wrapper.find('[data-testid="create-team"]').exists()).toBe(true)
    }

    await vi.waitFor(() => expect(rowTexts(wrapper)[0] ?? "").toContain(FIRST_TEAM_NAME), WAIT)
    await vi.waitFor(expectEveryRowCanApply, WAIT)

    await wrapper.find('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(NEXT_PAGE_TEAM_NAME), WAIT)
    await vi.waitFor(expectEveryRowCanApply, WAIT)

    await wrapper.find('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(FIRST_TEAM_NAME), WAIT)
    await vi.waitFor(expectEveryRowCanApply, WAIT)

    wrapper.unmount()
  })

  it("已加入且我的团队在后续页：首屏就置顶并隐藏申请/建队，翻页与返回一致", async () => {
    installTeamsCrossPageServer({ viewer: { id: MY_TEAM_ID, role: "MEMBER" } })
    signIn("STUDENT")
    const wrapper = mountPage()

    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    await wrapper.find('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(NEXT_PAGE_TEAM_NAME), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    await wrapper.find('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(FIRST_TEAM_NAME), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    wrapper.unmount()
  })

  it("已加入：点刷新与离开后重新进入都回到首屏且成员状态不丢", async () => {
    const { requests } = installTeamsCrossPageServer({
      viewer: { id: MY_TEAM_ID, role: "LEADER" },
    })
    signIn("STUDENT")
    let wrapper = mountPage()
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)

    const beforeRefresh = requests.length
    await wrapper.find('[data-testid="refresh-teams"]').trigger("click")
    await vi.waitFor(() => expect(requests.length).toBeGreaterThan(beforeRefresh), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    wrapper.unmount()
    wrapper = mountPage()
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)
    wrapper.unmount()
  })

  it("已加入：搜索不命中时仍隐藏申请且不置顶，搜索命中置顶，清除后恢复（含搜索翻页）", async () => {
    const { requests } = installTeamsCrossPageServer({
      viewer: { id: MY_TEAM_ID, role: "MEMBER" },
    })
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)

    await wrapper.find('[data-testid="team-keyword"]').setValue(TEAM_KEYWORD)
    await wrapper.find('[data-testid="search-teams"]').trigger("click")
    await vi.waitFor(
      () => expect(requests.some((request) => request.keyword === TEAM_KEYWORD)).toBe(true),
      WAIT,
    )
    await vi.waitFor(() => {
      const rows = rowTexts(wrapper)
      expect(rows.some((text) => text.includes(FIRST_TEAM_NAME))).toBe(true)
      expect(rows.some((text) => text.includes(MY_TEAM_NAME))).toBe(false)
    }, WAIT)
    expectNoApplyOrCreate(wrapper)

    // 搜索结果跨页时，我的团队仍不插进不匹配的列表
    await wrapper.find('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(NEXT_PAGE_TEAM_NAME), WAIT)
    await vi.waitFor(() => {
      const rows = rowTexts(wrapper)
      expect(rows.some((text) => text.includes(NEXT_PAGE_TEAM_NAME))).toBe(true)
      expect(rows.some((text) => text.includes(MY_TEAM_NAME))).toBe(false)
    }, WAIT)
    expectNoApplyOrCreate(wrapper)

    await wrapper.find('[data-testid="team-keyword"]').setValue(MY_TEAM_KEYWORD)
    await wrapper.find('[data-testid="search-teams"]').trigger("click")
    await vi.waitFor(
      () => expect(requests.some((request) => request.keyword === MY_TEAM_KEYWORD)).toBe(true),
      WAIT,
    )
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    await wrapper.find('[data-testid="clear-search"]').trigger("click")
    await vi.waitFor(() => {
      const rows = rowTexts(wrapper)
      expect(rows[0] ?? "").toContain(MY_TEAM_NAME)
      expect(rows.some((text) => text.includes(FIRST_TEAM_NAME))).toBe(true)
    }, WAIT)
    expectNoApplyOrCreate(wrapper)

    wrapper.unmount()
  })

  it("申请中：待审批申请在翻页与搜索后仍可撤回，未加入时其他队仍可申请", async () => {
    installTeamsCrossPageServer({
      viewer: null,
      applications: [myTeamApplication(teamNamed(PENDING_TEAM_NAME))],
    })
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(FIRST_TEAM_NAME), WAIT)

    await wrapper.find('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(PENDING_TEAM_NAME), WAIT)
    await vi.waitFor(
      () => expect(wrapper.findAll('[data-testid="withdraw-application"]')).toHaveLength(1),
      WAIT,
    )
    const secondPageRows = wrapper.findAll('[data-testid="data-row"]')
    expect(secondPageRows.length).toBeGreaterThan(0)
    expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(secondPageRows.length - 1)
    expect(wrapper.find('[data-testid="create-team"]').exists()).toBe(true)

    await wrapper.find('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(FIRST_TEAM_NAME), WAIT)
    await vi.waitFor(() => {
      const rows = wrapper.findAll('[data-testid="data-row"]')
      expect(rows.length).toBeGreaterThan(0)
      expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(rows.length)
    }, WAIT)
    expect(wrapper.findAll('[data-testid="withdraw-application"]')).toHaveLength(0)

    await wrapper.find('[data-testid="team-keyword"]').setValue(PENDING_TEAM_NAME)
    await wrapper.find('[data-testid="search-teams"]').trigger("click")
    await vi.waitFor(() => {
      const rows = wrapper.findAll('[data-testid="data-row"]')
      expect(rows).toHaveLength(1)
      expect(rows[0]?.text()).toContain(PENDING_TEAM_NAME)
    }, WAIT)
    await vi.waitFor(
      () => expect(wrapper.findAll('[data-testid="withdraw-application"]')).toHaveLength(1),
      WAIT,
    )
    expect(wrapper.findAll('[data-testid="apply-team"]')).toHaveLength(0)

    wrapper.unmount()
  })

  it("红点：已通过的申请清除后，翻页与刷新都保持成员状态且不再提示", async () => {
    const approved = myTeamApplication(teamNamed(MY_TEAM_NAME), {
      id: "01930000-0000-7000-8000-000000000952",
      status: "APPROVED",
      reviewer_id: "01930000-0000-7000-8000-000000002025",
      reviewed_at: "2026-12-12T03:00:00Z",
    })
    let viewed = false
    const { requests } = installTeamsCrossPageServer({
      viewer: { id: MY_TEAM_ID, role: "MEMBER" },
      applications: [approved],
    })
    server.use(
      http.get("/api/team-applications", () =>
        json(applicationsPageOf([{ ...approved, viewed_by_applicant: viewed }])),
      ),
      http.post("/api/team-applications/:id/viewed", () => {
        viewed = true
        return json({ ...approved, viewed_by_applicant: true })
      }),
      http.get("/api/team-badge-counts", () =>
        json({
          pending_applications: 0,
          application_updates: viewed ? 0 : 1,
        }),
      ),
    )
    signIn("STUDENT")
    const wrapper = mountPageWithBadge()

    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    await vi.waitFor(
      () => expect(wrapper.get('[data-testid="badge-probe"]').text()).toBe("1"),
      WAIT,
    )
    await vi.waitFor(
      () => expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(true),
      WAIT,
    )

    await wrapper.find('[data-testid="ack-application-result"]').trigger("click")
    await vi.waitFor(() => expect(viewed).toBe(true), WAIT)
    await vi.waitFor(
      () => expect(wrapper.get('[data-testid="badge-probe"]').text()).toBe("0"),
      WAIT,
    )
    await vi.waitFor(
      () => expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(false),
      WAIT,
    )

    await wrapper.find('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(NEXT_PAGE_TEAM_NAME), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)
    expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(false)

    await wrapper.find('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(FIRST_TEAM_NAME), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    expectNoApplyOrCreate(wrapper)

    const beforeRefresh = requests.length
    await wrapper.find('[data-testid="refresh-teams"]').trigger("click")
    await vi.waitFor(() => expect(requests.length).toBeGreaterThan(beforeRefresh), WAIT)
    await vi.waitFor(() => expectPinnedOnce(wrapper), WAIT)
    await vi.waitFor(() => {
      expect(wrapper.get('[data-testid="badge-probe"]').text()).toBe("0")
      expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(false)
    }, WAIT)

    wrapper.unmount()
  })
})
