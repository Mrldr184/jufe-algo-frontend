<template>
  <article
    ref="rootEl"
    class="home-stat"
    :data-card="item.key"
    :data-direction="active.comparison?.direction"
    :data-showing="switchable ? (showing ? 'submits' : 'ac') : undefined"
    :role="switchable ? 'button' : undefined"
    :tabindex="switchable ? 0 : undefined"
    :aria-pressed="switchable ? (showing ? 'true' : 'false') : undefined"
    :aria-label="ariaLabel"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
    @pointerup="onPointerUp"
    @focus="onFocus"
    @blur="onBlur"
    @keydown="onKeydown"
  >
    <span class="home-stat-kicker">
      {{ item.kicker }}<span v-if="switchable" class="home-stat-hint" aria-hidden="true">提交</span>
    </span>
    <span class="home-stat-label">{{ active.label }}</span>
    <b class="home-stat-value num" :data-testid="item.testId" :data-value="active.value ?? ''">
      {{ active.valueText }}
    </b>
    <div v-if="active.comparison" class="home-stat-foot" :title="active.comparison.detail">
      <span
        class="home-stat-delta"
        :data-direction="active.comparison.direction"
        :data-testid="item.testId + '-delta'"
      >
        <span aria-hidden="true">{{ active.comparison.arrow }}</span>
        <span>{{ active.comparison.percentText }}</span>
      </span>
      <span class="home-stat-caption">{{ active.comparison.caption }}</span>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 单张统计卡：AC 主态 + 可选的提交备选态，切换状态机在本卡内（useStatCardSwitch）。
 * 可切换卡是带 aria-pressed 的 button 语义控件；「总题数」卡没有备选，保持普通 article。
 */
import { computed, ref } from "vue"
import { dashboardAriaLabel, type DashboardCardItem } from "./format"
import { useStatCardSwitch } from "./useStatCardSwitch"

const props = defineProps<{ item: DashboardCardItem }>()

const rootEl = ref<HTMLElement | null>(null)
const switchable = computed(() => props.item.alternate !== null)
const { showing, onPointerEnter, onPointerLeave, onPointerUp, onFocus, onBlur, onKeydown } =
  useStatCardSwitch(() => switchable.value, rootEl)

const active = computed(() =>
  showing.value && props.item.alternate ? props.item.alternate : props.item.primary,
)
const ariaLabel = computed(() => dashboardAriaLabel(props.item, showing.value))
</script>
