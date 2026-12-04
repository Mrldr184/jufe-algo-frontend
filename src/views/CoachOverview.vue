<template>
  <div class="stack">
    <LoadingState v-if="loading && !loaded" title="全部成员" subtitle="正在加载成员数据" />

    <template v-else>
      <div class="strip">
        <div class="m">
          <span>成员</span><b>{{ memberTotal }}</b>
        </div>
        <div class="m">
          <span>合计 AC</span><b>{{ totalAc }}</b>
        </div>
        <div class="m">
          <span>合计提交</span><b>{{ totalSubmit }}</b>
        </div>
        <div class="m">
          <span>需关注</span><b>{{ attentionCount }}</b
          ><span>人</span>
        </div>
        <span class="sep"></span>
        <div class="gap-cell">
          <span class="lb">班级</span>
          <select
            class="inp coach-select"
            name="classFilter"
            aria-label="班级筛选"
            :value="String(selectedClassId)"
            @change="onClassChange"
          >
            <option value="0">全部成员</option>
            <optgroup v-if="adminClassOptions.length > 0" label="行政班">
              <option v-for="item in adminClassOptions" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </optgroup>
            <optgroup v-if="electiveClassOptions.length > 0" label="选班班">
              <option v-for="item in electiveClassOptions" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </optgroup>
          </select>
        </div>
        <span class="sep"></span>
        <div class="gap-cell">
          <span class="lb">排序</span>
          <div class="seg-tabs strip-seg" role="group" aria-label="成员排序">
            <button
              type="button"
              class="t"
              :class="{ on: sortMode === 'attention' }"
              :aria-pressed="sortMode === 'attention'"
              @click="sortMode = 'attention'"
            >
              需关注优先
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: sortMode === 'ac' }"
              :aria-pressed="sortMode === 'ac'"
              @click="sortMode = 'ac'"
            >
              AC 降序
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">{{ currentClass ? currentClass.name : "全部成员" }}</div>
          <div class="card-s">
            {{
              currentClass
                ? classTypeLabel(currentClass.classType) + " · " + currentClass.term
                : "全部班级"
            }}
          </div>
          <div class="r">
            <span class="spin" v-if="loading" aria-hidden="true"></span>
            <span class="muted num">{{ memberTotal }} 人</span>
          </div>
        </div>
        <div class="card-b">
          <ErrorState v-if="errorText" title="加载失败" :message="errorText" @retry="loadMembers" />
          <EmptyState
            v-else-if="!loading && sortedMembers.length === 0"
            :icon="selectedClassId > 0 ? 'search' : 'inbox'"
            :title="selectedClassId > 0 ? '该班暂无成员' : '还没有成员'"
            :description="
              selectedClassId > 0
                ? '名单导入或学生认领后，成员会出现在这里。'
                : '等同学注册并绑定 OJ 账号后，这里会显示全组的生涯与本周训练数据。'
            "
          >
            <AppButton size="sm" @click="loadMembers">刷新</AppButton>
          </EmptyState>
          <template v-else>
            <div class="tbl th mrow">
              <span>成员</span>
              <span class="num">生涯 AC</span>
              <span class="num hide-640">生涯提交</span>
              <span class="num hide-640">AC 率</span>
              <span class="num">本周 AC</span>
              <span class="num hide-1024">最后提交</span>
              <span class="status-cell">状态</span>
            </div>
            <router-link
              v-for="member in sortedMembers"
              :key="member.userId"
              class="tbl mrow"
              :to="'/profile?id=' + member.userId"
            >
              <span class="who">
                <span class="avatar">
                  <img v-if="member.avatar" :src="member.avatar" alt="" />
                  <template v-else>{{ member.avatarText }}</template>
                </span>
                <span class="nm" :title="member.name">{{ member.name }}</span>
                <span v-if="member.userId === currentUserId" class="me-tag">我</span>
              </span>
              <span class="num">{{ member.acCount }}</span>
              <span class="num hide-640">{{ member.submitCount }}</span>
              <span class="num hide-640">{{ member.acRate }}</span>
              <span class="num">{{ member.weekAc === null ? "—" : member.weekAc }}</span>
              <span class="num hide-1024">{{ member.lastSubmitText }}</span>
              <span class="status-cell" :title="member.needAttention ? '0 提交' : undefined">
                <template v-if="member.needAttention">
                  <span class="st bad">需关注</span><span class="muted status-note">0 提交</span>
                </template>
                <span v-else class="muted">—</span>
              </span>
            </router-link>
          </template>
        </div>
      </div>

      <p class="foot-note">
        「需关注」= 生涯 0 提交；合计 AC / 合计提交为成员之和。班级筛选复用 ranking
        mode=user&classId，本周 AC 与最后提交取自 period / lastSubmitTime。学生不可进本页。
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 全组状态（spec §10.5 / §11.2；教师/助教/管理员）。
 *
 * - 班级筛选：全部 / 行政班 / 选班班（具体班），复用 ranking mode=user + classId，
 *   不新增后端页面接口；班级下拉数据来自 ranking mode=class（不依赖 B6）。
 * - 排序：「需关注优先」（0 提交优先）→ 生涯 AC 降序，可切「AC 降序」。
 * - 零贡献成员照常上榜（R19）；不展示学号/邮箱。
 */
import { computed, onMounted, ref } from "vue"
import API, { type CoreStatisticRankingItem } from "@/utils/api"
import { useUserStore } from "@/stores/user"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { shanghaiDateParts } from "@/utils/date"
import { classTypeLabel, formatRankDateTime } from "@/utils/rank"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "CoachOverview" })

/** 后端 ranking 接口 pageSize 上限 50（超过会被静默截断），必须按页循环拉全。 */
const RANKING_PAGE_SIZE = 50
/** 翻页保护上限：40 页 × 50 = 2000 名成员，防止后端异常时死循环。 */
const MAX_RANKING_PAGES = 40

type SortMode = "attention" | "ac"

interface ClassOption {
  id: number
  name: string
  classType: string
  term: string
}

interface CoachMemberRow {
  userId: number
  name: string
  avatar: string
  avatarText: string
  acCount: number
  submitCount: number
  weekAc: number | null
  lastSubmitText: string
  acRate: string
  needAttention: boolean
}

const userStore = useUserStore()
const currentUserId = computed(() => Number(userStore.userId) || 0)

const loading = ref(false)
const loaded = ref(false)
const errorText = ref("")
const memberTotal = ref(0)
const members = ref<CoachMemberRow[]>([])
const sortMode = ref<SortMode>("attention")

const classOptions = ref<ClassOption[]>([])
const classOptionsLoaded = ref(false)
const selectedClassId = ref(0)

const adminClassOptions = computed(() =>
  classOptions.value.filter((item) => item.classType !== "elective"),
)
const electiveClassOptions = computed(() =>
  classOptions.value.filter((item) => item.classType === "elective"),
)
const currentClass = computed(
  () => classOptions.value.find((item) => item.id === selectedClassId.value) || null,
)

const toNumber = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

const formatAcRate = (acCount: number, submitCount: number): string => {
  if (submitCount <= 0) return "—"
  return `${Math.round((acCount / submitCount) * 100)}%`
}

const toMemberRow = (item: CoreStatisticRankingItem): CoachMemberRow => {
  const userId = toNumber(item.userId ?? item.id)
  const name = String(item.name || item.username || "用户 " + userId)
  const acCount = toNumber(item.acCount)
  const submitCount = toNumber(item.submitCount)
  const weekAcValue = item.period?.ac?.thisWeek
  const weekAc =
    weekAcValue === undefined || weekAcValue === null || !Number.isFinite(Number(weekAcValue))
      ? null
      : Number(weekAcValue)
  return {
    userId,
    name,
    avatar: item.avatar || "",
    avatarText: name.slice(0, 1),
    acCount,
    submitCount,
    weekAc,
    lastSubmitText: formatRankDateTime(item.lastSubmitTime),
    acRate: formatAcRate(acCount, submitCount),
    needAttention: submitCount === 0,
  }
}

const totalAc = computed(() => members.value.reduce((sum, item) => sum + item.acCount, 0))
const totalSubmit = computed(() => members.value.reduce((sum, item) => sum + item.submitCount, 0))
const attentionCount = computed(() => members.value.filter((item) => item.needAttention).length)

/** 默认「需关注优先」= 0 提交优先 → 生涯 AC 降序；切换只重排，不重新请求。 */
const sortedMembers = computed(() => {
  const list = [...members.value]
  list.sort((a, b) => {
    if (sortMode.value === "attention" && a.needAttention !== b.needAttention) {
      return a.needAttention ? -1 : 1
    }
    if (b.acCount !== a.acCount) return b.acCount - a.acCount
    return a.userId - b.userId
  })
  return list
})

/** 班级下拉：ranking mode=class 全量活跃班级（≤20），失败时只保留「全部成员」 */
const loadClassOptions = async (): Promise<void> => {
  if (classOptionsLoaded.value) return
  const first = await API.core.statistic.ranking({ mode: "class", page: 1, pageSize: 1 })
  if (!first.success) return
  const total = Math.max(0, Number(first.data?.data?.total) || 0)
  if (total === 0) {
    classOptionsLoaded.value = true
    return
  }
  const pages = Math.min(Math.ceil(total / RANKING_PAGE_SIZE), RANKING_PAGE_SIZE)
  const options: ClassOption[] = []
  for (let page = 1; page <= pages; page += 1) {
    const response = await API.core.statistic.ranking({
      mode: "class",
      page,
      pageSize: RANKING_PAGE_SIZE,
    })
    if (!response.success) break
    const pageList = response.data?.data?.list || []
    for (const item of pageList) {
      const id = toNumber(item.classId ?? item.id)
      if (id <= 0) continue
      options.push({
        id,
        name: String(item.className || item.name || "班级 " + id),
        classType: String(item.classType || ""),
        term: String(item.term || ""),
      })
    }
    if (options.length >= total || pageList.length < RANKING_PAGE_SIZE) break
  }
  classOptions.value = options
  classOptionsLoaded.value = true
}

const loadMembers = async (): Promise<void> => {
  loading.value = true
  errorText.value = ""
  members.value = []
  try {
    const classId = selectedClassId.value
    // 先取 total（pageSize=1），再按 50/页拉全，避免被后端 pageSize 上限静默截断。
    const first = await API.core.statistic.ranking({
      mode: "user",
      classId: classId > 0 ? classId : undefined,
      page: 1,
      pageSize: 1,
    })
    if (!first.success) {
      memberTotal.value = 0
      errorText.value = first.message || "加载全组状态失败"
      return
    }
    const total = Math.max(0, Math.floor(toNumber(first.data?.data?.total)))
    memberTotal.value = total
    if (total === 0) return

    const pageCount = Math.min(Math.ceil(total / RANKING_PAGE_SIZE), MAX_RANKING_PAGES)
    const list: CoreStatisticRankingItem[] = []
    for (let page = 1; page <= pageCount; page += 1) {
      const response = await API.core.statistic.ranking({
        mode: "user",
        classId: classId > 0 ? classId : undefined,
        page,
        pageSize: RANKING_PAGE_SIZE,
      })
      if (!response.success) {
        memberTotal.value = 0
        errorText.value = response.message || "加载全组状态失败"
        return
      }
      const pageList = response.data?.data?.list
      if (!Array.isArray(pageList) || pageList.length === 0) break
      list.push(...pageList)
      if (list.length >= total || pageList.length < RANKING_PAGE_SIZE) break
    }
    members.value = list.map(toMemberRow)
    if (members.value.length < memberTotal.value) memberTotal.value = members.value.length
  } finally {
    loading.value = false
    loaded.value = true
  }
}

const onClassChange = async (event: Event): Promise<void> => {
  const next = Number((event.target as HTMLSelectElement).value) || 0
  if (next === selectedClassId.value) return
  selectedClassId.value = next
  await loadMembers()
}

onMounted(async () => {
  await Promise.all([loadClassOptions(), loadMembers()])
})

// PR7：KeepAlive 再次进入（距上次 >60s）刷新班级下拉与当前班级成员。
useActivationRefresh(() => {
  void loadClassOptions()
  void loadMembers()
})
</script>

<style scoped>
/* 仅排版：筛选下拉高度 / 状态列间距；颜色圆角字号全部来自公共类。 */
.coach-select {
  width: auto;
  min-width: 132px;
  max-width: 240px;
  height: 32px;
  padding: 0 8px;
  font-size: 13px;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/*
 * ≤640：design-system 的 .mrow 只有 3 列，但本页可见 4 列（成员 / 生涯AC / 本周AC / 状态），
 * 补成 4 列并收窄数值列，避免状态列换行把行撑高。
 */
@media (max-width: 640px) {
  .mrow {
    grid-template-columns: minmax(0, 1fr) 56px 64px 72px;
    gap: 8px;
  }
  .status-note {
    display: none;
  }
  /* 390 宽：姓名列优先，隐去「我」标签（个人主页仍可辨认） */
  .mrow .me-tag {
    display: none;
  }
  .coach-select {
    min-width: 110px;
    max-width: 190px;
  }
}
</style>
