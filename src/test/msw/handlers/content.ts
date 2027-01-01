// 公告响应 fixture 与 builder。

/** 公告列表项基准 fixture：置顶公告，作者李老师 */
export const BULLETIN_ROW = {
  id: "01930000-0000-7000-8000-000000000901",
  title: "置顶公告",
  is_pinned: true,
  author_id: "01930000-0000-7000-8000-000000000102",
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
}

export const bulletinRow = <T extends Record<string, unknown>>(
  overrides: Partial<typeof BULLETIN_ROW> & T = {} as Partial<typeof BULLETIN_ROW> & T,
): typeof BULLETIN_ROW & T => ({
  ...BULLETIN_ROW,
  ...overrides,
})
