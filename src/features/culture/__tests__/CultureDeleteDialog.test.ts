/**
 * 删除确认弹窗（详情页与后台审核台共用）：confirm_title 交互。
 *
 * 期望来源：DELETE /api/culture/articles/{id} 的 confirm_title 必须与标题（去首尾空白）
 * 完全一致；不一致不发请求。这里只驱动公开 props/emits 与用户动作，不锁布局与样式。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import CultureDeleteDialog from "../components/CultureDeleteDialog.vue"

const ARTICLE = {
  title: "图论建模心得",
  status: "PUBLISHED" as const,
  author_name: "作者甲",
  view_count: 58,
  like_count: 2,
  favorite_count: 1,
}

const mountDialog = (submitHandler: ReturnType<typeof vi.fn>) =>
  mount(CultureDeleteDialog, {
    props: { open: true, article: ARTICLE, submitHandler },
    global: {
      stubs: {
        "font-awesome-icon": true,
        teleport: true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })

const confirmButton = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.get("[data-testid='culture-delete-confirm']")
const titleInput = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.get("[data-testid='culture-delete-confirm-title']")

describe("删除确认：必须输入完全一致的标题", () => {
  it("未输入/不一致时确认按钮禁用，点击也不发请求", async () => {
    const submit = vi.fn(async () => ({ removed: true, alreadyDeleted: false, message: "" }))
    const wrapper = mountDialog(submit)

    expect(confirmButton(wrapper).attributes("disabled")).toBeDefined()
    await confirmButton(wrapper).trigger("click")
    expect(submit).not.toHaveBeenCalled()

    await titleInput(wrapper).setValue("图论建模")
    expect(confirmButton(wrapper).attributes("disabled")).toBeDefined()
    await confirmButton(wrapper).trigger("click")
    expect(submit).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("输入一致后确认：提交去首尾空白的标题，成功派发 deleted", async () => {
    const submit = vi.fn(async () => ({ removed: true, alreadyDeleted: false, message: "" }))
    const wrapper = mountDialog(submit)

    await titleInput(wrapper).setValue("  图论建模心得  ")
    expect(confirmButton(wrapper).attributes("disabled")).toBeUndefined()
    await confirmButton(wrapper).trigger("click")

    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(submit).toHaveBeenCalledWith("图论建模心得")
    await vi.waitFor(() => expect(wrapper.emitted("deleted")).toEqual([[false]]))
    wrapper.unmount()
  })

  it("后端 422（标题不符兜底）：弹窗不关闭、展示错误、不派发 deleted", async () => {
    const failureMessage = "确认标题与文章标题不一致"
    const submit = vi.fn(async () => ({
      removed: false,
      alreadyDeleted: false,
      message: failureMessage,
    }))
    const wrapper = mountDialog(submit)

    await titleInput(wrapper).setValue(ARTICLE.title)
    await confirmButton(wrapper).trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='culture-delete-confirm-title']").exists()).toBe(true),
    )
    expect(wrapper.text()).toContain(failureMessage)
    expect(wrapper.emitted("deleted")).toBeUndefined()
    wrapper.unmount()
  })

  it("重复删（alreadyDeleted）：仍视为成功，deleted 带上 alreadyDeleted", async () => {
    const submit = vi.fn(async () => ({ removed: true, alreadyDeleted: true, message: "" }))
    const wrapper = mountDialog(submit)

    await titleInput(wrapper).setValue("图论建模心得")
    await confirmButton(wrapper).trigger("click")

    await vi.waitFor(() => expect(wrapper.emitted("deleted")).toEqual([[true]]))
    wrapper.unmount()
  })
})
