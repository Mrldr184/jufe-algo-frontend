/**
 * 绑定弹窗提交前按目标平台做早校验，不合法输入不发请求。
 */
import { describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import OjBindDialog from "../OjBindDialog.vue"
import type { Platform } from "../../api"

const mountDialog = (platform: Platform, submitHandler: (username: string) => Promise<string>) =>
  mount(OjBindDialog, {
    props: { open: true, platform, account: null, submitHandler },
    global: {
      stubs: {
        AppModal: { template: '<div><slot /><slot name="footer" /></div>' },
        ConfirmDialog: true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

describe("OjBindDialog（按平台早校验）", () => {
  it("牛客拒绝昵称并提示，粘贴个人主页链接后允许提交", async () => {
    const submit = vi.fn(async (_username: string) => "")
    const wrapper = mountDialog("NOWCODER", submit)
    const input = wrapper.get('[data-testid="oj-username"]')
    await input.setValue("jufe_lx_nc")
    await wrapper.get('[data-testid="oj-submit"]').trigger("click")
    expect(wrapper.get('[data-testid="oj-field-error"]').text()).toContain("牛客需要填数字 ID")
    expect(submit).not.toHaveBeenCalled()

    const link = "https://ac.nowcoder.com/acm/contest/profile/1234567"
    await input.setValue(link)
    await wrapper.get('[data-testid="oj-submit"]').trigger("click")
    await flushPromises()
    expect(submit).toHaveBeenCalledWith(link)
    wrapper.unmount()
  })
})
