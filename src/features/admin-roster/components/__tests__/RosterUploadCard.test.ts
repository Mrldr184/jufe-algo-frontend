/**
 * W6-06：名单上传卡的错误分支（重复文件 409 用专门标题、模板下载失败可读）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import RosterUploadCard from "../RosterUploadCard.vue"
import { problemResponse } from "@/test/msw/handlers"

const makeFile = (name = "roster.xlsx", size = 4096): File => {
  const file = new File(["x"], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  Object.defineProperty(file, "size", { value: size })
  return file
}

const pickFile = async (wrapper: ReturnType<typeof mount>, file = makeFile()): Promise<void> => {
  const input = wrapper.find("[data-testid='roster-file']")
  Object.defineProperty(input.element, "files", { value: [file], configurable: true })
  await input.trigger("change")
  await nextTick()
}

describe("名单上传卡（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("重复文件 409：标题变「这个文件已经导入过」并展示 detail，不派发 uploaded", async () => {
    server.use(
      http.post("/api/roster-imports", () =>
        problemResponse(409, "ALREADY_EXISTS", "该文件内容（sha256）已经导入过。"),
      ),
    )
    let uploads = 0
    const wrapper = mount(RosterUploadCard)
    await pickFile(wrapper)
    expect(wrapper.text()).toContain("roster.xlsx")
    await wrapper.find("[data-testid='upload-roster']").trigger("click")
    uploads += 1
    await vi.waitFor(() => expect(wrapper.text()).toContain("该文件内容（sha256）已经导入过"))
    expect(wrapper.text()).toContain("这个文件已经导入过")
    expect(uploads).toBe(1)
    expect(wrapper.emitted("uploaded")).toBeUndefined()
    wrapper.unmount()
  })

  it("模板下载失败：展示「模板下载失败」+ detail，且不派发 templateDownloaded", async () => {
    server.use(
      http.get("/api/roster-templates", () =>
        problemResponse(500, "INTERNAL", "模板服务暂时不可用。"),
      ),
    )
    const wrapper = mount(RosterUploadCard)
    await wrapper.find("[data-testid='download-template']").trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("模板服务暂时不可用"))
    expect(wrapper.text()).toContain("模板下载失败")
    expect(wrapper.emitted("templateDownloaded")).toBeUndefined()
    wrapper.unmount()
  })

  it("选中合规文件后才可上传，并展示文件名与大小提示", async () => {
    const wrapper = mount(RosterUploadCard)
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)
    await pickFile(wrapper)
    expect(wrapper.text()).toContain("roster.xlsx")
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(false)
    wrapper.unmount()
  })
})
