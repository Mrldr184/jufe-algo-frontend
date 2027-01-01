<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">学籍信息</div>
      <div class="card-s" data-testid="enrollment-subtitle">
        来自教务处名单导入，如需调整请联系管理员
      </div>
    </div>
    <div class="card-b">
      <dl class="frows">
        <div class="frow">
          <dt class="lb">行政班</dt>
          <dd
            class="val"
            data-testid="enrollment-admin"
            :data-empty="adminClass ? 'false' : 'true'"
          >
            {{ displayClass(adminClass) }}
          </dd>
        </div>
        <div class="frow">
          <dt class="lb">选课班</dt>
          <dd
            class="val"
            data-testid="enrollment-elective"
            :data-empty="electiveClass ? 'false' : 'true'"
          >
            {{ displayClass(electiveClass) }}
          </dd>
        </div>
        <div class="frow">
          <dt class="lb">学号</dt>
          <dd
            class="val"
            data-testid="enrollment-student-id"
            :data-bound="studentId ? 'true' : 'false'"
          >
            {{ studentId || "未绑定" }}
          </dd>
        </div>
        <div class="frow">
          <dt class="lb">状态</dt>
          <dd class="val" data-testid="enrollment-status" :data-status="status ?? ''">
            {{ statusLabel }}
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 学籍信息卡：只读；班级整体可空，空值统一「暂无信息」 */
import { computed } from "vue"
import { userStatusLabel } from "@/shared/utils/role"
import { displayClass, type ClassLike } from "@/shared/utils/class"

const props = defineProps<{
  adminClass: ClassLike | null
  electiveClass: ClassLike | null
  studentId: string | null
  status: string | null
}>()

const statusLabel = computed(() => (props.status ? userStatusLabel(props.status) : "—"))
</script>
