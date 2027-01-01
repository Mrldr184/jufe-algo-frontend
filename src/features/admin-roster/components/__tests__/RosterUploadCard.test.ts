/**
 * 名单导入卡：上传即导入（kind/source/file）、成功派发 imported、422/模板失败/403 分支。
 */
import { describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { delay, http } from "msw"
import { server } from "@/test/msw/server"
import RosterUploadCard from "../RosterUploadCard.vue"
import { ROSTER_IMPORT, problemResponse, json } from "@/test/msw/handlers"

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

describe("名单导入卡（即时导入）", () => {
  it("成功：multipart 带 kind/source/file，派发 imported 并清空选择", async () => {
    let form: FormData | null = null
    server.use(
      http.post("/api/roster-imports", async ({ request }) => {
        form = await request.formData()
        return json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mount(RosterUploadCard)
    await pickFile(wrapper)
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(false)

    await wrapper.find("[data-testid='upload-roster']").trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("imported")).toBeTruthy())

    expect(form?.get("kind")).toBe("ADMIN")
    expect(form?.get("source")).toBe("TEMPLATE")
    expect(form?.get("file")).toBeInstanceOf(File)
    expect(wrapper.emitted("failed")).toBeUndefined()
    // 成功导入后清空选择：上传按钮回到禁用（不再断言文件名从页面消失）
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)
    wrapper.unmount()
  })

  it("JWC：source 原样提交；422 原样展示问题详情，不派发 imported", async () => {
    let source = ""
    const parseDetail = "教务处名单解析暂未支持"
    server.use(
      http.post("/api/roster-imports", async ({ request }) => {
        const form = await request.formData()
        source = String(form.get("source"))
        return problemResponse(422, "UNPROCESSABLE", parseDetail)
      }),
    )
    const wrapper = mount(RosterUploadCard)
    await wrapper.find("[data-testid='roster-source']").setValue("JWC")
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="error-state"]').text()).toContain(parseDetail),
    )
    expect(source).toBe("JWC")
    expect(wrapper.emitted("imported")).toBeUndefined()
    expect(wrapper.emitted("failed")).toHaveLength(1)
    expect(wrapper.find('[data-testid="error-state"]').attributes("data-error-code")).toBe(
      "UNPROCESSABLE",
    )
    // 模板按钮不因 JWC 禁用（教务处名单由后端解析器决定是否支持）
    expect(
      (wrapper.find("[data-testid='download-template']").element as HTMLButtonElement).disabled,
    ).toBe(false)
    wrapper.unmount()
  })

  it("模板下载失败：错误码可见，不派发 templateDownloaded", async () => {
    const templateDetail = "模板服务暂时不可用。"
    server.use(
      http.get("/api/roster-templates", () => problemResponse(500, "INTERNAL", templateDetail)),
    )
    const wrapper = mount(RosterUploadCard)
    await wrapper.find("[data-testid='download-template']").trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    expect(errorState.text()).toContain(templateDetail)
    expect(errorState.attributes("data-error-code")).toBe("INTERNAL")
    expect(wrapper.emitted("templateDownloaded")).toBeUndefined()
    wrapper.unmount()
  })

  it("403 PERMISSION_DENIED：派发 forbidden，不在卡片内假装普通错误", async () => {
    server.use(
      http.post("/api/roster-imports", () =>
        problemResponse(403, "PERMISSION_DENIED", "没有权限执行该操作"),
      ),
    )
    const wrapper = mount(RosterUploadCard)
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("forbidden")).toBeTruthy())
    expect(wrapper.emitted("imported")).toBeUndefined()
    wrapper.unmount()
  })

  it("422 行级错误：按行渲染（行号 + 原因），不再塞进一句话，也不丢原文", async () => {
    const rawDetail = "文件 roster.xlsx：第 3 行：学号应为 10 位数字"
    server.use(
      http.post("/api/roster-imports", () => problemResponse(422, "UNPROCESSABLE", rawDetail)),
    )
    const wrapper = mount(RosterUploadCard)
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-errors']").exists()).toBe(true),
    )
    const issues = wrapper.find("[data-testid='roster-import-errors']")
    expect(issues.findAll("li")).toHaveLength(1)
    expect(issues.text()).toContain(String(3))
    expect(issues.text()).toContain(rawDetail.split("：").at(-1)!)
    expect(issues.attributes("data-error-code")).toBe("UNPROCESSABLE")
    // 有行号就不再用整段 ErrorState 顶在卡片顶部（避免同一段文字出现两次）
    expect(wrapper.find("[data-testid='error-state']").exists()).toBe(false)
    expect(wrapper.emitted("failed")).toHaveLength(1)
    wrapper.unmount()
  })

  it("取消导入：派发 cancelled，不把取消当成失败", async () => {
    server.use(
      http.post("/api/roster-imports", async () => {
        await delay(2000)
        return json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mount(RosterUploadCard)
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")
    // 上传中：进度与取消入口都在，重复提交被禁用
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-upload-progress']").exists()).toBe(true),
    )
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)

    await wrapper.find("[data-testid='roster-upload-cancel']").trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("cancelled")).toHaveLength(1))
    expect(wrapper.emitted("failed")).toBeUndefined()
    expect(wrapper.emitted("imported")).toBeUndefined()
    // 取消后回到可以再次提交的状态（不谎报成功）
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-upload-progress']").exists()).toBe(false),
    )
    wrapper.unmount()
  })

  it("ghost 引导直达单条新增：派发 create，不发导入请求", async () => {
    let posts = 0
    server.use(
      http.post("/api/roster-imports", () => {
        posts += 1
        return json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mount(RosterUploadCard)
    await wrapper.find("[data-testid='roster-create-hint']").trigger("click")
    expect(wrapper.emitted("create")).toHaveLength(1)
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("选中合规文件后才可导入；扩展名/大小不合规不发请求", async () => {
    let posts = 0
    server.use(
      http.post("/api/roster-imports", () => {
        posts += 1
        return json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mount(RosterUploadCard)
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)

    await pickFile(wrapper, makeFile("roster.pdf", 1024))
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)

    await pickFile(wrapper, makeFile("roster.xlsx", 6 * 1024 * 1024))
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(posts).toBe(0)
    wrapper.unmount()
  })
})
