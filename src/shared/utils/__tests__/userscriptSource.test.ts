/**
 * 手动装脚本时复制的是油猴源码，不是静态文件缺失后兜底出来的页面。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchUserscriptSource, USERSCRIPT_DOWNLOAD_PATH } from "../userscript"

afterEach(() => {
  vi.unstubAllGlobals()
})

const scriptFile = { ok: true, text: async () => "// ==UserScript==\n// source" }

describe("读安装产物原文", () => {
  it("返回源码，并强制不吃缓存", async () => {
    const fetchMock = vi.fn().mockResolvedValue(scriptFile)
    vi.stubGlobal("fetch", fetchMock)

    await expect(fetchUserscriptSource()).resolves.toContain("==UserScript==")
    expect(fetchMock).toHaveBeenCalledWith(USERSCRIPT_DOWNLOAD_PATH, { cache: "no-store" })
  })

  it("静态文件缺失、响应被兜成页面时拒绝", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => "<!doctype html>" }),
    )
    await expect(fetchUserscriptSource()).rejects.toThrow()
  })

  it("非 2xx 也算失败", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404, text: async () => "" }),
    )
    await expect(fetchUserscriptSource()).rejects.toThrow()
  })
})
