/**
 * 文化展示组件：文章卡片（置顶/摘要/点赞/标签）与荣誉卡片（删号成员姓名兜底）。
 *
 * 纯展示组件不走网络；页面级测试（MSW）覆盖数据来源与交互。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import CultureArticleCard from "../components/CultureArticleCard.vue"
import HonorCard from "../components/HonorCard.vue"
import { cultureArticle, cultureHonor } from "@/test/msw/handlers"

const ARTICLE = cultureArticle({
  title: "线段树入门",
  summary: "把区间操作拆成可合并的标记。",
  cover_asset_id: "01930000-0000-7000-8000-000000000931",
  pinned: true,
})

const HONOR = cultureHonor()

const stubs = { RouterLink: { template: "<a><slot /></a>" } }

describe("文化文章卡片", () => {
  it("渲染置顶、摘要、作者/时间、点赞数与标签、封面", () => {
    const wrapper = mount(CultureArticleCard, {
      props: { article: ARTICLE },
      global: { stubs },
    })
    expect(wrapper.find('[data-testid="card-pinned"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(ARTICLE.title)
    expect(wrapper.text()).toContain(ARTICLE.summary)
    expect(wrapper.text()).toContain(ARTICLE.author_name)
    // 2026-12-08T10:00:00Z → 北京时间 18:00
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    expect(wrapper.get('[data-testid="card-likes"]').text()).toContain("42")
    expect(wrapper.text()).toContain(ARTICLE.tags[0])
    expect(wrapper.find("img").attributes("src")).toBe(
      "/api/culture/assets/" + ARTICLE.cover_asset_id,
    )
    wrapper.unmount()
  })

  it("无封面/无摘要时给出占位，不渲染空 img", () => {
    const wrapper = mount(CultureArticleCard, {
      props: { article: { ...ARTICLE, cover_asset_id: null, summary: null, tags: [] } },
      global: { stubs },
    })
    expect(wrapper.find("img").exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("荣誉卡片", () => {
  it("成员 name=null → 未知用户；证书图与相关长文链接可读", () => {
    const wrapper = mount(HonorCard, {
      props: { honor: HONOR },
      global: { stubs },
    })
    expect(wrapper.text()).toContain(HONOR.contest_name)
    expect(wrapper.get('[data-testid="honor-award"]').text()).toContain(HONOR.award_level)
    expect(wrapper.text()).toContain("2026-11-20")
    const members = wrapper.findAll('[data-testid="honor-member"]')
    expect(members).toHaveLength(2)
    expect(members[0]!.text()).toBe(HONOR.members[0]!.name)
    expect(members[1]!.classes()).toContain("unknown")
    expect(members[1]!.text().trim().length).toBeGreaterThan(0)
    expect(members[1]!.text()).not.toBe(members[0]!.text())
    expect(wrapper.find('[data-testid="honor-certificate"]').attributes("src")).toBe(
      "/api/culture/assets/" + HONOR.certificate_asset_id,
    )
    expect(wrapper.find('[data-testid="honor-article-link"]').exists()).toBe(true)
    // 只读用户没有维护入口
    expect(wrapper.find('[data-testid="honor-edit"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("文章卡片不渲染阅读数：字段恒 0 时给「阅读 0」等于编数字", () => {
    const wrapper = mount(CultureArticleCard, {
      props: { article: ARTICLE as never },
      global: { stubs },
    })
    expect(wrapper.text()).not.toContain(String(ARTICLE.view_count))
    // 点赞数照旧（真实计数）
    expect(wrapper.find('[data-testid="card-likes"]').text()).toContain("42")
    wrapper.unmount()
  })

  it("staff 可编辑/删除（事件上抛由页面处理）", async () => {
    const wrapper = mount(HonorCard, {
      props: { honor: HONOR, canManage: true },
      global: { stubs },
    })
    await wrapper.find('[data-testid="honor-edit"]').trigger("click")
    await wrapper.find('[data-testid="honor-delete"]').trigger("click")
    expect(wrapper.emitted("edit")).toHaveLength(1)
    expect(wrapper.emitted("remove")).toHaveLength(1)
    wrapper.unmount()
  })
})
