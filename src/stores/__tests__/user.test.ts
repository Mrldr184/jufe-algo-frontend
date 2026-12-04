import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  logout: vi.fn(),
  getById: vi.fn(),
}))

vi.mock("@/utils/api", () => ({
  default: {
    user: {
      auth: { me: mocks.me, logout: mocks.logout },
      profile: { getById: mocks.getById },
    },
  },
}))

const { useUserStore } = await import("@/stores/user")

const meResponse = (roleId = 0) => ({
  success: true,
  message: "",
  data: {
    userId: 7,
    username: "alice",
    name: "Alice",
    email: "alice@example.com",
    avatar: "",
    groupId: 2,
    roleId,
    emailEnabled: true,
  },
})

describe("useUserStore 会话初始化", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.me.mockReset()
    mocks.logout.mockReset()
    mocks.getById.mockReset()
    mocks.getById.mockResolvedValue({ success: false, message: "", data: null })
  })

  it("ensureInitialized 以 /auth/me 为准写入登录态与角色", async () => {
    // 二期口径：0 = 学生，1 = 助教（原教练），2 = 管理员，3 = 教师
    mocks.me.mockResolvedValue(meResponse(1))

    const store = useUserStore()
    await expect(store.ensureInitialized()).resolves.toBe(true)

    expect(mocks.me).toHaveBeenCalledTimes(1)
    expect(store.isLogin).toBe(true)
    expect(store.isCoach).toBe(true)
    expect(store.isAdmin).toBe(false)
    expect(store.userId).toBe(7)
    expect(store.info?.username).toBe("alice")
  })

  it("并发调用 ensureInitialized 只发一次 /auth/me", async () => {
    mocks.me.mockResolvedValue(meResponse(2))

    const store = useUserStore()
    const results = await Promise.all([store.ensureInitialized(), store.ensureInitialized()])

    expect(results).toEqual([true, true])
    expect(mocks.me).toHaveBeenCalledTimes(1)
    expect(store.isAdmin).toBe(true)
    expect(store.isCoach).toBe(false)
  })

  it("roleId 1/2/3 分别映射助教、管理员、教师（学生 0 全 false）", async () => {
    mocks.me.mockResolvedValue(meResponse(0))
    const store = useUserStore()
    await store.ensureInitialized()
    expect(store.isCoach).toBe(false)
    expect(store.isAdmin).toBe(false)
    expect(store.isTeacher).toBe(false)

    mocks.me.mockResolvedValue(meResponse(1))
    await store.ensureInitialized(true)
    expect(store.isCoach).toBe(true)
    expect(store.isAdmin).toBe(false)
    expect(store.isTeacher).toBe(false)

    mocks.me.mockResolvedValue(meResponse(2))
    await store.ensureInitialized(true)
    expect(store.isAdmin).toBe(true)
    expect(store.isCoach).toBe(false)
    expect(store.isTeacher).toBe(false)

    mocks.me.mockResolvedValue(meResponse(3))
    await store.ensureInitialized(true)
    expect(store.isTeacher).toBe(true)
    expect(store.isAdmin).toBe(false)
    expect(store.isCoach).toBe(false)
  })

  it("未登录时返回 false，且下一次调用会重新探测（失败可重试）", async () => {
    mocks.me.mockResolvedValue({ success: false, message: "请先登录", data: null })

    const store = useUserStore()
    await expect(store.ensureInitialized()).resolves.toBe(false)
    expect(store.isLogin).toBe(false)

    mocks.me.mockResolvedValue(meResponse(0))
    await expect(store.ensureInitialized()).resolves.toBe(true)
    expect(mocks.me).toHaveBeenCalledTimes(2)
  })

  it("clearSession 复位 isCoach/isAdmin/isTeacher 与用户信息", async () => {
    mocks.me.mockResolvedValue(meResponse(3))

    const store = useUserStore()
    await store.ensureInitialized()
    expect(store.isTeacher).toBe(true)

    store.clearSession()

    expect(store.isLogin).toBe(false)
    expect(store.isCoach).toBe(false)
    expect(store.isAdmin).toBe(false)
    expect(store.isTeacher).toBe(false)
    expect(store.info).toBeNull()
    expect(store.userId).toBe(0)
  })

  it("force 为 true 时强制重新探测 /auth/me", async () => {
    mocks.me.mockResolvedValue(meResponse(0))

    const store = useUserStore()
    await store.ensureInitialized()
    await store.ensureInitialized()
    expect(mocks.me).toHaveBeenCalledTimes(1)

    await store.ensureInitialized(true)
    expect(mocks.me).toHaveBeenCalledTimes(2)
  })
})
