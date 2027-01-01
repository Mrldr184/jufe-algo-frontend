/**
 * 共享测试辅助：挂载样板（Pinia / 路由插件 / 默认 stub / attachTo）、会话注入与 vue-router mock。
 *
 * - 只被测试引用；生产代码不 import。
 * - setup.ts 已通过 installAuthApi(sessionApi) 接入会话端口，signIn 只写 store 状态，不绕过端口。
 * - 用例之间需要独立状态时，在 beforeEach 里调用 createTestPinia()（或显式传 pinia）。
 * - mountPage 默认挂到 document.body，由 setup.ts 的 afterEach 兜底清空 DOM。
 */
import { vi, type Mock } from "vitest"
import { mount, type MountingOptions, type VueWrapper } from "@vue/test-utils"
import { createPinia, getActivePinia, setActivePinia, type Pinia } from "pinia"
import type { Component, Plugin } from "vue"
import type { RouteRecordRaw, Router } from "vue-router"
import { useAuthStore, type UserRole, type UserSummary } from "@/shared/stores/auth"

/** signIn 的默认用户摘要：多数页面测试共用的学生身份 */
export const TEST_USER: UserSummary = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: null,
  avatar_url: "",
}

export const TEST_CSRF_TOKEN = "a".repeat(64)

/** RouterLink 默认替身：渲染带 href 的 <a>（字符串/可转字符串的 to）；需要特殊行为可覆盖 */
export const ROUTER_LINK_STUB: Component = {
  name: "RouterLink",
  props: ["to"],
  template: '<a :href="String(to)"><slot /></a>',
}

/** AppButton 默认替身：透传 attrs 与事件的原生按钮 */
export const APP_BUTTON_STUB: Component = {
  name: "AppButton",
  template: '<button v-bind="$attrs"><slot /></button>',
}

/** mountPage 默认 stub 集；在 stubs 里传 false 可关闭单项 */
export const PAGE_STUBS: Record<string, boolean | Component> = {
  "font-awesome-icon": true,
  AppButton: APP_BUTTON_STUB,
  RouterLink: ROUTER_LINK_STUB,
}

/** 新建 Pinia 并设为 active，供 beforeEach 重置用例状态 */
export const createTestPinia = (): Pinia => {
  const pinia = createPinia()
  setActivePinia(pinia)
  return pinia
}

export interface SignInOptions {
  /** 覆盖默认用户字段；角色以第一个参数 role 为准 */
  user?: Partial<UserSummary>
  csrfToken?: string
  mustChangePassword?: boolean
  /** 指定 Pinia；默认复用当前 active Pinia，没有则新建 */
  pinia?: Pinia
}

/** 把会话写进 auth store（走 setSession，不替换已注入的 sessionApi） */
export const signIn = (
  role: UserRole = "STUDENT",
  options: SignInOptions = {},
): ReturnType<typeof useAuthStore> => {
  const pinia = options.pinia ?? getActivePinia() ?? createTestPinia()
  const auth = useAuthStore(pinia)
  auth.setSession({
    user: { ...TEST_USER, ...options.user, role },
    csrf_token: options.csrfToken ?? TEST_CSRF_TOKEN,
    must_change_password: options.mustChangePassword ?? false,
  })
  return auth
}

type GlobalOptions = NonNullable<MountingOptions<any>["global"]>

export interface TestMountOptions extends Omit<MountingOptions<any>, "global" | "attachTo"> {
  /** 指定 Pinia；默认复用 active Pinia，没有则新建并设为 active */
  pinia?: Pinia
  /** 真实路由插件（内存路由）；传入后 mountPage 不再默认 stub RouterLink */
  router?: Router
  /** 追加到自动注入的 Pinia 之后的全局插件 */
  plugins?: NonNullable<GlobalOptions["plugins"]>
  /** 覆盖默认 stub；某项传 false 可关闭默认 stub */
  stubs?: Record<string, boolean | Component>
  /** 其余 global 配置（config/mocks/provide/directives 等） */
  global?: Omit<GlobalOptions, "plugins" | "stubs">
  /** 挂载点；true = document.body，false = 不挂 DOM，默认由 mountPage/mountWithPinia 决定 */
  attachTo?: Element | string | boolean
}

const mountTestComponent = (
  component: Component,
  options: TestMountOptions,
  defaultStubs: Record<string, boolean | Component>,
  defaultAttachToBody: boolean,
): VueWrapper<any> => {
  const {
    pinia,
    router,
    plugins,
    stubs,
    global: globalOptions,
    attachTo,
    ...mountOptions
  } = options
  const activePinia = pinia ?? getActivePinia() ?? createTestPinia()
  if (pinia) setActivePinia(pinia)

  const mergedStubs: Record<string, boolean | Component> = { ...defaultStubs, ...(stubs ?? {}) }
  if (router && !(stubs && "RouterLink" in stubs)) delete mergedStubs.RouterLink

  const mergedPlugins: NonNullable<GlobalOptions["plugins"]> = [activePinia]
  if (router) mergedPlugins.push(router as Plugin)
  for (const plugin of plugins ?? []) {
    if (!mergedPlugins.includes(plugin)) mergedPlugins.push(plugin)
  }

  const resolvedAttach =
    attachTo === false
      ? undefined
      : attachTo === true
        ? document.body
        : (attachTo ?? (defaultAttachToBody ? document.body : undefined))

  return mount(component, {
    ...mountOptions,
    ...(resolvedAttach ? { attachTo: resolvedAttach } : {}),
    global: {
      ...(globalOptions ?? {}),
      plugins: mergedPlugins,
      ...(Object.keys(mergedStubs).length > 0 ? { stubs: mergedStubs } : {}),
    },
  })
}

/** 页面级挂载：默认复用/新建 Pinia、挂 document.body、套用 PAGE_STUBS、可装真实路由 */
export const mountPage = (component: Component, options: TestMountOptions = {}): VueWrapper<any> =>
  mountTestComponent(component, options, PAGE_STUBS, true)

/** 组件级挂载：注入 Pinia，默认不挂 DOM、不套页面默认 stub */
export const mountWithPinia = (
  component: Component,
  options: TestMountOptions = {},
): VueWrapper<any> => mountTestComponent(component, options, {}, false)

export interface MockRoute {
  name?: string | symbol | null
  path?: string
  fullPath?: string
  query?: Record<string, any>
  params?: Record<string, any>
  meta?: Record<string, any>
  [key: string]: unknown
}

export interface MockRouterOptions {
  /** useRoute() 返回值；传函数可读外部状态（每次调用重新求值） */
  route?: MockRoute | (() => MockRoute)
  /** useRouter().push 替身 */
  push?: Mock
  /** useRouter().replace 替身 */
  replace?: Mock
  /** useRouter().currentRoute；默认随 route 的 name/path 求值 */
  currentRoute?: { value: Record<string, unknown> }
  /** useRouter() 上额外的方法/字段 */
  router?: Record<string, unknown>
  /** RouterLink 替身；默认 ROUTER_LINK_STUB，传 false 不提供 */
  RouterLink?: Component | false
  /** RouterView 替身；默认空 div，传 false 不提供 */
  RouterView?: Component | false
}

/** 构造 vue-router 模块的常用 mock 形状（useRoute/useRouter/RouterLink/RouterView） */
export const mockRouter = (options: MockRouterOptions = {}) => {
  const push = options.push ?? vi.fn()
  const replace = options.replace ?? vi.fn()
  const fallbackRoute: MockRoute = {
    name: "Home",
    path: "/",
    fullPath: "/",
    query: {},
    params: {},
    meta: {},
  }
  const resolveRoute = (): MockRoute => {
    if (!options.route) return fallbackRoute
    return typeof options.route === "function" ? options.route() : options.route
  }
  const currentRoute =
    options.currentRoute ??
    ({
      get value() {
        const route = resolveRoute()
        return { name: route.name, path: route.path, fullPath: route.fullPath }
      },
    } as { value: Record<string, unknown> })
  const router = {
    push,
    replace,
    currentRoute,
    go: vi.fn(),
    back: vi.fn(),
    ...options.router,
  }
  return {
    useRouter: () => router,
    useRoute: () => resolveRoute(),
    RouterLink: options.RouterLink === false ? undefined : (options.RouterLink ?? ROUTER_LINK_STUB),
    RouterView:
      options.RouterView === false ? undefined : (options.RouterView ?? { template: "<div />" }),
  }
}

/** 给 vi.mock("vue-router") 工厂用：保留 actual 导出，合并 mockRouter 的形状 */
export const mockRouterModule = async (
  importOriginal: () => Promise<unknown>,
  options: MockRouterOptions = {},
): Promise<Record<string, unknown>> => {
  const actual = (await importOriginal()) as Record<string, unknown>
  return { ...actual, ...mockRouter(options) }
}

/** 创建内存历史路由并跳到 initialPath、等待 isReady；适合真实路由交互用例 */
export const createTestRouter = async (
  routes: RouteRecordRaw[],
  initialPath = "/",
): Promise<Router> => {
  const { createMemoryHistory, createRouter } = await import("vue-router")
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(initialPath)
  await router.isReady()
  return router
}
