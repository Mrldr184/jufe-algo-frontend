/**
 * W6-06：班级成员弹窗（打开才拉取、成员表不含学号/邮箱、403 错误可重试）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ClassMembersDialog from "../ClassMembersDialog.vue"
import { ADMIN_CLASS, classMembersPage, problemResponse } from "@/test/msw/handlers"

const mountClosed = () =>
  mount(ClassMembersDialog, {
    attachTo: document.body,
    props: { open: false, klass: ADMIN_CLASS },
  })

describe("班级成员弹窗（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("打开后加载成员：只显示用户名/姓名/角色/状态，不出现学号与邮箱列", async () => {
    server.use(http.get("/api/classes/:id/members", () => HttpResponse.json(classMembersPage())))
    const wrapper = mountClosed()
    await wrapper.setProps({ open: true })
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("s20230002"))
    expect(document.body.textContent).toContain("李四")
    expect(document.body.textContent).toContain("学生")
    expect(document.body.textContent).toContain("正常")

    const headers = Array.from(document.querySelectorAll(".table th")).map((th) =>
      (th.textContent ?? "").trim(),
    )
    expect(headers.length).toBeGreaterThan(0)
    expect(headers.join("|")).not.toContain("学号")
    expect(headers.join("|")).not.toContain("邮箱")
    wrapper.unmount()
  })

  it("翻页：下一页带链接里的游标，上一页回到第一页且不带游标", async () => {
    const cursors: (string | null)[] = []
    server.use(
      http.get("/api/classes/:id/members", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        cursors.push(cursor)
        const page = classMembersPage()
        return HttpResponse.json(
          cursor === "m2"
            ? { ...page, next: null, prev: null }
            : { ...page, next: "/api/classes/x/members?cursor=m2&limit=50" },
        )
      }),
    )
    const wrapper = mountClosed()
    await wrapper.setProps({ open: true })
    await vi.waitFor(() => expect(cursors).toEqual([null]))

    document
      .querySelector<HTMLButtonElement>('[data-testid="cursor-next"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await vi.waitFor(() => expect(cursors.at(-1)).toBe("m2"))
    expect(document.body.textContent).toContain("第 2 页")

    document
      .querySelector<HTMLButtonElement>('[data-testid="cursor-prev"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await vi.waitFor(() => expect(cursors.at(-1)).toBeNull())
    expect(document.body.textContent).toContain("第 1 页")
    wrapper.unmount()
  })

  it("403 时显示错误态 + detail，并可重试", async () => {
    let calls = 0
    server.use(
      http.get("/api/classes/:id/members", () => {
        calls += 1
        return problemResponse(403, "FORBIDDEN", "无权查看该班级成员。")
      }),
    )
    const wrapper = mountClosed()
    await wrapper.setProps({ open: true })
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("无权查看该班级成员"))
    expect(document.querySelector('[data-testid="error-state"]')).toBeTruthy()
    const retry = document.querySelector<HTMLButtonElement>('[data-testid="error-retry"]')
    expect(retry).toBeTruthy()
    retry!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(2))
    wrapper.unmount()
  })
})
