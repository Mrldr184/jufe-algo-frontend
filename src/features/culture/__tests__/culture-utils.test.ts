/**
 * 文化域展示/校验纯函数：三主题无关、日期按 Asia/Shanghai、上传错误映射、字段级权限。
 */
import { describe, expect, it } from "vitest"
import {
  CULTURE_REJECT_REASON_MAX,
  cultureCategoryLabel,
  cultureStatusLabel,
  cultureStatusTone,
} from "../constants"
import {
  cultureArticlePath,
  cultureAssetUrl,
  formatCultureDate,
  formatCultureDateTime,
  isCultureUuid,
} from "../format"
import {
  canEditCultureContent,
  canPinCulture,
  canReviewCulture,
  canWriteCultureHonor,
} from "../permissions"
import {
  cultureHonorErrorText,
  cultureUploadErrorText,
  emptyCultureHonorForm,
  normalizeCultureTags,
  validateCultureArticleForm,
  validateCultureHonorForm,
} from "../validation"
import type { Problem } from "@/shared/api/problem"

const problem = (status: number, code: string, detail?: string): Problem => ({
  type: "about:blank",
  title: code,
  status,
  code,
  trace_id: "t",
  detail,
})

describe("文化域展示口径", () => {
  it("日期按 Asia/Shanghai 展示，不依赖浏览器时区", () => {
    expect(formatCultureDateTime("2026-05-01T16:30:00Z")).toBe("2026-05-02 00:30")
    expect(formatCultureDateTime(null)).toBe("—")
    expect(formatCultureDateTime("not-a-date")).toBe("—")
    expect(formatCultureDate("2026-05-01")).toBe("2026-05-01")
    expect(formatCultureDate("2026-05-01T16:30:00Z")).toBe("2026-05-02")
  })

  it("栏目/状态中文名与状态色", () => {
    expect(cultureCategoryLabel("NEWS")).toBe("新闻活动")
    expect(cultureCategoryLabel("NOTE")).toBe("题解心得")
    expect(cultureCategoryLabel("GALLERY")).toBe("图集照片")
    expect(cultureCategoryLabel("CLUB")).toBe("社团介绍")
    expect(cultureCategoryLabel("HONOR")).toBe("荣誉长文")
    expect(cultureCategoryLabel("UNKNOWN")).toBe("UNKNOWN")
    expect(cultureStatusLabel("PENDING")).toBe("待审核")
    expect(cultureStatusTone("PUBLISHED")).toBe("ok")
    expect(cultureStatusTone("REJECTED")).toBe("bad")
    expect(cultureStatusTone("DRAFT")).toBe("none")
  })

  it("图片地址与文章路径只拼 UUID，不做二次编码", () => {
    const id = "01930000-0000-7000-8000-000000000901"
    expect(cultureAssetUrl(id)).toBe("/api/culture/assets/" + id)
    expect(cultureAssetUrl(null)).toBe("")
    expect(cultureArticlePath(id)).toBe("/culture/" + id)
  })
})

describe("文化表单校验", () => {
  it("标题/正文必填；摘要与标签有上限", () => {
    const errors = validateCultureArticleForm({
      title: "  ",
      summary: "x".repeat(501),
      content: "",
      tags: Array.from({ length: 11 }, (_, i) => "tag" + i),
    })
    expect(errors).toEqual({
      title: "请输入标题",
      summary: "摘要不能超过 500 字",
      content: "正文不能为空",
      tags: "标签最多 10 个",
    })
  })

  it("标签归一：去空白/去重/保序", () => {
    expect(normalizeCultureTags([" 图论 ", "图论", "", "DP"])).toEqual(["图论", "DP"])
  })

  it("荣誉表单：比赛名必填、article_id 需 UUID、外链需 http(s)", () => {
    const form = emptyCultureHonorForm()
    form.contestName = ""
    form.articleId = "not-a-uuid"
    form.link = "ftp://example.com"
    const errors = validateCultureHonorForm(form)
    expect(errors.contestName).toBeTruthy()
    expect(errors.articleId).toBeTruthy()
    expect(errors.link).toBeTruthy()
    expect(CULTURE_REJECT_REASON_MAX).toBe(500)
    expect(isCultureUuid("01930000-0000-7000-8000-000000000901")).toBe(true)
    expect(isCultureUuid("123")).toBe(false)
  })
})

describe("错误映射", () => {
  it("上传 413/415/422 各自给可执行提示", () => {
    expect(cultureUploadErrorText(problem(413, "PAYLOAD_TOO_LARGE"))).toBe(
      "图片超过 2MB，上传被拒绝；请压缩后再试。",
    )
    expect(cultureUploadErrorText(problem(415, "UNSUPPORTED_MEDIA_TYPE"))).toBe(
      "图片格式不支持：仅接受 JPG / PNG / WebP。",
    )
    expect(cultureUploadErrorText(problem(422, "UNPROCESSABLE", "图片解码失败"))).toBe(
      "图片解码失败",
    )
  })

  it("荣誉 422 透出后端 detail；403 提示权限", () => {
    expect(cultureHonorErrorText(problem(422, "UNPROCESSABLE", "关联长文不存在。"))).toBe(
      "关联长文不存在。",
    )
    expect(cultureHonorErrorText(problem(403, "PERMISSION_DENIED"))).toBe(
      "只有管理员与教师可以维护荣誉墙。",
    )
  })
})

describe("字段级权限", () => {
  it("审核=staff；置顶/荣誉写=管理员与教师；内容编辑=作者或 staff", () => {
    expect(canReviewCulture("ASSISTANT")).toBe(true)
    expect(canReviewCulture("STUDENT")).toBe(false)
    expect(canPinCulture("ASSISTANT")).toBe(false)
    expect(canPinCulture("TEACHER")).toBe(true)
    expect(canWriteCultureHonor("ADMIN")).toBe(true)
    expect(canWriteCultureHonor("ASSISTANT")).toBe(false)
    expect(canEditCultureContent("STUDENT", "u1", "u1")).toBe(true)
    expect(canEditCultureContent("STUDENT", "u1", "u2")).toBe(false)
    expect(canEditCultureContent("TEACHER", "u1", "u2")).toBe(true)
  })
})
