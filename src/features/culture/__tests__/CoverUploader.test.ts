/**
 * CoverUploader（文化图片上传）：校验拦截 / 成功回填 / 服务端错误映射。
 *
 * 关键断言：
 * - 超过 2MB 的图片在前端被拒，且**不发请求**；
 * - 上传 multipart 的 part 带 image/png 的 Content-Type（字段名 file）；
 * - 413 / 415 / 422 映射成人话，不是干巴巴的「操作失败」。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, json } from "@/test/msw/handlers"
import CoverUploader from "../components/CoverUploader.vue"
import { CULTURE_UPLOAD_MAX_BYTES } from "../constants"

const ASSET = {
  id: "01930000-0000-7000-8000-000000000901",
  uploader_id: "01930000-0000-7000-8000-000000000001",
  mime: "image/png",
  original_name: "cover.png",
  size_bytes: 1024,
  created_at: "2026-12-08T10:00:00Z",
}

const mountUploader = (modelValue: string | null = null) =>
  mount(CoverUploader, {
    props: { modelValue },
    global: {
      stubs: {
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

/** happy-dom 支持 File 构造；体积直接改写避免真的分配 2MB */
const makeFile = (name: string, type: string, size: number): File => {
  const file = new File(["x"], name, { type })
  Object.defineProperty(file, "size", { value: size })
  return file
}

const pick = async (wrapper: ReturnType<typeof mountUploader>, file: File): Promise<void> => {
  const input = wrapper.find('[data-testid="cover-input"]')
  expect(input.exists()).toBe(true)
  Object.defineProperty(input.element, "files", {
    value: [file],
    configurable: true,
  })
  await input.trigger("change")
}

describe("文化图片上传（CoverUploader）", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
  })

  it("超过 2MB：前端直接拒绝且不发请求", async () => {
    let requests = 0
    server.use(
      http.post("/api/culture/assets", () => {
        requests += 1
        return json(ASSET, { status: 201 })
      }),
    )
    const wrapper = mountUploader()
    await pick(wrapper, makeFile("big.png", "image/png", CULTURE_UPLOAD_MAX_BYTES + 1))
    await vi.waitFor(() => expect(wrapper.text()).toContain("2MB"))
    expect(requests).toBe(0)
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    wrapper.unmount()
  })

  it("类型不符：PDF 等非图片在前端被拒", async () => {
    const wrapper = mountUploader()
    await pick(wrapper, makeFile("resume.pdf", "application/pdf", 1024))
    await vi.waitFor(() => expect(wrapper.text()).toContain("JPG / PNG / WebP"))
    wrapper.unmount()
  })

  it("上传成功：multipart 字段名 file、part 为 image/png，并回填资产 id", async () => {
    let rawBody = ""
    server.use(
      http.post("/api/culture/assets", async ({ request }) => {
        rawBody = await request.text()
        return json(ASSET, { status: 201 })
      }),
    )
    const wrapper = mountUploader()
    await pick(wrapper, makeFile("cover.png", "image/png", 2048))
    await vi.waitFor(() => expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([ASSET.id]))
    expect(rawBody).toContain('name="file"')
    expect(rawBody).toContain("Content-Type: image/png")
    expect(rawBody).toContain('filename="cover.png"')

    await wrapper.setProps({ modelValue: ASSET.id })
    expect(wrapper.find('[data-testid="cover-preview"]').attributes("src")).toBe(
      "/api/culture/assets/" + ASSET.id,
    )
    wrapper.unmount()
  })

  it.each([
    [413, "PAYLOAD_TOO_LARGE", "文件超过 2MB。"],
    [415, "UNSUPPORTED_MEDIA_TYPE", "该图片编码不受支持。"],
    [422, "UNPROCESSABLE", "图片解码失败。"],
  ])("服务端 %s：错误映射到页面（%s）", async (status, code, detail) => {
    server.use(http.post("/api/culture/assets", () => problemResponse(status, code, detail)))
    const wrapper = mountUploader()
    await pick(wrapper, makeFile("cover.webp", "image/webp", 2048))
    await vi.waitFor(() => expect(wrapper.find('[data-testid="cover-error"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="cover-error"]').text()).toContain(detail)
    wrapper.unmount()
  })

  it("移除：清空回填值", async () => {
    const wrapper = mountUploader(ASSET.id)
    expect(wrapper.find('[data-testid="cover-preview"]').exists()).toBe(true)
    await wrapper.find('[data-testid="cover-remove"]').trigger("click")
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([null])
    wrapper.unmount()
  })
})
