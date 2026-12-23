/**
 * 解绑确认的数量口径：数量只来自接口，取不到时退化为「全部」，不拿 0 冒充。
 * 渠道只取后端总览给的 channel，不按平台静态推断。
 */
import { describe, expect, it } from "vitest"
import { unbindConfirmMessage } from "../confirmText"

describe("解绑确认（数量口径）", () => {
  it("接口给了提交条数就报这个数", () => {
    const text = unbindConfirmMessage({
      platform: "LUOGU",
      channel: "PLUGIN",
      username: "s20230001",
      submits: 751,
    })
    expect(text).toContain("751")
    expect(text).not.toContain("全部提交记录")
  })

  it("数量缺失、非有限数或为 0 时不报数字", () => {
    for (const submits of [null, undefined, 0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const text = unbindConfirmMessage({
        platform: "LUOGU",
        channel: "PLUGIN",
        username: "u",
        submits,
      })
      expect(text).not.toMatch(/\d+ 条提交记录/)
      expect(text).toContain("全部提交记录")
    }
  })

  it("插件渠道提示授权会立即失效，服务端渠道不提这条", () => {
    expect(
      unbindConfirmMessage({ platform: "LUOGU", channel: "PLUGIN", username: "u", submits: 1 }),
    ).toContain("插件授权")
    expect(
      unbindConfirmMessage({ platform: "QOJ", channel: "PLUGIN", username: "u", submits: 1 }),
    ).toContain("插件授权")
    expect(
      unbindConfirmMessage({
        platform: "CODEFORCES",
        channel: "SERVER",
        username: "u",
        submits: 1,
      }),
    ).not.toContain("插件授权")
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
    ).toContain("插件授权")
    // 反过来，插件平台只要后端总览给的是 SERVER，就不提插件授权（不再静态回退推断）
    expect(
      unbindConfirmMessage({ platform: "LUOGU", channel: "SERVER", username: "u", submits: 1 }),
    ).not.toContain("插件授权")
    expect(
      unbindConfirmMessage({ platform: "ATCODER", channel: "SERVER", username: "u", submits: 1 }),
    ).not.toContain("插件授权")
  })

  it("纯插件授权没有用户名：用平台名收尾，不出现「确定解绑 吗？」", () => {
    const plugin = unbindConfirmMessage({
      platform: "ATCODER",
      channel: "PLUGIN",
      username: null,
      submits: 3,
    })
    expect(plugin).toContain("插件授权")
    expect(plugin).toContain("3")
    expect(plugin).toContain("确定解绑 AtCoder 吗？")
    expect(plugin).not.toContain("确定解绑 吗")

    const server = unbindConfirmMessage({
      platform: "CODEFORCES",
      channel: "SERVER",
      username: "tourist",
      submits: 3,
    })
    expect(server).not.toContain("插件授权")
    expect(server).toContain("确定解绑 tourist 吗？")
  })
})
