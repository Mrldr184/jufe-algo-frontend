/**
 * 清空 / 删除名单对话框：只锁「危险确认」这一层的关键行为。
 *
 * - 打开即 dry_run 预演（不写库），预演计数可见；
 * - 确认词按风险分档：整档=固定短语（清空/删除 + 班型 + 名单），限定班级=班级名；
 * - 确认词不一致时按钮禁用、点也不发执行请求；一致后执行请求 dry_run=false。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import RosterClearDialog from "../RosterClearDialog.vue"
import type { ApiResult, RosterClassOption, RosterClearRequest, RosterClearResult } from "../../api"

const CLASSES = [
  { id: "c-admin", type: "ADMIN", name: "2202 班", status: "ACTIVE" },
  { id: "c-elective", type: "ELECTIVE", name: "数据结构选课班", status: "ACTIVE" },
] as unknown as RosterClassOption[]

const previewOf = (request: RosterClearRequest): RosterClearResult => ({
  scope: {
    kind: request.kind,
    class_id: request.class_id ?? null,
    keyword: request.keyword ?? null,
  },
  dry_run: request.dry_run,
  matched_rows: 3,
  claimed_rows: 1,
  detached_rows: 3,
  deleted_rows: 0,
  memberships_cleared: 1,
})

const okHandler = (calls: RosterClearRequest[] = []) =>
  vi.fn(async (request: RosterClearRequest): Promise<ApiResult<RosterClearResult>> => {
    calls.push(request)
    return { data: previewOf(request), problem: null }
  })

const mountDialog = (overrides: Record<string, unknown> = {}, handler = okHandler()) =>
  mount(RosterClearDialog, {
    attachTo: document.body,
    props: {
      open: true,
      classes: CLASSES,
      scope: { kind: "ADMIN" as const },
      clearHandler: handler,
      ...overrides,
    },
    global: {
      stubs: {
        // AppModal 用 Teleport 到 body：测试里就地渲染，才好在 wrapper 上查元素
        teleport: true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const confirmButton = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.find('[data-testid="roster-clear-confirm"]')

const phraseOf = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.find('[data-testid="roster-clear-phrase"]').text()

describe("清空名单对话框", () => {
  it("打开即 dry_run 预演：显示命中的行数，确认按钮先禁用", async () => {
    const calls: RosterClearRequest[] = []
    const wrapper = mountDialog({}, okHandler(calls))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-clear-preview"]').exists()).toBe(true),
    )

    expect(calls[0]?.dry_run).toBe(true)
    const preview = wrapper.get('[data-testid="roster-clear-preview"]')
    expect(preview.text()).toContain(String(previewOf(calls[0]!).matched_rows))
    expect(confirmButton(wrapper).attributes("disabled")).toBeDefined()
    wrapper.unmount()
  })

  it("整档清空：必须输入固定短语「清空行政班名单」，一致后才执行 dry_run=false", async () => {
    const calls: RosterClearRequest[] = []
    const wrapper = mountDialog({}, okHandler(calls))
    await vi.waitFor(() => expect(phraseOf(wrapper)).toBe("清空行政班名单"))

    await wrapper.find('[data-testid="roster-clear-confirm-text"]').setValue("清空名单")
    await wrapper.find('[data-testid="roster-clear-confirm"]').trigger("click")
    expect(calls.some((item) => item.dry_run === false)).toBe(false)
    expect(confirmButton(wrapper).attributes("disabled")).toBeDefined()

    await wrapper.find('[data-testid="roster-clear-confirm-text"]').setValue("清空行政班名单")
    expect(confirmButton(wrapper).attributes("disabled")).toBeUndefined()
    await wrapper.find('[data-testid="roster-clear-confirm"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("cleared")).toBeTruthy())
    expect(calls.find((item) => item.dry_run === false)).toMatchObject({
      kind: "ADMIN",
      mode: "DETACH",
      dry_run: false,
    })
    wrapper.unmount()
  })

  it("限定班级时确认词是班级名；执行请求带上 class_id", async () => {
    const calls: RosterClearRequest[] = []
    const wrapper = mountDialog({ scope: { kind: "ADMIN", classId: "c-admin" } }, okHandler(calls))
    await vi.waitFor(() => expect(phraseOf(wrapper)).toBe("2202 班"))

    await wrapper.find('[data-testid="roster-clear-confirm-text"]').setValue("2202 班")
    await wrapper.find('[data-testid="roster-clear-confirm"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("cleared")).toBeTruthy())
    expect(calls.find((item) => item.dry_run === false)?.class_id).toBe("c-admin")
    wrapper.unmount()
  })

  it("整行删除模式的确认词换成「删除…名单」，与清空区分开", async () => {
    const calls: RosterClearRequest[] = []
    const wrapper = mountDialog({}, okHandler(calls))
    await vi.waitFor(() => expect(phraseOf(wrapper)).toBe("清空行政班名单"))

    await wrapper.find('[data-testid="roster-clear-mode-delete"]').trigger("click")
    await vi.waitFor(() => expect(phraseOf(wrapper)).toBe("删除行政班名单"))

    await wrapper.find('[data-testid="roster-clear-confirm-text"]').setValue("删除行政班名单")
    await wrapper.find('[data-testid="roster-clear-confirm"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("cleared")).toBeTruthy())
    expect(calls.find((item) => item.dry_run === false)?.mode).toBe("DELETE_ROWS")
    wrapper.unmount()
  })
})
