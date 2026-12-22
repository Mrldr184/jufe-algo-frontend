import { http, HttpResponse } from "msw"
import { ADMIN_CLASS, classMembersPage, classesPage } from "./classes"
import { ROSTER_IMPORT, rosterImportsPage } from "./roster"
import { usersPage } from "./users"

export const adminHandlers = [
  http.get("/api/users", () => HttpResponse.json(usersPage(true))),
  http.post(
    "/api/users/:id/password-resets",
    () =>
      // 测试替身，不是真实密码（低熵占位 + 显式放行，避免被密钥扫描误报）
      HttpResponse.json({ temporary_password: "changeme" }, { status: 200 }), // gitleaks:allow
  ),
  http.get("/api/classes", () => HttpResponse.json(classesPage())),
  http.post("/api/classes", () => HttpResponse.json(ADMIN_CLASS, { status: 201 })),
  http.patch("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
  http.delete("/api/classes/:id", () => {
    // 有成员时 409（《班级与名单》 #2）：默认放成功，用例用 server.use 覆盖
    return new HttpResponse(null, { status: 204 })
  }),
  http.get("/api/classes/:id/members", () => HttpResponse.json(classMembersPage())),
  http.post("/api/class-merges", () =>
    HttpResponse.json({ source_class: ADMIN_CLASS, target_class: ADMIN_CLASS, moved_members: 2 }),
  ),
  http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
  http.post("/api/roster-imports", () =>
    HttpResponse.json(ROSTER_IMPORT, {
      status: 201,
      headers: { Location: "/api/roster-imports/" + ROSTER_IMPORT.id },
    }),
  ),
  http.get(
    "/api/roster-templates",
    () =>
      new HttpResponse(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition":
            "attachment; filename=\"roster-admin.xlsx\"; filename*=UTF-8''%E5%90%8D%E5%8D%95.xlsx",
        },
      }),
  ),
]
