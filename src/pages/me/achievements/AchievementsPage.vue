<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <div class="card">
      <div class="card-b toolbar">
        <div class="count">
          已解锁 <strong>{{ unlockedCount }}</strong> / {{ total }}
        </div>
        <div class="filters">
          <div class="seg-tabs" role="group" aria-label="成就分类">
            <button
              v-for="option in CATEGORY_OPTIONS"
              :key="option.value"
              type="button"
              class="t"
              :class="{ on: category === option.value }"
              @click="category = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <div class="seg-tabs" role="group" aria-label="解锁状态">
            <button
              v-for="option in STATUS_OPTIONS"
              :key="option.value"
              type="button"
              class="t"
              :class="{ on: status === option.value }"
              @click="status = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <div class="seg-tabs" role="group" aria-label="稀有度">
            <button
              v-for="option in RARITY_OPTIONS"
              :key="option.value"
              type="button"
              class="t"
              :class="{ on: rarity === option.value }"
              @click="rarity = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <label class="sort">
            <span>排序</span>
            <select
              :value="sortMode"
              @change="sortMode = ($event.target as HTMLSelectElement).value as SortMode"
            >
              <option value="RECENT">最近解锁</option>
              <option value="CATALOG">目录顺序</option>
              <option value="RARITY">稀有度</option>
            </select>
          </label>
        </div>
      </div>
    </div>

    <LoadingState v-if="loading" title="正在读取成就" />
    <ErrorState v-else-if="errorText" title="成就加载失败" :message="errorText" @retry="load" />
    <template v-else>
      <EmptyState
        v-if="!visible.length"
        title="没有符合条件的成就"
        description="换个筛选条件，或者清除筛选查看全部。"
      >
        <AppButton size="sm" @click="resetFilters">清除筛选</AppButton>
      </EmptyState>
      <div v-else class="wall">
        <AchievementCard
          v-for="item in visible"
          :key="item.id"
          :achievement="item"
          @open="detail = $event"
        />
      </div>
    </template>

    <AppModal
      :open="detail !== null"
      :title="detail?.title ?? ''"
      :subtitle="detailSubtitle"
      :width="480"
      @close="detail = null"
    >
      <template v-if="detail">
        <p class="detail-desc">{{ detail.description }}</p>
        <p class="detail-state">
          <template v-if="detail.unlocked">
            已解锁{{ detail.unlockedAt ? ` · ${detail.unlockedAt.slice(0, 10)}` : "" }}
          </template>
          <template v-else>未解锁</template>
        </p>
      </template>
    </AppModal>
  </section>
</template>

<script setup lang="ts">
/**
 * 称号与成就（/me/achievements）：成就墙。
 *
 * - 数据来自后端 `/api/achievements`（48 条进度）+ 前端公开元数据（34 条）；
 * - 隐藏未解锁只显示通用锁卡，防御性避免泄露条件；
 * - 筛选/排序都是本地纯函数，不重复请求。
 */
import { computed, onMounted, ref } from "vue"
import {
  AchievementCard,
  CATEGORY_LABEL,
  CATEGORY_OPTIONS,
  RARITY_LABEL,
  RARITY_OPTIONS,
  STATUS_OPTIONS,
  filterAchievements,
  sortAchievements,
  useAchievements,
  type CategoryFilter,
  type RarityFilter,
  type SortMode,
  type StatusFilter,
  type WallAchievement,
} from "@/features/stats"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "称号与成就" }]

const { loading, errorText, items, total, unlockedCount, load } = useAchievements()

const category = ref<CategoryFilter>("ALL")
const status = ref<StatusFilter>("ALL")
const rarity = ref<RarityFilter>("ALL")
const sortMode = ref<SortMode>("RECENT")
const detail = ref<WallAchievement | null>(null)

const visible = computed(() =>
  sortAchievements(
    filterAchievements(items.value, category.value, status.value, rarity.value),
    sortMode.value,
  ),
)

const detailSubtitle = computed(() => {
  if (!detail.value) return ""
  const parts: string[] = []
  if (detail.value.category) parts.push(CATEGORY_LABEL[detail.value.category])
  if (detail.value.rarity) parts.push(RARITY_LABEL[detail.value.rarity])
  return parts.join(" · ")
})

const resetFilters = () => {
  category.value = "ALL"
  status.value = "ALL"
  rarity.value = "ALL"
}

onMounted(load)
</script>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.count {
  color: var(--ink-2);
  font-size: 13px;
}
.count strong {
  color: var(--ink);
  font-weight: var(--fw-bold);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-left: auto;
}
.sort {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-3);
  font-size: 12px;
}
.wall {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
.detail-desc {
  margin: 0 0 12px;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 20px;
}
.detail-state {
  margin: 0;
  color: var(--ink-3);
  font-size: 12px;
}
@media (max-width: 1200px) {
  .wall {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 1024px) {
  .wall {
    grid-template-columns: minmax(0, 1fr);
  }
  .filters {
    margin-left: 0;
  }
}
@media (max-width: 640px) {
  .wall {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .filters .seg-tabs {
    flex-wrap: wrap;
  }
}
</style>
