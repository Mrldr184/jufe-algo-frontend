<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">为什么需要赞助</div>
      <div class="card-s">所有核心功能对学生永久免费</div>
    </div>
    <div class="card-b">
      <p class="lede">
        枫零基金用于维持 JUFE Algo
        的日常运行。赞助是对校队训练平台的支持与认可，不购买任何功能、排名或权限。
      </p>
      <div class="purposes">
        <div v-for="item in purposes" :key="item.title" class="purpose">
          <div class="p-t">{{ item.title }}</div>
          <div class="p-d">{{ item.desc }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  purposes: Array<{ title: string; desc: string }>
}>()
</script>

<style scoped>
.lede {
  margin: 0 0 16px;
  color: var(--ink);
  font-size: var(--fs-base);
  line-height: var(--lh-base);
}
.purposes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.purpose {
  padding: 12px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.p-t {
  font-size: var(--fs-base);
  line-height: 22px;
  font-weight: var(--fw-medium);
}
.p-d {
  margin-top: 4px;
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
@media (max-width: 860px) {
  .purposes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 480px) {
  .purposes {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
