/**
 * PageHeader / Breadcrumb：面包屑承载层级，末级即页面标题。
 * - 祖先项保持 12px 灰、有 to 才可点；
 * - 末级渲染成唯一 h1，不可点、标 aria-current="page"；
 * - PageHeader 只渲染 Breadcrumb + 右侧操作插槽，标题文案在页面上只出现一次。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import PageHeader from "@/shared/ui/PageHeader.vue"
import Breadcrumb from "@/shared/ui/Breadcrumb.vue"
import type { Crumb } from "@/shared/ui/crumbs"

const buildRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/training", component: { template: "<div />" } },
    ],
  })

const mountWithRouter = (component: unknown, props: Record<string, unknown>, slots = {}) =>
  mount(component as never, {
    props,
    slots,
    global: { plugins: [buildRouter()] },
  })

const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1

const HOME = "主页"
const TRAIN = "训练"
const RANK = "排行榜"
const ACTION = "刷新"

describe("Breadcrumb（PR1）", () => {
  it("祖先项有 to 才可点；末级是 h1 当前页、不可点且 aria-current=page", () => {
    const items: Crumb[] = [{ label: HOME, to: "/" }, { label: TRAIN }]
    const wrapper = mountWithRouter(Breadcrumb, { items })
    const links = wrapper.findAll("a")
    expect(links.length).toBe(1)
    expect(links[0]!.text()).toBe(items[0]!.label)
    expect(links[0]!.attributes("href")).toBe("/")
    const current = wrapper.get('[data-testid="crumb-current"]')
    expect(current.text()).toBe(items[1]!.label)
    expect(current.element.tagName).toBe("H1")
    expect(wrapper.findAll("h1").length).toBe(1)
    wrapper.unmount()
  })

  it("末级即使带了 to 也仍是 h1，不渲染成链接", () => {
    const wrapper = mountWithRouter(Breadcrumb, { items: [{ label: TRAIN, to: "/training" }] })
    expect(wrapper.findAll("a").length).toBe(0)
    expect(wrapper.get("h1").text()).toBe(TRAIN)
    expect(countOccurrences(wrapper.text(), TRAIN)).toBe(1)
    wrapper.unmount()
  })
})

describe("PageHeader（PR1）", () => {
  it("只渲染面包屑：末级 h1 是唯一标题，标题文案在页面上只出现一次", () => {
    const wrapper = mountWithRouter(PageHeader, {
      crumbs: [{ label: HOME, to: "/" }, { label: TRAIN }],
    })
    const current = wrapper.get('[data-testid="crumb-current"]')
    expect(current.exists()).toBe(true)
    expect(current.text()).toBe(TRAIN)
    expect(wrapper.findAll("h1").length).toBe(1)
    expect(countOccurrences(wrapper.text(), TRAIN)).toBe(1)
    wrapper.unmount()
  })

  it("crumbs 只有一项时就是一行标题，没有多余层级", () => {
    const wrapper = mountWithRouter(PageHeader, { crumbs: [{ label: RANK }] })
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toBe(RANK)
    expect(wrapper.findAll("h1").length).toBe(1)
    wrapper.unmount()
  })

  it("默认插槽放右侧操作按钮", () => {
    const wrapper = mountWithRouter(
      PageHeader,
      { crumbs: [{ label: RANK }] },
      { default: `<button data-testid="action">${ACTION}</button>` },
    )
    expect(wrapper.get('[data-testid="action"]').text()).toBe(ACTION)
    expect(countOccurrences(wrapper.text(), RANK)).toBe(1)
    wrapper.unmount()
  })
})
