<template>
  <div class="settings">
    <nav class="subnav" aria-label="我的资料分组">
      <RouterLink
        :class="{ on: activeSection === 'account' }"
        :aria-current="activeSection === 'account' ? 'page' : undefined"
        :to="{ hash: '#sec-account' }"
        @click="goSection('account')"
        >账号信息</RouterLink
      >
      <RouterLink
        :class="{ on: activeSection === 'org' }"
        :aria-current="activeSection === 'org' ? 'page' : undefined"
        :to="{ hash: '#sec-org' }"
        @click="goSection('org')"
        >学籍与班级</RouterLink
      >
      <RouterLink
        v-if="!isTeacher"
        :class="{ on: activeSection === 'oj' }"
        :aria-current="activeSection === 'oj' ? 'page' : undefined"
        :to="{ hash: '#sec-oj' }"
        @click="goSection('oj')"
        >OJ 账号绑定</RouterLink
      >
      <RouterLink
        :class="{ on: activeSection === 'safe' }"
        :aria-current="activeSection === 'safe' ? 'page' : undefined"
        :to="{ hash: '#sec-safe' }"
        @click="goSection('safe')"
        >安全</RouterLink
      >
      <RouterLink
        :class="{ on: activeSection === 'pref' }"
        :aria-current="activeSection === 'pref' ? 'page' : undefined"
        :to="{ hash: '#sec-pref' }"
        @click="goSection('pref')"
        >偏好</RouterLink
      >
      <RouterLink
        :class="{ on: activeSection === 'priv' }"
        :aria-current="activeSection === 'priv' ? 'page' : undefined"
        :to="{ hash: '#sec-priv' }"
        @click="goSection('priv')"
        >隐私</RouterLink
      >
    </nav>

    <div class="stack">
      <!-- 账号信息：默认只读，点「编辑」展开昵称 / 邮箱 / 头像编辑 -->
      <section id="sec-account" class="card">
        <div class="card-h">
          <div class="card-t">账号信息</div>
          <div class="r">
            <a
              class="link"
              @click.prevent="accountEditing ? closeAccountEdit() : openAccountEdit()"
            >
              {{ accountEditing ? "取消" : "编辑" }}
            </a>
          </div>
        </div>
        <div class="form">
          <div class="frow">
            <span class="lb">用户名</span>
            <span class="val">
              <span class="ellipsis" :title="me?.username || ''">{{ me?.username || "—" }}</span>
              <span class="ro">只读</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">姓名</span>
            <span class="val">
              <span class="ellipsis">{{ me?.name || "—" }}</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">团队</span>
            <span class="val">
              <span class="ellipsis" :title="teamDisplay">{{ teamDisplay }}</span>
              <router-link class="link" :to="teamLink">{{ teamLinkText }}</router-link>
            </span>
          </div>
        </div>

        <div v-if="accountEditing" class="card-b account-edit">
          <div class="avatar-row">
            <div
              class="avatar-preview"
              :class="{ dragging: isDraggingAvatar }"
              title="点击或拖入图片更换头像"
              @click="avatarInput?.click()"
              @dragenter.prevent="isDraggingAvatar = true"
              @dragover.prevent="isDraggingAvatar = true"
              @dragleave.prevent="isDraggingAvatar = false"
              @drop.prevent="handleAvatarDrop"
            >
              <img :src="avatarPreview" alt="头像预览" @error="avatarLoadFailed = true" />
              <input
                id="profile-avatar-file"
                ref="avatarInput"
                class="avatar-file-input"
                type="file"
                name="avatarFile"
                accept="image/*"
                aria-label="上传头像文件"
                @change="handleAvatarFileChange"
              />
            </div>
            <div class="avatar-fields">
              <div class="frow frow-edit">
                <label class="lb" for="profile-avatar-url">头像链接</label>
                <span class="val">
                  <input
                    id="profile-avatar-url"
                    v-model.trim="formData.avatar"
                    class="inp"
                    name="avatar"
                    type="url"
                    placeholder="支持 http(s) 图片链接，留空使用默认头像"
                  />
                </span>
              </div>
              <div class="avatar-tools">
                <AppButton size="sm" @click="formData.avatar = ''">使用默认头像</AppButton>
                <span class="muted">点击左侧头像或拖入本地图片（≤8MB），自动压缩到 256px</span>
              </div>
            </div>
          </div>
          <div class="edit-rows">
            <div class="frow frow-edit">
              <label class="lb" for="profile-name">昵称</label>
              <span class="val">
                <input
                  id="profile-name"
                  v-model="formData.name"
                  class="inp"
                  name="name"
                  type="text"
                  placeholder="请输入昵称"
                />
              </span>
            </div>
            <div class="frow frow-edit">
              <label class="lb" for="profile-email">邮箱</label>
              <span class="val">
                <input
                  id="profile-email"
                  v-model="formData.email"
                  class="inp"
                  name="email"
                  type="email"
                  placeholder="Email"
                />
              </span>
            </div>
          </div>
          <div class="edit-actions">
            <AppButton variant="primary" size="sm" :disabled="savingAccount" @click="saveAccount">
              {{ savingAccount ? "保存中…" : "保存" }}
            </AppButton>
            <AppButton size="sm" :disabled="savingAccount" @click="closeAccountEdit"
              >取消</AppButton
            >
          </div>
        </div>
      </section>

      <!-- 学籍与班级：二期只读字段，来自 /auth/me（认领时从名单带出；教师/管理员可空） -->
      <section id="sec-org" class="card">
        <div class="card-h">
          <div class="card-t">学籍与班级</div>
          <div class="card-s">来自教务处 / 选班名单</div>
          <div class="r"><span class="ro">只读</span></div>
        </div>
        <div v-if="hasOrgRecord" class="form">
          <div class="frow">
            <span class="lb">学号</span>
            <span class="val">
              <span class="ellipsis num" :title="orgStudentNo">{{ orgStudentNo || "—" }}</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">学院</span>
            <span class="val">
              <span class="ellipsis" :title="orgCollege">{{ orgCollege || "—" }}</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">专业</span>
            <span class="val">
              <span class="ellipsis" :title="orgMajor">{{ orgMajor || "—" }}</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">行政班</span>
            <span class="val">
              <span class="ellipsis" :title="orgClassName">{{ orgClassName || "待补录" }}</span>
            </span>
          </div>
          <div class="frow">
            <span class="lb">选班班</span>
            <span class="val">
              <span class="ellipsis" :title="orgElectiveClassName">{{
                orgElectiveClassName || "待补录"
              }}</span>
            </span>
          </div>
        </div>
        <EmptyState v-else icon="inbox" title="暂无学籍信息" :description="orgEmptyDescription" />
      </section>

      <!-- OJ 账号绑定：6 行列表，行内绑定 / 换绑 / 解绑；教师账号无 OJ，不显示绑定入口 -->
      <template v-if="!isTeacher">
        <LoadingState v-if="ojLoading && !ojLoaded" id="sec-oj" title="OJ 账号绑定" />
        <section v-else id="sec-oj" class="card">
          <div class="card-h">
            <div class="card-t">OJ 账号绑定</div>
            <div v-if="!ojError" class="card-s">已绑定 {{ boundCount }} / 6</div>
            <div v-if="!ojError" class="r">
              <AppButton size="sm" :disabled="syncingAll || ojLoading" @click="syncAll">
                {{ syncingAll ? "同步中…" : "全部同步" }}
              </AppButton>
            </div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="ojError"
              title="OJ 绑定加载失败"
              :message="ojError"
              @retry="loadOjData"
            />
            <template v-else>
              <div class="ojl oh">
                <span></span>
                <span>平台</span>
                <span>用户名</span>
                <span class="ojv">AC</span>
                <span class="ojs">上次同步</span>
                <span>状态</span>
                <span></span>
              </div>
              <div v-for="row in ojRows" :key="row.platform" class="ojl">
                <i class="pdot" :data-platform="row.platform" aria-hidden="true"></i>
                <span class="ojn">{{ row.label }}</span>
                <span
                  v-if="row.bound && editingPlatform !== row.platform"
                  class="oju"
                  :title="'@' + row.username"
                  >@{{ row.username }}</span
                >
                <span v-else-if="editingPlatform === row.platform" class="oju">
                  <input
                    :id="'profile-oj-rebind-' + row.platform"
                    v-model="rebindInput"
                    class="oj-input"
                    name="ojUsername"
                    :aria-label="row.label + ' 新用户名'"
                    placeholder="请输入新的用户名"
                    @keydown.enter.prevent="submitBind(row)"
                  />
                </span>
                <span v-else class="oju">
                  <input
                    :id="'profile-oj-bind-' + row.platform"
                    v-model="bindInputs[row.platform]"
                    class="oj-input"
                    name="ojUsername"
                    :data-oj-input="row.platform"
                    :aria-label="placeholderOf(row.platform)"
                    :placeholder="placeholderOf(row.platform)"
                    @keydown.enter.prevent="submitBind(row)"
                  />
                </span>
                <span class="ojv">{{ row.acText }}</span>
                <span class="ojs hide-640">{{ row.lastSyncText }}</span>
                <span class="st" :class="row.stateCls" :title="row.stateTitle || undefined">{{
                  row.stateText
                }}</span>
                <span class="oja">
                  <template v-if="row.bound">
                    <template v-if="unbindConfirmPlatform === row.platform">
                      <AppButton
                        size="sm"
                        variant="danger"
                        :disabled="savingPlatform === row.platform"
                        @click="confirmUnbind(row)"
                      >
                        {{ savingPlatform === row.platform ? "解绑中…" : "确认解绑" }}
                      </AppButton>
                      <a class="link" @click.prevent="cancelUnbind">取消</a>
                    </template>
                    <template v-else-if="editingPlatform === row.platform">
                      <AppButton
                        size="sm"
                        variant="primary"
                        :disabled="savingPlatform === row.platform"
                        @click="submitBind(row)"
                      >
                        {{ savingPlatform === row.platform ? "保存中…" : "保存" }}
                      </AppButton>
                      <AppButton
                        size="sm"
                        :disabled="savingPlatform === row.platform"
                        @click="cancelRebind"
                        >取消</AppButton
                      >
                    </template>
                    <template v-else>
                      <AppButton size="sm" :disabled="!!savingPlatform" @click="startRebind(row)"
                        >换绑</AppButton
                      >
                      <AppButton
                        size="sm"
                        variant="danger"
                        :disabled="!!savingPlatform"
                        @click="requestUnbind(row)"
                        >解绑</AppButton
                      >
                    </template>
                  </template>
                  <template v-else>
                    <AppButton
                      size="sm"
                      variant="primary"
                      :disabled="savingPlatform === row.platform"
                      @click="submitBind(row)"
                    >
                      {{ savingPlatform === row.platform ? "绑定中…" : "绑定" }}
                    </AppButton>
                  </template>
                </span>
              </div>
            </template>
          </div>
        </section>
      </template>

      <!-- 安全 / 偏好 / 隐私：合成一张卡，三行默认折叠 -->
      <section class="card folds">
        <div id="sec-safe" class="fold" :class="{ open: openSections.safe }">
          <button
            type="button"
            class="fold-h"
            :aria-expanded="openSections.safe"
            @click="toggleSection('safe')"
          >
            <span class="card-t">安全</span>
            <span class="card-s">密码与登录设备</span>
            <font-awesome-icon
              icon="fa-solid fa-chevron-down"
              class="ico chev"
              aria-hidden="true"
            />
          </button>
          <div class="fold-b">
            <div class="fold-sub">
              <div class="fold-sub-t">修改密码</div>
              <!-- 三个密码框放进 form（浏览器扩展/密码管理器要求）；Enter 只阻止默认提交，不改原按钮逻辑 -->
              <form class="password-form" aria-label="修改密码" @submit.prevent>
                <div class="frow frow-edit">
                  <label class="lb" for="profile-old-password">旧密码</label>
                  <span class="val">
                    <input
                      id="profile-old-password"
                      v-model="passwordForm.oldPassword"
                      class="inp"
                      name="currentPassword"
                      type="password"
                      autocomplete="current-password"
                      aria-label="旧密码"
                      placeholder="请输入旧密码"
                    />
                  </span>
                </div>
                <div class="frow frow-edit">
                  <label class="lb" for="profile-new-password">新密码</label>
                  <span class="val">
                    <input
                      id="profile-new-password"
                      v-model="passwordForm.newPassword"
                      class="inp"
                      name="newPassword"
                      type="password"
                      autocomplete="new-password"
                      aria-label="新密码"
                      placeholder="请输入新密码"
                    />
                  </span>
                </div>
                <div class="frow frow-edit">
                  <label class="lb" for="profile-new-password-confirm">确认密码</label>
                  <span class="val">
                    <input
                      id="profile-new-password-confirm"
                      v-model="passwordForm.newPasswordConfirm"
                      class="inp"
                      name="newPasswordConfirm"
                      type="password"
                      autocomplete="new-password"
                      aria-label="确认密码"
                      placeholder="请再次输入新密码"
                    />
                  </span>
                </div>
                <div class="fold-actions">
                  <AppButton
                    variant="primary"
                    size="sm"
                    :disabled="savingPassword"
                    @click="handlePasswordConfirm"
                  >
                    {{ savingPassword ? "修改中…" : "改密码" }}
                  </AppButton>
                </div>
              </form>
            </div>

            <div v-if="!isTeacher" id="plugin-sync" class="fold-sub">
              <div class="fold-sub-t">浏览器同步插件</div>
              <p class="muted fold-desc">
                洛谷 / QOJ
                的提交记录改由你在本机浏览器里同步：插件只用当前登录态读取本人提交，不会拿到账号密码，服务器也无需保存你的
                OJ 凭据。
              </p>
              <div class="plugin-install">
                <a class="link" :href="userscriptUrl" target="_blank" rel="noopener"
                  >安装 / 更新油猴脚本</a
                >
                <span class="muted">需先安装 Tampermonkey（油猴）扩展</span>
              </div>
              <ol class="plugin-steps muted">
                <li v-for="step in PLUGIN_INSTALL_STEPS" :key="step">{{ step }}</li>
              </ol>
              <div class="plugin-devices">
                <div class="plugin-devices-head">
                  <span class="fold-sub-t">已授权设备</span>
                  <AppButton size="sm" :disabled="pluginLoading" @click="loadPluginAuthorizations">
                    {{ pluginLoading ? "加载中…" : "刷新" }}
                  </AppButton>
                </div>
                <ErrorState
                  v-if="pluginError"
                  title="授权设备加载失败"
                  :message="pluginError"
                  @retry="loadPluginAuthorizations"
                />
                <p v-else-if="pluginLoading && pluginAuthorizations.length === 0" class="muted">
                  正在加载…
                </p>
                <p v-else-if="pluginAuthorizations.length === 0" class="muted">
                  还没有授权设备。按上面三步完成后，这里会出现设备记录。
                </p>
                <div v-else class="plugin-device-list">
                  <div v-for="item in pluginAuthorizations" :key="item.id" class="plugin-device">
                    <div class="plugin-device-main">
                      <div class="plugin-device-line">
                        <span class="plugin-device-name">{{ item.platformLabel }}</span>
                        <span class="plugin-device-uid">{{ item.ojUid }}</span>
                        <span class="st" :class="pluginStatusClass(item.status)">{{
                          pluginAuthorizationStatusLabel(item.status)
                        }}</span>
                      </div>
                      <div class="plugin-device-meta">
                        <span>插件版本 {{ item.clientVersion || "未知" }}</span>
                        <span>授权于 {{ formatPluginDate(item.acceptedAt) }}</span>
                        <span>到期 {{ formatPluginDate(item.expiresAt) }}</span>
                        <span>最近使用 {{ formatPluginDateTime(item.lastUsedAt, "未使用") }}</span>
                      </div>
                    </div>
                    <template v-if="item.status === 'active'">
                      <template v-if="pluginRevokeConfirmId === item.id">
                        <AppButton
                          size="sm"
                          variant="danger"
                          :disabled="pluginRevokingId === item.id"
                          @click="handlePluginRevoke(item)"
                        >
                          {{ pluginRevokingId === item.id ? "撤销中…" : "确认撤销" }}
                        </AppButton>
                        <AppButton
                          size="sm"
                          :disabled="pluginRevokingId === item.id"
                          @click="pluginRevokeConfirmId = 0"
                          >取消</AppButton
                        >
                      </template>
                      <AppButton
                        v-else
                        size="sm"
                        variant="danger"
                        @click="pluginRevokeConfirmId = item.id"
                        >撤销</AppButton
                      >
                    </template>
                  </div>
                </div>
                <div class="plugin-reauth">
                  <AppButton size="sm" @click="showPluginReauthHint = !showPluginReauthHint">
                    重新授权
                  </AppButton>
                  <span v-if="showPluginReauthHint" class="muted plugin-reauth-hint">
                    打开洛谷 / QOJ 页面 → 点插件悬浮窗「连接」→
                    在弹窗里确认，即可生成新的设备授权；旧设备可在上方撤销。
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div id="sec-pref" class="fold" :class="{ open: openSections.pref }">
          <button
            type="button"
            class="fold-h"
            :aria-expanded="openSections.pref"
            @click="toggleSection('pref')"
          >
            <span class="card-t">偏好</span>
            <span class="card-s">主题与通知</span>
            <font-awesome-icon
              icon="fa-solid fa-chevron-down"
              class="ico chev"
              aria-hidden="true"
            />
          </button>
          <div class="fold-b">
            <div class="setting-row">
              <div class="setting-main">
                <span class="setting-t">邮件通知</span>
                <span class="muted">同步完成、系统通知等消息会发送到你的邮箱</span>
              </div>
              <span
                class="switch"
                :class="{ on: emailEnabled }"
                role="switch"
                :aria-checked="emailEnabled"
                :aria-disabled="changingEmail"
                :aria-label="emailEnabled ? '关闭邮件通知' : '开启邮件通知'"
                tabindex="0"
                @click="handleEmailToggle"
                @keydown.enter.prevent="handleEmailToggle"
                @keydown.space.prevent="handleEmailToggle"
              >
                <span class="switch-knob"></span>
              </span>
              <span class="muted switch-state">{{ emailEnabled ? "已开启" : "已关闭" }}</span>
            </div>
            <div class="setting-row">
              <div class="setting-main">
                <span class="setting-t">主题</span>
                <span class="muted">在左侧栏底部切换：系统 / 白天 / 夜间 / 酱菜红</span>
              </div>
            </div>
          </div>
        </div>

        <div id="sec-priv" class="fold" :class="{ open: openSections.priv }">
          <button
            type="button"
            class="fold-h"
            :aria-expanded="openSections.priv"
            @click="toggleSection('priv')"
          >
            <span class="card-t">隐私</span>
            <span class="card-s">资料与提交可见性</span>
            <font-awesome-icon
              icon="fa-solid fa-chevron-down"
              class="ico chev"
              aria-hidden="true"
            />
          </button>
          <div class="fold-b">
            <p class="muted fold-desc">
              本系统为报名制校内训练平台：账号资料与刷题数据默认对全组可见，用于训练统计与排行榜；暂不提供按人设置资料可见性的能力。
            </p>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import API from "@/utils/api"
import type {
  CoreStatisticPlatformPeriodItem,
  SpiderJobInfo,
  SpiderSyncStatusInfo,
  UserProfileUpdateRequest as FormData,
} from "@/utils/api"
import Link from "@/utils/link"
import { getPlatformLabel, PLATFORM_ORDER } from "@/utils/platform"
import {
  formatPluginDate,
  formatPluginDateTime,
  isPluginPlatform,
  PLUGIN_INSTALL_STEPS,
  PLUGIN_USERSCRIPT_URL,
  pluginAuthorizationStatusLabel,
  type PluginAuthorizationInfo,
} from "@/utils/pluginSync"
import { formatSyncTimestamp } from "@/utils/syncTime"
import Toast from "@/utils/toast"
import type { platform } from "@/utils/type"
import { useUserStore } from "@/stores/user"

const route = useRoute()
const userStore = useUserStore()

const me = computed(() => userStore.info)
const userId = computed(() => Number(userStore.userId || 0))

const DEFAULT_AVATAR = "/images/defaultAvatar.png"
const userscriptUrl = PLUGIN_USERSCRIPT_URL

type SectionKey = "account" | "org" | "oj" | "safe" | "pref" | "priv"

const SECTION_IDS: Record<SectionKey, string> = {
  account: "sec-account",
  org: "sec-org",
  oj: "sec-oj",
  safe: "sec-safe",
  pref: "sec-pref",
  priv: "sec-priv",
}

const activeSection = ref<SectionKey>("account")
const openSections = ref({ safe: false, pref: false, priv: false })

// ---------------- 账号信息 ----------------
const avatarLoadFailed = ref(false)
const isDraggingAvatar = ref(false)
const avatarInput = ref<HTMLInputElement | null>(null)

const formData = ref<FormData>({ userId: 0, name: "", email: "", avatar: "" })

const avatarPreview = computed(() => {
  if (!formData.value.avatar || avatarLoadFailed.value) return DEFAULT_AVATAR
  return formData.value.avatar
})

watch(
  () => formData.value.avatar,
  () => {
    avatarLoadFailed.value = false
  },
)

/** 本地图片：居中裁方 + 缩到 256px + webp，避免把 8MB 原图塞进资料接口 */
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
  const imageUrl = URL.createObjectURL(file)
  try {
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
    Toast.success("头像已载入，点击保存后生效")
  } catch {
    Toast.error("头像处理失败，请换一张图片试试")
  } finally {
    URL.revokeObjectURL(imageUrl)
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

const accountEditing = ref(false)
const savingAccount = ref(false)

const applyUserToForm = () => {
  const current = me.value
  if (!current) return
  formData.value = {
    userId: current.userId,
    name: current.name,
    email: current.email,
    avatar: current.avatar,
  }
}

const openAccountEdit = () => {
  applyUserToForm()
  avatarLoadFailed.value = false
  accountEditing.value = true
}

const closeAccountEdit = () => {
  if (savingAccount.value) return
  accountEditing.value = false
  applyUserToForm()
}

const saveAccount = async () => {
  if (savingAccount.value) return
  const name = formData.value.name.trim()
  const email = formData.value.email.trim()
  if (!name) {
    Toast.error("请输入昵称")
    return
  }
  if (!email) {
    Toast.error("请输入邮箱")
    return
  }
  savingAccount.value = true
  try {
    const response = await API.user.profile.update({ ...formData.value, name, email })
    Toast.stdResponse(response)
    if (response.success) accountEditing.value = false
  } finally {
    savingAccount.value = false
  }
}

// ---------------- 学籍与班级（二期只读，来自 /auth/me） ----------------
// 旧「所属组 / 团队」来自已下线的 groups 模型（B1 迁移 0007），团队信息等 F2 团队页接入后再展示。
const isTeacher = computed(() => userStore.isTeacher)
const org = computed(() => userStore.authUser)

const orgStudentNo = computed(() => {
  const id10 = String(org.value?.studentId10 || "").trim()
  const id7 = String(org.value?.studentId7 || "").trim()
  if (id10 && id7) return `${id10}（7 位 ${id7}）`
  return id10 || id7
})
const orgCollege = computed(() => String(org.value?.classCollege || "").trim())
const orgMajor = computed(() => String(org.value?.classMajor || "").trim())
const orgClassName = computed(() => String(org.value?.className || "").trim())
const orgElectiveClassName = computed(() => String(org.value?.electiveClassName || "").trim())
const hasOrgRecord = computed(
  () =>
    Boolean(orgStudentNo.value) ||
    Boolean(orgCollege.value) ||
    Boolean(orgMajor.value) ||
    Boolean(orgClassName.value) ||
    Boolean(orgElectiveClassName.value),
)
const orgEmptyDescription = computed(() =>
  isTeacher.value
    ? "教师账号不参与名单匹配，没有学号与班级信息。"
    : "名单尚未带出学号与班级；请确认认领时填写的姓名与学号，或联系管理员核对名单。",
)

// ---------------- 团队（二期申请制；F2：恢复资料页团队行） ----------------
// 旧 groups 模型已下线（B1 迁移 0007），当前团队改由 /user/team/my（申请制）读取。
const teamId = ref(0)
const teamName = ref("")
const teamDisplay = computed(
  () => teamName.value || (isTeacher.value ? "教师不参与团队" : "未加入团队"),
)
const teamLink = computed(() => (teamId.value > 0 ? "/teams/" + teamId.value : "/teams"))
const teamLinkText = computed(() => (teamId.value > 0 ? "团队主页 →" : "去团队页 →"))

const loadTeamInfo = async () => {
  const response = await API.user.team.my()
  if (!response.success) return
  teamId.value = Number(response.data.team?.id || 0)
  teamName.value = String(response.data.team?.name || "").trim()
}

// ---------------- OJ 账号绑定 ----------------
interface OjRow {
  platform: platform
  label: string
  bound: boolean
  username: string
  acText: string
  lastSyncText: string
  stateCls: "ok" | "wait" | "none" | "bad"
  stateText: string
  stateTitle: string
}

const ojLoading = ref(true)
const ojLoaded = ref(false)
const ojError = ref("")
const spiderStatuses = ref<SpiderSyncStatusInfo[]>([])
const platformPeriods = ref<CoreStatisticPlatformPeriodItem[]>([])
const periodLoaded = ref(false)
const bindInputs = ref<Record<string, string>>({})
const editingPlatform = ref<platform | "">("")
const rebindInput = ref("")
const unbindConfirmPlatform = ref<platform | "">("")
const savingPlatform = ref<platform | "">("")
const syncingAll = ref(false)

/**
 * 绑定真相源：userStore.info.spiders（refreshProfile 后）或 links 非空。
 * spider.status 只用来补「已绑定行」的同步状态，不能拿它判断是否绑定：
 * 未绑定平台也可能返回一条 never 状态的占位记录。
 */
const boundPlatformMap = computed(() => {
  const map = new Map<string, string>()
  const spiders = me.value?.spiders || []
  spiders.forEach((item) => {
    const key = String(item.platform || "").trim()
    if (key) map.set(key, String(item.username || "").trim())
  })
  const links = (me.value?.links || {}) as Record<string, string>
  Object.keys(links).forEach((key) => {
    if (!map.has(key) && String(links[key] || "").trim()) map.set(key, "")
  })
  return map
})

const boundPlatforms = computed(() => new Set(boundPlatformMap.value.keys()))

const boundCount = computed(() => boundPlatforms.value.size)

const placeholderOf = (item: platform): string => {
  switch (item) {
    case "NowCoder":
      return "请输入用户 ID"
    case "LuoGu":
      return "请输入数字 UID 或用户名"
    case "LeetCode":
      return "请输入力扣中国站 userSlug"
    default:
      return "请输入用户名"
  }
}

const buildOjRow = (
  item: platform,
  boundPlatformSet: Set<string>,
  boundPlatformNames: Map<string, string>,
  statusMap: Map<string, SpiderSyncStatusInfo>,
  acMap: Map<string, number>,
): OjRow => {
  const status = statusMap.get(item)
  const bound = boundPlatformSet.has(item)
  const lastSuccessAt = Number(status?.lastSuccessAt || 0)
  const lastFinishedAt = Number(status?.lastFinishedAt || 0)
  const rawStatus = String(status?.status || "")
  let stateCls: OjRow["stateCls"] = "none"
  let stateText = "未绑定"
  let stateTitle = ""
  if (bound) {
    if (rawStatus === "queued" || rawStatus === "running") {
      stateCls = "wait"
      stateText = "同步中"
    } else if (rawStatus === "failed") {
      stateCls = "bad"
      stateText = "同步失败"
      stateTitle = String(status?.lastError || "")
    } else if (lastSuccessAt > 0) {
      stateCls = "ok"
      stateText = "已同步"
    } else if (isPluginPlatform(item)) {
      stateCls = "wait"
      stateText = "等待插件"
    } else {
      stateCls = "none"
      stateText = "未同步"
    }
  }
  const acText = !bound ? "—" : periodLoaded.value ? String(acMap.get(item) ?? 0) : "—"
  const lastSyncText = !bound
    ? "—"
    : lastSuccessAt > 0
      ? formatSyncTimestamp(lastSuccessAt)
      : lastFinishedAt > 0
        ? formatSyncTimestamp(lastFinishedAt)
        : isPluginPlatform(item)
          ? "等待插件"
          : "—"
  return {
    platform: item,
    label: getPlatformLabel(item) || item,
    bound,
    username: String(boundPlatformNames.get(item) || status?.username || ""),
    acText,
    lastSyncText,
    stateCls,
    stateText,
    stateTitle,
  }
}

const ojRows = computed<OjRow[]>(() => {
  const statusMap = new Map(spiderStatuses.value.map((item) => [String(item.platform), item]))
  const acMap = new Map(
    platformPeriods.value.map((item) => [String(item.platform), Number(item.ac?.total || 0)]),
  )
  const rows = PLATFORM_ORDER.map((item) =>
    buildOjRow(item, boundPlatforms.value, boundPlatformMap.value, statusMap, acMap),
  )
  return [...rows.filter((row) => row.bound), ...rows.filter((row) => !row.bound)]
})

const loadOjData = async () => {
  if (!userId.value) {
    ojLoading.value = false
    ojLoaded.value = true
    return
  }
  ojLoading.value = true
  ojError.value = ""
  try {
    const [statusResponse, periodResponse] = await Promise.all([
      API.core.spider.status(userId.value),
      API.core.statistic.platformPeriod(userId.value),
    ])
    if (statusResponse.success) {
      spiderStatuses.value = statusResponse.data.data
    } else {
      ojError.value = statusResponse.message || "获取 OJ 绑定状态失败"
    }
    if (periodResponse.success) {
      platformPeriods.value = periodResponse.data.data
      periodLoaded.value = true
    } else {
      periodLoaded.value = false
    }
  } finally {
    ojLoading.value = false
    ojLoaded.value = true
  }
}

/** 绑定 / 换绑统一清洗：力扣提取 slug，洛谷用户名先换数字 UID，其余 trim */
const resolveBindUsername = async (item: platform, raw: string): Promise<string | null> => {
  const value = String(raw || "").trim()
  if (item === "LeetCode") {
    const parsed = Link.parseLeetCodeUsername(value)
    if (parsed.error) {
      Toast.error(parsed.error)
      return null
    }
    return parsed.value
  }
  if (!value) {
    Toast.error(item === "NowCoder" ? "请输入牛客用户 ID" : "请输入用户名")
    return null
  }
  if (item === "LuoGu" && !/^[0-9]+$/.test(value)) {
    const response = await API.core.spider.resolveLuoguUser(value)
    if (!response.success || !response.data?.uid) {
      Toast.error(response.message || "洛谷 UID 解析失败，请确认用户名是否正确")
      return null
    }
    return String(response.data.uid)
  }
  return value
}

const submitBind = async (row: OjRow) => {
  if (savingPlatform.value || !userId.value) return
  const raw = row.bound ? rebindInput.value : bindInputs.value[row.platform] || ""
  const username = await resolveBindUsername(row.platform, raw)
  if (!username) return
  savingPlatform.value = row.platform
  try {
    const response = await API.core.spider.set({
      userId: userId.value,
      platform: row.platform,
      username,
    })
    Toast.stdResponse(response)
    if (!response.success) return
    if (row.bound) {
      cancelRebind()
    } else {
      bindInputs.value[row.platform] = ""
    }
    await userStore.refreshProfile()
    await loadOjData()
    // 洛谷 / QOJ 换绑会清理旧插件授权，已展开设备列表时同步刷新
    if (isPluginPlatform(row.platform) && pluginLoaded.value) await loadPluginAuthorizations()
  } finally {
    savingPlatform.value = ""
  }
}

const startRebind = (row: OjRow) => {
  if (savingPlatform.value || !row.bound) return
  unbindConfirmPlatform.value = ""
  editingPlatform.value = row.platform
  rebindInput.value = row.username
}

const cancelRebind = () => {
  editingPlatform.value = ""
  rebindInput.value = ""
}

const requestUnbind = (row: OjRow) => {
  if (savingPlatform.value) return
  cancelRebind()
  unbindConfirmPlatform.value = row.platform
}

const cancelUnbind = () => {
  unbindConfirmPlatform.value = ""
}

const confirmUnbind = async (row: OjRow) => {
  if (savingPlatform.value || !userId.value) return
  savingPlatform.value = row.platform
  try {
    const response = await API.core.spider.unbind(userId.value, row.platform)
    Toast.stdResponse(response)
    if (!response.success) return
    unbindConfirmPlatform.value = ""
    await userStore.refreshProfile()
    await loadOjData()
    if (pluginLoaded.value) await loadPluginAuthorizations()
  } finally {
    savingPlatform.value = ""
  }
}

// 「全部同步」任务轮询：先让「同步中」尽快可见，终态后重拉绑定/AC
let syncTimer: number | null = null
const clearSyncTimer = () => {
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer)
    syncTimer = null
  }
}

const waitSyncTick = (ms: number) =>
  new Promise<void>((resolve) => {
    syncTimer = window.setTimeout(() => {
      syncTimer = null
      resolve()
    }, ms)
  })

const pollSyncJob = async (jobId: number) => {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await waitSyncTick(attempt === 0 ? 2000 : 3000)
    const response = await API.core.spider.job(jobId)
    if (!response.success) break
    const job: SpiderJobInfo | undefined = response.data?.data
    if (!job) break
    if (attempt === 0) void loadOjData()
    if (job.status === "success" || job.status === "failed") {
      if (job.status === "success") Toast.success("OJ 数据同步完成")
      else Toast.error(job.error || "OJ 数据同步失败，请稍后重试")
      await loadOjData()
      return
    }
  }
  await loadOjData()
}

const syncAll = async () => {
  if (syncingAll.value || !userId.value) return
  syncingAll.value = true
  try {
    const response = await API.core.spider.update(userId.value, "")
    Toast.stdResponse(response)
    const jobId = Number(response.data?.jobId || 0)
    if (response.success && jobId > 0) await pollSyncJob(jobId)
  } finally {
    syncingAll.value = false
  }
}

onBeforeUnmount(clearSyncTimer)

// ---------------- 安全：浏览器插件授权设备 ----------------
const pluginAuthorizations = ref<PluginAuthorizationInfo[]>([])
const pluginLoading = ref(false)
const pluginLoaded = ref(false)
const pluginError = ref("")
const pluginRevokingId = ref(0)
const pluginRevokeConfirmId = ref(0)
const showPluginReauthHint = ref(false)

const loadPluginAuthorizations = async () => {
  if (!userId.value) return
  pluginLoading.value = true
  pluginError.value = ""
  try {
    const response = await API.user.plugin.listAuthorizations()
    if (response.success) {
      pluginAuthorizations.value = response.data
      pluginLoaded.value = true
    } else {
      pluginError.value = response.message || "获取授权设备失败"
    }
  } finally {
    pluginLoading.value = false
  }
}

const pluginStatusClass = (status: PluginAuthorizationInfo["status"]) => {
  if (status === "active") return "ok"
  if (status === "expired") return "none"
  return "bad"
}

const handlePluginRevoke = async (item: PluginAuthorizationInfo) => {
  if (pluginRevokingId.value) return
  pluginRevokingId.value = item.id
  try {
    const response = await API.user.plugin.revoke({ authorizationId: item.id })
    Toast.stdResponse(response)
    if (response.success) {
      pluginRevokeConfirmId.value = 0
      await loadPluginAuthorizations()
    }
  } finally {
    pluginRevokingId.value = 0
  }
}

// ---------------- 安全：修改密码 ----------------
const passwordForm = ref({
  oldPassword: "",
  newPassword: "",
  newPasswordConfirm: "",
})
const savingPassword = ref(false)

const handlePasswordConfirm = async () => {
  const current = me.value
  if (!current) {
    Toast.error("登录状态已失效，请重新登录")
    return
  }
  if (
    !passwordForm.value.oldPassword ||
    !passwordForm.value.newPassword ||
    !passwordForm.value.newPasswordConfirm
  ) {
    Toast.error("请填写旧密码与新密码")
    return
  }
  if (passwordForm.value.newPassword !== passwordForm.value.newPasswordConfirm) {
    Toast.error("两次输入的新密码不一致")
    return
  }
  savingPassword.value = true
  try {
    const response = await API.user.profile.changePassword({
      userId: current.userId,
      oldPassword: passwordForm.value.oldPassword,
      newPassword: passwordForm.value.newPassword,
      newPasswordConfirm: passwordForm.value.newPasswordConfirm,
    })
    Toast.stdResponse(response)
    if (response.success) {
      passwordForm.value = { oldPassword: "", newPassword: "", newPasswordConfirm: "" }
    }
  } finally {
    savingPassword.value = false
  }
}

// ---------------- 偏好：邮件通知 ----------------
const emailEnabled = ref(false)
const changingEmail = ref(false)

const handleEmailToggle = async () => {
  const current = me.value
  if (!current) {
    Toast.error("登录状态已失效，请重新登录")
    return
  }
  if (changingEmail.value) return
  const nextValue = !emailEnabled.value
  changingEmail.value = true
  try {
    const response = await API.user.profile.setEmailEnabled(current.userId, nextValue)
    Toast.stdResponse(response)
    if (response.success) emailEnabled.value = nextValue
  } finally {
    changingEmail.value = false
  }
}

// ---------------- 子导航 / 深链 / scrollspy（F-4 A 方案） ----------------
type FoldKey = "safe" | "pref" | "priv"

const SECTION_ORDER: SectionKey[] = ["account", "org", "oj", "safe", "pref", "priv"]
const isFoldKey = (key: SectionKey): key is FoldKey =>
  key === "safe" || key === "pref" || key === "priv"

const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** 与 design-system.css 的 #sec-* scroll-margin-top、router/index.ts 的 hash 偏移同式 */
const stickyOffset = (): number => {
  const ann = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--ann"),
  )
  return 64 + (Number.isFinite(ann) ? ann : 0) + 12
}

/** 程序化滚动（点击导航 / 深链）期间暂停 scrollspy，避免高亮抖动 */
const isProgrammaticScroll = ref(false)
let programmaticScrollTimer = 0
/** 点击 / 深链指定的分区：用户手动滚动前保持高亮（短页面滚不到目标时尤其重要） */
let pinnedSection: SectionKey | null = null
const finishProgrammaticScroll = (): void => {
  isProgrammaticScroll.value = false
  // 平滑滚动结束后补一次高亮重算（没有点击/深链指定的分区时才跟随滚动位置）
  if (!pinnedSection) recomputeActiveSectionByScroll()
}

const markProgrammaticScroll = (): void => {
  isProgrammaticScroll.value = true
  window.clearTimeout(programmaticScrollTimer)
  programmaticScrollTimer = window.setTimeout(finishProgrammaticScroll, 1200)
}

/** 折叠区互斥：打开一个就收起另外两个；导航到非折叠分区时全部收起 */
const openSection = (key: SectionKey): void => {
  if (!isFoldKey(key)) {
    if (openSections.value.safe || openSections.value.pref || openSections.value.priv) {
      openSections.value = { safe: false, pref: false, priv: false }
    }
    return
  }
  openSections.value = {
    safe: key === "safe",
    pref: key === "pref",
    priv: key === "priv",
  }
  if (key === "safe" && !pluginLoaded.value) void loadPluginAuthorizations()
}

const scrollToSection = (key: SectionKey): void => {
  const element = document.getElementById(SECTION_IDS[key])
  if (!element) return
  markProgrammaticScroll()
  element.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  })
}

/**
 * 左栏点击：补语义与折叠展开；滚动交给 router 的 scrollBehavior（hash 导航），
 * 避免两套滚动互相抢状态。
 */
const goSection = (key: SectionKey): void => {
  pinnedSection = key
  activeSection.value = key
  markProgrammaticScroll()
  openSection(key)
}

const toggleSection = (key: FoldKey): void => {
  if (!openSections.value[key]) {
    openSection(key)
    return
  }
  openSections.value = { safe: false, pref: false, priv: false }
}

/* ---------------- scrollspy：IntersectionObserver + 页底兜底 ---------------- */
let sectionObserver: IntersectionObserver | null = null
let scrollSpyFrame = 0

const sectionElements = (): Array<{ key: SectionKey; element: HTMLElement }> => {
  const entries: Array<{ key: SectionKey; element: HTMLElement }> = []
  for (const key of SECTION_ORDER) {
    if (key === "oj" && isTeacher.value) continue
    const element = document.getElementById(SECTION_IDS[key])
    if (element) entries.push({ key, element })
  }
  return entries
}

/** 取最后一个已越过顶栏偏移的分区；滚到页底时取最后一节（手动滚动后生效） */
const recomputeActiveSectionByScroll = (): void => {
  if (isProgrammaticScroll.value || pinnedSection) return
  const entries = sectionElements()
  const first = entries[0]
  if (!first) return
  let current = first.key
  const offset = stickyOffset() - 4
  for (const entry of entries) {
    if (entry.element.getBoundingClientRect().top <= offset) current = entry.key
  }
  const doc = document.documentElement
  const last = entries[entries.length - 1]
  if (last && window.innerHeight + window.scrollY >= doc.scrollHeight - 2) {
    current = last.key
  }
  activeSection.value = current
}

/**
 * IntersectionObserver 只负责「分区跨入/跨出观察带」时触发重算；具体选谁由
 * recomputeActiveSectionByScroll 按顶栏偏移判定（同一时刻多段跨入观察带时更稳）。
 */
const handleSectionIntersections = (): void => {
  recomputeActiveSectionByScroll()
}

const onScrollForSpy = (): void => {
  if (isProgrammaticScroll.value) {
    // 程序化平滑滚动期间：顺延「滚动结束」判定，不解除点击/深链的高亮固定
    window.clearTimeout(programmaticScrollTimer)
    programmaticScrollTimer = window.setTimeout(finishProgrammaticScroll, 180)
    return
  }
  // 用户手动滚动 → 解除点击/深链的高亮固定，恢复跟随
  pinnedSection = null
  if (scrollSpyFrame) return
  scrollSpyFrame = window.requestAnimationFrame(() => {
    scrollSpyFrame = 0
    recomputeActiveSectionByScroll()
  })
}

const teardownScrollSpy = (): void => {
  if (scrollSpyFrame) {
    window.cancelAnimationFrame(scrollSpyFrame)
    scrollSpyFrame = 0
  }
  sectionObserver?.disconnect()
  sectionObserver = null
  window.removeEventListener("scroll", onScrollForSpy)
}

const setupScrollSpy = (): void => {
  teardownScrollSpy()
  const entries = sectionElements()
  if (entries.length === 0) return
  sectionObserver = new IntersectionObserver(handleSectionIntersections, {
    root: null,
    rootMargin: "-80px 0px -65% 0px",
    threshold: 0,
  })
  for (const entry of entries) sectionObserver.observe(entry.element)
  window.addEventListener("scroll", onScrollForSpy, { passive: true })
  recomputeActiveSectionByScroll()
}

// OJ 分区是 LoadingState → 正式卡片的 v-if 切换，数据到位后重新挂观察
watch(
  () => [ojLoaded.value, isTeacher.value] as const,
  async () => {
    await nextTick()
    setupScrollSpy()
  },
)

const normalizeOjQuery = (value: unknown): platform | null => {
  const text = String(value || "").trim()
  if (!text) return null
  return PLATFORM_ORDER.find((item) => item.toLowerCase() === text.toLowerCase()) ?? null
}

/** 历史 #plugin-sync 视为「安全」分区（插件授权设备在安全折叠区内） */
const sectionFromHash = (hash: string): SectionKey | null => {
  const cleaned = String(hash || "").replace(/^#/, "")
  if (!cleaned) return null
  if (cleaned === "plugin-sync") return "safe"
  const found = (Object.keys(SECTION_IDS) as SectionKey[]).find(
    (key) => SECTION_IDS[key] === cleaned,
  )
  return found ?? null
}

const isPluginSyncHash = (): boolean => String(route.hash || "").replace(/^#/, "") === "plugin-sync"

/** 兼容 Profile.vue 的 /changeProfile?oj=<platform> 与历史 #plugin-sync，并支持 #sec-* 可寻址 */
const handleDeepLink = async (): Promise<void> => {
  const hashKey = sectionFromHash(route.hash)
  const ojQuery = isTeacher.value ? null : normalizeOjQuery(route.query.oj)
  if (ojQuery) {
    pinnedSection = "oj"
    activeSection.value = "oj"
    const row = ojRows.value.find((item) => item.platform === ojQuery)
    if (row && !row.bound) {
      await nextTick()
      document.querySelector<HTMLInputElement>('[data-oj-input="' + ojQuery + '"]')?.focus()
    }
  }
  if (isPluginSyncHash() && !isTeacher.value) {
    pinnedSection = "safe"
    activeSection.value = "safe"
    openSection("safe")
    if (!pluginLoaded.value) await loadPluginAuthorizations()
    await nextTick()
    scrollToSection("safe")
    return
  }
  if (hashKey && !(hashKey === "oj" && isTeacher.value)) {
    pinnedSection = hashKey
    activeSection.value = hashKey
    openSection(hashKey)
    await nextTick()
    scrollToSection(hashKey)
    return
  }
  if (ojQuery) {
    await nextTick()
    scrollToSection("oj")
  }
}

// 浏览器前进 / 后退、点击左栏（RouterLink）都会改 hash：#sec-* 的滚动由 router
// scrollBehavior 完成，这里只同步高亮 + 展开折叠；#plugin-sync 目标在折叠区内
// （元素不可见，scrollBehavior 会跳过），需要展开后自己定位。
watch(
  () => route.hash,
  async (hash) => {
    const key = sectionFromHash(hash)
    if (!key || (key === "oj" && isTeacher.value)) return
    pinnedSection = key
    activeSection.value = key
    markProgrammaticScroll()
    openSection(key)
    if (isPluginSyncHash() && !isTeacher.value) {
      if (!pluginLoaded.value) await loadPluginAuthorizations()
      await nextTick()
      scrollToSection("safe")
    }
  },
)

onMounted(async () => {
  await userStore.ensureInitialized()
  applyUserToForm()
  emailEnabled.value = me.value?.emailEnabled ?? false
  // 教师账号无 OJ：不请求绑定 / 插件授权接口，页面也不渲染绑定入口（spec §3.2）。
  if (!isTeacher.value) {
    await Promise.all([loadOjData(), loadPluginAuthorizations()])
  }
  await loadTeamInfo()
  setupScrollSpy()
  await handleDeepLink()
})

onBeforeUnmount(() => {
  window.clearTimeout(programmaticScrollTimer)
  teardownScrollSpy()
})
</script>

<style scoped>
.settings {
  min-width: 0;
}

.stack {
  min-width: 0;
}

.card {
  min-width: 0;
}

.ellipsis {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---- 账号信息编辑区 ---- */
.account-edit {
  padding-top: 0;
}

.avatar-row {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding: 8px 0 0;
}

.avatar-preview {
  position: relative;
  width: 64px;
  height: 64px;
  flex: none;
  border: 1px dashed var(--line);
  border-radius: 50%;
  overflow: hidden;
  background: var(--card-2);
  cursor: pointer;
}

.avatar-preview.dragging {
  border-color: var(--accent);
}

.avatar-preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-file-input {
  display: none;
}

.avatar-fields {
  flex: 1;
  min-width: 0;
}

.avatar-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 4px 0 8px;
}

.frow-edit {
  height: auto;
  min-height: 48px;
  padding: 4px 0;
}

.frow-edit .inp {
  width: 100%;
}

.edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 12px;
}

/* ---- 折叠内容 ---- */
.fold-sub + .fold-sub {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
}

.fold-sub-t {
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}

.fold-desc {
  margin: 2px 0 8px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.fold-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

/* ---- 插件授权 ---- */
.plugin-install {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.plugin-steps {
  margin: 6px 0 10px;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.7;
}

.plugin-devices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 6px;
}

.plugin-devices-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.plugin-device-list {
  display: flex;
  flex-direction: column;
}

.plugin-device {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 0;
  border-top: 1px solid var(--line-soft);
}

.plugin-device-main {
  display: flex;
  flex: 1 1 260px;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.plugin-device-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
}

.plugin-device-name {
  font-weight: 600;
}

.plugin-device-uid {
  font-size: 13px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.plugin-device-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: 12px;
  color: var(--ink-3);
  overflow-wrap: anywhere;
}

.plugin-reauth {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.plugin-reauth-hint {
  flex: 1 1 240px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

/* ---- 偏好：开关 ---- */
.setting-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-height: 48px;
  border-bottom: 1px solid var(--line-soft);
}

.setting-row:last-child {
  border-bottom: 0;
}

.setting-main {
  display: flex;
  flex: 1 1 220px;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.setting-t {
  font-size: 13px;
  font-weight: 600;
}

.switch {
  position: relative;
  display: inline-block;
  flex: none;
  width: 44px;
  height: 24px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: var(--card-2);
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.switch.on {
  border-color: var(--ok);
  background: var(--ok);
}

.switch:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

.switch-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--card);
  transition: transform 0.16s ease;
}

.switch.on .switch-knob {
  transform: translateX(20px);
}

.switch-state {
  flex: none;
}

.oja {
  align-items: center;
}

.oja .link {
  flex: none;
}

@media (max-width: 860px) {
  .avatar-row {
    flex-direction: column;
    align-items: stretch;
  }

  .avatar-preview {
    width: 56px;
    height: 56px;
  }

  .edit-actions {
    justify-content: flex-start;
  }
}

@media (max-width: 640px) {
  /* 两行排布局下表头无意义（AC / 上次同步列已隐藏） */
  .ojl.oh {
    display: none;
  }
}

@media (max-width: 480px) {
  .frow-edit {
    grid-template-columns: 1fr;
    gap: 6px;
    padding: 8px 0;
  }

  .frow-edit .lb {
    text-align: left;
  }
}
</style>
