/**
 * 文化展示组件：文章卡片（置顶/摘要/点赞/标签）与荣誉卡片（删号成员姓名兜底）。
 *
 * 纯展示组件不走网络；页面级测试（MSW）覆盖数据来源与交互。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import CultureArticleCard from "../components/CultureArticleCard.vue"
import HonorCard from "../components/HonorCard.vue"

const ARTICLE = {
  id: "01930000-0000-7000-8000-000000000911",
  category: "NOTE",
  status: "PUBLISHED",
  title: "线段树入门",
  summary: "把区间操作拆成可合并的标记。",
  cover_asset_id: "01930000-0000-7000-8000-000000000931",
  author_id: "01930000-0000-7000-8000-000000000001",
  author_name: "张三",
  pinned: true,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 128,
  like_count: 42,
  favorite_count: 3,
  tags: ["线段树", "题解"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
}

const HONOR = {
  id: "01930000-0000-7000-8000-000000000961",
  contest_name: "2026 年 ICPC 江西省赛",
  award_level: "国家级一等奖",
  member_user_ids: ["01930000-0000-7000-8000-000000000971", "01930000-0000-7000-8000-000000000972"],
  members: [
    { user_id: "01930000-0000-7000-8000-000000000971", name: "张三" },
    { user_id: "01930000-0000-7000-8000-000000000972", name: null },
  ],
  awarded_on: "2026-11-20",
  certificate_asset_id: "01930000-0000-7000-8000-000000000981",
  article_id: "01930000-0000-7000-8000-000000000991",
  link: null,
  created_by: "01930000-0000-7000-8000-000000000002",
  created_at: "2026-11-21T10:00:00Z",
  updated_at: "2026-11-21T10:00:00Z",
}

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
    expect(wrapper.text()).toContain("张三")
    // 2026-12-08T10:00:00Z → 北京时间 18:00
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    expect(wrapper.get('[data-testid="card-likes"]').text()).toContain("42")
    expect(wrapper.text()).toContain("线段树")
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
    expect(wrapper.text()).toContain("国家级一等奖")
    expect(wrapper.text()).toContain("2026-11-20")
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("未知用户")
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
    expect(wrapper.text()).not.toContain("阅读")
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
