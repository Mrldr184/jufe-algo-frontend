<template>
  <div class="target-picker">
    <!-- 已选对象 -->
    <div class="selected-row">
      <span v-if="modelValue.length === 0" class="muted">还没有选择布置对象</span>
      <span
        v-for="target in modelValue"
        :key="taskTargetKey(target)"
        class="target-chip"
        :title="formatTaskTargetLabel(target)"
      >
        <span class="chip-type">{{ targetTypeLabel(target.targetType) }}</span>
        <span class="chip-name">{{ formatTaskTargetLabel(target) }}</span>
        <button
          type="button"
          class="chip-remove"
          :disabled="disabled"
          aria-label="移除布置对象"
          @click="removeTarget(target)"
        >
          ×
        </button>
      </span>
    </div>

    <!-- 类型切换 -->
    <div class="picker-tabs">
      <div class="seg-tabs" role="tablist" aria-label="布置对象类型">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="t"
          :class="{ on: activeTab === tab.key }"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>
      <span class="muted picker-hint">{{ activeTabHint }}</span>
    </div>

    <!-- 班级 -->
    <div v-if="activeTab === 'class'" class="picker-panel">
      <template v-if="isCoach">
        <div v-if="ownElectiveClass" class="option-row">
          <span class="option-name" :title="ownElectiveClass.name">
            {{ ownElectiveClass.name }}
            <span class="option-tag">本人选班班</span>
          </span>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="disabled || hasTarget('class', ownElectiveClass.id)"
            @click="
              addTarget({
                targetType: 'class',
                targetId: ownElectiveClass.id,
                targetName: ownElectiveClass.name,
              })
            "
          >
            {{ hasTarget("class", ownElectiveClass.id) ? "已添加" : "添加" }}
          </AppButton>
        </div>
        <p v-else class="muted">你还没有选班班，暂时不能布置班级任务。</p>
        <p class="note">助教只能给本人选班班布置任务（后端会二次校验）。</p>
      </template>
      <template v-else>
        <p class="note">
          按当前学期班级列表多选（行政班 / 选班班）；没有可选班级请先在后台建班或导入名单。
        </p>
        <div class="class-filter-row">
          <input
            v-model="classKeyword"
            class="inp class-filter"
            type="search"
            placeholder="筛选班级名称 / 学院 / 专业"
            :disabled="disabled"
          />
          <AppButton size="sm" :disabled="disabled || classLoading" @click="loadClasses">
            刷新
          </AppButton>
        </div>
        <p v-if="classError" class="picker-error">{{ classError }}</p>
        <p v-else-if="classLoading" class="muted">正在加载班级…</p>
        <p v-else-if="filteredClasses.length === 0" class="muted">
          {{ classOptions.length === 0 ? "当前学期没有可选班级" : "没有匹配的班级" }}
        </p>
        <div v-else class="option-list class-list">
          <div v-for="item in filteredClasses" :key="item.id" class="option-row">
            <span class="option-name" :title="item.name">
              {{ item.name }}
              <span class="option-tag">{{ classTypeLabel(item.type) }} · {{ item.term }}</span>
              <span class="muted option-sub">{{ item.members }} 人</span>
            </span>
            <AppButton
              size="sm"
              :variant="hasTarget('class', item.id) ? 'default' : 'primary'"
              :disabled="disabled || hasTarget('class', item.id)"
              @click="addTarget({ targetType: 'class', targetId: item.id, targetName: item.name })"
            >
              {{ hasTarget("class", item.id) ? "已添加" : "添加" }}
            </AppButton>
          </div>
        </div>
      </template>
    </div>

    <!-- 团队 -->
    <div v-else-if="activeTab === 'team'" class="picker-panel">
      <template v-if="isStudent">
        <div v-if="myTeamOption" class="option-row">
          <span class="option-name" :title="myTeamOption.name">
            {{ myTeamOption.name }}
            <span class="option-tag">{{
              myTeamRole === "leader" ? "我的团队 · 组长" : "我的团队"
            }}</span>
          </span>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="disabled || !isTeamLeader || hasTarget('team', myTeamOption.id)"
            :title="isTeamLeader ? undefined : '只有组长可以给本队布置任务'"
            @click="
              addTarget({
                targetType: 'team',
                targetId: myTeamOption.id,
                targetName: myTeamOption.name,
              })
            "
          >
            {{
              !isTeamLeader
                ? "非组长不可布置"
                : hasTarget("team", myTeamOption.id)
                  ? "已添加"
                  : "添加"
            }}
          </AppButton>
        </div>
        <p v-else class="muted">{{ myTeamHint }}</p>
        <p class="note">学生只能给本人担任组长的团队布置任务，含自己；不能布置班级任务。</p>
      </template>
      <template v-else>
        <div class="search-row">
          <input
            v-model="teamKeyword"
            class="inp"
            type="search"
            placeholder="搜索团队名称"
            :disabled="disabled"
            @keydown.enter.prevent="searchTeams"
          />
          <AppButton size="sm" :disabled="disabled || teamLoading" @click="searchTeams">
            搜索
          </AppButton>
        </div>
        <p v-if="teamError" class="picker-error">{{ teamError }}</p>
        <p v-else-if="teamLoading" class="muted">正在加载团队…</p>
        <p v-else-if="teamResults.length === 0" class="muted">
          {{ teamSearched ? "没有找到匹配的团队" : "输入队名搜索全站团队" }}
        </p>
        <div v-else class="option-list">
          <div v-for="team in teamResults" :key="team.id" class="option-row">
            <span class="option-name" :title="team.name">
              {{ team.name }}
              <span class="option-tag num">{{ team.members }} 人</span>
              <span class="muted option-sub">组长 {{ team.leaderName || "—" }}</span>
            </span>
            <AppButton
              size="sm"
              :variant="hasTarget('team', team.id) ? 'default' : 'primary'"
              :disabled="disabled || hasTarget('team', team.id)"
              @click="addTarget({ targetType: 'team', targetId: team.id, targetName: team.name })"
            >
              {{ hasTarget("team", team.id) ? "已添加" : "添加" }}
            </AppButton>
          </div>
        </div>
      </template>
    </div>

    <!-- 个人 -->
    <div v-else class="picker-panel">
      <template v-if="isStudent">
        <div class="option-row">
          <span class="option-name">
            {{ selfName }}
            <span class="option-tag">本人</span>
          </span>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="disabled || hasTarget('user', selfId)"
            @click="addSelf"
          >
            {{ hasTarget("user", selfId) ? "已添加" : "添加" }}
          </AppButton>
        </div>
        <p class="note">学生只能给自己布置任务；组长还可以在「团队」里给本队布置。</p>
      </template>
      <template v-else>
        <div class="search-row">
          <input
            v-model="userKeyword"
            class="inp"
            type="search"
            placeholder="按姓名搜索成员"
            :disabled="disabled"
            @keydown.enter.prevent="searchUsers"
          />
          <AppButton size="sm" :disabled="disabled || userLoading" @click="searchUsers">
            搜索
          </AppButton>
        </div>
        <p v-if="userError" class="picker-error">{{ userError }}</p>
        <p v-else-if="userLoading" class="muted">正在搜索…</p>
        <p v-else-if="userResults.length === 0" class="muted">
          {{ userSearched ? "没有找到匹配的成员" : "输入姓名搜索成员（精确匹配姓名）" }}
        </p>
        <div v-else class="option-list">
          <div v-for="user in userResults" :key="user.userId" class="option-row">
            <span class="option-name">
              {{ user.name || "用户 #" + user.userId }}
              <span class="option-tag num">#{{ user.userId }}</span>
            </span>
            <AppButton
              size="sm"
              :variant="hasTarget('user', user.userId) ? 'default' : 'primary'"
              :disabled="disabled || hasTarget('user', user.userId)"
              @click="
                addTarget({ targetType: 'user', targetId: user.userId, targetName: user.name })
              "
            >
              {{ hasTarget("user", user.userId) ? "已添加" : "添加" }}
            </AppButton>
          </div>
        </div>
        <p class="note">
          {{ userScopeHint }}
        </p>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 布置对象选择器（建/改任务共用，spec §8.3 角色矩阵）。
 *
 * - 班级：助教=本人选班班；管理员/教师从 GET /user/classes 班级列表多选（B6）；
 * - 团队：组长=本队；教师/管理员可搜索全站团队；
 * - 个人：学生=本人；助教=本人选班班学生（搜索后添加，后端校验）；教师/管理员=任意成员。
 * 组件只负责选择，不负责提交；父组件最终交后端二次校验。
 */
import { computed, onMounted, ref, watch } from "vue"
import API, { type ClassListItem, type TeamListItem } from "@/utils/api"
import { useUserStore } from "@/stores/user"
import AppButton from "@/components/ui/AppButton.vue"
import { classTypeLabel } from "@/utils/admin"
import { formatTaskTargetLabel, taskTargetKey, TASK_TARGET_TYPE_LABELS } from "@/utils/task"
import type { TaskTargetDraft } from "@/utils/taskDraft"

const props = withDefaults(
  defineProps<{
    modelValue: TaskTargetDraft[]
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{ "update:modelValue": [TaskTargetDraft[]] }>()

type TabKey = "class" | "team" | "user"

const userStore = useUserStore()
const isAdmin = computed(() => userStore.isAdmin)
const isCoach = computed(() => userStore.isCoach)
const isTeacher = computed(() => userStore.isTeacher)
const isStudent = computed(() => !isAdmin.value && !isCoach.value && !isTeacher.value)
const selfId = computed(() => Number(userStore.userId) || 0)
const selfName = computed(
  () => String(userStore.info?.name || userStore.authUser?.name || "我") || "我",
)
const ownElectiveClass = computed(() => {
  const auth = userStore.authUser
  const id = Number(auth?.electiveClassId) || 0
  if (id <= 0) return null
  return { id, name: String(auth?.electiveClassName || "").trim() || "选班班 #" + id }
})

const tabs = computed<Array<{ key: TabKey; label: string }>>(() => {
  const list: Array<{ key: TabKey; label: string }> = []
  if (!isStudent.value) list.push({ key: "class", label: "班级" })
  // 助教不能布置团队任务（spec §8.3 矩阵），团队 Tab 只给学生/教师/管理员
  if (isStudent.value || isAdmin.value || isTeacher.value) list.push({ key: "team", label: "团队" })
  list.push({ key: "user", label: "个人" })
  return list
})

const activeTab = ref<TabKey>("user")

watch(
  tabs,
  (next) => {
    if (!next.some((tab) => tab.key === activeTab.value)) {
      activeTab.value = next[0]?.key || "user"
    }
  },
  { immediate: true },
)

const activeTabHint = computed(() => {
  if (activeTab.value === "class") {
    return isCoach.value ? "助教仅本人选班班" : "管理员/教师可多选"
  }
  if (activeTab.value === "team") {
    return isStudent.value ? "组长仅本队" : "可多选全站团队"
  }
  return isStudent.value ? "只能选本人" : "可多选成员"
})

/* ---------------- 已选对象操作 ---------------- */
const targetTypeLabel = (type: unknown): string =>
  TASK_TARGET_TYPE_LABELS[String(type || "") as keyof typeof TASK_TARGET_TYPE_LABELS] || "对象"

const hasTarget = (targetType: string, targetId: number): boolean =>
  props.modelValue.some(
    (target) =>
      String(target.targetType) === targetType && Number(target.targetId) === Number(targetId),
  )

const updateTargets = (next: TaskTargetDraft[]) => {
  emit("update:modelValue", next)
}

const addTarget = (target: TaskTargetDraft) => {
  if (props.disabled) return
  if (!target.targetId || hasTarget(target.targetType, target.targetId)) return
  updateTargets(props.modelValue.concat(target))
}

const removeTarget = (target: TaskTargetDraft) => {
  if (props.disabled) return
  const key = taskTargetKey(target)
  updateTargets(props.modelValue.filter((item) => taskTargetKey(item) !== key))
}

const addSelf = () => {
  addTarget({ targetType: "user", targetId: selfId.value, targetName: selfName.value })
}

/* ---------------- 班级（教师/管理员：B6 /user/classes 多选） ---------------- */
const classOptions = ref<ClassListItem[]>([])
const classLoading = ref(false)
const classError = ref("")
const classKeyword = ref("")

const filteredClasses = computed(() => {
  const keyword = classKeyword.value.trim().toLowerCase()
  if (!keyword) return classOptions.value
  return classOptions.value.filter((item) =>
    (item.name + item.college + item.major).toLowerCase().includes(keyword),
  )
})

const loadClasses = async () => {
  if (isStudent.value || isCoach.value || classLoading.value) return
  classLoading.value = true
  classError.value = ""
  try {
    const response = await API.user.classes.list()
    if (!response.success) {
      classError.value = response.message || "获取班级列表失败"
      return
    }
    classOptions.value = response.data.list
  } finally {
    classLoading.value = false
  }
}

/* ---------------- 团队 ---------------- */
const teamKeyword = ref("")
const teamResults = ref<TeamListItem[]>([])
const teamLoading = ref(false)
const teamError = ref("")
const teamSearched = ref(false)
const myTeamOption = ref<{ id: number; name: string } | null>(null)
const myTeamRole = ref("")
const myTeamHint = ref("你还没有加入团队；加入后由组长给本队布置任务。")

const searchTeams = async () => {
  if (isStudent.value || teamLoading.value) return
  teamLoading.value = true
  teamError.value = ""
  teamSearched.value = true
  try {
    const response = await API.user.team.list({
      keyword: teamKeyword.value.trim(),
      page: 1,
      pageSize: 8,
    })
    if (!response.success) {
      teamError.value = response.message || "获取团队列表失败"
      teamResults.value = []
      return
    }
    teamResults.value = response.data.list
  } finally {
    teamLoading.value = false
  }
}

const loadMyTeam = async () => {
  const response = await API.user.team.my()
  if (!response.success) return
  const team = response.data.team
  myTeamRole.value = String(response.data.myRole || "")
  myTeamOption.value = team && Number(team.id) > 0 ? { id: Number(team.id), name: team.name } : null
  myTeamHint.value = myTeamOption.value
    ? "只有组长可以给本队布置任务。"
    : "你还没有加入团队；加入后由组长给本队布置任务。"
}

const isTeamLeader = computed(() => myTeamRole.value === "leader")

/** 个人对象的角色范围提示：与后端 validateCreateTargets 一致 */
const userScopeHint = computed(() => {
  if (isCoach.value) return "助教只能给本人选班班的学生或自己布置任务。"
  if (isAdmin.value || isTeacher.value) return "教师/管理员可给任意在校成员布置任务。"
  return "学生只能给自己布置任务。"
})

/* ---------------- 个人 ---------------- */
const userKeyword = ref("")
const userResults = ref<Array<{ userId: number; name: string }>>([])
const userLoading = ref(false)
const userError = ref("")
const userSearched = ref(false)

const searchUsers = async () => {
  if (isStudent.value || userLoading.value) return
  const keyword = userKeyword.value.trim()
  if (!keyword) return
  userLoading.value = true
  userError.value = ""
  userSearched.value = true
  try {
    const response = await API.user.profile.getByName(keyword)
    if (!response.success) {
      userError.value = response.message || "搜索成员失败"
      userResults.value = []
      return
    }
    userResults.value = (response.data.list || []).map((item) => ({
      userId: Number(item.userId) || 0,
      name: String(item.name || ""),
    }))
  } finally {
    userLoading.value = false
  }
}

onMounted(() => {
  if (isStudent.value) {
    activeTab.value = "user"
    if (selfId.value > 0) {
      // 学生默认布置给自己（仍可在团队 Tab 给本队加对象）
      if (!hasTarget("user", selfId.value)) addSelf()
    }
    void loadMyTeam()
  } else {
    activeTab.value = "class"
    // 教师/管理员先拉班级列表与一页团队做初始候选
    void loadClasses()
    void searchTeams()
  }
})
</script>

<style scoped>
/* 只补布局：已选 chip / 类型切换 / 搜索结果行；颜色字号走公共类。 */
.target-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.selected-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-height: 24px;
}

.target-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  height: 24px;
  padding: 0 4px 0 8px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--card-2);
  font-size: 11px;
  color: var(--ink-2);
}

.chip-type {
  color: var(--ink-3);
  flex: none;
}

.chip-name {
  min-width: 0;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip-remove {
  width: 18px;
  height: 18px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 18px;
  cursor: pointer;
  flex: none;
  padding: 0;
  border-radius: 50%;
}

.chip-remove:hover:not(:disabled) {
  color: var(--bad);
  background: var(--bad-soft);
}

.picker-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.picker-hint {
  min-width: 0;
}

.picker-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}

.class-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.class-filter {
  flex: 1 1 200px;
  max-width: 320px;
  height: 32px;
  font-size: 12px;
}

.class-list {
  max-height: 260px;
  overflow-y: auto;
}

.search-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-row .inp {
  height: 32px;
  font-size: 12px;
}

.option-list {
  display: flex;
  flex-direction: column;
}

.option-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  border-bottom: 1px solid var(--line-soft);
  padding: 4px 0;
}

.option-row:last-child {
  border-bottom: 0;
}

.option-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--ink-2);
}

.option-tag {
  margin-left: 4px;
  color: var(--ink-3);
  font-size: 11px;
}

.option-sub {
  margin-left: 8px;
  font-size: 11px;
}

.picker-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

@media (max-width: 640px) {
  .manual-name {
    max-width: none;
  }

  .chip-name {
    max-width: 120px;
  }
}
</style>
