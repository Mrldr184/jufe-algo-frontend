// 任务、统计、进度与题目解析 fixture。

export const TASK_SESSION_USER_ID = "01930000-0000-7000-8000-000000000001"
export const TASK_CREATOR_ID = "01930000-0000-7000-8000-000000000009"
export const TASK_OTHER_MEMBER_ID = "01930000-0000-7000-8000-000000000202"
export const TASK_ITEM_PROBLEM_ID = "01930000-0000-7000-8000-000000001301"
export const TASK_ITEM_COUNT_ID = "01930000-0000-7000-8000-000000001302"
export const TASK_ITEM_MANUAL_ID = "01930000-0000-7000-8000-000000001303"

/** 进行中任务：混合 PROBLEM/COUNT/MANUAL；别人布置给当前用户 */
export const TASK_ACTIVE = {
  id: "01930000-0000-7000-8000-000000001201",
  title: "第 12 周训练任务",
  description: "完成指定题与 10 题计题数；人工题由助教确认。",
  creator_id: TASK_CREATOR_ID,
  creator_role: "ASSISTANT",
  creator_name: "王助教",
  start_at: "2026-12-01T00:00:00Z",
  due_at: "2026-12-15T15:59:59Z",
  status: "ACTIVE",
  created_at: "2026-11-30T02:00:00Z",
  updated_at: "2026-11-30T02:00:00Z",
  archived_at: null,
  targets: [{ type: "USER", target_id: TASK_SESSION_USER_ID, name: "开发用户" }],
  items: [
    {
      id: TASK_ITEM_PROBLEM_ID,
      type: "PROBLEM",
      sort: 0,
      platform: "CODEFORCES",
      problem_key: "1900A",
      problem_name: "测试题 A",
      problem_url: "https://codeforces.com/problemset/problem/1900/A",
      target_count: null,
      manual_title: null,
      manual_desc: null,
    },
    {
      id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: 10,
      manual_title: null,
      manual_desc: null,
    },
    {
      id: TASK_ITEM_MANUAL_ID,
      type: "MANUAL",
      sort: 2,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: null,
      manual_title: "课堂签到",
      manual_desc: "线下课堂签到，由助教确认。",
    },
  ],
  item_count: 3,
  my_completed: false,
}

/** 已归档任务：统计/进度只读归档快照 */
export const TASK_ARCHIVED = {
  ...TASK_ACTIVE,
  id: "01930000-0000-7000-8000-000000001202",
  title: "已归档的周赛任务",
  status: "ARCHIVED",
  due_at: "2026-12-05T15:59:59Z",
  archived_at: "2026-12-06T02:00:00Z",
  items: [TASK_ACTIVE.items[1]!],
  item_count: 1,
  my_completed: true,
}

/** 任务页 fixture（data_synced_at 是「数据同步至」唯一来源，可 null） */
export const tasksPage = (
  items: Array<Record<string, unknown>> = [TASK_ACTIVE],
  dataSyncedAt: string | null = "2026-12-08T02:00:00Z",
) => ({
  items,
  self: "/api/tasks?limit=20",
  first: "/api/tasks?limit=20",
  prev: null,
  next: null,
  last: "/api/tasks?limit=20",
  data_synced_at: dataSyncedAt,
})

export const TASK_STATISTICS_ACTIVE = {
  task_id: TASK_ACTIVE.id,
  title: TASK_ACTIVE.title,
  status: "ACTIVE",
  start_at: TASK_ACTIVE.start_at,
  due_at: TASK_ACTIVE.due_at,
  total_members: 2,
  done_members: 1,
  completion_rate: 50,
  items: [
    {
      item_id: TASK_ITEM_PROBLEM_ID,
      type: "PROBLEM",
      sort: 0,
      label: "CodeForces 1900A",
      done_count: 2,
    },
    {
      item_id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      label: "窗口内 AC ≥ 10 题",
      done_count: 1,
    },
    { item_id: TASK_ITEM_MANUAL_ID, type: "MANUAL", sort: 2, label: "课堂签到", done_count: 0 },
  ],
  from_snapshot: false,
  generated_at: "2026-12-08T03:00:00Z",
}

export const TASK_STATISTICS_ARCHIVED = {
  ...TASK_STATISTICS_ACTIVE,
  task_id: TASK_ARCHIVED.id,
  title: TASK_ARCHIVED.title,
  status: "ARCHIVED",
  total_members: 1,
  done_members: 1,
  completion_rate: 100,
  items: [
    {
      item_id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      label: "窗口内 AC ≥ 10 题",
      done_count: 1,
    },
  ],
  from_snapshot: true,
  generated_at: TASK_ARCHIVED.archived_at,
}

const progressMember = (
  userId: string,
  username: string,
  name: string,
  done: number,
  total: number,
  percent: number,
  items: Array<{ item_id: string; done: boolean; checked: boolean | null }>,
) => ({
  user_id: userId,
  username,
  name,
  class_name: "2202 班",
  team_name: null,
  done,
  total,
  percent,
  completed: done === total,
  items,
})

export const TASK_PROGRESS_ACTIVE = {
  task_id: TASK_ACTIVE.id,
  status: "ACTIVE",
  totals: { done: 1, total: 2, percent: 50 },
  members: [
    progressMember(TASK_SESSION_USER_ID, "dev_user", "开发用户", 2, 3, 66.7, [
      { item_id: TASK_ITEM_PROBLEM_ID, done: true, checked: null },
      { item_id: TASK_ITEM_COUNT_ID, done: true, checked: null },
      { item_id: TASK_ITEM_MANUAL_ID, done: false, checked: false },
    ]),
    progressMember(TASK_OTHER_MEMBER_ID, "s20230002", "李四", 1, 3, 33.3, [
      { item_id: TASK_ITEM_PROBLEM_ID, done: true, checked: null },
      { item_id: TASK_ITEM_COUNT_ID, done: false, checked: null },
      { item_id: TASK_ITEM_MANUAL_ID, done: false, checked: false },
    ]),
  ],
  from_snapshot: false,
  generated_at: "2026-12-08T03:00:00Z",
}

export const TASK_PROGRESS_ARCHIVED = {
  task_id: TASK_ARCHIVED.id,
  status: "ARCHIVED",
  totals: { done: 1, total: 1, percent: 100 },
  members: [
    progressMember(TASK_SESSION_USER_ID, "dev_user", "开发用户", 1, 1, 100, [
      { item_id: TASK_ITEM_COUNT_ID, done: true, checked: null },
    ]),
  ],
  from_snapshot: true,
  generated_at: TASK_ARCHIVED.archived_at,
}

/** 题目解析 fixture：CF/洛谷识别成功；力扣识别成功但不可指定题；其它 recognized=false */
export const resolveProblemsFixture = (urls: string[]) => ({
  items: urls.map((input) => {
    const lower = input.toLowerCase()
    if (lower.includes("leetcode.cn/problems/")) {
      return {
        input,
        recognized: true,
        platform: "LEETCODE",
        problem_key: "two-sum",
        problem_name: "两数之和",
        url: "https://leetcode.cn/problems/two-sum/",
      }
    }
    if (lower.includes("luogu.com.cn/problem/p1001")) {
      return {
        input,
        recognized: true,
        platform: "LUOGU",
        problem_key: "P1001",
        problem_name: "A+B Problem",
        url: "https://www.luogu.com.cn/problem/P1001",
      }
    }
    if (lower.includes("codeforces.com/problemset/problem/1900/a")) {
      return {
        input,
        recognized: true,
        platform: "CODEFORCES",
        problem_key: "1900A",
        problem_name: "测试题 A",
        url: "https://codeforces.com/problemset/problem/1900/A",
      }
    }
    return {
      input,
      recognized: false,
      platform: null,
      problem_key: null,
      problem_name: null,
      url: null,
    }
  }),
})
