/**
 * 解绑确认的数量口径：数量只来自接口，取不到时退化为「全部」，不拿 0 冒充。
 * 渠道只取后端总览给的 channel，不按平台静态推断。
 */
import { describe, expect, it } from "vitest"
import { unbindConfirmMessage } from "../confirmText"

const PLUGIN_NOTICE = "该平台的插件授权也会立即失效，需要重新授权才能继续同步。"

const expectedUnbind = (
  platformLabel: string,
  submitted: string,
  username: string,
  plugin: boolean,
): string =>
  [
    `解绑会删除${platformLabel}在站内的${submitted}（以及 AC、平台统计等其它数据），删除后无法恢复。`,
    ...(plugin ? [PLUGIN_NOTICE] : []),
    `确定解绑 ${username} 吗？`,
  ].join("\n")

describe("解绑确认（数量口径）", () => {
  it("接口给了提交条数就报这个数", () => {
    const text = unbindConfirmMessage({
      platform: "LUOGU",
      channel: "PLUGIN",
      username: "s20230001",
      submits: 751,
    })
    expect(text).toBe(expectedUnbind("洛谷", " 751 条提交记录", "s20230001", true))
  })

  it("数量缺失、非有限数或为 0 时不报数字", () => {
    for (const submits of [null, undefined, 0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const text = unbindConfirmMessage({
        platform: "LUOGU",
        channel: "PLUGIN",
        username: "u",
        submits,
      })
      expect(text).toBe(expectedUnbind("洛谷", "全部提交记录", "u", true))
    }
  })

  it("插件渠道提示授权会立即失效，服务端渠道不提这条", () => {
    expect(
      unbindConfirmMessage({ platform: "LUOGU", channel: "PLUGIN", username: "u", submits: 1 }),
    ).toBe(expectedUnbind("洛谷", " 1 条提交记录", "u", true))
    expect(
      unbindConfirmMessage({ platform: "QOJ", channel: "PLUGIN", username: "u", submits: 1 }),
    ).toBe(expectedUnbind("QOJ", " 1 条提交记录", "u", true))
    expect(
      unbindConfirmMessage({
        platform: "CODEFORCES",
        channel: "SERVER",
        username: "u",
        submits: 1,
      }),
    ).toBe(expectedUnbind("CodeForces", " 1 条提交记录", "u", false))
  })

  it("渠道完全取自入参：平台名不再决定是否提示插件授权", () => {
    // 即使平台平时走服务端抓取，只要后端总览给的是 PLUGIN，就按插件渠道说清后果
    expect(
      unbindConfirmMessage({
        platform: "CODEFORCES",
        channel: "PLUGIN",
        username: "u",
        submits: 1,
      }),
    ).toBe(expectedUnbind("CodeForces", " 1 条提交记录", "u", true))
    // 反过来，插件平台只要后端总览给的是 SERVER，就不提插件授权（不再静态回退推断）
    expect(
      unbindConfirmMessage({ platform: "LUOGU", channel: "SERVER", username: "u", submits: 1 }),
    ).toBe(expectedUnbind("洛谷", " 1 条提交记录", "u", false))
    expect(
      unbindConfirmMessage({ platform: "ATCODER", channel: "SERVER", username: "u", submits: 1 }),
    ).toBe(expectedUnbind("AtCoder", " 1 条提交记录", "u", false))
  })

  it("纯插件授权没有用户名：用平台名收尾，不出现「确定解绑 吗？」", () => {
    const plugin = unbindConfirmMessage({
      platform: "ATCODER",
      channel: "PLUGIN",
      username: null,
      submits: 3,
    })
    expect(plugin).toBe(expectedUnbind("AtCoder", " 3 条提交记录", "AtCoder", true))

    const server = unbindConfirmMessage({
      platform: "CODEFORCES",
      channel: "SERVER",
      username: "tourist",
      submits: 3,
    })
    expect(server).toBe(expectedUnbind("CodeForces", " 3 条提交记录", "tourist", false))
  })
})
