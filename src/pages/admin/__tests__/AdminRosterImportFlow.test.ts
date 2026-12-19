/**
 * 后台名单导入页（独立验证）：页面流程只锁可观察行为与数据语义。
 *
 * 覆盖：上传即导入的计数/请求、413/415 错误码、422 detail + 失败日志刷新、
 * 上传 403 整页无权限、日志 kind 过滤重置分页、游标翻页、模板下载跟随 kind、
 * 空日志、失败原因展示；并断言没有预览/提交时代的 GET/PATCH 详情调用。
 *
 * 期望来源：private.yaml（POST/GET roster-imports、roster-templates）与 t6 任务卡 UI 行为；
 * 不断言 DOM 结构 / class / 文案措辞。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import { ROSTER_IMPORT, ROSTER_IMPORT_FAILED, problemResponse } from "@/test/msw/handlers"

const routeState = vi.hoisted(() => ({ query: {} as Record<string, string> }))

/** 模板下载的落盘副作用在单测里无意义（happy-dom 会把文档导航到 blob 地址），只记录调用 */
const saveBlobMock = vi.hoisted(() => vi.fn(() => true))
vi.mock("@/shared/utils/download", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/utils/download")>()
  return { ...actual, saveBlob: saveBlobMock }
})

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ params: {}, query: routeState.query }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const pageLinks = (next: string | null = null, prev: string | null = null) => ({
  self: "/api/roster-imports?limit=20",
  first: "/api/roster-imports?limit=20",
  prev,
  next,
  last: "/api/roster-imports?limit=20",
})

const mountPage = () =>
  mount(AdminRosterPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          inheritAttrs: false,
          template: '<button v-bind="$attrs"><slot /></button>',
        },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const makeFile = (name = "roster.xlsx", size = 4096): File => {
  const file = new File(["x"], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  Object.defineProperty(file, "size", { value: size })
  return file
}

const pickFile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  const input = wrapper.find("[data-testid='roster-file']")
  expect(input.exists()).toBe(true)
  Object.defineProperty(input.element, "files", { value: [makeFile()], configurable: true })
  await input.trigger("change")
}

const clickUpload = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  const button = wrapper.find("[data-testid='upload-roster']")
  expect(button.exists()).toBe(true)
  await button.trigger("click")
}

describe("名单导入页 · 上传即导入", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routeState.query = { tab: "import" }
  })

  it("上传成功：POST 一次 + 刷新日志；本次计数原样展示；不调用详情/提交接口", async () => {
    let listCalls = 0
    let postCalls = 0
    const legacyCalls: string[] = []
    server.use(
      http.get("/api/roster-imports", () => {
        listCalls += 1
        return HttpResponse.json(pageLinks(null, null))
      }),
      http.post("/api/roster-imports", async ({ request }) => {
        postCalls += 1
        const form = await request.formData()
        expect(form.get("kind")).toBe("ADMIN")
        expect(form.get("source")).toBe("TEMPLATE")
        return HttpResponse.json(ROSTER_IMPORT, { status: 201 })
      }),
      http.get("/api/roster-imports/:id", ({ request }) => {
        legacyCalls.push("GET " + new URL(request.url).pathname)
        return HttpResponse.json(ROSTER_IMPORT)
      }),
      http.patch("/api/roster-imports/:id", ({ request }) => {
        legacyCalls.push("PATCH " + new URL(request.url).pathname)
        return HttpResponse.json(ROSTER_IMPORT)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(listCalls).toBe(1))

    await pickFile(wrapper)
    await clickUpload(wrapper)
    await vi.waitFor(() => expect(postCalls).toBe(1))
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(true),
    )
    expect(wrapper.get("[data-testid='import-total']").text()).toBe("3")
    expect(wrapper.get("[data-testid='import-inserted']").text()).toBe("2")
    expect(wrapper.get("[data-testid='import-updated']").text()).toBe("1")
    expect(wrapper.get("[data-testid='import-unchanged']").text()).toBe("0")

    await vi.waitFor(() => expect(listCalls).toBeGreaterThan(1))
    expect(legacyCalls).toEqual([])
    wrapper.unmount()
  })

  it("413：错误码可见，不显示本次导入结果，并刷新日志（后端留失败记录）", async () => {
    let listCalls = 0
    server.use(
      http.get("/api/roster-imports", () => {
        listCalls += 1
        return HttpResponse.json(pageLinks())
      }),
      http.post("/api/roster-imports", () =>
        problemResponse(413, "PAYLOAD_TOO_LARGE", "名单文件不得超过 5MB。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(listCalls).toBe(1))
    await pickFile(wrapper)
    await clickUpload(wrapper)

    await vi.waitFor(() => {
      const state = wrapper.find("[data-testid='error-state']")
      expect(state.exists()).toBe(true)
      expect(state.attributes("data-error-code")).toBe("PAYLOAD_TOO_LARGE")
    })
    expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(false)
    await vi.waitFor(() => expect(listCalls).toBeGreaterThan(1))
    wrapper.unmount()
  })

  it("415：错误码可见（UNSUPPORTED_MEDIA_TYPE），不显示本次导入结果", async () => {
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(pageLinks())),
      http.post("/api/roster-imports", () =>
        problemResponse(415, "UNSUPPORTED_MEDIA_TYPE", "名单文件必须是 xlsx 或 csv。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(true))
    await pickFile(wrapper)
    await clickUpload(wrapper)

    await vi.waitFor(() => {
      const state = wrapper.find("[data-testid='error-state']")
      expect(state.exists()).toBe(true)
      expect(state.attributes("data-error-code")).toBe("UNSUPPORTED_MEDIA_TYPE")
    })
    expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("422：展示后端给的 detail（含文件与行号），并刷新出失败日志行", async () => {
    const detail = "roster.xlsx 第 3 行：学号应为 10 位数字"
    const failedRow = {
      ...ROSTER_IMPORT_FAILED,
      error_message: "roster.xlsx 第 2 行：班级不能为空",
    }
    let failed = false
    server.use(
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          ...pageLinks(null, null),
          items: failed ? [failedRow] : [],
        }),
      ),
      http.post("/api/roster-imports", () => {
        failed = true
        return problemResponse(422, "UNPROCESSABLE", detail)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(true))
    await pickFile(wrapper)
    await clickUpload(wrapper)

    // 行级错误按行渲染：行号与原因分开，原文保留可复制
    await vi.waitFor(() => {
      const state = wrapper.find("[data-testid='roster-import-errors']")
      expect(state.exists()).toBe(true)
      expect(state.attributes("data-error-code")).toBe("UNPROCESSABLE")
      expect(state.text()).toContain("第 3 行")
      expect(state.text()).toContain("学号应为 10 位数字")
    })
    expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(false)

    // 页面会刷新日志；失败行由后端返回（detail 与日志行内容不同，分别断言来源）
    await vi.waitFor(() => expect(wrapper.findAll("[data-testid='data-row']").length).toBe(1))
    expect(wrapper.get("[data-testid='data-row']").text()).toContain(failedRow.error_message)
    wrapper.unmount()
  })

  it("上传 403：整页无权限，导入卡与日志都不渲染", async () => {
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(pageLinks())),
      http.post("/api/roster-imports", () =>
        problemResponse(403, "PERMISSION_DENIED", "无权执行该操作。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(true))
    await pickFile(wrapper)
    await clickUpload(wrapper)

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='no-permission']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(false)
    expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("名单导入页 · 日志分页与筛选", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routeState.query = { tab: "import" }
  })

  it("下一页/上一页按链接里的游标取数", async () => {
    const searches: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        const url = new URL(request.url)
        searches.push(url.search)
        if (url.searchParams.get("cursor") === "abc") {
          return HttpResponse.json({
            ...pageLinks(null, "/api/roster-imports?limit=20"),
            items: [ROSTER_IMPORT_FAILED],
          })
        }
        return HttpResponse.json({
          ...pageLinks("/api/roster-imports?limit=20&cursor=abc", null),
          items: [ROSTER_IMPORT],
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll("[data-testid='data-row']").length).toBe(1))
    expect(wrapper.get("[data-testid='data-row']").text()).toContain(ROSTER_IMPORT.file_name)

    await wrapper.find("[data-testid='cursor-next']").trigger("click")
    await vi.waitFor(() => {
      expect(wrapper.get("[data-testid='data-row']").text()).toContain(
        ROSTER_IMPORT_FAILED.error_message,
      )
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    expect(new URL("http://x" + searches[searches.length - 1]).searchParams.get("cursor")).toBe(
      "abc",
    )

    await wrapper.find("[data-testid='cursor-prev']").trigger("click")
    await vi.waitFor(() => {
      const row = wrapper.get("[data-testid='data-row']").text()
      expect(row).toContain(ROSTER_IMPORT.file_name)
      expect(row).not.toContain(ROSTER_IMPORT_FAILED.error_message)
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    expect(
      new URL("http://x" + searches[searches.length - 1]).searchParams.get("cursor"),
    ).toBeNull()
    wrapper.unmount()
  })

  it("换 kind 筛选：请求带 kind，回到第一页（不带游标）", async () => {
    const searches: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        const url = new URL(request.url)
        searches.push(url.search)
        if (url.searchParams.get("cursor") === "abc") {
          return HttpResponse.json({
            ...pageLinks(null, "/api/roster-imports?limit=20"),
            items: [ROSTER_IMPORT_FAILED],
          })
        }
        return HttpResponse.json({
          ...pageLinks("/api/roster-imports?limit=20&cursor=abc", null),
          items: [ROSTER_IMPORT],
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll("[data-testid='data-row']").length).toBe(1))
    await wrapper.find("[data-testid='cursor-next']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='data-row']").text()).toContain(
        ROSTER_IMPORT_FAILED.error_message,
      ),
    )

    await wrapper.find("[data-testid='roster-kind-filter']").setValue("ELECTIVE")
    await vi.waitFor(() => {
      expect(searches.length).toBeGreaterThan(2)
      expect(wrapper.get("[data-testid='data-row']").text()).not.toContain(
        ROSTER_IMPORT_FAILED.error_message,
      )
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    const last = new URL("http://x" + searches[searches.length - 1])
    expect(last.searchParams.get("kind")).toBe("ELECTIVE")
    expect(last.searchParams.get("cursor")).toBeNull()
    wrapper.unmount()
  })

  it("初始 ?status=FAILED 作为筛选条件进首屏请求", async () => {
    routeState.query = { tab: "import", status: "FAILED" }
    let captured = ""
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        captured = request.url
        return HttpResponse.json({ ...pageLinks(), items: [ROSTER_IMPORT_FAILED] })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll("[data-testid='data-row']").length).toBe(1))
    expect(new URL(captured).searchParams.get("status")).toBe("FAILED")
    wrapper.unmount()
  })

  it("失败原因展示：失败行有后端给的失败原因，成功行不混入失败原因", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          ...pageLinks(),
          items: [ROSTER_IMPORT, ROSTER_IMPORT_FAILED],
        }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll("[data-testid='data-row']").length).toBe(2))
    const rows = wrapper.findAll("[data-testid='data-row']")
    expect(rows[0]?.text()).toContain(ROSTER_IMPORT.file_name)
    expect(rows[0]?.text()).not.toContain(ROSTER_IMPORT_FAILED.error_message)
    expect(rows[1]?.text()).toContain(ROSTER_IMPORT_FAILED.error_message)
    wrapper.unmount()
  })

  it("空日志：空态钩子出现，没有数据行", async () => {
    server.use(http.get("/api/roster-imports", () => HttpResponse.json(pageLinks())))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='table-empty']").exists()).toBe(true))
    expect(wrapper.findAll("[data-testid='data-row']")).toHaveLength(0)
    wrapper.unmount()
  })
})

describe("名单导入页 · 模板下载", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routeState.query = { tab: "import" }
  })

  it("模板下载跟随类型选择：切到选课班后带 kind=ELECTIVE", async () => {
    const templateQueries: string[] = []
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(pageLinks())),
      http.get("/api/roster-templates", ({ request }) => {
        templateQueries.push(new URL(request.url).search)
        return new HttpResponse(new Uint8Array([0x50, 0x4b]), {
          status: 200,
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "content-disposition": 'attachment; filename="roster-elective.xlsx"',
          },
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-kind']").exists()).toBe(true))
    await wrapper.find("[data-testid='roster-kind']").setValue("ELECTIVE")
    await wrapper.find("[data-testid='download-template']").trigger("click")

    await vi.waitFor(() => expect(templateQueries.length).toBe(1))
    expect(templateQueries[0]).toContain("kind=ELECTIVE")
    expect(saveBlobMock).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
