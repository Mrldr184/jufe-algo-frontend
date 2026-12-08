import { describe, expect, it } from "vitest"

import {
  CULTURE_IMAGE_MAX_DIMENSION,
  CULTURE_IMAGE_TARGET_BYTES,
  fitCultureImageDimension,
  formatCultureFileSize,
  isAllowedCultureImage,
} from "../imageCompress"

describe("文化图片压缩纯函数（spec §9.3）", () => {
  it("只允许 jpg / png / webp", () => {
    expect(isAllowedCultureImage("image/jpeg")).toBe(true)
    expect(isAllowedCultureImage("image/png")).toBe(true)
    expect(isAllowedCultureImage("image/webp")).toBe(true)
    expect(isAllowedCultureImage("image/gif")).toBe(false)
    expect(isAllowedCultureImage("")).toBe(false)
  })

  it("等比缩放：最长边不超过上限，小图不放大", () => {
    expect(fitCultureImageDimension(3200, 1600)).toEqual({ width: 1600, height: 800 })
    expect(fitCultureImageDimension(1000, 2000)).toEqual({ width: 800, height: 1600 })
    expect(fitCultureImageDimension(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitCultureImageDimension(0, 600)).toEqual({ width: 0, height: 0 })
    expect(CULTURE_IMAGE_MAX_DIMENSION).toBe(1600)
  })

  it("体积展示 KB / MB", () => {
    expect(formatCultureFileSize(0)).toBe("0 KB")
    expect(formatCultureFileSize(500 * 1024)).toBe("500 KB")
    expect(formatCultureFileSize(2 * 1024 * 1024)).toBe("2.0 MB")
    expect(CULTURE_IMAGE_TARGET_BYTES).toBe(500 * 1024)
  })
})
