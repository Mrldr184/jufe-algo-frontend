/**
 * 解散二次确认（《团队》）：队名必须完全一致才可提交。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import TeamDisbandDialog from "../TeamDisbandDialog.vue"
import { TEAM_A } from "@/test/msw/teamHandlers"

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
}

const mountDialog = (submitHandler: (name: string) => Promise<string>) =>
  mount(TeamDisbandDialog, {
    props: { open: true, team: TEAM_A, submitHandler },
    attachTo: document.body,
    global: { stubs },
  })

const input = () => document.querySelector('[data-testid="disband-name"]') as HTMLInputElement
const confirmButton = () =>
  document.querySelector('[data-testid="disband-confirm"]') as HTMLButtonElement

const typeName = async (value: string) => {
  const node = input()
  node.value = value
  node.dispatchEvent(new Event("input"))
  await nextTick()
}

describe("解散团队二次确认（W4-11）", () => {
  it("队名不一致时按钮禁用；完全一致才提交并 emit disbanded", async () => {
    const submitHandler = vi.fn().mockResolvedValue("")
    const wrapper = mountDialog(submitHandler)
    await nextTick()

    expect(confirmButton().disabled).toBe(true)

    await typeName("算法")
    expect(confirmButton().disabled).toBe(true)
    expect(submitHandler).not.toHaveBeenCalled()

    await typeName(TEAM_A.name)
    expect(confirmButton().disabled).toBe(false)
    confirmButton().click()

    await vi.waitFor(() => expect(submitHandler).toHaveBeenCalledWith(TEAM_A.name))
    await vi.waitFor(() => expect(wrapper.emitted("disbanded")).toBeTruthy())
    wrapper.unmount()
  })

  it("后端返回错误时展示错误、不 emit disbanded", async () => {
    const errorText = "队名不一致，请重新输入"
    const submitHandler = vi.fn().mockResolvedValue(errorText)
    const wrapper = mountDialog(submitHandler)
    await nextTick()
    await typeName(TEAM_A.name)
    confirmButton().click()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain(errorText))
    expect(wrapper.emitted("disbanded")).toBeFalsy()
    wrapper.unmount()
  })
})
