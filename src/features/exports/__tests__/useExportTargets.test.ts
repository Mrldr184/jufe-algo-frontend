import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ADMIN_CLASS, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { useExportTargets } from "../useExportTargets"

const seedAdmin = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_user",
      name: "开发用户",
      role: "ADMIN",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const classPage = (items: unknown[], next: string | null = null) => ({
  items,
  self: "/api/classes?limit=100",
  first: "/api/classes?limit=100",
  prev: null,
  next,
  last: null,
})

const makeClass = (index: number, name: string) => ({
  ...ADMIN_CLASS,
  id: ADMIN_CLASS.id.slice(0, -2) + String(index).padStart(2, "0"),
  name,
})

describe("导出目标的班级下拉分页", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    seedAdmin()
  })

  it("沿 next 翻完所有页，保留顺序并收集完整班级选项", async () => {
    const classes = [1, 2, 3].map((index) => makeClass(index, "班级 " + index))
    const seen: URL[] = []
    const handler = http.get("/api/classes", ({ request }) => {
      const url = new URL(request.url)
      seen.push(url)
      const cursor = url.searchParams.get("cursor")
      if (cursor === "class-p2") {
        return HttpResponse.json(classPage([classes[1]], "/api/classes?limit=100&cursor=class-p3"))
      }
      if (cursor === "class-p3") return HttpResponse.json(classPage([classes[2]], null))
      if (cursor) return problemResponse(400, "INVALID_ARGUMENT", "游标无效。")
      return HttpResponse.json(classPage([classes[0]], "/api/classes?limit=100&cursor=class-p2"))
    })
    server.use(handler)
    const targets = useExportTargets({})
    await targets.loadClasses()
    expect(targets.classesError.value).toBe("")
    expect(targets.classOptions.value.map((item) => item.id)).toEqual(
      classes.map((item) => item.id),
    )
    expect(targets.classOptions.value.map((item) => item.label)).toEqual([
      "班级 1（行政班）",
      "班级 2（行政班）",
      "班级 3（行政班）",
    ])
    expect(seen.map((url) => url.searchParams.get("cursor"))).toEqual([
      null,
      "class-p2",
      "class-p3",
    ])
    expect(seen.every((url) => url.searchParams.get("limit") === "100")).toBe(true)
  })

  it("中途失败保留已取班级并报错，重试成功后补齐且清除错误", async () => {
    const first = makeClass(1, "已加载班")
    const second = makeClass(2, "第二页班")
    let failSecondPage = true
    server.use(
      http.get("/api/classes", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        if (cursor === "class-p2") {
          if (failSecondPage) return problemResponse(500, "INTERNAL", "分页暂时失败。")
          return HttpResponse.json(classPage([second], null))
        }
        return HttpResponse.json(classPage([first], "/api/classes?limit=100&cursor=class-p2"))
      }),
    )
    const targets = useExportTargets({})
    await targets.loadClasses()
    expect(targets.classOptions.value.map((item) => item.id)).toEqual([first.id])
    expect(targets.classesError.value).toContain("分页暂时失败")
    failSecondPage = false
    await targets.loadClasses()
    expect(targets.classesError.value).toBe("")
    expect(targets.classOptions.value.map((item) => item.id)).toEqual([first.id, second.id])
  })

  it("重复游标有界停止，保留首屏数据并报错，不无限请求", async () => {
    const first = makeClass(1, "首屏班")
    let calls = 0
    server.use(
      http.get("/api/classes", () => {
        calls += 1
        return HttpResponse.json(classPage([first], "/api/classes?limit=100&cursor=loop"))
      }),
    )
    const targets = useExportTargets({})
    await targets.loadClasses()
    expect(calls).toBe(2)
    expect(targets.classOptions.value.map((item) => item.id)).toEqual([first.id])
    expect(targets.classesError.value).toContain("翻页")
  })
})
