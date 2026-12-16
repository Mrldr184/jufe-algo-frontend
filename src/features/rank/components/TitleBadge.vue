<template>
  <span
    class="title-badge"
    :class="[`tone-${title.tone}`, { animated: isElite }]"
    :title="title.name + ' · ' + title.nameZh"
  >
    <span class="title-glow" aria-hidden="true"></span>
    <svg
      class="title-icon"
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
    <span class="title-name">{{ title.name }}</span>
  </span>
</template>

<script setup lang="ts">
/**
 * 称号标签（行内 pill，成长 / 角色共用）。底色沿 Codeforces 段位色阶：
 * 灰 → 绿 → 青 → 蓝 → 紫 → 橙 → 红 → 黑红；成长称号文字取 45% 称号色 + ink。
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
.title-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  max-width: 100%;
  padding: 0 9px;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: var(--r-pill);
  font-family: var(--font);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-medium);
  line-height: var(--lh-2xs);
  white-space: nowrap;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    border-color 0.18s ease;
}
.title-badge:hover {
  transform: translateY(-1px);
}
.title-name {
  letter-spacing: 0.3px;
}
.title-icon {
  width: 13px;
  height: 13px;
  flex: none;
  filter: drop-shadow(0 0 2px color-mix(in srgb, currentColor 55%, transparent));
}
.title-glow {
  position: absolute;
  inset: -6px;
  border-radius: var(--r-pill);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
.title-badge:hover .title-glow {
  opacity: 1;
}

/* CF 段位色：灰 → 绿 → 青 → 蓝 → 紫 → 橙 → 红 → 黑红 */
.tone-gray {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-gray) 22%, transparent),
    color-mix(in srgb, var(--title-gray) 10%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-gray) 50%, transparent);
  color: var(--ink);
}
.tone-green {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-green) 20%, transparent),
    color-mix(in srgb, var(--title-green) 8%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-green) 52%, transparent);
  color: color-mix(in srgb, var(--title-green) 45%, var(--ink));
  text-shadow: 0 0 7px color-mix(in srgb, var(--title-green) 30%, transparent);
}
.tone-cyan {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-cyan) 22%, transparent),
    color-mix(in srgb, var(--title-cyan) 9%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-cyan) 54%, transparent);
  color: color-mix(in srgb, var(--title-cyan) 45%, var(--ink));
  text-shadow: 0 0 7px color-mix(in srgb, var(--title-cyan) 32%, transparent);
}
.tone-blue {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-blue) 22%, transparent),
    color-mix(in srgb, var(--title-blue) 9%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-blue) 54%, transparent);
  color: color-mix(in srgb, var(--title-blue) 45%, var(--ink));
  text-shadow: 0 0 7px color-mix(in srgb, var(--title-blue) 32%, transparent);
}
.tone-violet {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-violet) 24%, transparent),
    color-mix(in srgb, var(--title-violet) 10%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-violet) 56%, transparent);
  color: color-mix(in srgb, var(--title-violet) 45%, var(--ink));
  text-shadow: 0 0 7px color-mix(in srgb, var(--title-violet) 34%, transparent);
}
.tone-orange {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-orange) 24%, transparent),
    color-mix(in srgb, var(--title-orange) 10%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-orange) 58%, transparent);
  color: color-mix(in srgb, var(--title-orange) 45%, var(--ink));
  text-shadow: 0 0 7px color-mix(in srgb, var(--title-orange) 36%, transparent);
}
.tone-red {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-red) 24%, transparent),
    color-mix(in srgb, var(--title-red) 10%, transparent)
  );
  border-color: color-mix(in srgb, var(--title-red) 60%, transparent);
  color: color-mix(in srgb, var(--title-red) 45%, var(--ink));
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-red) 48%, transparent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--title-red) 32%, transparent);
}
.tone-legendary {
  background: linear-gradient(
    135deg,
    var(--title-black),
    color-mix(in srgb, var(--title-red) 18%, var(--title-black))
  );
  border-color: color-mix(in srgb, var(--title-red) 44%, var(--title-black));
  color: var(--title-red-ink);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-red-ink) 75%, transparent);
  box-shadow:
    0 0 12px color-mix(in srgb, var(--title-red) 40%, transparent),
    0 0 24px color-mix(in srgb, var(--title-red) 18%, transparent);
}

/* 角色称号（身份）：深底亮字 + 专属描边，比段位更华丽。 */
.tone-admin {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-gold) 16%, var(--title-deep)),
    color-mix(in srgb, var(--title-gold) 30%, var(--title-deep))
  );
  border-color: color-mix(in srgb, var(--title-gold) 74%, transparent);
  color: var(--title-gold-ink);
  text-shadow: 0 0 9px color-mix(in srgb, var(--title-gold) 82%, transparent);
  box-shadow:
    0 0 12px color-mix(in srgb, var(--title-gold) 46%, transparent),
    0 0 26px color-mix(in srgb, var(--title-gold) 24%, transparent);
}
.tone-teacher {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-ice) 14%, var(--title-deep)),
    color-mix(in srgb, var(--title-ice) 26%, var(--title-deep))
  );
  border-color: color-mix(in srgb, var(--title-gold) 46%, transparent);
  color: var(--title-ice);
  text-shadow: 0 0 9px color-mix(in srgb, var(--title-ice) 65%, transparent);
  box-shadow:
    0 0 10px color-mix(in srgb, var(--title-ice) 32%, transparent),
    0 0 22px color-mix(in srgb, var(--title-ice) 15%, transparent);
}
.tone-assistant {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--title-jade) 14%, var(--title-deep)),
    color-mix(in srgb, var(--title-jade) 26%, var(--title-deep))
  );
  border-color: color-mix(in srgb, var(--title-jade) 60%, transparent);
  color: var(--title-jade);
  text-shadow: 0 0 9px color-mix(in srgb, var(--title-jade) 62%, transparent);
  box-shadow:
    0 0 10px color-mix(in srgb, var(--title-jade) 30%, transparent),
    0 0 22px color-mix(in srgb, var(--title-jade) 13%, transparent);
}

/* 悬停光晕：按档位色扩散。 */
.tone-green .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-green) 40%, transparent),
    transparent 70%
  );
}
.tone-cyan .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-cyan) 40%, transparent),
    transparent 70%
  );
}
.tone-blue .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-blue) 40%, transparent),
    transparent 70%
  );
}
.tone-violet .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-violet) 40%, transparent),
    transparent 70%
  );
}
.tone-orange .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-orange) 40%, transparent),
    transparent 70%
  );
}
.tone-red .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-red) 44%, transparent),
    transparent 70%
  );
}
.tone-legendary .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-red-ink) 50%, transparent),
    transparent 70%
  );
}
.tone-admin .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-gold) 52%, transparent),
    transparent 70%
  );
}
.tone-teacher .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-ice) 46%, transparent),
    transparent 70%
  );
}
.tone-assistant .title-glow {
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--title-jade) 46%, transparent),
    transparent 70%
  );
}

/* 红与黑红：呼吸光 + 扫光（顶部两档的"登场"感）。 */
.title-badge.animated {
  animation: title-breathe 2.8s ease-in-out infinite;
}
.title-badge.animated::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(
    110deg,
    transparent 32%,
    color-mix(in srgb, var(--title-ink) 50%, transparent) 50%,
    transparent 68%
  );
  background-size: 250% 100%;
  animation: title-shimmer 3.4s linear infinite;
  pointer-events: none;
  mix-blend-mode: overlay;
}
@keyframes title-breathe {
  0%,
  100% {
    filter: brightness(1);
  }
  50% {
    filter: brightness(1.14);
  }
}
@keyframes title-shimmer {
  from {
    background-position: 160% 0;
  }
  to {
    background-position: -60% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .title-badge,
  .title-badge.animated,
  .title-badge.animated::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
