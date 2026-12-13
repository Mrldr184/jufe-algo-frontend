/**
 * 内容域单测 fixtures（公告）。
 *
 * 只放本域数据；problem+json 构造器复用 @/test/msw/handlers 的 problemResponse
 * （不往 src/test 里加东西：那里放跨域共享的测试资产）。
 */

export const SELF_USER_ID = "01930000-0000-7000-8000-000000000001"

/* ---------------- 公告 ---------------- */

export const BULLETIN_ROW = {
  id: "01930000-0000-7000-8000-000000010001",
  title: "期末考试安排",
  is_pinned: true,
  author_id: SELF_USER_ID,
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
}

export const BULLETIN_ROW_OLD = {
  ...BULLETIN_ROW,
  id: "01930000-0000-7000-8000-000000010002",
  title: "上周训练总结",
  is_pinned: false,
  author_name: "王助教",
  created_at: "2026-12-01T02:30:00Z",
  updated_at: "2026-12-01T02:30:00Z",
}

/** 含 XSS 载荷的公告正文（marked + DOMPurify 必须清洗掉脚本/事件/伪协议） */
export const BULLETIN_DETAIL_XSS = {
  ...BULLETIN_ROW,
  content_md: [
    "# 安全公告",
    "",
    "正文里有 <script>alert('xss')</script> 和 <img src=x onerror=alert(1)>。",
    "",
    "[点我](javascript:alert(1))",
    "",
    "**加粗** 正常内容",
  ].join("\n"),
}

export const bulletinsPage = (
  items: Record<string, unknown>[] = [BULLETIN_ROW],
  next: string | null = null,
) => ({
  items,
  self: "/api/bulletins?limit=20",
  first: "/api/bulletins?limit=20",
  prev: null,
  next,
  last: next ?? "/api/bulletins?limit=20",
})
