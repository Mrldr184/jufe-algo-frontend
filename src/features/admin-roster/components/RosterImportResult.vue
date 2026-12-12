<template>
  <section class="card" data-testid="roster-import-result" role="status" aria-live="polite">
    <div class="card-h">
      <div class="card-t">本次导入</div>
      <div class="card-s">{{ item.file_name }}</div>
    </div>
    <div class="card-b">
      <dl class="counts">
        <div class="count">
          <dt>总行数</dt>
          <dd class="num" data-testid="import-total">{{ item.total_rows }}</dd>
        </div>
        <div class="count">
          <dt>新增</dt>
          <dd class="num" data-testid="import-inserted">{{ item.inserted_rows }}</dd>
        </div>
        <div class="count">
          <dt>更新</dt>
          <dd class="num" data-testid="import-updated">{{ item.updated_rows }}</dd>
        </div>
        <div class="count">
          <dt>未变</dt>
          <dd class="num" data-testid="import-unchanged">{{ item.unchanged_rows }}</dd>
        </div>
      </dl>
      <p class="tips">
        计数只含名单行：新建班级、恢复已认领账号的班级归属与姓名同步不计入这三项；整批失败的行不写库。
      </p>
      <p v-if="item.status === 'FAILED' && item.error_message" class="err">
        {{ item.error_message }}
      </p>
      <div class="acts">
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="dismiss-import-result"
          @click="$emit('dismiss')"
        >
          关闭
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 本次导入结果（只在上传成功后出现）。
 *
 * 计数口径由后端给：total/inserted/updated/unchanged 不在前端重算；
 * 建班级、memberships 更新不计入这三项（00 §Q2）。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import type { RosterImport } from "../api"

defineProps<{ item: RosterImport }>()
defineEmits<{ dismiss: [] }>()
</script>

<style scoped>
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.counts {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 32px;
  margin: 0;
}
.count dt {
  font-size: 12px;
  color: var(--ink-3);
}
.count dd {
  margin: 2px 0 0;
  font-size: 20px;
  line-height: 28px;
  color: var(--ink);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  overflow-wrap: anywhere;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.acts {
  display: flex;
  justify-content: flex-end;
}
</style>
