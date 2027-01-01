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
    <div class="home-stat-head">
      <span class="home-stat-kicker">{{ item.kicker }}</span>
      <span
        v-if="switchable"
        class="home-stat-switch"
        data-testid="home-stat-switch"
        aria-hidden="true"
      >
        <span class="home-stat-switch-thumb"></span>
        <span class="home-stat-switch-opt" :data-on="showing ? undefined : 'true'">AC</span>
        <span class="home-stat-switch-opt" :data-on="showing ? 'true' : undefined">提交</span>
      </span>
    </div>
    <div class="home-stat-body">
      <div
        v-for="face in faces"
        :key="face.key"
        class="home-stat-face"
        :data-face="face.key"
        :data-active="face.active ? 'true' : 'false'"
        :aria-hidden="face.active ? undefined : 'true'"
      >
        <span
          class="home-stat-label"
          :data-testid="face.active ? item.testId + '-label' : undefined"
          >{{ face.view.label }}</span
        >
        <b
          class="home-stat-value num"
          :data-testid="face.active ? item.testId : undefined"
          :data-value="face.view.value ?? ''"
          >{{ face.view.valueText }}</b
        >
        <div class="home-stat-foot" :title="face.view.comparison?.detail">
          <template v-if="face.view.comparison">
            <span
              v-if="face.view.comparison.hasDelta"
              class="home-stat-delta"
              :data-direction="face.view.comparison.direction"
              :data-testid="face.active ? item.testId + '-delta' : undefined"
            >
              <span class="home-stat-arrow" aria-hidden="true">
                {{ face.view.comparison.arrow }}
              </span>
              <span>{{ face.view.comparison.percentText }}</span>
            </span>
            <span class="home-stat-caption">{{ face.view.comparison.caption }}</span>
          </template>
        </div>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 单张统计卡：AC 主态 + 可选的提交备选态，切换状态机在本卡内（useStatCardSwitch）。
 * 可切换卡是带 aria-pressed 的 button 语义控件；「总题数」卡没有备选，保持普通 article。
 * 两面叠在同一格，只切 opacity，避免字号与行高变化导致几何抖动。
 */
import { computed, ref } from "vue"
import { dashboardAriaLabel, type DashboardCardItem, type MetricView } from "./format"
import { useStatCardSwitch } from "./useStatCardSwitch"

interface FaceView {
  key: "ac" | "submits"
  view: MetricView
  active: boolean
}

const props = defineProps<{ item: DashboardCardItem }>()

const rootEl = ref<HTMLElement | null>(null)
const switchable = computed(() => props.item.alternate !== null)
const { showing, onPointerEnter, onPointerLeave, onPointerUp, onFocus, onBlur, onKeydown } =
  useStatCardSwitch(() => switchable.value, rootEl)

const active = computed(() =>
  showing.value && props.item.alternate ? props.item.alternate : props.item.primary,
)
const ariaLabel = computed(() => dashboardAriaLabel(props.item, showing.value))

const faces = computed<FaceView[]>(() => {
  const onSubmits = showing.value && props.item.alternate !== null
  const list: FaceView[] = [{ key: "ac", view: props.item.primary, active: !onSubmits }]
  if (props.item.alternate) {
    list.push({ key: "submits", view: props.item.alternate, active: onSubmits })
  }
  return list
})
</script>
