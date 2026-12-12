<template>
  <span
    class="title-emblem"
    :class="[`tone-${title.tone}`, { animated: isElite }]"
    :title="title.name + ' · ' + title.nameZh"
  >
    <span class="emblem-frame">
      <span class="emblem-body">
        <span class="emblem-shine" aria-hidden="true"></span>
        <svg
          class="emblem-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path :d="TITLE_ICON_PATHS[title.icon]" />
        </svg>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
/**
 * 成长称号小徽章（22×24 六边形，行内与名字同排）。配色对齐 CF 段位色阶，
 * Grandmaster 为黑底红框红图标。prefers-reduced-motion 下关闭动画。
 */
import { computed } from "vue"
import type { TitleLike } from "../titles"
import { TITLE_ICON_PATHS } from "../titleIcons"

const props = defineProps<{ title: TitleLike }>()

const isElite = computed(() =>
  ["red", "legendary", "admin", "teacher", "assistant"].includes(props.title.tone),
)
</script>

<style scoped>
.title-emblem {
  position: relative;
  display: inline-flex;
  width: 22px;
  height: 24px;
  flex: none;
  vertical-align: middle;
  filter: drop-shadow(
    0 0 4px color-mix(in srgb, var(--tone-glow, var(--title-gray)) 45%, transparent)
  );
  transition:
    transform 0.16s ease,
    filter 0.16s ease;
}
.title-emblem:hover {
  transform: translateY(-1px) scale(1.12);
  filter: drop-shadow(
    0 0 7px color-mix(in srgb, var(--tone-glow, var(--title-gray)) 72%, transparent)
  );
}

.emblem-frame {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
  background: linear-gradient(
    160deg,
    color-mix(in srgb, var(--tone-strong) 92%, var(--title-ink)),
    var(--tone-strong) 46%,
    color-mix(in srgb, var(--tone-strong) 52%, var(--title-black))
  );
}

.emblem-body {
  position: absolute;
  inset: 1.5px;
  display: flex;
  align-items: center;
  justify-content: center;
  clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
  background: radial-gradient(
    120% 95% at 50% 16%,
    color-mix(in srgb, var(--tone-strong) 34%, var(--title-deep)),
    var(--title-deep) 92%
  );
  color: var(--tone-strong);
}
.tone-legendary .emblem-frame {
  background: linear-gradient(
    160deg,
    color-mix(in srgb, var(--title-red) 24%, var(--title-black)),
    var(--title-black) 46%,
    color-mix(in srgb, var(--title-red) 8%, var(--title-black))
  );
}
.tone-legendary .emblem-body {
  background: radial-gradient(
    120% 95% at 50% 16%,
    color-mix(in srgb, var(--title-red) 18%, var(--title-black)),
    var(--title-black) 92%
  );
  color: var(--title-red-ink);
}

.emblem-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-ink) 42%, transparent) 0%,
    transparent 44%
  );
  pointer-events: none;
}

.emblem-icon {
  width: 11px;
  height: 11px;
  filter: drop-shadow(0 0 2px color-mix(in srgb, currentColor 60%, transparent));
}

.title-emblem.animated {
  animation: emblem-breathe 2.8s ease-in-out infinite;
}
@keyframes emblem-breathe {
  0%,
  100% {
    filter: drop-shadow(0 0 4px color-mix(in srgb, var(--tone-glow) 45%, transparent));
  }
  50% {
    filter: drop-shadow(0 0 8px color-mix(in srgb, var(--tone-glow) 80%, transparent));
  }
}

/* CF 段位色（跨主题称号色板） */
.tone-gray {
  --tone-strong: var(--title-gray);
  --tone-glow: var(--title-gray);
}
.tone-green {
  --tone-strong: var(--title-green);
  --tone-glow: var(--title-green);
}
.tone-cyan {
  --tone-strong: var(--title-cyan);
  --tone-glow: var(--title-cyan);
}
.tone-blue {
  --tone-strong: var(--title-blue);
  --tone-glow: var(--title-blue);
}
.tone-violet {
  --tone-strong: var(--title-violet);
  --tone-glow: var(--title-violet);
}
.tone-orange {
  --tone-strong: var(--title-orange);
  --tone-glow: var(--title-orange);
}
.tone-red {
  --tone-strong: var(--title-red);
  --tone-glow: var(--title-red);
}
.tone-legendary {
  --tone-strong: var(--title-black);
  --tone-glow: var(--title-red);
}
.tone-admin {
  --tone-strong: var(--title-gold);
  --tone-glow: var(--title-gold);
}
.tone-teacher {
  --tone-strong: var(--title-ice);
  --tone-glow: var(--title-ice);
}
.tone-assistant {
  --tone-strong: var(--title-jade);
  --tone-glow: var(--title-jade);
}

@media (prefers-reduced-motion: reduce) {
  .title-emblem,
  .title-emblem.animated {
    animation: none !important;
    transition: none !important;
  }
}
</style>
