/**
 * 称号展示偏好单测：默认值、读写、非法值回落。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { readTitleDisplay, writeTitleDisplay } from "../titleDisplay"

describe("称号展示偏好", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("默认佩戴称号", () => {
    expect(readTitleDisplay()).toBe("title")
  })

  it("写入称号后可读回", () => {
    writeTitleDisplay("title")
    expect(readTitleDisplay()).toBe("title")
  })

  it("非法值回落为称号", () => {
    window.localStorage.setItem("jufe:title-display", "weird")
    expect(readTitleDisplay()).toBe("title")
  })
})
