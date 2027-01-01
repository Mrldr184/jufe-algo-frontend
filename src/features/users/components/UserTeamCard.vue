<template>
  <section class="card" data-testid="user-team-card">
    <div class="card-h">
      <div class="card-t">团队归属</div>
      <div class="card-s">队名、角色与加入时间（只读）</div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="正在读取团队归属" :height="60" />
      <ErrorState
        v-else-if="errorText"
        title="团队归属加载失败"
        :message="errorText"
        @retry="reload"
      />
      <p v-else-if="!team" class="muted" data-testid="user-team-empty">暂无团队</p>
      <dl v-else class="frows">
        <div class="frow">
          <dt class="lb">团队</dt>
          <dd class="val">
            <RouterLink :to="'/teams/' + team.id" data-testid="user-team-link">
              {{ team.name }}
            </RouterLink>
          </dd>
        </div>
        <div class="frow">
          <dt class="lb">角色</dt>
          <dd class="val" data-testid="user-team-role" :data-role="team.role">
            {{ userTeamRoleLabel(team.role) }}
          </dd>
        </div>
        <div class="frow">
          <dt class="lb">加入时间</dt>
          <dd class="val">{{ formatMonthDayTime(team.joined_at) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 资料页团队归属卡：真实 GET /api/users/{id}/team。
 *
 * - 有队：队名链接 /teams/{id} + 组长/成员 + 加入时间；
 * - 无队：暂无团队（team:null 是正常空态，不是错误）；
 * - 错误：卡片内 ErrorState + 重试（404 也按错误，避免把已删用户伪装成“暂无团队”）。
 */
import { onMounted, ref, watch } from "vue"
import { RouterLink } from "vue-router"
import { useUserTeam } from "../useUserTeam"
import { userTeamRoleLabel } from "../format"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"

const props = defineProps<{ userId: string }>()
const { team, loading, errorText, load } = useUserTeam()

const reload = (): void => {
  void load(props.userId)
}

watch(
  () => props.userId,
  (id) => {
    void load(id)
  },
)

onMounted(reload)
</script>
