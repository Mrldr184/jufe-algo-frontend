<template>
  <NoPermission v-if="classesForbidden" description="当前账号无权查看班级总览。" />

  <ErrorState
    v-else-if="classesError"
    title="班级列表加载失败"
    :message="classesError"
    @retry="emit('reloadClasses')"
  />

  <LoadingState v-else-if="classesLoading && classes.length === 0" title="正在读取班级列表" />

  <div v-else-if="classes.length === 0" class="card" data-testid="coach-empty">
    <EmptyState
      title="还没有可查看的班级"
      description="名单导入或管理员建班后，这里会出现班级与统计"
      icon="inbox"
    >
      <AppButton size="sm" @click="emit('reloadClasses')">刷新</AppButton>
    </EmptyState>
  </div>

  <div v-else class="grid">
    <section class="card" data-testid="coach-class-list">
      <div class="card-h">
        <div class="card-t">班级列表</div>
        <div
          class="card-s"
          data-testid="coach-class-summary"
          :data-truncated="classesHasMore ? 'true' : 'false'"
        >
          {{ classListSummary }}
        </div>
      </div>
      <div class="card-b class-list" role="group" aria-label="班级列表">
        <button
          v-for="item in classes"
          :key="item.id"
          type="button"
          class="select-item"
          :class="{ on: item.id === selectedId }"
          :aria-pressed="item.id === selectedId"
          :data-testid="'coach-class-' + item.id"
          @click="emit('selectClass', item.id)"
        >
          <span class="class-name">{{ item.name }}</span>
          <span class="meta meta-text">
            <span class="badge other">{{ classTypeLabel(item.type) }}</span>
            <span class="num">名单 {{ item.member_count ?? 0 }} 人</span>
          </span>
        </button>
      </div>
    </section>

    <div class="main-col">
      <section class="card" data-testid="coach-class-stats">
        <div class="card-h">
          <div class="card-t">班级统计</div>
          <div class="card-s">
            <template v-if="!statsLoading && statsClass">{{ statsClass.name }} · </template>
            <RouterLink v-if="selectedId" :to="'/classes/' + selectedId" class="link">
              查看班级详情 →
            </RouterLink>
          </div>
        </div>
        <div class="card-b">
          <ErrorState
            v-if="statsError"
            title="班级统计加载失败"
            :message="statsError"
            @retry="emit('retryStats')"
          />
          <template v-else-if="stats">
            <dl class="kpis" :aria-busy="statsLoading ? 'true' : undefined">
              <div class="kpi stat-tile">
                <dt class="stat-label">成员</dt>
                <dd class="stat-value stat-value-lg num">{{ stats.member_count }}</dd>
              </div>
              <div class="kpi stat-tile">
                <dt class="stat-label">已解决题数</dt>
                <dd class="stat-value stat-value-lg num">{{ stats.total_ac }}</dd>
              </div>
              <div class="kpi stat-tile">
                <dt class="stat-label">本周已解决</dt>
                <dd class="stat-value stat-value-lg num">{{ stats.week_ac }}</dd>
              </div>
              <div class="kpi stat-tile">
                <dt class="stat-label">人均已解决</dt>
                <dd class="stat-value stat-value-lg num">{{ stats.avg_ac.toFixed(1) }}</dd>
              </div>
              <div class="kpi stat-tile">
                <dt class="stat-label">本周活跃</dt>
                <dd class="stat-value stat-value-lg num">
                  {{ stats.active_members ?? "—" }}
                </dd>
              </div>
            </dl>
            <p v-if="statsNote" class="note" data-testid="coach-availability">
              {{ statsNote }}
            </p>
          </template>
          <LoadingState
            v-else-if="statsLoading"
            title="正在读取班级统计"
            subtitle=""
            :height="90"
          />
          <EmptyState v-else title="暂无班级统计" description="同步一次 OJ 数据后再看看" />
        </div>
      </section>

      <section class="card" data-testid="coach-class-ranking">
        <div class="card-h">
          <div class="card-t">班内榜</div>
          <div class="card-s">本班成员按已解决题数排名</div>
        </div>
        <div class="card-b">
          <RankingTable
            :rows="classRankRows"
            :my-rank="classRankMyRank"
            :loading="classRankLoading"
            :error-text="classRankError"
            @retry="emit('retryClassRanking')"
          />
          <CursorPager
            :has-prev="classRankHasPrev"
            :has-next="classRankHasNext"
            :depth="classRankDepth"
            :disabled="classRankLoading"
            @prev="emit('classRankGoPrev')"
            @next="emit('classRankGoNext')"
          />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router"
import type { AdminClass } from "@/features/admin-classes"
import { RankingTable, type RankingRow } from "@/features/rank"
import type { ClassStatistics } from "@/features/stats"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

defineProps<{
  classesForbidden: boolean
  classesError: string
  classesLoading: boolean
  classes: AdminClass[]
  classesHasMore: boolean
  selectedId: string
  classListSummary: string
  stats: ClassStatistics | null
  statsClass: AdminClass | null
  statsLoading: boolean
  statsError: string
  statsNote: string
  classRankRows: Record<string, unknown>[]
  classRankMyRank?: RankingRow | null
  classRankLoading: boolean
  classRankError: string
  classRankHasPrev: boolean
  classRankHasNext: boolean
  classRankDepth: number
}>()
const emit = defineEmits<{
  reloadClasses: []
  selectClass: [classId: string]
  retryStats: []
  retryClassRanking: []
  classRankGoPrev: []
  classRankGoNext: []
}>()

const classTypeLabel = (type: unknown): string => (type === "ELECTIVE" ? "选课班" : "行政班")
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: var(--gap);
  align-items: start;
  min-width: 0;
}
.main-col {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  min-width: 0;
}
.class-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 520px;
  overflow-y: auto;
}
.select-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-1);
  width: 100%;
  padding: 9px var(--sp-3);
  text-align: left;
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  cursor: pointer;
  transition:
    background-color 100ms ease,
    border-color 100ms ease;
}
.select-item:hover {
  border-color: var(--accent-line);
  background: var(--card-2);
}
.select-item.on {
  border-color: var(--accent-line);
  background: var(--accent-soft);
  box-shadow: inset 3px 0 0 var(--accent);
}
.select-item:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.select-item.on:focus-visible {
  box-shadow:
    inset 3px 0 0 var(--accent),
    var(--focus-ring);
}
.class-name {
  min-width: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  line-height: var(--lh-sm);
  overflow-wrap: anywhere;
}
.select-item.on .meta,
.select-item.on .badge {
  color: var(--ink);
}
.meta {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-wrap: wrap;
  font-size: var(--fs-2xs);
  line-height: var(--lh-2xs);
}
.kpis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--sp-2);
  margin: 0;
}
.kpi {
  margin: 0;
}
.kpi.stat-tile {
  padding: 10px var(--sp-3);
  border-color: var(--line-soft);
  border-radius: 10px;
  background: var(--card-2);
}
.kpi dd {
  margin: 2px 0 0;
}
.note {
  margin: 12px 0 0;
  overflow-wrap: anywhere;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .class-list {
    flex-direction: row;
    flex-wrap: nowrap;
    max-height: none;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .select-item {
    width: 220px;
    min-width: 0;
    flex: 0 0 220px;
  }
  .kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .grid,
  .main-col {
    gap: var(--sp-3);
  }
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kpi .stat-value-lg {
    font-size: var(--fs-2xl);
    line-height: var(--lh-2xl);
  }
}
</style>
