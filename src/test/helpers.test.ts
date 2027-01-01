/**
 * 共享测试辅助自身的行为锁：挂载默认值、会话注入语义、vue-router mock 形状与内存路由。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { computed, defineComponent, h } from "vue"
import { mount } from "@vue/test-utils"
import { getActivePinia, setActivePinia } from "pinia"
import { RouterLink } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import {
  ROUTER_LINK_STUB,
  TEST_CSRF_TOKEN,
  TEST_USER,
  createTestPinia,
  createTestRouter,
  mockRouter,
  mockRouterModule,
  mountPage,
  mountWithPinia,
  signIn,
} from "./helpers"

afterEach(() => {
  setActivePinia(undefined)
})

const RoleProbe = defineComponent({
  setup() {
    const auth = useAuthStore()
    return { role: computed(() => auth.role) }
  },
  template: '<span data-testid="role">{{ role }}</span>',
})

const LINK_TEXT = "入口"
const BUTTON_TEXT = "保存"
const CONTENT_TEXT = "正文"
const SLOT_TEXT = "插槽"

const LinkProbe = defineComponent({
  components: { RouterLink },
  template: `<RouterLink to="/target">${LINK_TEXT}</RouterLink>`,
})

const ButtonProbe = defineComponent({
  components: { AppButton },
  template: `<AppButton data-testid="action" disabled>${BUTTON_TEXT}</AppButton>`,
})

const IconProbe = defineComponent({
  template: `<div><font-awesome-icon icon="user" /><span data-testid="content">${CONTENT_TEXT}</span></div>`,
})

describe("createTestPinia / signIn", () => {
  it("createTestPinia 新建并设为 active", () => {
    const pinia = createTestPinia()
    expect(getActivePinia()).toBe(pinia)
  })

  it("signIn 默认写入学生会话，字段齐全且已初始化", () => {
    createTestPinia()
    const auth = signIn()
    expect(auth.isLogin).toBe(true)
    expect(auth.initialized).toBe(true)
    expect(auth.role).toBe("STUDENT")
    expect(auth.isStudent).toBe(true)
    expect(auth.user).toEqual(TEST_USER)
    expect(auth.csrfToken).toBe(TEST_CSRF_TOKEN)
    expect(auth.mustChangePassword).toBe(false)
  })

  it("signIn 支持角色、用户字段、CSRF 与强制改密覆盖", () => {
    createTestPinia()
    const auth = signIn("TEACHER", {
      user: { id: "u-1", username: "t01", name: "王老师", student_id: null, avatar_url: "/a.png" },
      csrfToken: "csrf-test",
      mustChangePassword: true,
    })
    expect(auth.role).toBe("TEACHER")
    expect(auth.isTeacher).toBe(true)
    expect(auth.user).toMatchObject({
      id: "u-1",
      username: "t01",
      name: "王老师",
      role: "TEACHER",
      avatar_url: "/a.png",
    })
    expect(auth.csrfToken).toBe("csrf-test")
    expect(auth.mustChangePassword).toBe(true)
  })

  it("role 参数优先于 user 里的 role 字段", () => {
    createTestPinia()
    const auth = signIn("STUDENT", { user: { role: "ADMIN" } })
    expect(auth.role).toBe("STUDENT")
    expect(auth.isStudent).toBe(true)
    const admin = signIn("ADMIN", { user: TEST_USER })
    expect(admin.role).toBe("ADMIN")
    expect(admin.isAdmin).toBe(true)
  })

  it("signIn 复用当前 active Pinia 的 store 实例", () => {
    const pinia = createTestPinia()
    const auth = useAuthStore()
    expect(auth.isLogin).toBe(false)
    const returned = signIn("ASSISTANT")
    expect(getActivePinia()).toBe(pinia)
    expect(returned).toBe(auth)
    expect(auth.role).toBe("ASSISTANT")
  })

  it("没有 active Pinia 时 signIn 自行创建，传 pinia 时写入指定实例", () => {
    setActivePinia(undefined)
    const created = signIn("STUDENT")
    expect(getActivePinia()).toBeTruthy()
    expect(created.user?.role).toBe("STUDENT")

    const explicit = createTestPinia()
    const other = createTestPinia()
    const auth = signIn("ADMIN", { pinia: explicit })
    expect(auth).toBe(useAuthStore(explicit))
    expect(auth.role).toBe("ADMIN")
    expect(useAuthStore(other).isLogin).toBe(false)
  })
})

describe("mountWithPinia", () => {
  it("把 Pinia 装进组件树，不默认挂到 document.body", () => {
    createTestPinia()
    signIn("ADMIN")
    const wrapper = mountWithPinia(RoleProbe)
    expect(wrapper.get('[data-testid="role"]').text()).toBe("ADMIN")
    expect(document.body.contains(wrapper.element)).toBe(false)
    wrapper.unmount()
  })

  it("支持显式 pinia、props 与 stubs", () => {
    const pinia = createTestPinia()
    signIn("TEACHER", { pinia })
    const Greeting = defineComponent({
      components: { AppButton },
      props: { name: { type: String, required: true } },
      setup(props) {
        const auth = useAuthStore()
        return { props, auth }
      },
      template: "<div>{{ name }}:{{ auth.role }}<AppButton>ok</AppButton></div>",
    })
    const wrapper = mountWithPinia(Greeting, {
      pinia,
      props: { name: "hi" },
      stubs: { AppButton: { template: '<a class="stub"><slot /></a>' } },
    })
    expect(wrapper.text()).toContain("hi:TEACHER")
    expect(wrapper.find("a.stub").exists()).toBe(true)
    wrapper.unmount()
  })

  it("attachTo: true / document.body 按需挂载", () => {
    createTestPinia()
    const wrapper = mountWithPinia(RoleProbe, { attachTo: true })
    expect(document.body.contains(wrapper.element)).toBe(true)
    wrapper.unmount()
  })
})

describe("mountPage", () => {
  it("默认挂到 document.body 并复用 active Pinia 的会话", () => {
    createTestPinia()
    signIn("ADMIN")
    const wrapper = mountPage(RoleProbe)
    expect(document.body.contains(wrapper.element)).toBe(true)
    expect(wrapper.get('[data-testid="role"]').text()).toBe("ADMIN")
    wrapper.unmount()
  })

  it("默认 stub 渲染原生按钮与带 href 的 RouterLink，并忽略未注册图标", () => {
    createTestPinia()
    const button = mountPage(ButtonProbe)
    const native = button.get("button")
    expect(native.text()).toBe(BUTTON_TEXT)
    expect(native.attributes("disabled")).toBeDefined()
    expect(native.attributes("data-testid")).toBe("action")
    expect(native.classes()).not.toContain("app-button")
    button.unmount()

    const link = mountPage(LinkProbe)
    const anchor = link.get("a")
    expect(anchor.text()).toBe(LINK_TEXT)
    expect(anchor.attributes("href")).toBe("/target")
    link.unmount()

    const icon = mountPage(IconProbe)
    expect(icon.get('[data-testid="content"]').text()).toBe(CONTENT_TEXT)
    icon.unmount()
  })

  it("stubs 可覆盖默认项，传 false 可关闭默认 stub", () => {
    createTestPinia()
    const custom = mountPage(LinkProbe, {
      stubs: { RouterLink: { template: '<a class="custom-link"><slot /></a>' } },
    })
    expect(custom.find("a.custom-link").exists()).toBe(true)
    custom.unmount()

    const real = mountPage(ButtonProbe, { stubs: { AppButton: false } })
    expect(real.get("button").classes()).toContain("app-button")
    real.unmount()
  })

  it("传真实 router 时使用真实 RouterLink，不再套默认 stub", async () => {
    createTestPinia()
    const router = await createTestRouter(
      [{ path: "/target", component: { template: "<div />" } }],
      "/",
    )
    const wrapper = mountPage(LinkProbe, { router })
    expect(wrapper.get("a").attributes("href")).toBe("/target")
    wrapper.unmount()
  })

  it("传 router 时显式 stubs 仍可覆盖 RouterLink", async () => {
    createTestPinia()
    const router = await createTestRouter(
      [{ path: "/target", component: { template: "<div />" } }],
      "/",
    )
    const wrapper = mountPage(LinkProbe, {
      router,
      stubs: { RouterLink: { template: '<span class="stubbed"><slot /></span>' } },
    })
    expect(wrapper.find("span.stubbed").exists()).toBe(true)
    expect(wrapper.find("a").exists()).toBe(false)
    wrapper.unmount()
  })

  it("保留其余挂载选项（slots / slots 渲染）", () => {
    createTestPinia()
    const SlotsProbe = defineComponent({
      setup(_props, { slots }) {
        return () => h("div", slots.default?.())
      },
    })
    const SlotChild = defineComponent({
      template: `<span data-testid="slot-content">${SLOT_TEXT}</span>`,
    })
    const wrapper = mountPage(SlotsProbe, { slots: { default: SlotChild } })
    expect(wrapper.get('[data-testid="slot-content"]').text()).toBe(SLOT_TEXT)
    wrapper.unmount()
  })
})

describe("mockRouter / mockRouterModule", () => {
  it("提供默认 route、router 与 currentRoute 形状", () => {
    const mocked = mockRouter()
    expect(mocked.useRoute()).toMatchObject({
      name: "Home",
      path: "/",
      fullPath: "/",
      query: {},
      params: {},
      meta: {},
    })
    const router = mocked.useRouter()
    expect(router.currentRoute.value).toMatchObject({ name: "Home", path: "/" })
    expect(typeof router.push).toBe("function")
    expect(typeof router.replace).toBe("function")
    router.push("/next")
    expect(router.push).toHaveBeenCalledWith("/next")
    expect(mocked.RouterLink).toBe(ROUTER_LINK_STUB)
  })

  it("route 参数可覆盖（保留对象引用）且支持函数读取外部状态", () => {
    const route = { name: "Detail", path: "/detail", params: { id: "a" }, query: { tab: "mine" } }
    const mocked = mockRouter({ route })
    expect(mocked.useRoute()).toBe(route)
    expect(mocked.useRoute()).toMatchObject({
      name: "Detail",
      path: "/detail",
      params: { id: "a" },
      query: { tab: "mine" },
    })
    route.query = { tab: "all" }
    expect(mocked.useRoute().query).toEqual({ tab: "all" })
    expect(mocked.useRouter().currentRoute.value).toEqual({
      name: "Detail",
      path: "/detail",
      fullPath: undefined,
    })

    let currentId = "x"
    const live = mockRouter({ route: () => ({ params: { id: currentId } }) })
    expect(live.useRoute().params?.id).toBe("x")
    currentId = "y"
    expect(live.useRoute().params?.id).toBe("y")
    expect(live.useRouter().currentRoute.value).toEqual({
      name: undefined,
      path: undefined,
      fullPath: undefined,
    })
  })

  it("透传 push/replace 替身、自定义 currentRoute 与额外 router 方法", () => {
    const push = vi.fn()
    const replace = vi.fn()
    const forward = vi.fn()
    const mocked = mockRouter({
      push,
      replace,
      currentRoute: { value: { name: "Export" } },
      router: { forward },
    })
    const router = mocked.useRouter() as ReturnType<typeof mocked.useRouter> & {
      forward: (step: number) => void
    }
    router.push("/a")
    router.replace("/b")
    router.forward(1)
    expect(push).toHaveBeenCalledWith("/a")
    expect(replace).toHaveBeenCalledWith("/b")
    expect(forward).toHaveBeenCalledWith(1)
    expect(router.currentRoute.value.name).toBe("Export")
  })

  it("RouterLink / RouterView 可覆盖或关闭", () => {
    const custom = { template: '<a class="custom"><slot /></a>' }
    const mocked = mockRouter({ RouterLink: custom, RouterView: false })
    expect(mocked.RouterLink).toBe(custom)
    expect(mocked.RouterView).toBeUndefined()
    const off = mockRouter({ RouterLink: false })
    expect(off.RouterLink).toBeUndefined()
    expect(off.RouterView).toBeDefined()
  })

  it("mockRouterModule 保留 actual 导出并合并 mock", async () => {
    const actual = { marker: "actual", useRouter: () => "real" }
    const module = await mockRouterModule(async () => actual, {
      route: { name: "Rank", path: "/rank", query: {} },
    })
    expect(module.marker).toBe("actual")
    expect(typeof module.useRouter).toBe("function")
    expect((module.useRoute as () => { name: string })()).toMatchObject({ name: "Rank" })
  })

  it("mockRouter 的 useRoute/useRouter 可直接被组件消费", () => {
    const mocked = mockRouter({ route: { name: "Rank", path: "/rank" } })
    const Probe = defineComponent({
      setup() {
        return { route: mocked.useRoute(), router: mocked.useRouter() }
      },
      template: "<span>{{ route.name }}:{{ router.currentRoute.value.path }}</span>",
    })
    const wrapper = mount(Probe)
    expect(wrapper.text()).toBe("Rank:/rank")
    wrapper.unmount()
  })
})

describe("createTestRouter", () => {
  it("按初始路径解析参数与查询，并可继续导航", async () => {
    const router = await createTestRouter(
      [
        { path: "/home", name: "Home", component: { template: "<div />" } },
        { path: "/items/:id", name: "Item", component: { template: "<div />" } },
      ],
      "/items/42?tab=info",
    )
    expect(router.currentRoute.value.name).toBe("Item")
    expect(router.currentRoute.value.params.id).toBe("42")
    expect(router.currentRoute.value.query.tab).toBe("info")

    await router.push("/home")
    expect(router.currentRoute.value.name).toBe("Home")
    expect(router.currentRoute.value.path).toBe("/home")
  })
})
