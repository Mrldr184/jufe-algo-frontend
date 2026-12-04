<template>
  <div class="auth">
    <div class="auth-box">
      <AuthBrand />

      <div class="card auth-card">
        <div class="seg-tabs auth-seg" role="tablist" aria-label="登录 / 注册">
          <RouterLink class="t" role="tab" :to="{ path: '/login', query: route.query }">
            登录
          </RouterLink>
          <button type="button" class="t on" role="tab" aria-selected="true" aria-current="page">
            注册
          </button>
        </div>

        <!-- 二期注册拆两个入口：学生用学号+姓名认领名单，教师用邀请码注册（R1 / R21 / R23）。 -->
        <div
          v-if="!submitted"
          class="seg-tabs auth-seg role-seg"
          role="tablist"
          aria-label="注册身份"
        >
          <button
            type="button"
            class="t"
            :class="{ on: mode === 'student' }"
            role="tab"
            :aria-selected="mode === 'student'"
            @click="switchMode('student')"
          >
            学生 · 认领账号
          </button>
          <button
            type="button"
            class="t"
            :class="{ on: mode === 'teacher' }"
            role="tab"
            :aria-selected="mode === 'teacher'"
            @click="switchMode('teacher')"
          >
            教师 · 邀请码注册
          </button>
        </div>

        <ErrorState
          v-if="!submitted && errorText"
          class="auth-err"
          :title="mode === 'student' ? '认领失败' : '注册失败'"
          :message="errorText"
          @retry="handleSubmit"
        />

        <EmptyState
          v-if="submitted"
          icon="trophy"
          :title="successTitle"
          :description="successDescription"
        >
          <AppButton variant="primary" @click="goLogin">去登录</AppButton>
        </EmptyState>

        <form
          v-else-if="mode === 'student'"
          class="auth-form"
          novalidate
          @submit.prevent="handleSubmit"
        >
          <label class="fld" for="register-student-no">
            <span>学号</span>
            <input
              id="register-student-no"
              v-model.trim="studentForm.studentNo"
              class="inp"
              name="studentNo"
              type="text"
              inputmode="numeric"
              maxlength="10"
              placeholder="如 0256853 或 2202506853"
              autocomplete="off"
            />
          </label>
          <label class="fld" for="register-student-name">
            <span>姓名</span>
            <input
              id="register-student-name"
              v-model.trim="studentForm.name"
              class="inp"
              name="name"
              type="text"
              placeholder="请输入名单上的真实姓名"
              autocomplete="name"
            />
          </label>
          <label class="fld" for="register-username">
            <span>用户名</span>
            <input
              id="register-username"
              v-model.trim="studentForm.username"
              class="inp"
              name="username"
              type="text"
              placeholder="登录用，可自行设置"
              autocomplete="username"
            />
          </label>
          <label class="fld" for="register-password">
            <span>密码</span>
            <input
              id="register-password"
              v-model="studentForm.password"
              class="inp"
              name="password"
              type="password"
              placeholder="至少 8 位"
              autocomplete="new-password"
            />
          </label>
          <label class="fld" for="register-password-confirm">
            <span>确认密码</span>
            <input
              id="register-password-confirm"
              v-model="studentForm.passwordConfirm"
              class="inp"
              name="passwordConfirm"
              type="password"
              placeholder="请再次输入密码"
              autocomplete="new-password"
            />
          </label>
          <p class="note">
            学号填 7 位（如 0256853）或 10 位（如
            2202506853）都可以；姓名需与教务处名单一致，名单外请联系管理员。
          </p>
          <AppButton type="submit" variant="primary" size="lg" block :disabled="wait">
            {{ wait ? "认领中…" : "认领账号" }}
          </AppButton>
        </form>

        <form v-else class="auth-form" novalidate @submit.prevent="handleSubmit">
          <label class="fld" for="register-invite-code">
            <span>教师邀请码</span>
            <input
              id="register-invite-code"
              v-model.trim="teacherForm.inviteCode"
              class="inp"
              name="inviteCode"
              type="text"
              placeholder="请输入教师邀请码"
              autocomplete="off"
            />
          </label>
          <label class="fld" for="register-teacher-name">
            <span>姓名</span>
            <input
              id="register-teacher-name"
              v-model.trim="teacherForm.name"
              class="inp"
              name="name"
              type="text"
              placeholder="请输入真实姓名"
              autocomplete="name"
            />
          </label>
          <label class="fld" for="register-teacher-username">
            <span>用户名</span>
            <input
              id="register-teacher-username"
              v-model.trim="teacherForm.username"
              class="inp"
              name="username"
              type="text"
              placeholder="登录用，可自行设置"
              autocomplete="username"
            />
          </label>
          <label class="fld" for="register-teacher-password">
            <span>密码</span>
            <input
              id="register-teacher-password"
              v-model="teacherForm.password"
              class="inp"
              name="password"
              type="password"
              placeholder="至少 8 位"
              autocomplete="new-password"
            />
          </label>
          <label class="fld" for="register-teacher-password-confirm">
            <span>确认密码</span>
            <input
              id="register-teacher-password-confirm"
              v-model="teacherForm.passwordConfirm"
              class="inp"
              name="passwordConfirm"
              type="password"
              placeholder="请再次输入密码"
              autocomplete="new-password"
            />
          </label>
          <p class="note">
            教师账号无
            OJ：可查看全站数据、建任务、发公告、审核文化，不进后台管理；管理员可重置密码。
          </p>
          <AppButton type="submit" variant="primary" size="lg" block :disabled="wait">
            {{ wait ? "注册中…" : "教师注册" }}
          </AppButton>
        </form>

        <div class="hint">学生用学号认领账号 · 教师用邀请码注册 · 忘记密码请联系管理员</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import API from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import AuthBrand from "@/components/auth/AuthBrand.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import Validate, { MIN_PASSWORD_LENGTH } from "@/utils/validate"
import type { UserAuthClaimRegisterRequest, UserAuthRegisterRequest } from "@/utils/api"

/**
 * 注册页（v11 结构 + 二期认领注册）。
 *
 * 布局：壳外整页居中 .auth/.auth-box；卡内先「登录 / 注册」分段 tab，再按身份分
 * 「学生 · 认领账号」（学号 + 姓名匹配名单）与「教师 · 邀请码注册」两个 Tab。
 * 错误统一走 v11 五态 ErrorState（卡内错误条 + 重试），成功态走 EmptyState + 去登录按钮。
 * 学生学号提示 7 位，但 7/10 位两种格式都能填（R21）。
 */
const route = useRoute()
const router = useRouter()

type RegisterMode = "student" | "teacher"

const mode = ref<RegisterMode>("student")
const wait = ref(false)
const errorText = ref("")
const submitted = ref(false)
const successTitle = ref("")
const successDescription = ref("")

const studentForm = ref<UserAuthClaimRegisterRequest>({
  studentNo: "",
  name: "",
  username: "",
  password: "",
  passwordConfirm: "",
})

const teacherForm = ref<UserAuthRegisterRequest>({
  inviteCode: "",
  name: "",
  username: "",
  password: "",
  passwordConfirm: "",
})

const switchMode = (next: RegisterMode) => {
  if (wait.value || mode.value === next) return
  mode.value = next
  errorText.value = ""
}

const fail = (message: string) => {
  errorText.value = message
}

/** 学生认领的本地校验：与后端 400 的顺序保持一致，先格式再必填再密码。 */
const validateStudentForm = (): boolean => {
  if (!Validate.checkStudentNo(studentForm.value.studentNo)) {
    fail("学号应为 7 位或 10 位数字")
    return false
  }
  if (!studentForm.value.name.trim()) {
    fail("请输入姓名")
    return false
  }
  if (!studentForm.value.username.trim()) {
    fail("请输入用户名")
    return false
  }
  if (!Validate.checkPassword(studentForm.value.password)) {
    fail(`密码长度至少为 ${MIN_PASSWORD_LENGTH} 位`)
    return false
  }
  if (studentForm.value.password !== studentForm.value.passwordConfirm) {
    fail("两次输入的密码不一致")
    return false
  }
  return true
}

/** 教师注册的本地校验：邀请码 / 用户名 / 姓名 / 密码，邮箱与学号不需要。 */
const validateTeacherForm = (): boolean => {
  if (!teacherForm.value.inviteCode.trim()) {
    fail("请输入教师邀请码")
    return false
  }
  if (!teacherForm.value.name.trim()) {
    fail("请输入姓名")
    return false
  }
  if (!teacherForm.value.username.trim()) {
    fail("请输入用户名")
    return false
  }
  if (!Validate.checkPassword(teacherForm.value.password)) {
    fail(`密码长度至少为 ${MIN_PASSWORD_LENGTH} 位`)
    return false
  }
  if (teacherForm.value.password !== teacherForm.value.passwordConfirm) {
    fail("两次输入的密码不一致")
    return false
  }
  return true
}

const claimSuccessDescription = (classAssigned: boolean, electiveAssigned: boolean): string => {
  if (classAssigned && electiveAssigned)
    return "已从名单带出行政班与选班班信息，登录后可在「我的资料」查看。"
  if (classAssigned) return "已从名单带出行政班；选班班名单暂未匹配，请联系管理员补录。"
  if (electiveAssigned) return "已从名单带出选班班；行政班名单暂未匹配，请联系管理员补录。"
  return "名单班级信息暂未匹配，请联系管理员补录；不影响登录与刷题统计。"
}

const handleSubmit = async () => {
  if (wait.value) return
  errorText.value = ""

  wait.value = true
  try {
    if (mode.value === "student") {
      if (!validateStudentForm()) return
      const response = await API.user.auth.claimRegister(studentForm.value)
      if (!response.success) {
        fail(response.message || "认领失败，请稍后重试")
        return
      }
      successTitle.value = "认领成功"
      successDescription.value = claimSuccessDescription(
        response.data.classAssigned,
        response.data.electiveAssigned,
      )
      submitted.value = true
      return
    }

    if (!validateTeacherForm()) return
    const response = await API.user.auth.register(teacherForm.value)
    if (!response.success) {
      fail(response.message || "注册失败，请稍后重试")
      return
    }
    successTitle.value = "教师账号已创建"
    successDescription.value = "请用刚设置的用户名和密码登录；忘记密码请联系管理员重置。"
    submitted.value = true
  } finally {
    wait.value = false
  }
}

const goLogin = () => {
  const redirect = typeof route.query.redirect === "string" ? route.query.redirect : ""
  void router.push(redirect ? { path: "/login", query: { redirect } } : "/login")
}
</script>

<style scoped>
/* public 页不渲染壳（.main padding = 0），这里补整页高度与窄屏左右留白（只改布局） */
.auth {
  min-height: 100vh;
  padding: 24px 16px;
}

/* 身份 Tab 与上方登录/注册 Tab 之间保持 16px（间距刻度内） */
.role-seg {
  margin-bottom: 16px;
}

/* 错误条只补上/下间距，视觉沿用公共 .err（卡内 56px 错误条） */
.auth-err {
  margin: 0 0 12px;
  padding-left: 0;
  padding-right: 0;
}
</style>
