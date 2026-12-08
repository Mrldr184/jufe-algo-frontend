<template>
  <div class="platform-rows" :class="{ 'is-dense': dense }">
    <div v-if="showHeader" class="prow ph">
      <span></span>
      <span>平台</span>
      <span>AC 占比</span>
      <span class="pv">AC</span>
      <span class="pv">提交</span>
    </div>
    <div v-for="row in rows" :key="row.platform" class="prow">
      <i class="pdot" :data-platform="row.platform"></i>
      <span class="pn" :title="row.label">{{ row.label }}</span>
      <span class="pb"><b :style="barStyle(row.ac)"></b></span>
      <span class="pv">{{ formatCount(row.ac) }}</span>
      <span class="pv">{{ formatCount(row.submit) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { formatCount } from "@/shared/utils/datetime"
import { getPlatformLabel, PLATFORM_ORDER } from "@/shared/utils/platform"

/**
 * 平台明细表（PR2 首页 / PR6 训练页复用）。
 *
 * props 约定（稳定）：
 * - platforms: [{ platform, ac, submit }]；组件按 PLATFORM_ORDER 固定输出 6 行，
 *   缺失平台补 0（顺序 AtCoder / CodeForces / 牛客 / 洛谷 / 力扣 / QOJ）
 * - totalAc: 占比分母（用户总 AC）；不传时用 platforms 的 AC 之和
 * - showHeader: 是否显示表头（默认 true）
 *
 * 视觉全部走 design-system 的 .prow/.pdot/.pb/.pv，组件不写死颜色。
 */
interface PlatformRow {
  platform: string
  ac: number
  submit: number
}

const props = withDefaults(
  defineProps<{
    platforms?: PlatformRow[]
    totalAc?: number
    showHeader?: boolean
    /** 紧凑行高（首页右列首屏压缩用；默认 28px 不变） */
    dense?: boolean
  }>(),
  {
    platforms: () => [],
    totalAc: 0,
    showHeader: true,
    dense: false,
  },
)

const toNumber = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : 0
}

const rows = computed(() => {
  const byPlatform = new Map<string, PlatformRow>()
  for (const item of props.platforms) {
    if (item && item.platform) byPlatform.set(item.platform, item)
  }
  return PLATFORM_ORDER.map((platform) => {
    const item = byPlatform.get(platform)
    return {
      platform,
      label: getPlatformLabel(platform) || platform,
      ac: toNumber(item?.ac),
      submit: toNumber(item?.submit),
    }
  })
})

const denominator = computed(() => {
  const explicit = Number(props.totalAc)
  if (Number.isFinite(explicit) && explicit > 0) return explicit
  return rows.value.reduce((sum, row) => sum + row.ac, 0)
})

/** AC 占比（该平台 AC / 用户总 AC，demo 口径），0~100 整数百分比 */
const barPercent = (ac: number): number => {
  const total = denominator.value
  if (!total || total <= 0) return 0
  const percent = Math.round((toNumber(ac) / total) * 100)
  return Math.min(100, Math.max(0, percent))
}

const barStyle = (ac: number) => ({ width: String(barPercent(ac)) + "%" })
</script>

<style scoped>
/* 紧凑变体：仅首页右列使用，保证 1440×900 首屏不滚动；默认 28px 视觉不变。 */
.platform-rows.is-dense .prow {
  height: 22px;
}

.platform-rows.is-dense .prow.ph {
  height: 20px;
}

.platform-rows.is-dense .prow .pn {
  font-size: 11px;
}
</style>
