<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/tasks">← 任务列表</router-link>
    </div>

    <LoadingState v-if="loading" title="任务详情" subtitle="正在加载任务项与完成情况" />

    <div v-else-if="loadError" class="card">
      <div class="card-b">
        <ErrorState title="任务详情加载失败" :message="loadError" @retry="loadDetail" />
      </div>
    </div>

    <NoPermission
      v-else-if="forbidden"
      title="无权查看该任务"
      description="只有任务创建者、管理角色或任务对象成员可以查看这个任务。"
    >
      <AppButton size="sm" variant="primary" @click="goList">返回任务列表</AppButton>
      <AppButton size="sm" @click="goHome">回主页</AppButton>
    </NoPermission>

    <template v-else>
      <!-- 标题区：标题 / 状态 / 创建者 / 时间窗 + 角色动作 -->
      <div class="cd-head task-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="cd-name" :title="taskTitle">{{ taskTitle }}</span>
            <span class="st" :class="taskStatusClass(taskStatus, taskExpired)">{{
              taskStatusLabel(taskStatus, taskExpired)
            }}</span>
            <span v-if="archivedView" class="ro">归档快照 · 只读</span>
          </div>
          <div class="cd-meta">
            <span>创建者 {{ creatorText }}</span>
            <span>·</span>
            <span class="num"
              >{{ formatTaskDateTime(taskStartAt) }} → {{ formatTaskDateTime(taskDueAt) }}</span
            >
            <span>·</span>
            <span class="num">{{ items.length }} 项 · {{ targets.length }} 个对象</span>
          </div>
        </div>
        <div class="cd-right task-head-actions">
          <AppButton
            v-if="canViewStats && !archivedView && taskId > 0"
            size="sm"
            :disabled="exporting"
            @click="exportCsv"
          >
            {{ exporting ? "导出中…" : "导出 CSV" }}
          </AppButton>
          <template v-if="canManageTask && !archivedView">
            <AppButton size="sm" @click="openEditConfirm">修改任务</AppButton>
            <AppButton size="sm" variant="danger" @click="openArchive">归档任务</AppButton>
          </template>
        </div>
      </div>

      <!-- 归档提示条 -->
      <div v-if="archivedView" class="arch-bar">
        <span>
          归档于
          {{
            formatTaskDateTime(snapshot?.archivedAt || taskArchivedAt)
          }}：任务与完成记录已冻结为只读快照， 不再计入任何红点。
        </span>
        <span v-if="snapshotError" class="arch-warn">{{ snapshotError }}</span>
      </div>

      <div class="grid2">
        <!-- 主列：任务项清单 + 统计 / 归档快照 -->
        <div class="col">
          <section class="card">
            <div class="card-h">
              <div class="card-t">任务项</div>
              <div class="card-s">
                {{
                  myProgress
                    ? canViewStats
                      ? "自动判定 + 人工确认（人工优先）"
                      : "自动判定 · 人工项由教师/助教确认"
                    : canViewStats
                      ? "完成人数见统计卡"
                      : "指定题按生涯 AC 自动判定"
                }}
              </div>
              <div v-if="myProgress" class="r">
                <span class="muted num"
                  >{{ myProgress.doneItems }} / {{ myProgress.totalItems }} 项</span
                >
              </div>
            </div>
            <div class="card-b">
              <EmptyState
                v-if="items.length === 0"
                icon="inbox"
                title="任务没有任务项"
                description="数据异常或任务项已被清空，请返回列表刷新。"
              >
                <AppButton size="sm" @click="loadDetail">刷新</AppButton>
              </EmptyState>
              <div v-else class="rows">
                <div v-for="item in itemRows" :key="item.id" class="row tall item-row">
                  <span
                    class="item-mark"
                    :class="{ done: itemProgress(item.id)?.done }"
                    :title="
                      taskItemSourceLabel(
                        Boolean(itemProgress(item.id)?.done),
                        itemProgress(item.id)?.source,
                      )
                    "
                    aria-hidden="true"
                  >
                    {{ itemProgress(item.id)?.done ? "✓" : "○" }}
                  </span>
                  <span class="grow item-main">
                    <span class="r1 item-line">
                      <span class="item-title" :title="item.title">{{
                        item.title || itemTypeTitle(item)
                      }}</span>
                      <span class="badge other item-type">{{ itemTypeLabel(item.itemType) }}</span>
                    </span>
                    <span class="r2 item-meta">
                      <span v-if="item.manualDesc" class="item-desc" :title="item.manualDesc">{{
                        item.manualDesc
                      }}</span>
                      <span v-else-if="item.itemType === 'problem'" class="item-desc">
                        {{ getPlatformLabel(item.platform) }} · {{ item.problemKey }}
                      </span>
                      <span v-else-if="item.itemType === 'count'" class="item-desc">
                        任务窗口内 AC 去重题数 ≥ {{ item.targetCount }}
                      </span>
                    </span>
                  </span>
                  <span v-if="myProgress" class="item-state">
                    <span
                      class="st"
                      :class="
                        taskItemSourceClass(
                          Boolean(itemProgress(item.id)?.done),
                          itemProgress(item.id)?.source,
                        )
                      "
                      >{{
                        taskItemSourceLabel(
                          Boolean(itemProgress(item.id)?.done),
                          itemProgress(item.id)?.source,
                        )
                      }}</span
                    >
                  </span>
                  <a
                    v-if="itemProblemUrl(item)"
                    class="link item-link hide-640"
                    :href="itemProblemUrl(item)"
                    target="_blank"
                    rel="noopener noreferrer"
                    >题目 ↗</a
                  >
                </div>
              </div>
              <p v-if="myProgress" class="note">
                指定题按「生涯 AC」判定（布置前 AC 也算）；刷题量只统计任务开始~截止区间内的 AC；
                过期后手动项仍可由教师/助教/管理员补确认。
              </p>
            </div>
          </section>

          <!-- 管理角色统计（进行中任务） -->
          <template v-if="canViewStats && !archivedView">
            <LoadingState v-if="statsLoading" title="任务统计" subtitle="正在汇总完成情况" />
            <section v-else class="card">
              <div class="card-h">
                <div class="card-t">统计概览</div>
                <div class="card-s">数据同步至 {{ formatTaskSyncTime(stats?.dataSyncedAt) }}</div>
                <div class="r">
                  <span v-if="statsError" class="muted">{{ statsError }}</span>
                  <AppButton v-else size="sm" :disabled="statsLoading" @click="loadStats"
                    >刷新</AppButton
                  >
                </div>
              </div>
              <div class="card-b">
                <ErrorState
                  v-if="statsError && !stats"
                  title="任务统计加载失败"
                  :message="statsError"
                  @retry="loadStats"
                />
                <template v-else-if="stats">
                  <div class="stat-metrics">
                    <div class="m">
                      <span>对象成员</span><b class="num">{{ stats.totalMembers }}</b
                      ><span>人</span>
                    </div>
                    <div class="m">
                      <span>已完成</span><b class="num">{{ stats.completedMembers }}</b
                      ><span>人</span>
                    </div>
                    <div class="m">
                      <span>完成率</span
                      ><b class="num">{{ formatPercent(stats.completionRate) }}</b>
                    </div>
                  </div>

                  <div class="sub-h">分项完成人数</div>
                  <div class="rows">
                    <div v-for="item in stats.items" :key="item.itemId" class="row s stat-item">
                      <span class="grow stat-title" :title="item.title">{{ item.title }}</span>
                      <span class="badge other item-type hide-640">{{
                        itemTypeLabel(item.itemType)
                      }}</span>
                      <span class="stat-bar" aria-hidden="true">
                        <i
                          :style="{
                            width: statItemPercent(item) + '%',
                          }"
                        ></i>
                      </span>
                      <span class="num stat-count"
                        >{{ item.doneCount }} / {{ stats.totalMembers || 0 }}</span
                      >
                    </div>
                  </div>

                  <div class="sub-h">按对象对比</div>
                  <div v-if="stats.byTarget.length === 0" class="muted stat-empty">
                    暂无对象数据
                  </div>
                  <div v-else class="rows">
                    <div
                      v-for="target in stats.byTarget"
                      :key="targetKey(target)"
                      class="row s target-stat"
                    >
                      <span class="grow target-name" :title="target.targetName">{{
                        formatTaskTargetLabel(target)
                      }}</span>
                      <span class="muted num target-members">{{ target.members }} 人</span>
                      <span class="num stat-count"
                        >{{ target.completed }} / {{ target.members }}</span
                      >
                      <span class="num target-rate">{{
                        formatPercent(target.completionRate)
                      }}</span>
                    </div>
                  </div>
                </template>
              </div>
            </section>

            <section v-if="stats" class="card">
              <div class="card-h">
                <div class="card-t">未完成名单</div>
                <div class="card-s">缺哪几项一目了然；管理角色可手动确认/撤销</div>
                <div class="r">
                  <span class="muted num">{{ stats.unfinished.length }} 人未完成</span>
                </div>
              </div>
              <div class="card-b">
                <EmptyState
                  v-if="stats.unfinished.length === 0"
                  icon="trophy"
                  title="全部成员都已完成"
                  description="完成率 100%，无需人工补确认。"
                />
                <div v-else class="rows">
                  <div
                    v-for="member in stats.unfinished"
                    :key="member.userId"
                    class="row tall member-row"
                  >
                    <span class="avatar member-avatar">
                      <img v-if="member.avatar" :src="member.avatar" alt="" />
                      <template v-else>{{ memberInitial(member) }}</template>
                    </span>
                    <span class="grow member-main">
                      <span class="r1 member-line">
                        <span class="member-name" :title="memberName(member)">{{
                          memberName(member)
                        }}</span>
                        <span
                          v-if="member.studentId10 || member.studentId7"
                          class="member-sid num"
                          >{{ member.studentId10 || member.studentId7 }}</span
                        >
                        <span class="muted num member-progress"
                          >{{ member.doneItems }} / {{ member.totalItems }} 项</span
                        >
                      </span>
                      <span class="r2 member-missing">
                        <span
                          v-for="missing in member.missingItems"
                          :key="missing.itemId"
                          class="missing-chip"
                          :title="missing.title"
                        >
                          <span class="missing-title">{{ missing.title }}</span>
                          <button
                            v-if="canManualCheck"
                            type="button"
                            class="missing-act"
                            :disabled="checkingKey === manualKey(member.userId, missing.itemId)"
                            @click="openManualCheck(member, missing)"
                          >
                            {{
                              checkingKey === manualKey(member.userId, missing.itemId)
                                ? "确认中…"
                                : "确认"
                            }}
                          </button>
                        </span>
                      </span>
                    </span>
                  </div>
                </div>
                <p v-if="canManualCheck" class="note">
                  人工确认会覆盖自动判定（人工优先）；撤销后回到自动判定。助教只能确认本人选班班的学生。
                </p>
              </div>
            </section>

            <!-- 本次会话的人工确认记录：后端暂无「人工确认列表」接口，刷新后不再能直接撤销 -->
            <section v-if="manualRecords.length > 0" class="card">
              <div class="card-h">
                <div class="card-t">本次人工确认</div>
                <div class="card-s">撤销仅在本次页面会话内可操作</div>
              </div>
              <div class="card-b">
                <div class="rows">
                  <div v-for="record in manualRecords" :key="record.key" class="row s record-row">
                    <span class="grow record-text" :title="record.text">{{ record.text }}</span>
                    <span v-if="record.note" class="muted record-note" :title="record.note">{{
                      record.note
                    }}</span>
                    <AppButton
                      size="sm"
                      :disabled="undoingKey === record.key"
                      @click="undoManualCheck(record)"
                    >
                      {{ undoingKey === record.key ? "撤销中…" : "撤销" }}
                    </AppButton>
                  </div>
                </div>
              </div>
            </section>
          </template>

          <!-- 归档快照 -->
          <section v-if="archivedView" class="card">
            <div class="card-h">
              <div class="card-t">归档快照</div>
              <div class="card-s">归档瞬间固化的成员与完成结果</div>
              <div v-if="snapshot" class="r">
                <span class="muted num"
                  >完成率 {{ formatPercent(snapshot.summary.completionRate) }}</span
                >
              </div>
            </div>
            <div class="card-b">
              <ErrorState
                v-if="snapshotError"
                title="归档快照加载失败"
                :message="snapshotError"
                @retry="loadSnapshot"
              />
              <template v-else-if="snapshot">
                <div class="stat-metrics">
                  <div class="m">
                    <span>对象成员</span><b class="num">{{ snapshot.summary.totalMembers }}</b
                    ><span>人</span>
                  </div>
                  <div class="m">
                    <span>已完成</span><b class="num">{{ snapshot.summary.completedMembers }}</b
                    ><span>人</span>
                  </div>
                  <div class="m">
                    <span>完成率</span
                    ><b class="num">{{ formatPercent(snapshot.summary.completionRate) }}</b>
                  </div>
                </div>

                <div v-if="viewerMember" class="snapshot-self">
                  <div class="sub-h">我的完成记录</div>
                  <div class="rows">
                    <div v-for="item in snapshot.items" :key="item.id" class="row s snapshot-item">
                      <span class="item-title grow" :title="item.title">{{ item.title }}</span>
                      <span
                        class="st"
                        :class="
                          taskItemSourceClass(
                            Boolean(snapshotItemResult(item.id)?.done),
                            snapshotItemResult(item.id)?.source,
                          )
                        "
                        >{{
                          taskItemSourceLabel(
                            Boolean(snapshotItemResult(item.id)?.done),
                            snapshotItemResult(item.id)?.source,
                          )
                        }}</span
                      >
                    </div>
                  </div>
                </div>

                <template v-if="snapshotMembers.length > 0">
                  <div class="sub-h">成员完成记录（归档时快照）</div>
                  <div class="rows">
                    <div
                      v-for="member in pagedSnapshotMembers"
                      :key="member.userId"
                      class="row s snapshot-member"
                    >
                      <span class="grow snapshot-member-name" :title="snapshotMemberName(member)">{{
                        snapshotMemberName(member)
                      }}</span>
                      <span
                        v-if="member.studentId10 || member.studentId7"
                        class="muted num hide-640"
                        >{{ member.studentId10 || member.studentId7 }}</span
                      >
                      <span class="num snapshot-member-count"
                        >{{ member.doneItems }} / {{ member.totalItems }} 项</span
                      >
                      <span class="st" :class="member.done ? 'ok' : 'none'">{{
                        member.done ? "已完成" : "未完成"
                      }}</span>
                    </div>
                  </div>
                  <div v-if="snapshotMemberPages > 1" class="pager">
                    <AppButton
                      size="sm"
                      :disabled="snapshotMemberPage <= 1"
                      @click="snapshotMemberPage -= 1"
                    >
                      上一页
                    </AppButton>
                    <span class="muted num"
                      >第 {{ snapshotMemberPage }} / {{ snapshotMemberPages }} 页</span
                    >
                    <AppButton
                      size="sm"
                      :disabled="snapshotMemberPage >= snapshotMemberPages"
                      @click="snapshotMemberPage += 1"
                    >
                      下一页
                    </AppButton>
                  </div>
                </template>
              </template>
            </div>
          </section>
        </div>

        <!-- 右列：任务信息 + 我的进度 -->
        <div class="col">
          <section class="card">
            <div class="card-h">
              <div class="card-t">任务信息</div>
            </div>
            <div class="card-b">
              <dl class="info-list">
                <div class="info-row">
                  <dt>创建者</dt>
                  <dd>
                    {{ creatorText }}
                    <span class="muted">{{ roleLabel(taskCreatorRole) }}</span>
                  </dd>
                </div>
                <div class="info-row">
                  <dt>开始时间</dt>
                  <dd class="num">{{ formatTaskDateTime(taskStartAt) }}</dd>
                </div>
                <div class="info-row">
                  <dt>截止时间</dt>
                  <dd class="num">{{ formatTaskDateTime(taskDueAt) }}</dd>
                </div>
                <div class="info-row">
                  <dt>状态</dt>
                  <dd>
                    <span class="st" :class="taskStatusClass(taskStatus, taskExpired)">{{
                      taskStatusLabel(taskStatus, taskExpired)
                    }}</span>
                  </dd>
                </div>
                <div v-if="dataSyncedAt > 0" class="info-row">
                  <dt>数据同步至</dt>
                  <dd class="num">{{ formatTaskSyncTime(dataSyncedAt) }}</dd>
                </div>
              </dl>

              <div class="sub-h">布置对象</div>
              <div v-if="targets.length === 0" class="muted stat-empty">未设置对象</div>
              <div v-else class="target-chips">
                <span
                  v-for="target in targets"
                  :key="targetKey(target)"
                  class="target-chip"
                  :title="formatTaskTargetLabel(target)"
                >
                  <span class="chip-type">{{ targetTypeLabel(target.targetType) }}</span>
                  <span class="chip-name">{{ formatTaskTargetLabel(target) }}</span>
                  <span v-if="target.members > 0" class="num chip-members"
                    >{{ target.members }} 人</span
                  >
                </span>
              </div>

              <template v-if="taskDescription">
                <div class="sub-h">任务说明</div>
                <p class="task-desc">{{ taskDescription }}</p>
              </template>
            </div>
          </section>

          <section v-if="myProgress && !archivedView" class="card">
            <div class="card-h">
              <div class="card-t">我的进度</div>
              <div class="r">
                <span class="muted num"
                  >{{ myProgress.doneItems }} / {{ myProgress.totalItems }}</span
                >
              </div>
            </div>
            <div class="card-b">
              <div class="my-progress-head">
                <b class="num my-progress-pct">{{
                  taskProgressPercent(myProgress.doneItems, myProgress.totalItems)
                }}</b>
                <span class="muted">%</span>
              </div>
              <div class="my-progress-bar" aria-hidden="true">
                <i
                  :style="{
                    width: taskProgressPercent(myProgress.doneItems, myProgress.totalItems) + '%',
                  }"
                ></i>
              </div>
              <p class="note">
                {{
                  myProgress.done
                    ? "你已完成这个任务，等待截止或归档后进入「已完成」。"
                    : "完成全部任务项后自动标记完成；刷题量以任务窗口内的 AC 为准。"
                }}
              </p>
            </div>
          </section>
        </div>
      </div>
    </template>

    <!-- 修改任务二次确认：旧任务归档 + 新建任务 -->
    <AppModal
      :open="editConfirmOpen"
      title="修改任务？"
      subtitle="修改会归档当前任务并新建一个任务"
      @close="editConfirmOpen = false"
    >
      <p class="dlg-hint">
        保存后，当前任务会立即归档（成员与完成记录冻结为只读快照，不再计入红点），并
        创建一个内容为修改后的新任务；新任务的创建者记为本次操作者，完成情况将重新判定。
      </p>
      <template #footer>
        <AppButton size="sm" @click="editConfirmOpen = false">取消</AppButton>
        <AppButton size="sm" variant="primary" @click="goEdit">继续修改</AppButton>
      </template>
    </AppModal>

    <!-- 归档确认 -->
    <AppModal
      :open="archiveOpen"
      title="归档任务？"
      subtitle="归档后只保留只读快照"
      @close="closeArchive"
    >
      <p class="dlg-hint">
        归档后任务从「进行中」消失，不再计入任何红点；成员与完成记录会冻结为只读快照，
        可在「我布置的 → 已归档」里查看。归档不可恢复，也不能再人工确认。
      </p>
      <p v-if="archiveError" class="dlg-error">{{ archiveError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="archiving" @click="closeArchive">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="archiving" @click="submitArchive">
          {{ archiving ? "归档中…" : "确认归档" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 人工确认 -->
    <AppModal
      :open="manualOpen"
      title="人工确认完成"
      :subtitle="manualTarget ? manualTarget.member.name + ' · ' + manualTarget.item.title : ''"
      @close="closeManualCheck"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          人工确认优先于自动判定；撤销后回到自动判定。备注会写入确认记录（≤200 字）。
        </p>
        <label class="fld">
          <span>备注（可选）</span>
          <textarea
            v-model="manualNote"
            class="inp dlg-textarea"
            rows="3"
            maxlength="200"
            placeholder="例如：课代表已核对作业照片 / 线下完成"
            @keydown.enter.ctrl.prevent="submitManualCheck"
          ></textarea>
        </label>
        <p v-if="manualError" class="dlg-error">{{ manualError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="manualSaving" @click="closeManualCheck">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="manualSaving" @click="submitManualCheck">
          {{ manualSaving ? "确认中…" : "确认完成" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 任务详情（spec §8 / §11.2）。
 *
 * - 任务项清单：自己的完成状态（自动判定 / 人工确认 / 未完成）与三类 item 展示；
 * - 管理角色（教师/助教/管理员）：统计概览（完成率/分项/按对象）+ 未完成名单，
 *   可对未完成成员逐项人工确认（备注），本次会话内可撤销；
 * - 创建者/管理员：修改（旧归档+新建，二次确认）/ 归档（快照只读）；
 * - 归档任务：走 /task/archive/detail 快照，只读，不再统计/导出/人工确认。
 *
 * 注：后端当前没有「人工确认记录列表」接口，撤销只能在确认后的本次页面会话内操作；
 * 刷新后确认已落库、名单里不再出现该项，需后续接口（member×item source）补齐持久撤销。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, {
  type TaskArchiveDetailData,
  type TaskArchiveSnapshotMember,
  type TaskDetailData,
  type TaskItemInfo,
  type TaskItemProgressInfo,
  type TaskMissingItemInfo,
  type TaskStatsData,
  type TaskUnfinishedMemberInfo,
} from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import NoPermission from "@/components/states/NoPermission.vue"
import Link from "@/utils/link"
import { getPlatformLabel } from "@/utils/platform"
import { roleLabel } from "@/utils/role"
import {
  canUseManualTaskItems,
  emitTaskUpdated,
  formatTaskDateTime,
  formatTaskSyncTime,
  formatTaskTargetLabel,
  taskItemSourceClass,
  taskItemSourceLabel,
  taskProgressPercent,
  taskStatusClass,
  taskStatusLabel,
  TASK_ITEM_TYPE_LABELS,
  TASK_TARGET_TYPE_LABELS,
} from "@/utils/task"

defineOptions({ name: "TaskDetail" })

interface ManualRecord {
  key: string
  userId: number
  itemId: number
  text: string
  note: string
}

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const taskId = computed(() => Number(route.params.id) || 0)
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)

const loading = ref(true)
const loadError = ref("")
const forbidden = ref(false)
const detail = ref<TaskDetailData | null>(null)
const archivedView = ref(false)
const snapshotData = ref<TaskArchiveDetailData | null>(null)
const snapshotError = ref("")
const snapshotMemberPage = ref(1)

const stats = ref<TaskStatsData | null>(null)
const statsLoading = ref(false)
const statsError = ref("")

const exporting = ref(false)
const archiving = ref(false)
const archiveOpen = ref(false)
const archiveError = ref("")
const editConfirmOpen = ref(false)
const snapshotPageSize = 20
const checkingKey = ref("")
const undoingKey = ref("")
const manualRecords = ref<ManualRecord[]>([])
const manualOpen = ref(false)
const manualSaving = ref(false)
const manualError = ref("")
const manualNote = ref("")
const manualTarget = ref<{
  member: TaskUnfinishedMemberInfo
  item: TaskMissingItemInfo
} | null>(null)

/**
 * 归档回退视图（detail 403，例如成员转班/离校后）：live detail 为空，
 * 任务主体退回到 archive/detail 的 envelope task（完整 TaskInfo）与快照里冻结的 task，
 * 布置对象退回 snapshot.targets；避免标题显示「任务详情」、状态显示「进行中」、对象显示「未设置」。
 */
const task = computed(() => detail.value?.task || snapshotData.value?.task || null)
const snapshotTask = computed(() => snapshotData.value?.snapshot?.task || null)
const taskTitle = computed(() =>
  String(task.value?.title || snapshotTask.value?.title || "任务详情"),
)
const taskStatus = computed(() =>
  String(task.value?.status || (archivedView.value ? "archived" : "active")),
)
const taskStartAt = computed(() => Number(task.value?.startAt || snapshotTask.value?.startAt || 0))
const taskDueAt = computed(() => Number(task.value?.dueAt || snapshotTask.value?.dueAt || 0))
const taskArchivedAt = computed(
  () =>
    Number(task.value?.archivedAt || 0) ||
    Number(snapshotTask.value?.archivedAt || 0) ||
    Number(snapshotData.value?.archivedAt || 0) ||
    Number(snapshotData.value?.snapshot.archivedAt || 0),
)
const taskExpired = computed(
  () => taskStatus.value === "active" && taskDueAt.value > 0 && taskDueAt.value * 1000 < Date.now(),
)
const taskDescription = computed(() =>
  String(task.value?.description || snapshotTask.value?.description || "").trim(),
)
const creatorText = computed(() => {
  const creatorId = Number(task.value?.creatorId || snapshotTask.value?.creatorId || 0)
  return (
    String(task.value?.creatorName || "").trim() ||
    String(snapshotTask.value?.creatorName || "").trim() ||
    (creatorId > 0 ? "用户 #" + creatorId : "—")
  )
})
const taskCreatorRole = computed(
  () => Number(task.value?.creatorRole ?? snapshotTask.value?.creatorRole) || 0,
)

const items = computed<TaskItemInfo[]>(() => {
  const live = detail.value?.items
  if (Array.isArray(live) && live.length > 0) return live
  // 归档回退视图（live detail 403）：任务项清单改读快照冻结的 items。
  const snapshotItems = snapshotData.value?.snapshot?.items
  if (archivedView.value && Array.isArray(snapshotItems) && snapshotItems.length > 0) {
    return snapshotItems.map((item) => ({ ...item, sort: 0 }))
  }
  return []
})
const targets = computed(() => {
  // 归档视图优先展示冻结的布置对象；后端后续若裁剪 snapshot.targets 则回退 detail.targets。
  const snapshotTargets = snapshotData.value?.snapshot?.targets
  if (archivedView.value && Array.isArray(snapshotTargets) && snapshotTargets.length > 0) {
    return snapshotTargets
  }
  return detail.value?.targets || []
})
const myProgress = computed(() => detail.value?.myProgress || null)
const canViewStats = computed(() => isStaff.value && canUseManualTaskItems(userStore.roleId))
const canManualCheck = computed(
  () => !archivedView.value && Boolean(detail.value?.canManualCheck) && canViewStats.value,
)
const canManageTask = computed(() => Boolean(detail.value?.canManage))
const dataSyncedAt = computed(() =>
  Number(detail.value?.dataSyncedAt || stats.value?.dataSyncedAt || 0),
)

const snapshot = computed(() => snapshotData.value?.snapshot || null)
const snapshotMembers = computed<TaskArchiveSnapshotMember[]>(() => {
  if (!snapshot.value) return []
  return Array.isArray(snapshot.value.members) ? snapshot.value.members : []
})
const viewerMember = computed<TaskArchiveSnapshotMember | null>(() => {
  if (!snapshot.value) return null
  if (snapshot.value.member) return snapshot.value.member
  const currentUserId = Number(userStore.userId) || 0
  return snapshotMembers.value.find((member) => Number(member.userId) === currentUserId) || null
})
const snapshotMemberPages = computed(() =>
  Math.max(1, Math.ceil(snapshotMembers.value.length / snapshotPageSize)),
)
const pagedSnapshotMembers = computed(() => {
  const start = (snapshotMemberPage.value - 1) * snapshotPageSize
  return snapshotMembers.value.slice(start, start + snapshotPageSize)
})

const progressItemMap = computed<Map<number, TaskItemProgressInfo>>(() => {
  const map = new Map<number, TaskItemProgressInfo>()
  for (const item of myProgress.value?.items || []) map.set(Number(item.itemId), item)
  return map
})
const snapshotItemMap = computed<Map<number, { done: boolean; source: string }>>(() => {
  const map = new Map<number, { done: boolean; source: string }>()
  for (const item of viewerMember.value?.items || []) {
    map.set(Number(item.itemId), {
      done: Boolean(item.done),
      source: String(item.source || "none"),
    })
  }
  return map
})
const itemRows = computed(() =>
  items.value.slice().sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0)),
)

const itemProgress = (itemId: number): TaskItemProgressInfo | undefined =>
  progressItemMap.value.get(Number(itemId))
const snapshotItemResult = (itemId: number) => snapshotItemMap.value.get(Number(itemId))

const formatPercent = (value: unknown): string => {
  const number = Number(value)
  if (!Number.isFinite(number)) return "0%"
  return (Math.round(number * 100) / 100).toString() + "%"
}

const itemTypeLabel = (type: unknown): string =>
  TASK_ITEM_TYPE_LABELS[String(type || "") as keyof typeof TASK_ITEM_TYPE_LABELS] || "任务项"
const targetTypeLabel = (type: unknown): string =>
  TASK_TARGET_TYPE_LABELS[String(type || "") as keyof typeof TASK_TARGET_TYPE_LABELS] || "对象"
const itemTypeTitle = (item: { manualTitle?: string; title?: string }): string =>
  String(item.title || item.manualTitle || "任务项")
/** 题面链接：优先后端给的 problemUrl；为空时按平台+题号拼标准题面 URL（没把握返回空串不显示） */
const itemProblemUrl = (item: {
  platform?: string
  problemKey?: string
  problemUrl?: string
}): string => {
  const url = String(item.problemUrl || "").trim()
  if (url) return url
  return Link.buildProblemUrl(String(item.platform || ""), String(item.problemKey || ""))
}
const targetKey = (target: { targetType: string; targetId: number }): string =>
  String(target.targetType) + ":" + String(target.targetId)
const memberName = (member: TaskUnfinishedMemberInfo): string =>
  String(member.name || "").trim() ||
  String(member.username || "").trim() ||
  "用户 #" + member.userId
const memberInitial = (member: TaskUnfinishedMemberInfo): string => memberName(member).slice(0, 1)
const snapshotMemberName = (member: TaskArchiveSnapshotMember): string =>
  String(member.name || "").trim() ||
  String(member.username || "").trim() ||
  "用户 #" + member.userId
const manualKey = (userId: number, itemId: number): string => userId + ":" + itemId

const statItemPercent = (item: { doneCount: number }): number => {
  const total = Number(stats.value?.totalMembers) || 0
  if (total <= 0) return 0
  return Math.min(100, Math.round((Math.max(0, Number(item.doneCount) || 0) / total) * 100))
}

/** 加载任务详情；归档任务回落快照（成员转班后 detail 可能 403） */
const loadDetail = async () => {
  if (!taskId.value) {
    loadError.value = "任务 ID 无效"
    loading.value = false
    return
  }
  loading.value = true
  loadError.value = ""
  forbidden.value = false
  try {
    const response = await API.core.task.detail(taskId.value)
    if (!response.success) {
      // detail 失败时尝试归档快照：归档任务 + 已转班/离校成员仍有权限看自己的记录
      const archived = await API.core.task.archiveDetail(taskId.value)
      if (archived.success) {
        archivedView.value = true
        snapshotData.value = archived.data
        detail.value = null
        snapshotError.value = ""
        return
      }
      // 403（非创建者/管理角色/目标成员）走整页无权限态；其余（404/5xx）走卡内错误条
      const message = response.message || "获取任务详情失败"
      if (/无权|权限|非创建者/.test(message)) {
        forbidden.value = true
        loadError.value = ""
      } else {
        loadError.value = message
      }
      return
    }
    detail.value = response.data
    archivedView.value = response.data.task.status === "archived"
    if (archivedView.value) {
      await loadSnapshot()
    } else if (canViewStats.value) {
      await loadStats()
    }
  } finally {
    loading.value = false
  }
}

const loadSnapshot = async () => {
  snapshotError.value = ""
  const response = await API.core.task.archiveDetail(taskId.value)
  if (!response.success) {
    snapshotError.value = response.message || "获取归档快照失败"
    return
  }
  snapshotData.value = response.data
  snapshotMemberPage.value = 1
}

const loadStats = async () => {
  statsLoading.value = true
  statsError.value = ""
  try {
    const response = await API.core.task.stats({ taskId: taskId.value })
    if (!response.success) {
      statsError.value = response.message || "获取任务统计失败"
      return
    }
    stats.value = response.data
  } finally {
    statsLoading.value = false
  }
}

const exportCsv = async () => {
  if (exporting.value || !taskId.value) return
  exporting.value = true
  try {
    const response = await API.core.task.export({ taskId: taskId.value })
    Toast.stdResponse(response)
  } finally {
    exporting.value = false
  }
}

const openArchive = () => {
  archiveError.value = ""
  archiveOpen.value = true
}

const closeArchive = () => {
  if (archiving.value) return
  archiveOpen.value = false
}

const submitArchive = async () => {
  if (archiving.value || !taskId.value) return
  archiving.value = true
  archiveError.value = ""
  try {
    const response = await API.core.task.archive(taskId.value)
    if (!response.success) {
      archiveError.value = response.message || "归档任务失败"
      return
    }
    Toast.success(
      response.data.alreadyArchived ? "任务此前已归档" : "任务已归档，完成记录已冻结为快照",
    )
    archiveOpen.value = false
    emitTaskUpdated()
    await loadDetail()
  } finally {
    archiving.value = false
  }
}

const openEditConfirm = () => {
  editConfirmOpen.value = true
}

const goEdit = () => {
  editConfirmOpen.value = false
  void router.push("/tasks/" + taskId.value + "/edit")
}

const openManualCheck = (member: TaskUnfinishedMemberInfo, item: TaskMissingItemInfo) => {
  if (!canManualCheck.value) return
  manualTarget.value = { member, item }
  manualNote.value = ""
  manualError.value = ""
  manualOpen.value = true
}

const closeManualCheck = () => {
  if (manualSaving.value) return
  manualOpen.value = false
  manualTarget.value = null
}

const submitManualCheck = async () => {
  if (manualSaving.value || !manualTarget.value || !taskId.value) return
  const note = manualNote.value.trim()
  if (note.length > 200) {
    manualError.value = "备注不能超过 200 个字符"
    return
  }
  const target = manualTarget.value
  manualSaving.value = true
  manualError.value = ""
  checkingKey.value = manualKey(target.member.userId, target.item.itemId)
  try {
    const response = await API.core.task.manualCheck({
      taskId: taskId.value,
      itemId: target.item.itemId,
      userId: target.member.userId,
      done: true,
      note,
    })
    if (!response.success) {
      manualError.value = response.message || "人工确认失败"
      return
    }
    const key = manualKey(target.member.userId, target.item.itemId)
    manualRecords.value = [
      {
        key,
        userId: target.member.userId,
        itemId: target.item.itemId,
        text: memberName(target.member) + " · " + target.item.title,
        note,
      },
      ...manualRecords.value.filter((record) => record.key !== key),
    ]
    Toast.success("已人工确认完成" + (response.data.done ? "" : "（撤销后自动判定仍未完成）"))
    manualOpen.value = false
    manualTarget.value = null
    emitTaskUpdated()
    await loadStats()
  } finally {
    manualSaving.value = false
    checkingKey.value = ""
  }
}

const undoManualCheck = async (record: ManualRecord) => {
  if (undoingKey.value || !taskId.value) return
  undoingKey.value = record.key
  try {
    const response = await API.core.task.manualCheck({
      taskId: taskId.value,
      itemId: record.itemId,
      userId: record.userId,
      done: false,
    })
    if (!response.success) {
      Toast.error(response.message || "撤销人工确认失败")
      return
    }
    manualRecords.value = manualRecords.value.filter((item) => item.key !== record.key)
    Toast.success("已撤销人工确认，回到自动判定")
    emitTaskUpdated()
    await loadStats()
  } finally {
    undoingKey.value = ""
  }
}

const goList = () => {
  void router.push("/tasks")
}
const goHome = () => {
  void router.push("/")
}

onMounted(() => {
  void loadDetail()
})

watch(
  () => route.params.id,
  () => {
    detail.value = null
    stats.value = null
    snapshotData.value = null
    manualRecords.value = []
    void loadDetail()
  },
)
</script>

<style scoped>
/* 只补布局：标题区 / 任务项行 / 统计条 / 快照成员表 / 弹窗表单。 */
.task-head {
  flex-wrap: wrap;
  gap: 12px;
}

.task-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.arch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}

.arch-warn {
  color: var(--bad);
}

.item-row {
  gap: 12px;
}

.item-mark {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--line);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--ink-3);
  flex: none;
}

.item-mark.done {
  border-color: var(--ok);
  background: var(--ok-soft);
  color: var(--ok);
  font-weight: var(--fw-bold);
}

.item-main {
  display: block;
  min-width: 0;
}

.item-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.item-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.item-type {
  flex: none;
}

.item-meta {
  justify-content: flex-start;
  min-width: 0;
}

.item-desc {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-state {
  flex: none;
}

.item-link {
  flex: none;
}

.stat-metrics {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 4px 0 8px;
}

.stat-metrics .m {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-3);
}

.stat-metrics .m b {
  color: var(--ink);
  font-size: 20px;
  font-weight: var(--fw-bold);
}

.sub-h {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  padding: 12px 0 4px;
}

.stat-item,
.target-stat {
  gap: 12px;
}

.stat-title,
.target-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat-bar {
  width: 96px;
  height: 6px;
  border-radius: var(--r-pill);
  background: var(--card-3);
  overflow: hidden;
  flex: none;
}

.stat-bar i {
  display: block;
  height: 100%;
  border-radius: var(--r-pill);
  background: var(--accent);
}

.stat-count {
  width: 72px;
  text-align: right;
  font-size: 12px;
  color: var(--ink-2);
}

.target-members {
  flex: none;
}

.target-rate {
  width: 56px;
  text-align: right;
  font-weight: var(--fw-bold);
}

.stat-empty {
  padding: 8px 0;
}

.member-row {
  gap: 8px;
  height: auto;
  min-height: 52px;
  padding: 6px 0;
}

.member-avatar {
  flex: none;
}

.member-main {
  display: block;
  min-width: 0;
}

.member-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.member-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
}

.member-sid {
  flex: none;
  color: var(--ink-3);
  font-size: 11px;
}

.member-progress {
  flex: none;
}

.member-missing {
  justify-content: flex-start;
  gap: 4px;
  flex-wrap: wrap;
  overflow: hidden;
}

.missing-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  height: 22px;
  padding: 0 4px 0 8px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  border: 1px solid var(--line-soft);
  font-size: 11px;
  color: var(--ink-2);
}

.missing-title {
  min-width: 0;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.missing-act {
  border: 0;
  background: transparent;
  color: var(--accent);
  font-family: var(--font);
  font-size: 11px;
  font-weight: var(--fw-medium);
  cursor: pointer;
  padding: 0 4px;
  flex: none;
}

.missing-act:hover:not(:disabled) {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.missing-act:disabled {
  color: var(--ink-3);
  cursor: not-allowed;
}

.record-row {
  gap: 12px;
}

.record-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.record-note {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.snapshot-self {
  padding-top: 4px;
}

.snapshot-item,
.snapshot-member {
  gap: 12px;
}

.snapshot-member-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.snapshot-member-count {
  width: 88px;
  text-align: right;
  font-size: 12px;
  color: var(--ink-2);
}

.info-list {
  margin: 0;
  padding: 4px 0;
}

.info-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 4px 0;
  font-size: 12px;
  line-height: 18px;
}

.info-row dt {
  width: 72px;
  flex: none;
  color: var(--ink-3);
}

.info-row dd {
  margin: 0;
  min-width: 0;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.target-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 2px 0 4px;
}

.target-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  height: 24px;
  padding: 0 8px;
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

.chip-members {
  color: var(--ink-3);
  flex: none;
}

.task-desc {
  margin: 0;
  max-height: 160px;
  overflow-y: auto;
  padding: 8px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.my-progress-head {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.my-progress-pct {
  font-size: 28px;
  font-weight: var(--fw-bold);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.my-progress-bar {
  height: 8px;
  border-radius: var(--r-pill);
  background: var(--card-3);
  overflow: hidden;
  margin-top: 4px;
}

.my-progress-bar i {
  display: block;
  height: 100%;
  border-radius: var(--r-pill);
  background: var(--accent);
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

.dlg-textarea {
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
  .task-head-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .task-desc {
    max-height: none;
  }

  .missing-title {
    max-width: 120px;
  }

  .stat-bar {
    width: 56px;
  }
}
</style>
