<template>
  <div class="stack">
    <div v-if="initialLoading" class="stack">
      <LoadingState title="我的团队" subtitle="正在加载团队数据" />
      <LoadingState title="全站团队" subtitle="正在加载团队列表" />
    </div>

    <template v-else>
      <!-- 我的团队：未加入时给出创建入口；教师账号只读 -->
      <section class="card">
        <div class="card-h">
          <div class="card-t">我的团队</div>
          <div v-if="myTeam" class="card-s">
            {{ myRole === "leader" ? "你是组长" : "你是成员" }} · 含队长 {{ myTeam.members }} 人
          </div>
          <div class="r">
            <AppButton v-if="myTeam" size="sm" variant="primary" @click="goTeamDetail(myTeam.id)">
              进入团队 →
            </AppButton>
          </div>
        </div>
        <div class="card-b">
          <div v-if="myLoading" class="load-b"></div>
          <ErrorState
            v-else-if="myError"
            title="我的团队加载失败"
            :message="myError"
            @retry="loadMy"
          />
          <template v-else-if="myTeam">
            <div class="team-metrics">
              <div class="m">
                <span>成员</span><b>{{ myTeam.members }}</b
                ><span>/ {{ TEAM_MAX_MEMBERS }}</span>
              </div>
              <div class="m">
                <span>本周 AC</span><b>{{ myStats.weekAc }}</b>
              </div>
              <div class="m">
                <span>人均 AC</span><b>{{ myStats.avgAc }}</b>
              </div>
              <div class="m">
                <span>本周活跃</span><b>{{ myStats.activeMembers }}</b
                ><span>人</span>
              </div>
              <div class="m">
                <span>生涯 AC</span><b>{{ myStats.totalAc }}</b>
              </div>
            </div>
            <p class="team-meta muted">
              组长 {{ myTeam.leaderName || "—" }} · 创建于 {{ formatTeamDate(myTeam.createdAt) }} ·
              公告与成员管理在团队详情页
            </p>
          </template>
          <EmptyState
            v-else
            icon="inbox"
            :title="isTeacher ? '教师账号不参与团队' : '还没有加入团队'"
            :description="
              isTeacher
                ? '教师为只读角色：可以浏览全站团队与详情，不能创建、申请或管理团队。'
                : '在全站团队里申请加入，或自己创建一支队伍（含组长最多 ' +
                  TEAM_MAX_MEMBERS +
                  ' 人）。'
            "
          >
            <AppButton v-if="canWrite" size="sm" variant="primary" @click="openCreate">
              创建团队
            </AppButton>
            <AppButton v-if="canWrite" size="sm" @click="focusList">浏览全站团队</AppButton>
          </EmptyState>
        </div>
      </section>

      <div class="grid2">
        <!-- 全站团队：搜索 + 分页 -->
        <section class="card" id="all-teams">
          <div class="card-h">
            <div class="card-t">全站团队</div>
            <div class="card-s">含队长最多 {{ TEAM_MAX_MEMBERS }} 人 · 申请制</div>
            <div class="r">
              <span v-if="listLoading" class="spin" aria-hidden="true"></span>
              <span class="muted num">共 {{ total }} 个</span>
            </div>
          </div>
          <div class="card-b">
            <div class="team-toolbar">
              <input
                v-model="keywordInput"
                class="inp team-search"
                type="search"
                name="teamKeyword"
                placeholder="搜索队名"
                aria-label="搜索队名"
                @keydown.enter.prevent="search"
              />
              <AppButton size="sm" :disabled="listLoading" @click="search">搜索</AppButton>
              <AppButton
                v-if="!keyword && canWrite"
                size="sm"
                variant="primary"
                @click="openCreate"
              >
                创建团队
              </AppButton>
              <AppButton v-if="keyword" size="sm" @click="resetSearch">清空</AppButton>
            </div>

            <ErrorState
              v-if="listError"
              title="团队列表加载失败"
              :message="listError"
              @retry="loadList"
            />
            <EmptyState
              v-else-if="!listLoading && teams.length === 0"
              icon="search"
              :title="keyword ? '没有找到匹配的团队' : '还没有团队'"
              :description="
                keyword
                  ? '换个关键词试试，或清空搜索查看全部团队。'
                  : isTeacher
                    ? '等学生创建团队后会显示在这里。'
                    : '创建第一支团队，再让同学们在列表里申请加入。'
              "
            >
              <AppButton
                v-if="!keyword && canWrite"
                size="sm"
                variant="primary"
                @click="openCreate"
              >
                创建团队
              </AppButton>
              <AppButton v-if="keyword" size="sm" @click="resetSearch">清空搜索</AppButton>
            </EmptyState>
            <template v-else>
              <div class="rows">
                <div v-for="team in teams" :key="team.id" class="row tall team-row">
                  <router-link class="row-main grow" :to="'/teams/' + team.id">
                    <span class="r1 team-name" :title="team.name">{{ team.name }}</span>
                    <span class="r2">
                      <span class="team-intro" :title="team.intro || '暂无简介'">{{
                        team.intro || "暂无简介"
                      }}</span>
                      <span class="team-leader" :title="'队长 ' + team.leaderName"
                        >队长 {{ team.leaderName || "—" }}</span
                      >
                    </span>
                  </router-link>
                  <span class="muted num team-count" :title="'含队长 ' + team.members + ' 人'"
                    >{{ team.members }} / {{ TEAM_MAX_MEMBERS }}</span
                  >
                  <span class="team-action">
                    <template v-if="team.myStatus === 'none'">
                      <span v-if="!canWrite" class="st none">只读</span>
                      <span
                        v-else-if="myTeam"
                        class="muted team-locked"
                        title="你已在其他团队中，需先退出才能申请"
                        >已有队伍</span
                      >
                      <AppButton
                        v-else
                        size="sm"
                        variant="primary"
                        :disabled="team.members >= TEAM_MAX_MEMBERS"
                        :title="team.members >= TEAM_MAX_MEMBERS ? '团队已满员' : undefined"
                        @click="openApply(team)"
                      >
                        {{ team.members >= TEAM_MAX_MEMBERS ? "已满员" : "申请加入" }}
                      </AppButton>
                    </template>
                    <span v-else class="st" :class="teamMyStatusClass(team.myStatus)">{{
                      teamMyStatusLabel(team.myStatus)
                    }}</span>
                  </span>
                </div>
              </div>
              <div v-if="totalPages > 1" class="pager">
                <AppButton
                  size="sm"
                  :disabled="listLoading || page <= 1"
                  @click="changePage(page - 1)"
                >
                  上一页
                </AppButton>
                <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
                <AppButton
                  size="sm"
                  :disabled="listLoading || page >= totalPages"
                  @click="changePage(page + 1)"
                >
                  下一页
                </AppButton>
              </div>
            </template>
          </div>
        </section>

        <!-- 我的申请：打开本页即视为查看，自动清结果未读红点 -->
        <section class="card">
          <div class="card-h">
            <div class="card-t">我的申请</div>
            <div class="card-s">组长审批后结果显示在这里</div>
            <div v-if="applicationsUnread > 0" class="r">
              <span class="badge ac">{{ applicationsUnread }} 条新结果</span>
            </div>
          </div>
          <div class="card-b">
            <div v-if="myLoading && !myData" class="load-b"></div>
            <ErrorState
              v-else-if="myError"
              title="我的申请加载失败"
              :message="myError"
              @retry="loadMy"
            />
            <EmptyState
              v-else-if="applications.length === 0"
              icon="inbox"
              title="还没有提交过入队申请"
              :description="
                isTeacher
                  ? '教师账号只读，不参与入队申请。'
                  : '在全站团队里申请加入，组长审批后结果会更新在这里。'
              "
            />
            <div v-else class="rows">
              <div
                v-for="application in applications"
                :key="application.id"
                class="row tall app-row"
              >
                <router-link class="row-main grow" :to="'/teams/' + application.teamId">
                  <span class="r1 team-name">
                    {{ application.teamName || "团队 " + application.teamId }}
                    <span v-if="application.unread" class="badge ac app-new">新</span>
                  </span>
                  <span class="r2">
                    <span class="app-reason" :title="application.reason || '未填写申请理由'">{{
                      application.reason ? "申请理由：" + application.reason : "未填写申请理由"
                    }}</span>
                    <span class="num">{{
                      formatTeamDateTime(application.reviewedAt || application.createdAt)
                    }}</span>
                  </span>
                </router-link>
                <span class="st" :class="teamApplicationStatusClass(application.status)">{{
                  teamApplicationStatusLabel(application.status)
                }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- 创建团队 -->
    <AppModal
      :open="createOpen"
      title="创建团队"
      :subtitle="'创建后你自动成为组长；含组长最多 ' + TEAM_MAX_MEMBERS + ' 人'"
      @close="closeCreate"
    >
      <div class="dlg-form">
        <label class="fld">
          <span>团队名称</span>
          <input
            v-model="createForm.name"
            class="inp"
            type="text"
            name="teamName"
            maxlength="64"
            placeholder="1-64 个字符，全站团队内不区分大小写唯一"
            @keydown.enter.prevent="submitCreate"
          />
        </label>
        <label class="fld">
          <span>团队简介（可选）</span>
          <textarea
            v-model="createForm.intro"
            class="inp team-textarea"
            name="teamIntro"
            rows="3"
            maxlength="500"
            placeholder="一句话介绍团队方向，≤500 字"
          ></textarea>
        </label>
        <p v-if="createError" class="dlg-error">{{ createError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="createSaving" @click="closeCreate">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="createSaving" @click="submitCreate">
          {{ createSaving ? "创建中…" : "创建团队" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 申请加入 -->
    <AppModal
      :open="applyOpen"
      :title="'申请加入「' + (applyTarget?.name || '') + '」'"
      :subtitle="'组长审批通过后入队；申请中不占名额，含队长最多 ' + TEAM_MAX_MEMBERS + ' 人'"
      @close="closeApply"
    >
      <div class="dlg-form">
        <p class="muted dlg-hint">
          组长会在团队详情页看到你的申请与理由；被拒或被移出后仍可再次申请。
        </p>
        <label class="fld">
          <span>申请理由（可选）</span>
          <textarea
            v-model="applyForm.reason"
            class="inp team-textarea"
            name="applyReason"
            rows="3"
            maxlength="200"
            placeholder="简单介绍自己或加入原因，≤200 字"
          ></textarea>
        </label>
        <p v-if="applyError" class="dlg-error">{{ applyError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="applySaving" @click="closeApply">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="applySaving" @click="submitApply">
          {{ applySaving ? "提交中…" : "提交申请" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 团队列表（spec §7 / §11.2；v11 结构）。
 *
 * - 我的团队（含统计）+ 全站团队列表（搜索 / 分页）+ 我的申请状态；
 * - 创建团队（自动成为组长）/ 申请加入（申请制，无邀请）；
 * - 红点口径（§11.3）：打开本页 = 查看「我的申请」，若有结果未读则调用
 *   applications/viewed 清红点，并广播 TEAM_UPDATED_EVENT 让侧栏同步；
 * - 角色：教师只读（隐藏创建 / 申请）；学生不能审批（审批只在详情页组长可见）。
 */
import { computed, onMounted, reactive, ref } from "vue"
import { useRouter } from "vue-router"
import API, { type TeamApplicationInfo, type TeamListItem, type TeamMyData } from "@/utils/api"
import Toast from "@/utils/toast"
import { useUserStore } from "@/stores/user"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import {
  emitTeamUpdated,
  formatTeamDate,
  formatTeamDateTime,
  TEAM_MAX_MEMBERS,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
  teamMyStatusClass,
  teamMyStatusLabel,
} from "@/utils/team"

defineOptions({ name: "Teams" })

const PAGE_SIZE = 10

const router = useRouter()
const userStore = useUserStore()

const isTeacher = computed(() => userStore.isTeacher)
/** 创建 / 申请：学生、助教、管理员可用；教师只读 */
const canWrite = computed(() => !isTeacher.value)

const initialLoading = ref(true)
const myLoading = ref(false)
const myError = ref("")
const myData = ref<TeamMyData | null>(null)
const myTeam = computed(() => myData.value?.team ?? null)
const myRole = computed(() => myData.value?.myRole || "")
const myStats = computed(
  () =>
    myData.value?.stats ?? {
      weekAc: 0,
      avgAc: 0,
      activeMembers: 0,
      totalAc: 0,
      members: 0,
    },
)
const applications = ref<TeamApplicationInfo[]>([])
const applicationsUnread = computed(() => applications.value.filter((item) => item.unread).length)

const listLoading = ref(false)
const listError = ref("")
const teams = ref<TeamListItem[]>([])
const total = ref(0)
const page = ref(1)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const keywordInput = ref("")
const keyword = ref("")

const createOpen = ref(false)
const createSaving = ref(false)
const createError = ref("")
const createForm = reactive({ name: "", intro: "" })

const applyOpen = ref(false)
const applySaving = ref(false)
const applyError = ref("")
const applyTarget = ref<TeamListItem | null>(null)
const applyForm = reactive({ reason: "" })

const goTeamDetail = (teamId: number) => {
  void router.push("/teams/" + teamId)
}

const focusList = () => {
  document.getElementById("all-teams")?.scrollIntoView({ behavior: "smooth", block: "start" })
}

/** 我的团队 + 我的申请；打开本页清「结果未读」红点（spec §7.2-3.5） */
const loadMy = async () => {
  myLoading.value = true
  myError.value = ""
  try {
    const response = await API.user.team.my()
    if (!response.success) {
      myError.value = response.message || "获取我的团队失败"
      return
    }
    myData.value = response.data
    applications.value = response.data.applications
    if (response.data.unreadResults > 0) {
      const viewed = await API.user.team.applicationsViewed([])
      if (viewed.success) {
        applications.value = applications.value.map((item) =>
          item.status === "pending" ? item : { ...item, unread: false, viewedByApplicant: true },
        )
        myData.value = { ...response.data, unreadResults: 0 }
        emitTeamUpdated()
      }
    }
  } finally {
    myLoading.value = false
  }
}

const loadList = async () => {
  listLoading.value = true
  listError.value = ""
  try {
    const response = await API.user.team.list({
      keyword: keyword.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      listError.value = response.message || "获取团队列表失败"
      return
    }
    teams.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    listLoading.value = false
  }
}

const search = () => {
  keyword.value = keywordInput.value.trim()
  page.value = 1
  void loadList()
}

const resetSearch = () => {
  keywordInput.value = ""
  keyword.value = ""
  page.value = 1
  void loadList()
}

const changePage = (next: number) => {
  if (listLoading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadList()
}

const openCreate = () => {
  if (!canWrite.value) return
  createError.value = ""
  createForm.name = ""
  createForm.intro = ""
  createOpen.value = true
}

const closeCreate = () => {
  if (createSaving.value) return
  createOpen.value = false
}

const submitCreate = async () => {
  if (createSaving.value) return
  if (!canWrite.value) {
    createError.value = "教师账号只读，不能创建团队"
    return
  }
  const name = createForm.name.trim()
  const intro = createForm.intro.trim()
  if (!name) {
    createError.value = "请输入团队名称"
    return
  }
  if (name.length > 64) {
    createError.value = "队名不能超过 64 个字符"
    return
  }
  if (intro.length > 500) {
    createError.value = "团队简介不能超过 500 个字符"
    return
  }
  createSaving.value = true
  createError.value = ""
  try {
    const response = await API.user.team.create({ name, intro })
    if (!response.success) {
      createError.value = response.message || "创建团队失败"
      return
    }
    Toast.success("团队创建成功，你已成为组长")
    createOpen.value = false
    emitTeamUpdated()
    await Promise.all([loadMy(), loadList()])
    if (response.data.teamId > 0) goTeamDetail(response.data.teamId)
  } finally {
    createSaving.value = false
  }
}

const openApply = (team: TeamListItem) => {
  if (!canWrite.value || myTeam.value) return
  applyTarget.value = team
  applyForm.reason = ""
  applyError.value = ""
  applyOpen.value = true
}

const closeApply = () => {
  if (applySaving.value) return
  applyOpen.value = false
  applyTarget.value = null
}

const submitApply = async () => {
  if (applySaving.value || !applyTarget.value) return
  const reason = applyForm.reason.trim()
  if (reason.length > 200) {
    applyError.value = "申请理由不能超过 200 个字符"
    return
  }
  applySaving.value = true
  applyError.value = ""
  try {
    const response = await API.user.team.apply({ teamId: applyTarget.value.id, reason })
    if (!response.success) {
      applyError.value = response.message || "申请加入团队失败"
      return
    }
    Toast.success("申请已提交，等待组长审批")
    applyOpen.value = false
    applyTarget.value = null
    emitTeamUpdated()
    await Promise.all([loadMy(), loadList()])
  } finally {
    applySaving.value = false
  }
}

onMounted(async () => {
  try {
    await Promise.all([loadMy(), loadList()])
  } finally {
    initialLoading.value = false
  }
})
</script>

<style scoped>
/* 只补布局：搜索工具栏 / 团队行两行结构 / 弹窗表单；颜色字号全部走公共类。 */
.team-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0 12px;
  flex-wrap: wrap;
}

.team-search {
  flex: 1 1 160px;
  max-width: 320px;
  height: 30px;
  font-size: 12px;
}

.team-row {
  gap: 12px;
}

.row-main {
  display: block;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.team-name {
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.row-main:hover .team-name {
  color: var(--accent);
}

.team-intro {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-leader {
  flex: none;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-count {
  flex: none;
  font-size: 12px;
}

.team-locked {
  flex: none;
  white-space: nowrap;
}

.team-action {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 76px;
}

.team-metrics {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 4px 0;
}

.team-meta {
  margin-top: 4px;
}

.app-row {
  gap: 12px;
}

.app-reason {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-new {
  margin-left: 4px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.team-textarea {
  height: auto;
  min-height: 72px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.6;
}

.dlg-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

@media (max-width: 640px) {
  .team-search {
    max-width: none;
  }

  .row.team-row {
    gap: 8px;
  }

  .team-leader {
    display: none;
  }
}
</style>
