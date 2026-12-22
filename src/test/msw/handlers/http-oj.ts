import { http, HttpResponse } from "msw"
import { problemResponse } from "./common"
import {
  OJ_ACCOUNT_CF,
  PLUGIN_AUTHORIZATIONS,
  PLUGIN_GRANT,
  SYNC_STATE_RUNNING,
  ojAccountsList,
} from "./oj"
import { HEATMAP, PLATFORM_STATS, USER_STATISTICS } from "./stats"

export const ojHandlers = [
  http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
  http.post("/api/oj-accounts", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.username) {
      return problemResponse(400, "INVALID_ARGUMENT", "OJ 用户名不能为空。")
    }
    return HttpResponse.json(OJ_ACCOUNT_CF, { status: 201 })
  }),
  http.patch("/api/oj-accounts/:id", () => HttpResponse.json(OJ_ACCOUNT_CF)),
  http.delete("/api/oj-accounts/:id", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/oj-accounts/:id/sync-state", () => HttpResponse.json(SYNC_STATE_RUNNING)),
  http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
  http.post("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_GRANT, { status: 201 })),
  http.delete("/api/plugin-authorizations/:id", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
  http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
  http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
]
