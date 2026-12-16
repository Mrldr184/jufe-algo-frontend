<template>
  <section v-if="visible" class="card onboard" data-testid="home-onboarding" aria-label="新手引导">
    <div class="steps">
      <span class="step"><b>1</b>绑定 OJ</span>
      <span class="arrow" aria-hidden="true">→</span>
      <span class="step"><b>2</b>看训练</span>
      <span class="arrow" aria-hidden="true">→</span>
      <span class="step"><b>3</b>加入班级 / 团队</span>
    </div>
    <div class="actions">
      <AppButton variant="primary" size="sm" data-testid="home-onboarding-bind" @click="goBind">
        去绑定
      </AppButton>
      <AppButton
        variant="ghost"
        size="icon"
        aria-label="关闭引导"
        data-testid="home-onboarding-close"
        @click="dismiss"
      >
        ×
      </AppButton>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 首页新手引导条：无绑定 OJ 时显示，右侧「去绑定」跳 /me/oj；关闭只记 localStorage。 */
import { onMounted } from "vue"
import { useRouter } from "vue-router"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import AppButton from "@/shared/ui/AppButton.vue"
import { useOnboarding } from "./useOnboarding"

const router = useRouter()
const { visible, load, dismiss } = useOnboarding()

const goBind = (): void => {
  void router.push("/me/oj")
}

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>

<style scoped>
.onboard {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 16px;
}
.steps {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  color: var(--ink-2);
}
.step {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.step b {
  width: 20px;
  height: 20px;
  border-radius: var(--r-pill);
  background: var(--accent-soft);
  color: var(--accent);
  display: inline-grid;
  place-items: center;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  flex: none;
}
.arrow {
  color: var(--ink-3);
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
@media (max-width: 640px) {
  .onboard {
    padding: 12px;
  }
  .actions {
    margin-left: 0;
    width: 100%;
  }
}
</style>
