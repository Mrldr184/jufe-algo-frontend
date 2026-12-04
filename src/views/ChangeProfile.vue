<template>
  <BaseLayout>
    <div class="editProfile">
      <div
        class="avatar"
        :class="{ dragging: isDraggingAvatar }"
        title="点击或拖入图片更换头像"
        @click="avatarInput?.click()"
        @dragenter.prevent="isDraggingAvatar = true"
        @dragover.prevent="isDraggingAvatar = true"
        @dragleave.prevent="isDraggingAvatar = false"
        @drop.prevent="handleAvatarDrop"
      >
        <img :src="avatarPreview" alt="头像预览" @error="avatarLoadFailed = true" />
        <div class="avatar-overlay">拖入图片<br />或点击上传</div>
        <input
          ref="avatarInput"
          class="avatar-file-input"
          type="file"
          accept="image/*"
          @change="handleAvatarFileChange"
        />
      </div>
      <div class="info">
        <div class="title">修改个人资料</div>
        <div class="item avatar-url">
          <label>头像链接</label>
          <div class="avatar-url-control">
            <input type="url" placeholder="请输入头像图片链接" v-model.trim="formData.avatar" />
            <button type="button" class="clear-avatar" @click="formData.avatar = ''">
              默认头像
            </button>
          </div>
          <div class="hint">支持 http(s) 图片链接，留空则使用默认头像。</div>
        </div>
        <div class="item">
          <label>昵称</label>
          <input type="text" placeholder="请输入昵称" v-model="formData.name" />
        </div>
        <div class="item">
          <label>邮箱</label>
          <input type="text" placeholder="Email" v-model="formData.email" />
        </div>
        <div class="item email-enabled">
          <label>邮件通知</label>
          <div class="switch" :class="{ active: emailEnabled }" @click="handleEmailToggle">
            <div class="slider"></div>
          </div>
          <span class="email-hint">{{ emailEnabled ? "已开启" : "已关闭" }}</span>
        </div>
        <div class="title password-title">修改密码</div>
        <div class="item">
          <label>旧密码</label>
          <input type="password" placeholder="请输入旧密码" v-model="passwordForm.oldPassword" />
        </div>
        <div class="item">
          <label>新密码</label>
          <input type="password" placeholder="请输入新密码" v-model="passwordForm.newPassword" />
        </div>
        <div class="item">
          <label>确认密码</label>
          <input
            type="password"
            placeholder="请再次输入新密码"
            v-model="passwordForm.newPasswordConfirm"
          />
        </div>
        <div class="actions">
          <button @click="handleConfirm" :disabled="wait">确认</button>
          <button @click="handlePasswordConfirm" :disabled="wait">改密码</button>
          <button @click="handleCancel">返回</button>
        </div>
      </div>
    </div>
    <div class="addOj">
      <div class="info">
        <div class="title">绑定OJ账号</div>
        <div class="desc">
          目前支持以下平台绑定：AtCoder、洛谷、牛客、CodeForces、QOJ、力扣（中国站）。<br />
          如何填写用户名？<br />
          AtCoder: 填写用户名，例如您的主页是 https://atcoder.jp/users/AoralsFout，那么就填
          AoralsFout<br />
          LuoGu: 填写您的数字 UID 或洛谷用户名（填用户名保存时会自动解析为数字 UID）<br />
          牛客: 填写您的用户 ID，例如您的主页是
          https://ac.nowcoder.com/acm/contest/profile/978880410，那么就填 978880410<br />
          CodeForces: 填写您的用户名，例如您的主页是
          https://CodeForces.com/profile/AoralsFout，那么就填 AoralsFout<br />
          QOJ: 填写您的用户名，例如您的主页是 https://qoj.ac/user/profile/sanenchen，那么就填
          sanenchen<br />
          LeetCode（仅支持力扣中国站 leetcode.cn，不支持国际站 leetcode.com）: 填写您的主页
          userSlug，例如您的主页是 https://leetcode.cn/u/musing-i2hodesdmx/，那么就填
          musing-i2hodesdmx
        </div>
        <div class="item">
          <label>选择平台</label>
          <div class="select">
            <div class="selected">{{ selectedPlatformLabel }}</div>
            <div class="options">
              <div class="option" @click="ojData.platform = 'AtCoder'">AtCoder</div>
              <div class="option" @click="ojData.platform = 'LuoGu'">洛谷</div>
              <div class="option" @click="ojData.platform = 'NowCoder'">牛客</div>
              <div class="option" @click="ojData.platform = 'CodeForces'">CodeForces</div>
              <div class="option" @click="ojData.platform = 'QOJ'">QOJ</div>
              <div class="option" @click="ojData.platform = 'LeetCode'">力扣</div>
            </div>
          </div>
        </div>
        <div class="item">
          <label>{{
            ojData.platform === "NowCoder"
              ? "牛客学号"
              : ojData.platform === "LuoGu"
                ? "UID / 用户名"
                : ojData.platform === "LeetCode"
                  ? "力扣 userSlug"
                  : "用户名"
          }}</label>
          <div class="oj-username-control">
            <input
              type="text"
              :placeholder="
                ojData.platform === 'NowCoder'
                  ? '请输入牛客学号'
                  : ojData.platform === 'LuoGu'
                    ? '请输入洛谷数字 UID 或用户名'
                    : ojData.platform === 'LeetCode'
                      ? '请输入力扣中国站主页 userSlug'
                      : '请输入用户名'
              "
              v-model="ojData.username"
              @blur="handleOjUsernameBlur"
            />
            <AppButton
              v-if="isLuoGuPlatform"
              size="sm"
              type="button"
              :disabled="wait || luoguResolving"
              @click="resolveLuoGuUid(true)"
            >
              {{ luoguResolving ? "解析中…" : "解析 UID" }}
            </AppButton>
          </div>
        </div>
        <div class="oj-hint is-error" v-if="ojUsernameError">{{ ojUsernameError }}</div>
        <div class="oj-hint is-success" v-else-if="isLuoGuPlatform && luoguResolved">
          已解析为数字 UID：<strong>{{ luoguResolved.uid }}</strong
          >（保存时由服务端归一入库）
        </div>
        <div class="oj-hint is-error" v-else-if="isLuoGuPlatform && luoguResolveError">
          {{ luoguResolveError }}
        </div>
        <div class="actions">
          <button @click="handleOjConfirm" :disabled="wait">确认</button>
        </div>
      </div>
    </div>
    <div class="pluginSync" id="plugin-sync">
      <div class="info">
        <div class="title">浏览器同步插件</div>
        <div class="desc">
          洛谷 / QOJ
          的提交记录改由你在本机浏览器里同步：插件只用当前登录态读取本人提交，不会拿到账号密码，服务器也无需保存你的
          OJ 凭据。
        </div>
        <div class="plugin-install">
          <a class="plugin-install-link" :href="userscriptUrl" target="_blank" rel="noopener">
            安装 / 更新油猴脚本
          </a>
          <span class="plugin-install-hint">需先安装 Tampermonkey（油猴）扩展</span>
        </div>
        <ol class="plugin-steps">
          <li v-for="step in PLUGIN_INSTALL_STEPS" :key="step">{{ step }}</li>
        </ol>
        <div class="plugin-devices">
          <div class="plugin-devices-head">
            <span class="plugin-devices-title">已授权设备</span>
            <AppButton
              size="sm"
              type="button"
              :disabled="pluginLoading"
              @click="loadPluginAuthorizations"
            >
              {{ pluginLoading ? "加载中…" : "刷新" }}
            </AppButton>
          </div>
          <div v-if="pluginError" class="oj-hint is-error">{{ pluginError }}</div>
          <div v-else-if="pluginLoading && pluginAuthorizations.length === 0" class="plugin-empty">
            正在加载…
          </div>
          <div v-else-if="pluginAuthorizations.length === 0" class="plugin-empty">
            还没有授权设备。按上面三步完成后，这里会出现设备记录。
          </div>
          <div v-else class="plugin-device-list">
            <div v-for="item in pluginAuthorizations" :key="item.id" class="plugin-device">
              <div class="plugin-device-main">
                <div class="plugin-device-title">
                  <span class="plugin-device-platform">{{ item.platformLabel }}</span>
                  <span class="plugin-device-uid">{{ item.ojUid }}</span>
                  <span class="plugin-device-status" :class="`is-${item.status}`">
                    {{ pluginAuthorizationStatusLabel(item.status) }}
                  </span>
                </div>
                <div class="plugin-device-meta">
                  <span>插件版本 {{ item.clientVersion || "未知" }}</span>
                  <span>授权于 {{ formatPluginDate(item.acceptedAt) }}</span>
                  <span>到期 {{ formatPluginDate(item.expiresAt) }}</span>
                  <span>最近使用 {{ formatPluginDateTime(item.lastUsedAt, "未使用") }}</span>
                </div>
              </div>
              <AppButton
                v-if="item.status === 'active'"
                size="sm"
                variant="danger"
                type="button"
                :disabled="pluginRevokingId === item.id"
                @click="handlePluginRevoke(item)"
              >
                {{ pluginRevokingId === item.id ? "撤销中…" : "撤销" }}
              </AppButton>
            </div>
          </div>
          <div class="plugin-reauth">
            <AppButton
              size="sm"
              type="button"
              @click="showPluginReauthHint = !showPluginReauthHint"
            >
              重新授权
            </AppButton>
            <span v-if="showPluginReauthHint" class="plugin-reauth-hint">
              打开洛谷 / QOJ 页面 → 点插件悬浮窗「连接」→
              在弹窗里确认，即可生成新的设备授权；旧设备可在上方撤销。
            </span>
          </div>
        </div>
      </div>
    </div>
  </BaseLayout>
</template>
<script setup lang="ts">
import BaseLayout from "@/components/BaseLayout.vue"
import AppButton from "@/components/ui/AppButton.vue"
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { useRouter, useRoute } from "vue-router"
import API from "@/utils/api"
import type { UserProfileUpdateRequest as FormData } from "@/utils/api"
import Toast from "@/utils/toast"
import Link, { type platform } from "@/utils/link"
import { getPlatformLabel } from "@/utils/platform"
import {
  formatPluginDate,
  formatPluginDateTime,
  PLUGIN_INSTALL_STEPS,
  PLUGIN_USERSCRIPT_URL,
  pluginAuthorizationStatusLabel,
  type PluginAuthorizationInfo,
} from "@/utils/pluginSync"
import { useUserStore } from "@/stores/user"

const router = useRouter()
const route = useRoute()

const userStore = useUserStore()

// FE-03：硬刷新时 /auth/me 可能尚未返回、userStore.info 仍为 null。
// 旧代码在 setup 里直接读 userStore.info.userId，null 会抛错导致整页白屏；
// 这里先用安全默认值建表单，挂载后 await ensureInitialized() 再回填。
const oj = route.query.oj

const formData = ref<FormData>({
  userId: 0,
  name: "",
  email: "",
  avatar: "",
})

// 把 store 中的用户资料同步到表单（登录态就绪、或之后刷新资料时调用）。
const applyUserToForm = () => {
  const current = userStore.info
  if (!current) return
  formData.value = {
    userId: current.userId,
    name: current.name,
    email: current.email,
    avatar: current.avatar,
  }
  emailEnabled.value = current.emailEnabled ?? false
  ojData.value.userId = current.userId
}

const passwordForm = ref({
  oldPassword: "",
  newPassword: "",
  newPasswordConfirm: "",
})

const defaultAvatar = "/images/defaultAvatar.png"
const avatarLoadFailed = ref(false)
const isDraggingAvatar = ref(false)
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarPreview = computed(() => {
  if (!formData.value.avatar || avatarLoadFailed.value) {
    return defaultAvatar
  }
  return formData.value.avatar
})

watch(
  () => formData.value.avatar,
  () => {
    avatarLoadFailed.value = false
  },
)

const setAvatarFromFile = async (file?: File) => {
  if (!file) return

  if (!file.type.startsWith("image/")) {
    Toast.error("请拖入图片文件")
    return
  }

  if (file.size > 8 * 1024 * 1024) {
    Toast.error("图片不能超过 8MB")
    return
  }

  try {
    const imageUrl = URL.createObjectURL(file)
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = imageUrl
    })

    const size = 256
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("无法处理头像图片")

    const sourceSize = Math.min(image.naturalWidth, image.naturalHeight)
    const sourceX = (image.naturalWidth - sourceSize) / 2
    const sourceY = (image.naturalHeight - sourceSize) / 2

    ctx.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size)
    formData.value.avatar = canvas.toDataURL("image/webp", 0.86)
    URL.revokeObjectURL(imageUrl)
    Toast.success("头像已载入，点击确认后保存")
  } catch (error) {
    console.error(error)
    Toast.error("头像处理失败，请换一张图片试试")
  }
}

const handleAvatarDrop = async (event: DragEvent) => {
  isDraggingAvatar.value = false
  await setAvatarFromFile(event.dataTransfer?.files?.[0])
}

const handleAvatarFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  await setAvatarFromFile(input.files?.[0])
  input.value = ""
}

// 默认关闭，登录态就绪后由 applyUserToForm() 回填真实值。
const emailEnabled = ref(false)

const handleEmailToggle = async () => {
  const current = userStore.info
  if (!current) {
    Toast.error("登录状态已失效，请重新登录")
    return
  }
  const newValue = !emailEnabled.value
  const response = await API.user.profile.setEmailEnabled(current.userId, newValue)
  Toast.stdResponse(response)
  if (response.success) {
    emailEnabled.value = newValue
  }
}

const ojData = ref({
  userId: 0,
  platform: "" as platform,
  username: "",
})

switch (oj) {
  case "AtCoder":
    ojData.value.platform = "AtCoder"
    break
  case "luogu":
  case "LuoGu":
    ojData.value.platform = "LuoGu"
    break
  case "NowCoder":
    ojData.value.platform = "NowCoder"
    break
  case "CodeForces":
    ojData.value.platform = "CodeForces"
    break
  case "QOJ":
    ojData.value.platform = "QOJ"
    break
  case "LeetCode":
  case "leetcode":
    ojData.value.platform = "LeetCode"
    break
  default:
    ojData.value.platform = "AtCoder"
}

// 如果wait为true，则禁用按钮
const wait = ref<boolean>(false)

// F1：力扣要单独处理 input 的清洗与校验；B13：洛谷需要实时解析出数字 UID。
const ojUsernameError = ref("")
const luoguResolving = ref(false)
const luoguResolveError = ref("")
const luoguResolved = ref<{ uid: string; username: string } | null>(null)
const isLuoGuPlatform = computed(() => ojData.value.platform === "LuoGu")
const selectedPlatformLabel = computed(() => getPlatformLabel(ojData.value.platform) || "选择平台")

const resetOjHints = () => {
  ojUsernameError.value = ""
  luoguResolveError.value = ""
  luoguResolved.value = null
}

// 力扣：trim + 允许粘贴整条主页链接（自动提取 slug）+ 拦截国际站 + 校验字符集。
// 洛谷：纯数字 UID 零网络直通，其余查询参数交给后端 resolve-user。
const handleOjUsernameBlur = () => {
  if (ojData.value.platform === "LeetCode") {
    const parsed = Link.parseLeetCodeUsername(ojData.value.username)
    ojUsernameError.value = parsed.error
    if (!parsed.error) ojData.value.username = parsed.value
    return
  }
  if (isLuoGuPlatform.value) {
    void resolveLuoGuUid(false)
  }
}

const resolveLuoGuUid = async (showError: boolean) => {
  luoguResolveError.value = ""
  luoguResolved.value = null
  if (!isLuoGuPlatform.value) return
  const query = String(ojData.value.username || "").trim()
  if (!query) {
    if (showError) luoguResolveError.value = "请先输入洛谷数字 UID 或用户名"
    return
  }
  // 注意：这里不回写 ojData.username，避免触发 username watcher 把刚解析出的 UID 清掉；
  // 真正提交前 prepareOjUsername 会统一 trim。
  if (/^\d+$/.test(query)) {
    luoguResolved.value = { uid: query, username: query }
    return
  }
  luoguResolving.value = true
  try {
    const response = await API.core.spider.resolveLuoguUser(query)
    // 请求期间用户又改了输入：丢弃这次过期结果，避免提示串到别的用户名上。
    if (String(ojData.value.username || "").trim() !== query) return
    if (response.success && response.data?.uid) {
      luoguResolved.value = {
        uid: String(response.data.uid),
        username: response.data.username || query,
      }
    } else if (showError) {
      luoguResolveError.value = response.message || "解析失败，请确认洛谷用户名是否正确"
    }
  } finally {
    luoguResolving.value = false
  }
}

// 提交前统一清洗：力扣走专用解析并即时提示；其它平台至少 trim，空值不入库。
const prepareOjUsername = (): string | null => {
  if (ojData.value.platform === "LeetCode") {
    const parsed = Link.parseLeetCodeUsername(ojData.value.username)
    ojUsernameError.value = parsed.error
    if (parsed.error) return null
    ojData.value.username = parsed.value
    return parsed.value
  }
  const username = String(ojData.value.username || "").trim()
  if (!username) {
    ojUsernameError.value = "请输入用户名"
    return null
  }
  ojData.value.username = username
  return username
}

watch(
  () => ojData.value.platform,
  () => resetOjHints(),
)

watch(
  () => ojData.value.username,
  () => {
    ojUsernameError.value = ""
    luoguResolveError.value = ""
    luoguResolved.value = null
  },
)

const handleCancel = () => {
  router.push("/profile")
}

const handleConfirm = async () => {
  wait.value = true
  try {
    const response = await API.user.profile.update(formData.value)
    Toast.stdResponse(response)
  } finally {
    // BIZ-06：请求失败也要恢复按钮，避免永久禁用。
    wait.value = false
  }
}

const handlePasswordConfirm = async () => {
  const current = userStore.info
  if (!current) {
    Toast.error("登录状态已失效，请重新登录")
    return
  }
  wait.value = true
  try {
    const response = await API.user.profile.changePassword({
      userId: current.userId,
      oldPassword: passwordForm.value.oldPassword,
      newPassword: passwordForm.value.newPassword,
      newPasswordConfirm: passwordForm.value.newPasswordConfirm,
    })
    Toast.stdResponse(response)
    if (response.success) {
      passwordForm.value = {
        oldPassword: "",
        newPassword: "",
        newPasswordConfirm: "",
      }
    }
  } finally {
    // BIZ-06：请求失败也要恢复按钮。
    wait.value = false
  }
}

const handleOjConfirm = async () => {
  if (!prepareOjUsername()) return
  wait.value = true
  try {
    const response = await API.core.spider.set(ojData.value)
    Toast.stdResponse(response)
  } finally {
    // BIZ-06：请求失败也要恢复按钮。
    wait.value = false
  }
}

// ---------------- 浏览器同步插件（洛谷 / QOJ 阶段 2） ----------------
// 授权页由油猴脚本弹窗打开（/plugin/sync/authorize），这里只负责安装入口、
// 设备列表与撤销；后端接口见 docs/implementation_plan.md v5 §6.2。
const userscriptUrl = PLUGIN_USERSCRIPT_URL
const pluginAuthorizations = ref<PluginAuthorizationInfo[]>([])
const pluginLoading = ref(false)
const pluginError = ref("")
const pluginRevokingId = ref(0)
const showPluginReauthHint = ref(false)

const loadPluginAuthorizations = async () => {
  if (!userStore.info) return
  pluginLoading.value = true
  pluginError.value = ""
  try {
    const response = await API.user.plugin.listAuthorizations()
    if (response.success) {
      pluginAuthorizations.value = response.data
    } else {
      pluginError.value = response.message || "获取授权设备失败"
    }
  } finally {
    pluginLoading.value = false
  }
}

const handlePluginRevoke = async (item: PluginAuthorizationInfo) => {
  const confirmed = window.confirm(
    `确认撤销「${item.platformLabel} ${item.ojUid}」这台设备的插件授权吗？撤销后该浏览器需要重新连接才能继续同步。`,
  )
  if (!confirmed) return
  pluginRevokingId.value = item.id
  try {
    const response = await API.user.plugin.revoke({ authorizationId: item.id })
    Toast.stdResponse(response)
    if (response.success) await loadPluginAuthorizations()
  } finally {
    pluginRevokingId.value = 0
  }
}

onMounted(async () => {
  // 路由守卫已 await 过一次初始化；硬刷新/并发场景在这里兜底再等一次
  // （ensureInitialized 内部并发去重，不会重复请求 /auth/me）。
  await userStore.ensureInitialized()
  applyUserToForm()
  await loadPluginAuthorizations()
  // Profile 页「用浏览器插件同步」带 #plugin-sync 跳过来时，直接定位到插件卡片。
  if (route.hash === "#plugin-sync") {
    await nextTick()
    document.getElementById("plugin-sync")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
})
</script>
<style scoped>
.addOj,
.editProfile {
  margin: 0 auto;
  display: flex;
  flex-direction: row;
  gap: 20px;

  label {
    font-size: var(--text-base);
  }

  input {
    font-size: var(--text-base);
    outline: none;
    color: var(--text-default-color);
    border: 1px solid var(--divider-color);
    box-shadow: 0 0 0px 100px var(--background-color-1) inset;
    padding: 10px 20px;
    background-color: var(--background-color-1);
    border-radius: 6px;
  }

  input:focus {
    border: 1px solid var(--input-active-color);
  }

  button {
    width: 100px;
    height: 40px;
    color: var(--text-secondary-color);
    border: 1px solid var(--divider-color);
    background-color: var(--background-color-2);
    border-radius: var(--control-radius);
    cursor: pointer;
    font-family: inherit;
    font-size: var(--text-sm);
    font-weight: 800;
    line-height: 1;
    transition:
      background-color 0.2s ease,
      border-color 0.2s ease,
      color 0.2s ease,
      opacity 0.2s ease;
  }

  button:hover {
    color: white;
    border-color: var(--neon-cyan);
    background-color: var(--neon-cyan);
  }

  > .avatar {
    width: 200px;
    height: 200px;
    border-radius: 50%;
    overflow: hidden;
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    border: 2px dashed transparent;
    transition:
      border-color 0.2s,
      transform 0.2s;

    &.dragging {
      border-color: var(--input-active-color);
      transform: scale(1.03);
    }

    &:hover {
      .avatar-overlay {
        opacity: 1;
      }
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      -webkit-user-select: none;
      user-select: none;
      -webkit-user-drag: none;
    }

    .avatar-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      color: #fff;
      font-size: var(--text-sm);
      line-height: 1.6;
      background: rgba(0, 0, 0, 0.48);
      opacity: 0;
      transition: opacity 0.2s;
      pointer-events: none;
    }

    &.dragging .avatar-overlay {
      opacity: 1;
    }

    .avatar-file-input {
      display: none;
    }
  }

  > .info {
    display: flex;
    flex-direction: column;
    gap: 10px;

    > .title {
      font-size: var(--text-lg);
      font-weight: bold;
    }

    > .password-title {
      margin-top: 10px;
    }

    > .item {
      font-size: var(--text-base);
      display: flex;
      align-items: center;
      gap: 10px;

      > .oj-username-control {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      > .select {
        -webkit-user-select: none;
        user-select: none;
        position: relative;

        > .selected {
          background-color: var(--background-color-1);
          border-radius: 6px;
          border: 1px solid var(--divider-color);
          padding: 10px 20px;
          cursor: pointer;
        }

        > .options {
          background-color: var(--background-color-1);
          border-radius: 6px;
          border: 1px solid var(--divider-color);
          position: absolute;
          display: none;
          z-index: 10;

          &:hover {
            display: block;
          }

          > .option {
            padding: 10px 20px;
            cursor: pointer;

            &:hover {
              background-color: var(--background-color-2);
            }
          }
        }

        > .selected:hover + .options {
          display: block;
        }
      }
    }

    > .avatar-url {
      align-items: flex-start;
      flex-direction: column;

      > .avatar-url-control {
        display: flex;
        gap: 10px;
        align-items: center;
        width: 100%;

        > input {
          width: min(420px, 60vw);
        }

        > .clear-avatar {
          width: 100px;
          flex-shrink: 0;
        }
      }

      > .hint {
        color: var(--text-light-color);
        font-size: var(--text-sm);
      }
    }

    > .desc {
      font-size: var(--text-sm);
      color: var(--text-light-color);
    }

    > .oj-hint {
      font-size: var(--text-sm);
      color: var(--text-light-color);

      &.is-error {
        color: var(--ds-control-danger);
      }

      &.is-success {
        color: var(--ds-control-primary);
      }
    }

    > .actions {
      display: flex;
      flex-direction: row-reverse;
      gap: 10px;
    }

    > .email-enabled {
      display: flex;
      align-items: center;
      gap: 12px;

      > .switch {
        position: relative;
        width: 44px;
        height: 24px;
        background-color: var(--divider-color);
        border-radius: 12px;
        cursor: pointer;
        transition: background-color 0.3s;

        &.active {
          background-color: var(--success-color, #4caf50);
        }

        > .slider {
          position: absolute;
          top: 2px;
          left: 2px;
          width: 20px;
          height: 20px;
          background-color: white;
          border-radius: 50%;
          transition: transform 0.3s;
        }

        &.active > .slider {
          transform: translateX(20px);
        }
      }

      > .email-hint {
        font-size: var(--text-sm);
        color: var(--text-light-color);
      }
    }
  }
}

.editProfile {
  margin-top: 32px;
}

.pluginSync {
  width: min(100% - 28px, 720px);
  margin: 24px auto 0;
  color: var(--text-default-color);

  > .info {
    display: flex;
    flex-direction: column;
    gap: 10px;

    > .title {
      font-size: var(--text-lg);
      font-weight: bold;
    }

    > .desc {
      font-size: var(--text-sm);
      line-height: 1.7;
      color: var(--text-light-color);
      overflow-wrap: anywhere;
    }
  }

  .plugin-install {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;

    > .plugin-install-link {
      font-size: var(--text-base);
      color: var(--neon-cyan);
      text-decoration: underline;
      overflow-wrap: anywhere;
    }

    > .plugin-install-hint {
      font-size: var(--text-xs);
      color: var(--text-light-color);
    }
  }

  .plugin-steps {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--text-sm);
    line-height: 1.7;
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }

  .plugin-devices {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border: 1px solid var(--divider-color);
    border-radius: 6px;
    background-color: var(--background-color-2);
  }

  .plugin-devices-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;

    > .plugin-devices-title {
      font-size: var(--text-base);
      font-weight: 600;
    }
  }

  .plugin-empty {
    font-size: var(--text-sm);
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }

  .plugin-device-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .plugin-device {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid var(--divider-color);
    border-radius: 6px;
    background-color: var(--background-color-1);

    > .plugin-device-main {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      flex: 1 1 260px;
    }
  }

  .plugin-device-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;

    > .plugin-device-platform {
      font-size: var(--text-base);
      font-weight: 600;
    }

    > .plugin-device-uid {
      font-size: var(--text-sm);
      color: var(--text-light-color);
      overflow-wrap: anywhere;
    }

    > .plugin-device-status {
      font-size: var(--text-xs);
      padding: 1px 8px;
      border-radius: 999px;
      border: 1px solid var(--divider-color);

      &.is-active {
        color: var(--ds-control-primary);
        border-color: var(--ds-control-primary);
      }

      &.is-expired {
        color: var(--text-light-color);
      }

      &.is-revoked {
        color: var(--ds-control-danger);
        border-color: var(--ds-control-danger);
      }
    }
  }

  .plugin-device-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    font-size: var(--text-xs);
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }

  .plugin-reauth {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;

    > .plugin-reauth-hint {
      flex: 1 1 240px;
      font-size: var(--text-xs);
      line-height: 1.6;
      color: var(--text-light-color);
      overflow-wrap: anywhere;
    }
  }
}

@media (max-width: 900px) {
  .editProfile,
  .addOj {
    width: min(100% - 28px, 720px);
    align-items: flex-start;
  }

  .editProfile {
    margin-top: 24px;
  }

  .addOj {
    margin-top: 24px;
  }

  .addOj > .info,
  .editProfile > .info {
    width: 100%;
  }

  .addOj > .info > .item,
  .editProfile > .info > .item {
    width: 100%;
  }

  .addOj > .info > .item > label,
  .editProfile > .info > .item > label {
    width: 88px;
    flex-shrink: 0;
  }

  .addOj input,
  .editProfile input {
    min-width: 0;
    flex: 1;
  }

  .editProfile > .info > .avatar-url > .avatar-url-control > input {
    width: auto;
  }
}

@media (max-width: 640px) {
  .editProfile,
  .addOj {
    width: min(100% - 20px, 520px);
    flex-direction: column;
    gap: 18px;
  }

  .editProfile {
    align-items: center;
  }

  .editProfile > .avatar {
    width: 156px;
    height: 156px;
  }

  .editProfile > .info > .title,
  .addOj > .info > .title {
    font-size: var(--text-lg);
  }

  .addOj > .info > .item,
  .editProfile > .info > .item {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }

  .addOj > .info > .item > label,
  .editProfile > .info > .item > label {
    width: auto;
  }

  .addOj input,
  .editProfile input,
  .addOj > .info > .item > .select,
  .addOj > .info > .item > .select > .selected {
    width: 100%;
    box-sizing: border-box;
  }

  .addOj > .info > .item > .select > .options {
    width: 100%;
  }

  .editProfile > .info > .avatar-url > .avatar-url-control {
    align-items: stretch;
    flex-direction: column;
  }

  .editProfile > .info > .avatar-url > .avatar-url-control > input,
  .editProfile > .info > .avatar-url > .avatar-url-control > .clear-avatar {
    width: 100%;
  }

  .editProfile > .info > .email-enabled {
    align-items: center;
    flex-direction: row;
  }

  .addOj > .info > .actions,
  .editProfile > .info > .actions {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    width: 100%;
  }

  .addOj button,
  .editProfile button {
    width: 100%;
    height: 36px;
  }

  .addOj > .info > .desc {
    font-size: var(--text-xs);
    line-height: 1.75;
    overflow-wrap: anywhere;
  }
}

@media (max-width: 430px) {
  .editProfile,
  .addOj {
    width: min(100% - 16px, 390px);
    gap: 14px;
  }

  .editProfile {
    margin-top: 18px;
  }

  .addOj {
    margin-top: 18px;
  }

  .editProfile > .avatar {
    width: 132px;
    height: 132px;
  }

  .editProfile > .avatar .avatar-overlay {
    font-size: var(--text-xs);
  }

  .addOj,
  .editProfile {
    label,
    input {
      font-size: var(--text-sm);
    }

    input {
      padding: 9px 12px;
    }
  }

  .editProfile > .info > .title,
  .addOj > .info > .title {
    font-size: var(--text-base);
  }

  .editProfile > .info > .hint,
  .editProfile > .info > .avatar-url > .hint {
    font-size: var(--text-xs);
  }

  .editProfile > .info > .password-title {
    margin-top: 4px;
  }

  .addOj > .info > .item > .select > .selected,
  .addOj > .info > .item > .select > .options > .option {
    padding: 9px 12px;
  }
}

@media (max-width: 640px) {
  .pluginSync {
    width: min(100% - 20px, 520px);
    margin-top: 18px;
  }

  .plugin-device {
    flex-direction: column;
    align-items: stretch;
  }

  .plugin-device > .app-button {
    width: 100%;
  }

  .plugin-devices-head > .app-button,
  .plugin-reauth > .app-button {
    width: 100%;
  }
}

@media (max-width: 430px) {
  .pluginSync {
    width: min(100% - 16px, 390px);
  }

  .plugin-device-meta {
    flex-direction: column;
    gap: 2px;
  }
}
</style>
