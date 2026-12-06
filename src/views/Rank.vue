<template>
  <div class="stack">
    <!-- 范围下拉 + 时间窗 + 分享（spec §10.1；URL /rank?scope=class&id=xx 可分享） -->
    <div class="strip rank-toolbar">
      <div class="gap-cell rank-range">
        <span class="lb">范围</span>
        <select
          class="inp rank-select"
          name="rankRange"
          aria-label="排行榜范围"
          :value="rangeSelectValue"
          @change="onRangeChange"
        >
          <option v-for="option in RANK_RANGE_OPTIONS" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <select
          v-if="range === 'class-detail'"
          class="inp rank-select rank-select-target"
          name="rankClass"
          aria-label="选择班级"
          :value="String(targetId)"
          @change="onClassPick"
        >
          <option value="0" disabled>
            {{ classOptionsLoading ? "班级加载中…" : "选择班级" }}
          </option>
          <option v-for="item in classOptions" :key="item.id" :value="String(item.id)">
            {{ item.name }} · {{ classTypeLabel(item.classType) }}
          </option>
        </select>
        <select
          v-if="range === 'team-detail'"
          class="inp rank-select rank-select-target"
          name="rankTeam"
          aria-label="选择团队"
          :value="String(targetId)"
          @change="onTeamPick"
        >
          <option value="0" disabled>
            {{ teamOptionsLoading ? "团队加载中…" : "选择团队" }}
          </option>
          <option v-for="item in teamOptions" :key="item.id" :value="String(item.id)">
            {{ item.name }}
          </option>
        </select>
      </div>
      <span class="sep"></span>
      <div class="seg-tabs strip-seg" role="group" aria-label="时间窗">
        <button
          type="button"
          class="t"
          :class="{ on: rankWindow === 'career' }"
          :aria-pressed="rankWindow === 'career'"
          @click="setWindow('career')"
        >
          生涯
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: rankWindow === 'week' }"
          :aria-pressed="rankWindow === 'week'"
          @click="setWindow('week')"
        >
          本周
        </button>
      </div>
      <div class="rank-actions">
        <span v-if="currentTitle" class="rank-current" :title="currentTitle">{{
          currentTitle
        }}</span>
        <AppButton size="sm" :disabled="shareBusy" @click="copyShareLink">复制分享链接</AppButton>
        <AppButton size="sm" :disabled="anyLoading" @click="reload">刷新</AppButton>
      </div>
    </div>

    <!-- 全站用户 / 全站班级 / 全站团队 榜单 -->
    <section v-if="isListView" class="card">
      <div class="card-h">
        <div class="card-t">{{ listTitle }}</div>
        <div class="card-s hide-640">{{ listSubtitle }}</div>
        <div class="r">
          <span v-if="listLoading" class="spin" aria-hidden="true"></span>
          <span class="muted num">{{ windowLabel }} · 共 {{ listTotal }} 条</span>
        </div>
      </div>
      <div class="card-b">
        <div v-if="listLoading" class="load-b"></div>
        <ErrorState
          v-else-if="listError"
          :title="listTitle + '加载失败'"
          :message="listError"
          @retry="reload"
        />
        <EmptyState
          v-else-if="listRows.length === 0"
          :icon="listMode === 'user' ? 'trophy' : 'inbox'"
          :title="listEmptyTitle"
          :description="listEmptyDescription"
        />
        <template v-else>
          <!-- 用户榜：姓名 / 账号（不展示学号），生涯与本周 AC 双列 -->
          <template v-if="listMode === 'user'">
            <div class="tbl th urrow">
              <span>排名</span>
              <span>用户</span>
              <span class="hide-1024">班级</span>
              <span class="hide-1024">团队</span>
              <span class="num">生涯 AC</span>
              <span class="num">本周 AC</span>
              <span class="num hide-1024">提交数</span>
              <span class="num hide-640">最近提交</span>
            </div>
            <router-link
              v-for="row in pageUserRows"
              :key="'user-' + row.id"
              class="tbl urrow"
              :class="{ top3: row.rank <= 3 }"
              :to="'/profile?id=' + row.id"
            >
              <span class="num">{{ row.rank }}</span>
              <span class="who">
                <span class="avatar">
                  <img v-if="row.avatar" :src="row.avatar" alt="" />
                  <template v-else>{{ row.name.slice(0, 1) }}</template>
                </span>
                <span class="nm" :title="row.name">{{ row.name }}</span>
                <span class="gp hide-640" :title="'@' + row.username">@{{ row.username }}</span>
                <span v-if="isMe(row.id)" class="me-tag">我</span>
              </span>
              <span class="rank-org hide-1024" :title="userClassTitle(row)">{{
                userClassText(row)
              }}</span>
              <span class="rank-org hide-1024" :title="row.teamName || '未加入团队'">{{
                row.teamName || "—"
              }}</span>
              <span class="num">{{ row.acTotal }}</span>
              <span class="num">{{ row.weekAc }}</span>
              <span class="num hide-1024">{{ row.submitTotal }}</span>
              <span class="num hide-640">{{ formatRankDateTime(row.lastSubmitTime) }}</span>
            </router-link>
          </template>

          <!-- 班级榜：班级 / 类型 / 人数 / 合计 AC / 人均 AC / 本周 AC（v1 已简化班级维度） -->
          <template v-else-if="listMode === 'class'">
            <div class="tbl th clrow">
              <span>排名</span>
              <span>班级</span>
              <span class="hide-640">类型</span>
              <span class="num">人数</span>
              <span class="num hide-1024">合计 AC</span>
              <span class="num">人均 AC</span>
              <span class="num">本周 AC</span>
            </div>
            <button
              v-for="row in pageClassRows"
              :key="'class-' + row.id"
              type="button"
              class="tbl clrow clrow-btn"
              :class="{ top3: row.rank <= 3 }"
              :title="'查看 ' + row.name + ' 班级详情'"
              @click="openClassDetail(row.id)"
            >
              <span class="num">{{ row.rank }}</span>
              <span class="who">
                <span class="nm" :title="row.name">{{ row.name }}</span>
              </span>
              <span class="hide-640">
                <span class="badge" :class="classTypeBadgeClass(row.classType)">{{
                  classTypeLabel(row.classType)
                }}</span>
              </span>
              <span class="num">{{ row.members }}</span>
              <span class="num hide-1024">{{ row.totalAc }}</span>
              <span class="num">{{ row.avgAc }}</span>
              <span class="num">{{ row.weekAc }}</span>
            </button>
          </template>

          <!-- 团队榜：团队 / 人数 / 合计 AC / 人均 AC / 本周 AC -->
          <template v-else>
            <div class="tbl th tmrow">
              <span>排名</span>
              <span>团队</span>
              <span class="num">人数</span>
              <span class="num hide-640">合计 AC</span>
              <span class="num">人均 AC</span>
              <span class="num">本周 AC</span>
            </div>
            <button
              v-for="row in pageTeamRows"
              :key="'team-' + row.id"
              type="button"
              class="tbl tmrow tmrow-btn"
              :class="{ top3: row.rank <= 3 }"
              :title="'查看 ' + row.name + ' 队内榜'"
              @click="openTeamDetail(row.id)"
            >
              <span class="num">{{ row.rank }}</span>
              <span class="who">
                <span class="nm" :title="row.name">{{ row.name }}</span>
              </span>
              <span class="num">{{ row.members }}</span>
              <span class="num hide-640">{{ row.totalAc }}</span>
              <span class="num">{{ row.avgAc }}</span>
              <span class="num">{{ row.weekAc }}</span>
            </button>
          </template>

          <div v-if="listTotalPages > 1" class="pager">
            <AppButton
              size="sm"
              :disabled="listLoading || state.page <= 1"
              @click="changePage(state.page - 1)"
            >
              上一页
            </AppButton>
            <span class="muted num">第 {{ state.page }} / {{ listTotalPages }} 页</span>
            <AppButton
              size="sm"
              :disabled="listLoading || state.page >= listTotalPages"
              @click="changePage(state.page + 1)"
            >
              下一页
            </AppButton>
          </div>
        </template>
      </div>
    </section>

    <!-- 指定班级：6 块（汇总 → 成员表 → 班内排行 → 热力图/活跃曲线 → 任务 → 本班团队） -->
    <template v-else-if="range === 'class-detail'">
      <LoadingState
        v-if="classDetailLoading && !classDetail"
        title="班级详情"
        subtitle="正在加载汇总、成员与每日数据"
      />
      <div v-else-if="classDetailError" class="card">
        <ErrorState title="班级详情加载失败" :message="classDetailError" @retry="reload" />
      </div>
      <template v-else-if="classDetail">
        <section class="card class-summary">
          <div class="card-h">
            <div class="card-t" :title="classSummary.className">
              {{ classSummary.className || "班级详情" }}
            </div>
            <span class="badge hide-640" :class="classTypeBadgeClass(classSummary.classType)">{{
              classTypeLabel(classSummary.classType)
            }}</span>
            <div class="card-s hide-640">班级统计与成员训练概览</div>
            <div class="r">
              <AppButton v-if="isStaff" size="sm" @click="exportDialogOpen = true"
                >导出班级包</AppButton
              >
              <router-link class="link rank-back" :to="classListLink">← 全站班级</router-link>
            </div>
          </div>
          <div class="card-b">
            <div class="rank-metrics">
              <div class="m">
                <span>人数</span><b>{{ classSummary.members }}</b>
              </div>
              <div class="m">
                <span>合计 AC</span><b>{{ classSummary.totalAc }}</b>
              </div>
              <div class="m">
                <span>人均 AC</span><b>{{ classSummary.avgAc }}</b>
              </div>
              <div class="m">
                <span>本周 AC</span><b>{{ classSummary.weekAc }}</b>
              </div>
            </div>
          </div>
        </section>

        <div class="grid2">
          <!-- 成员表（= 班内榜；按生涯 AC 降序） -->
          <section class="card">
            <div class="card-h">
              <div class="card-t">成员表</div>
              <div class="card-s">按生涯 AC 降序</div>
              <div class="r">
                <span class="muted num">{{ classSummary.members }} 人</span>
              </div>
            </div>
            <div class="card-b">
              <EmptyState
                v-if="classMembers.length === 0"
                icon="inbox"
                title="该班暂无成员"
                description="名单导入或学生认领后，成员会出现在这里。"
              />
              <div v-else class="cm-scroll">
                <div class="tbl th cmrow">
                  <span>排名</span>
                  <span>成员</span>
                  <span class="num">生涯 AC</span>
                  <span class="num">本周 AC</span>
                  <span class="num hide-640">最近提交</span>
                </div>
                <router-link
                  v-for="member in classMembers"
                  :key="'cm-' + member.userId"
                  class="tbl cmrow"
                  :class="{ top3: member.rank <= 3 }"
                  :to="'/profile?id=' + member.userId"
                >
                  <span class="num">{{ member.rank }}</span>
                  <span class="who">
                    <span class="avatar">
                      <img v-if="member.avatar" :src="member.avatar" alt="" />
                      <template v-else>{{ memberName(member).slice(0, 1) }}</template>
                    </span>
                    <span class="nm" :title="memberName(member)">{{ memberName(member) }}</span>
                    <span v-if="member.userId === currentUserId" class="me-tag">我</span>
                  </span>
                  <span class="num">{{ member.totalAc }}</span>
                  <span class="num">{{ member.weekAc }}</span>
                  <span class="num hide-640">{{ formatRankDateTime(member.lastSubmitTime) }}</span>
                </router-link>
              </div>
            </div>
          </section>

          <!-- 班内排行 Top 10 -->
          <section class="card">
            <div class="card-h">
              <div class="card-t">班内排行</div>
              <div class="card-s">按{{ windowLabel }} Top 10</div>
            </div>
            <div class="card-b">
              <EmptyState
                v-if="classTopRows.length === 0"
                icon="trophy"
                title="暂无排行数据"
                description="等同学们提交后，这里会出现班内排行。"
              />
              <div v-else class="rows">
                <router-link
                  v-for="(member, index) in classTopRows"
                  :key="'top-' + member.userId"
                  class="row s rank-line"
                  :class="{ top: index < 3 }"
                  :to="'/profile?id=' + member.userId"
                >
                  <span class="rank-no">{{ index + 1 }}</span>
                  <span class="grow rank-name" :title="memberName(member)">{{
                    memberName(member)
                  }}</span>
                  <span class="rank-bar" aria-hidden="true">
                    <i :style="{ width: classTopBarPercent(member) + '%' }"></i>
                  </span>
                  <span class="num rank-ac">{{ classTopMetric(member) }}</span>
                </router-link>
              </div>
            </div>
          </section>
        </div>

        <!-- 热力图（每日 AC 合计）+ 活跃人数曲线 -->
        <section class="card">
          <div class="card-h">
            <div class="card-t">训练热力</div>
            <div class="card-s">近 365 天每日 AC 合计 · 力扣无历史逐日 AC，不计入方块</div>
          </div>
          <div class="card-b">
            <div class="heat-wrap">
              <div ref="heatScrollEl" class="heat-scroll">
                <div class="heat-main">
                  <div class="months" aria-hidden="true">
                    <span v-for="month in 12" :key="month">{{ month }}月</span>
                  </div>
                  <div class="heat" role="img" :aria-label="heatmapLabel">
                    <i
                      v-for="(cell, index) in heatView.cells"
                      :key="'heat-' + index"
                      :class="heatCellClass(cell)"
                      :title="heatCellTitle(cell)"
                    ></i>
                  </div>
                </div>
              </div>
              <div class="heat-stats">
                <div class="hs-row">{{ heatView.year }} 年 · 每日 AC 合计</div>
                <div class="hs-row">
                  活跃 <b class="num">{{ heatView.activeDays }}</b> 天 · 最长连续
                  <b class="num">{{ heatView.longestStreak }}</b> 天
                </div>
                <div class="hs-row">
                  合计 <b class="num">{{ heatView.totalAc }}</b> AC
                </div>
                <div class="hs-row hs-legend">
                  <span>少</span>
                  <i class="sq"></i>
                  <i class="sq l1"></i>
                  <i class="sq l2"></i>
                  <i class="sq l3"></i>
                  <i class="sq l4"></i>
                  <span>多</span>
                </div>
              </div>
            </div>
            <div class="active-head">
              <span class="active-title">每日活跃人数</span>
              <span class="muted"
                >峰值 {{ activeSummary.peak }} 人 · 平均 {{ activeSummary.average }} 人 · 活跃
                {{ activeSummary.activeDays }} 天</span
              >
            </div>
            <div v-if="activeChart.points.length > 0" class="active-chart">
              <svg
                :viewBox="'0 0 ' + activeChart.width + ' ' + activeChart.height"
                role="img"
                aria-label="每日活跃人数曲线"
              >
                <path class="chart-area" :d="activeChart.areaPath" />
                <path class="chart-line" :d="activeChart.linePath" />
                <line
                  class="chart-base"
                  x1="0"
                  :y1="activeChart.height - 18"
                  :x2="activeChart.width"
                  :y2="activeChart.height - 18"
                />
                <text
                  v-for="label in activeChart.monthLabels"
                  :key="'axis-' + label.x + label.text"
                  :x="label.x"
                  :y="activeChart.height - 4"
                  class="chart-axis hide-640"
                >
                  {{ label.text }}
                </text>
              </svg>
            </div>
            <p v-else class="muted active-empty">近 365 天暂无活跃记录。</p>
          </div>
        </section>

        <div class="grid2">
          <!-- 任务完成情况（class 任务；学生=我收到的，教师/助教/管理员=我布置的） -->
          <section class="card">
            <div class="card-h">
              <div class="card-t">任务完成情况</div>
              <div class="card-s">本班任务 · 点任务查看明细</div>
              <div class="r">
                <span v-if="classTasksLoading" class="spin" aria-hidden="true"></span>
                <span class="muted num">{{ classTasks.length }} 个</span>
              </div>
            </div>
            <div class="card-b">
              <ErrorState
                v-if="classTasksError"
                title="任务加载失败"
                :message="classTasksError"
                @retry="reload"
              />
              <EmptyState
                v-else-if="!classTasksLoading && classTasks.length === 0"
                icon="inbox"
                title="本班暂无任务"
                description="教师给本班布置任务后，会显示在这里。"
              >
                <router-link class="link" to="/tasks">去任务页 →</router-link>
              </EmptyState>
              <div v-else class="rows">
                <router-link
                  v-for="task in classTasks"
                  :key="'task-' + task.taskId"
                  class="row tall task-row"
                  :to="'/tasks/' + task.taskId"
                >
                  <span class="grow task-main">
                    <span class="r1 task-line">
                      <span class="task-title" :title="task.title">{{ task.title }}</span>
                      <span v-if="isSummaryExpired(task.dueAt)" class="st wait">已过期</span>
                    </span>
                    <span class="r2 task-meta">
                      <span class="num">{{ task.itemCount }} 项 · {{ task.totalMembers }} 人</span>
                      <span class="num">截止 {{ formatTaskDateTime(task.dueAt) }}</span>
                    </span>
                  </span>
                  <span class="task-rate">
                    <span class="num task-rate-count"
                      >{{ task.doneMembers }} / {{ task.totalMembers }}</span
                    >
                    <span class="num task-rate-pct"
                      >{{ formatSummaryRate(task.completionRate) }}%</span
                    >
                  </span>
                </router-link>
              </div>
            </div>
          </section>

          <!-- 本班团队（队长当前属于该班的 active 团队） -->
          <section class="card">
            <div class="card-h">
              <div class="card-t">本班团队</div>
              <div class="card-s">按队长所在班匹配</div>
              <div class="r">
                <span v-if="classTeamsLoading" class="spin" aria-hidden="true"></span>
                <span class="muted num">{{ classTeamsData?.teams.length || 0 }} 个</span>
              </div>
            </div>
            <div class="card-b">
              <ErrorState
                v-if="classTeamsError"
                title="本班团队加载失败"
                :message="classTeamsError"
                @retry="reload"
              />
              <EmptyState
                v-else-if="!classTeamsLoading && !classTeamsData?.teams.length"
                icon="inbox"
                title="本班暂无团队"
                description="队长属于该班的团队会出现在这里。"
              >
                <router-link class="link" to="/teams">去团队页 →</router-link>
              </EmptyState>
              <div v-else class="rows">
                <router-link
                  v-for="team in classTeamsData?.teams || []"
                  :key="'ct-' + team.teamId"
                  class="row tall ct-row"
                  :to="'/teams/' + team.teamId"
                >
                  <span class="grow">
                    <span class="r1 ct-name" :title="team.teamName">{{ team.teamName }}</span>
                    <span class="r2">
                      <span>组长 {{ team.leaderName || "—" }}</span>
                      <span class="num">{{ team.members }} 人</span>
                    </span>
                  </span>
                  <span class="ct-metrics">
                    <span class="ct-metric"
                      ><i>合计</i><b class="num">{{ team.totalAc }}</b></span
                    >
                    <span class="ct-metric hide-640"
                      ><i>人均</i><b class="num">{{ team.avgAc }}</b></span
                    >
                    <span class="ct-metric"
                      ><i>本周</i><b class="num">{{ team.weekAc }}</b></span
                    >
                  </span>
                </router-link>
              </div>
            </div>
          </section>
        </div>
      </template>
      <div v-else class="card">
        <EmptyState icon="search" title="班级不存在或已归档" description="请从全站班级榜重新选择。">
          <router-link class="link" :to="classListLink">← 全站班级</router-link>
        </EmptyState>
      </div>
    </template>

    <!-- 指定团队：队内榜 -->
    <template v-else-if="range === 'team-detail'">
      <LoadingState
        v-if="teamDetailLoading && !teamSummary"
        title="队内榜"
        subtitle="正在加载团队成员与统计"
      />
      <div v-else-if="teamDetailError" class="card">
        <ErrorState title="队内榜加载失败" :message="teamDetailError" @retry="reload" />
      </div>
      <template v-else>
        <section class="card">
          <div class="card-h">
            <div class="card-t">{{ teamSummary?.name || "队内榜" }}</div>
            <div class="card-s">团队成员生涯 / 本周 AC</div>
            <div class="r">
              <router-link class="link rank-back" :to="teamListLink">← 全站团队</router-link>
              <router-link v-if="teamSummary" class="link" :to="'/teams/' + teamSummary.id"
                >团队主页 →</router-link
              >
            </div>
          </div>
          <div class="card-b">
            <div class="rank-metrics">
              <div class="m">
                <span>成员</span><b>{{ teamSummary?.members || 0 }}</b>
              </div>
              <div class="m">
                <span>合计 AC</span><b>{{ teamSummary?.totalAc || 0 }}</b>
              </div>
              <div class="m">
                <span>人均 AC</span><b>{{ teamSummary?.avgAc || 0 }}</b>
              </div>
              <div class="m">
                <span>本周 AC</span><b>{{ teamSummary?.weekAc || 0 }}</b>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h">
            <div class="card-t">队内榜</div>
            <div class="card-s">按{{ windowLabel }}排序</div>
            <div class="r">
              <span class="muted num">{{ teamMemberRows.length }} 人</span>
            </div>
          </div>
          <div class="card-b">
            <EmptyState
              v-if="teamMemberRows.length === 0"
              icon="inbox"
              title="该队暂无成员"
              description="团队成员确定后，会显示在这里。"
            />
            <template v-else>
              <div class="tbl th urrow">
                <span>排名</span>
                <span>成员</span>
                <span class="hide-1024">班级</span>
                <span class="hide-1024">团队</span>
                <span class="num">生涯 AC</span>
                <span class="num">本周 AC</span>
                <span class="num hide-1024">提交数</span>
                <span class="num hide-640">最近提交</span>
              </div>
              <router-link
                v-for="row in teamMemberRows"
                :key="'tm-' + row.id"
                class="tbl urrow"
                :class="{ top3: row.rank <= 3 }"
                :to="'/profile?id=' + row.id"
              >
                <span class="num">{{ row.rank }}</span>
                <span class="who">
                  <span class="avatar">
                    <img v-if="row.avatar" :src="row.avatar" alt="" />
                    <template v-else>{{ row.name.slice(0, 1) }}</template>
                  </span>
                  <span class="nm" :title="row.name">{{ row.name }}</span>
                  <span class="gp hide-640" :title="'@' + row.username">{{ row.username }}</span>
                  <span v-if="isMe(row.id)" class="me-tag">我</span>
                </span>
                <span class="rank-org hide-1024" :title="userClassTitle(row)">{{
                  userClassText(row)
                }}</span>
                <span class="rank-org hide-1024" :title="row.teamName || '未加入团队'">{{
                  row.teamName || "—"
                }}</span>
                <span class="num">{{ row.acTotal }}</span>
                <span class="num">{{ row.weekAc }}</span>
                <span class="num hide-1024">{{ row.submitTotal }}</span>
                <span class="num hide-640">{{ formatRankDateTime(row.lastSubmitTime) }}</span>
              </router-link>
            </template>
          </div>
        </section>
      </template>
    </template>

    <!-- 导出班级包（staff；异步 ZIP，03 §9.2 E2） -->
    <ExportDialog
      :open="exportDialogOpen"
      scope="class"
      :target-id="targetId"
      :target-name="classExportTargetName"
      @close="exportDialogOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 排行榜 + 班级详情（spec §10 / §11.2；B5 五维榜单）。
 *
 * 范围：全站用户 / 全站班级 / 全站团队 / 指定班级 / 指定团队；
 * 时间窗：生涯 / 本周（本周窗前端按 period.ac.thisWeek 重排，后端默认按生涯排序）；
 * 指定班级：同页 6 块（汇总 → 成员表 → 班内排行 → 热力图+活跃曲线 → 任务 → 本班团队），
 *   URL /rank?scope=class&id=xx 可分享；班级下拉数据来自 ranking mode=class，不依赖 B6。
 * 指定团队：队内榜（mode=user&teamId + mode=team&teamId 汇总）。
 * 口径：学生可看所有班级，不展示学号；零贡献成员照常上榜（R19）。
 */
import { computed, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, {
  type CoreStatisticClassDetailData,
  type CoreStatisticClassTeamsData,
  type CoreStatisticRankingItem,
  type TaskTargetSummaryRow,
} from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ExportDialog from "@/components/export/ExportDialog.vue"
import {
  mapClassRankRows,
  mapTeamRankRows,
  mapUserRankRows,
  sortRankRows,
  type RankClassRow,
  type RankRow,
  type RankTeamRow,
  type RankUserRow,
  type RankWindow,
} from "@/utils/statistics"
import {
  buildRankActiveChart,
  buildRankHeatmap,
  classTypeBadgeClass,
  classTypeLabel,
  formatRankDateTime,
  parseRankQuery,
  RANK_PAGE_SIZE,
  RANK_RANGE_OPTIONS,
  rankActiveChartSummary,
  rankPageStartRank,
  rankQueryFor,
  rankTotalPages,
  type RankRange,
} from "@/utils/rank"
import { formatTaskDateTime } from "@/utils/task"
import { shanghaiDateParts } from "@/utils/date"
import type { HeatmapCell } from "@/components/home/heatmapYear"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Rank" })

type ListMode = "user" | "class" | "team"

interface ClassOption {
  id: number
  name: string
  classType: string
}

interface TeamOption {
  id: number
  name: string
}

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const currentUserId = computed(() => Number(userStore.userId) || 0)
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)
/** 导出班级包弹窗（E2；staff 可见，异步 ZIP） */
const exportDialogOpen = ref(false)

/* ------------------------------------------------------------------ */
/* 路由状态：query 即真相源（可分享）                                    */
/* ------------------------------------------------------------------ */
const state = computed(() => parseRankQuery(route.query as Record<string, unknown>))
const range = computed(() => state.value.range)
const rankWindow = computed(() => state.value.window)
const targetId = computed(() => state.value.targetId)
const windowLabel = computed(() => (rankWindow.value === "week" ? "本周" : "生涯"))
const listMode = computed<ListMode | "">(() =>
  range.value === "user"
    ? "user"
    : range.value === "class"
      ? "class"
      : range.value === "team"
        ? "team"
        : "",
)
const isListView = computed(() => listMode.value !== "")
const rangeSelectValue = computed(() => range.value)
const classListLink = computed(() => ({
  path: "/rank",
  query: rankQueryFor({ range: "class", window: rankWindow.value }),
}))
const teamListLink = computed(() => ({
  path: "/rank",
  query: rankQueryFor({ range: "team", window: rankWindow.value }),
}))

const isMe = (userId: number): boolean => userId > 0 && userId === currentUserId.value

/* B7：用户行班级 / 团队展示（R17 只显示名称，不显示学号） */
const userClassText = (row: RankUserRow): string => row.className || row.electiveClassName || "—"

const userClassTitle = (row: RankUserRow): string => {
  const parts: string[] = []
  if (row.className) parts.push("行政班：" + row.className)
  if (row.electiveClassName) parts.push("选班班：" + row.electiveClassName)
  return parts.length > 0 ? parts.join("；") : "暂无班级"
}

const navigate = (next: {
  range: RankRange
  targetId?: number
  window?: RankWindow
  page?: number
}): void => {
  void router.replace({
    path: "/rank",
    query: rankQueryFor({
      range: next.range,
      targetId: next.targetId ?? 0,
      window: next.window ?? rankWindow.value,
      page: next.page ?? 1,
    }),
  })
}

const setWindow = (next: RankWindow): void => {
  if (next === rankWindow.value) return
  navigate({ range: range.value, targetId: targetId.value, window: next, page: 1 })
}

const changePage = (next: number): void => {
  navigate({ range: range.value, window: rankWindow.value, page: next })
}

/* ------------------------------------------------------------------ */
/* 榜单列表（全站用户/班级/团队）：服务端分页，每次只请求当前页            */
/* ------------------------------------------------------------------ */
const listRows = ref<RankRow[]>([])
const listTotal = ref(0)
const listLoading = ref(false)
const listError = ref("")
let listRequestToken = 0

const listTitle = computed(() => {
  if (listMode.value === "class") return "班级排行榜"
  if (listMode.value === "team") return "团队排行榜"
  return "用户排行榜"
})
const listSubtitle = computed(() => {
  if (listMode.value === "class") return "当前成员生涯 AC 合计 · 默认人均 AC 降序"
  if (listMode.value === "team") return "活跃团队成员合计 · 默认人均 AC 降序"
  return "按刷题 AC 排序 · 学生可看全部班级 · 不展示学号"
})
const listEmptyTitle = computed(() => {
  if (listMode.value === "class") return "还没有班级数据"
  if (listMode.value === "team") return "还没有团队数据"
  return "暂无排行数据"
})
const listEmptyDescription = computed(() => {
  if (listMode.value === "class") return "名单导入或学生认领后，班级会出现在这里。"
  if (listMode.value === "team") return "新建团队后，成员会按团队汇总排名。"
  return "等同学们提交后，这里会出现全站排行。"
})
const pageUserRows = computed<RankUserRow[]>(() =>
  listMode.value === "user" ? (listRows.value as RankUserRow[]) : [],
)
const pageClassRows = computed<RankClassRow[]>(() =>
  listMode.value === "class" ? (listRows.value as RankClassRow[]) : [],
)
const pageTeamRows = computed<RankTeamRow[]>(() =>
  listMode.value === "team" ? (listRows.value as RankTeamRow[]) : [],
)
const listTotalPages = computed(() => rankTotalPages(listTotal.value, RANK_PAGE_SIZE))
const listPageStartRank = computed(() => rankPageStartRank(state.value.page, RANK_PAGE_SIZE))

const mapItems = (mode: ListMode, items: CoreStatisticRankingItem[]): RankRow[] => {
  const startRank = listPageStartRank.value
  if (mode === "class") return mapClassRankRows(items, startRank)
  if (mode === "team") return mapTeamRankRows(items, startRank)
  return mapUserRankRows(items, startRank)
}

/** 服务端分页：每次只请求当前页；本周窗由后端 sort=week 排序（C2），前端不再本地重排 */
const fetchRankingPage = async (
  mode: ListMode,
  page: number,
  scope: { classId?: number; teamId?: number } = {},
): Promise<{ rows: CoreStatisticRankingItem[]; total: number; error: string }> => {
  const response = await API.core.statistic.ranking({
    mode,
    ...scope,
    page,
    pageSize: RANK_PAGE_SIZE,
    sort: rankWindow.value === "week" ? "week" : "life",
  })
  if (!response.success) {
    return { rows: [], total: 0, error: response.message || "获取排行榜失败" }
  }
  const data = response.data?.data
  return {
    rows: data?.list || [],
    total: Math.max(0, Number(data?.total) || 0),
    error: "",
  }
}

const ensureList = async (): Promise<void> => {
  const mode = listMode.value
  if (!mode) return
  const token = ++listRequestToken
  listLoading.value = true
  listError.value = ""
  try {
    const result = await fetchRankingPage(mode, state.value.page)
    if (token !== listRequestToken) return
    if (result.error) {
      listRows.value = []
      listTotal.value = 0
      listError.value = result.error
      return
    }
    listRows.value = mapItems(mode, result.rows)
    listTotal.value = result.total
  } finally {
    if (token === listRequestToken) listLoading.value = false
  }
}

/* ------------------------------------------------------------------ */
/* 指定班级 / 指定团队下拉数据（来自 ranking mode=class/team，不依赖 B6）  */
/* ------------------------------------------------------------------ */
const classOptions = ref<ClassOption[]>([])
const classOptionsLoading = ref(false)
const classOptionsLoaded = ref(false)
const teamOptions = ref<TeamOption[]>([])
const teamOptionsLoading = ref(false)
const teamOptionsLoaded = ref(false)

/** 下拉数据量上限：首页 50 条 + 余页并行、封顶 5 页（250 条），只在进入 detail 视图时触发 */
const RANK_OPTIONS_PAGE_SIZE = 50
const RANK_OPTIONS_MAX_PAGES = 5

/** 指定班级 / 指定团队下拉：服务端分页抓取（不再串行拉满 40 页） */
const fetchRankingOptions = async (
  mode: "class" | "team",
): Promise<{ rows: CoreStatisticRankingItem[]; error: string }> => {
  const first = await API.core.statistic.ranking({
    mode,
    page: 1,
    pageSize: RANK_OPTIONS_PAGE_SIZE,
  })
  if (!first.success) {
    return { rows: [], error: first.message || "获取排行榜失败" }
  }
  const firstData = first.data?.data
  const rows: CoreStatisticRankingItem[] = [...(firstData?.list || [])]
  const total = Math.max(0, Number(firstData?.total) || 0)
  const pages = Math.min(Math.ceil(total / RANK_OPTIONS_PAGE_SIZE), RANK_OPTIONS_MAX_PAGES)
  if (pages > 1) {
    const responses = await Promise.all(
      Array.from({ length: pages - 1 }, (_, index) =>
        API.core.statistic.ranking({
          mode,
          page: index + 2,
          pageSize: RANK_OPTIONS_PAGE_SIZE,
        }),
      ),
    )
    for (const response of responses) {
      if (response.success) rows.push(...(response.data?.data?.list || []))
    }
  }
  return { rows, error: "" }
}

const ensureClassOptions = async (force = false): Promise<ClassOption[]> => {
  if (classOptionsLoaded.value && !force) return classOptions.value
  classOptionsLoading.value = true
  try {
    const result = await fetchRankingOptions("class")
    if (!result.error) {
      classOptions.value = mapClassRankRows(result.rows).map((row) => ({
        id: row.id,
        name: row.name,
        classType: row.classType,
      }))
      classOptionsLoaded.value = true
    }
  } finally {
    classOptionsLoading.value = false
  }
  return classOptions.value
}

const ensureTeamOptions = async (force = false): Promise<TeamOption[]> => {
  if (teamOptionsLoaded.value && !force) return teamOptions.value
  teamOptionsLoading.value = true
  try {
    const result = await fetchRankingOptions("team")
    if (!result.error) {
      teamOptions.value = mapTeamRankRows(result.rows).map((row) => ({
        id: row.id,
        name: row.name,
      }))
      teamOptionsLoaded.value = true
    }
  } finally {
    teamOptionsLoading.value = false
  }
  return teamOptions.value
}

const onRangeChange = async (event: Event): Promise<void> => {
  const select = event.target as HTMLSelectElement
  const value = String(select.value || "") as RankRange
  if (value === "class-detail") {
    const options = await ensureClassOptions()
    const next = options.find((item) => item.id === targetId.value) || options[0]
    if (!next) {
      select.value = rangeSelectValue.value
      Toast.warn("暂无班级数据，先看看全站班级榜吧")
      navigate({ range: "class", window: rankWindow.value })
      return
    }
    navigate({ range: "class-detail", targetId: next.id, window: rankWindow.value })
    return
  }
  if (value === "team-detail") {
    const options = await ensureTeamOptions()
    const next = options.find((item) => item.id === targetId.value) || options[0]
    if (!next) {
      select.value = rangeSelectValue.value
      Toast.warn("暂无团队数据，先看看全站团队榜吧")
      navigate({ range: "team", window: rankWindow.value })
      return
    }
    navigate({ range: "team-detail", targetId: next.id, window: rankWindow.value })
    return
  }
  navigate({ range: value, window: rankWindow.value })
}

const onClassPick = (event: Event): void => {
  const id = Number((event.target as HTMLSelectElement).value) || 0
  if (id <= 0) return
  navigate({ range: "class-detail", targetId: id, window: rankWindow.value })
}

const onTeamPick = (event: Event): void => {
  const id = Number((event.target as HTMLSelectElement).value) || 0
  if (id <= 0) return
  navigate({ range: "team-detail", targetId: id, window: rankWindow.value })
}

const openClassDetail = (classId: number): void => {
  navigate({ range: "class-detail", targetId: classId, window: rankWindow.value })
}

const openTeamDetail = (teamId: number): void => {
  navigate({ range: "team-detail", targetId: teamId, window: rankWindow.value })
}

/* ------------------------------------------------------------------ */
/* 指定班级详情：6 块（汇总 / 成员 / 班内榜 / 热力+活跃 / 任务 / 团队）    */
/* ------------------------------------------------------------------ */
const classDetail = ref<CoreStatisticClassDetailData | null>(null)
const classDetailLoading = ref(false)
const classDetailError = ref("")
const classTeamsData = ref<CoreStatisticClassTeamsData | null>(null)
const classTeamsLoading = ref(false)
const classTeamsError = ref("")
const classTasks = ref<TaskTargetSummaryRow[]>([])
const classTasksLoading = ref(false)
const classTasksError = ref("")
let classRequestToken = 0

const emptyClassSummary = {
  classId: 0,
  className: "",
  classType: "",
  members: 0,
  totalAc: 0,
  avgAc: 0,
  weekAc: 0,
}
const classSummary = computed(() => classDetail.value?.summary ?? emptyClassSummary)

/** 弹窗范围展示文案：班级名（人数），请求只发 targetId */
const classExportTargetName = computed(() => {
  const summary = classSummary.value
  const name = String(summary.className || "").trim() || "当前班级"
  const count = Math.max(0, Math.floor(Number(summary.members) || 0))
  return count > 0 ? name + "（" + count + " 人）" : name
})

const memberName = (member: { name: string; username: string; userId: number }): string =>
  member.name || member.username || "用户 " + member.userId

/** 成员表：后端已按生涯 AC 降序（= 班内榜口径），时间窗只影响「班内排行」 */
const classMembers = computed(() => classDetail.value?.members ?? [])
const classTopRows = computed(() => {
  const members = [...classMembers.value]
  if (rankWindow.value === "week") {
    members.sort(
      (left, right) =>
        right.weekAc - left.weekAc || right.totalAc - left.totalAc || left.userId - right.userId,
    )
  }
  return members.slice(0, 10)
})
const classTopMax = computed(() =>
  Math.max(
    1,
    ...classTopRows.value.map((member) =>
      rankWindow.value === "week" ? member.weekAc : member.totalAc,
    ),
  ),
)
const classTopMetric = (member: { weekAc: number; totalAc: number }): number =>
  rankWindow.value === "week" ? member.weekAc : member.totalAc
const classTopBarPercent = (member: { weekAc: number; totalAc: number }): number =>
  Math.min(100, Math.round((classTopMetric(member) / classTopMax.value) * 100))

/** 热力图（每日 AC 合计）：按当前上海年铺格子；力扣无逐日 AC，不计入 */
const currentShanghaiYear = computed(() => shanghaiDateParts(new Date()).year)
const heatView = computed(() =>
  buildRankHeatmap(classDetail.value?.dailyAc ?? [], currentShanghaiYear.value),
)
/** ≤640 热力图 898px 定宽，默认滚到最近一周（与首页热力图一致） */
const heatScrollEl = ref<HTMLElement | null>(null)
const scrollHeatToLatest = (): void => {
  const el = heatScrollEl.value
  if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth
}
const heatmapLabel = computed(
  () =>
    String(heatView.value.year) +
    " 年班级每日 AC 热力图：活跃 " +
    String(heatView.value.activeDays) +
    " 天，合计 " +
    String(heatView.value.totalAc) +
    " AC",
)
const heatCellClass = (cell: HeatmapCell | null): string => {
  if (!cell) return "is-empty"
  return cell.level > 0 ? "l" + String(cell.level) : ""
}
const heatCellTitle = (cell: HeatmapCell | null): string | undefined =>
  cell ? cell.date + " · " + String(cell.count) + " AC" : undefined

/** 活跃人数曲线（内联 SVG）+ 概览 */
const activeChart = computed(() => buildRankActiveChart(classDetail.value?.dailyActive ?? []))
const activeSummary = computed(() => rankActiveChartSummary(classDetail.value?.dailyActive ?? []))

/** 本班任务完成汇总（B7 target-summary：只给计数，不再前端拉 mine+created 过滤） */
const fetchClassTasks = async (
  classId: number,
): Promise<{ rows: TaskTargetSummaryRow[]; error: string }> => {
  const response = await API.core.task.targetSummary({
    targetType: "class",
    targetId: classId,
    status: "active",
  })
  if (!response.success) {
    return { rows: [], error: response.message || "获取任务完成汇总失败" }
  }
  return { rows: response.data.list, error: "" }
}

/** 完成率展示：保留 1 位小数（后端 0–100 两位小数） */
const formatSummaryRate = (value: unknown): string => {
  const number = Number(value)
  if (!Number.isFinite(number)) return "0"
  return (Math.round(number * 10) / 10).toString()
}

/** 任务是否已过期（仅用于显示状态标签） */
const isSummaryExpired = (dueAt: unknown): boolean => {
  const seconds = Number(dueAt) || 0
  return seconds > 0 && seconds * 1000 < Date.now()
}

const ensureClassDetail = async (): Promise<void> => {
  const classId = targetId.value
  if (!classId) return
  const token = ++classRequestToken
  classDetailLoading.value = true
  classDetailError.value = ""
  classTeamsLoading.value = true
  classTeamsError.value = ""
  classTasksLoading.value = true
  classTasksError.value = ""
  try {
    const [detailResponse, teamsResponse, tasksResult] = await Promise.all([
      API.core.statistic.classDetail(classId),
      API.core.statistic.classTeams(classId),
      fetchClassTasks(classId),
    ])
    if (token !== classRequestToken) return
    if (detailResponse.success) {
      classDetail.value = detailResponse.data
    } else {
      classDetail.value = null
      classDetailError.value = detailResponse.message || "获取班级详情失败"
    }
    if (teamsResponse.success) {
      classTeamsData.value = teamsResponse.data
    } else {
      classTeamsData.value = null
      classTeamsError.value = teamsResponse.message || "获取本班团队失败"
    }
    classTasks.value = tasksResult.rows
    classTasksError.value = tasksResult.error
  } finally {
    if (token === classRequestToken) {
      classDetailLoading.value = false
      classTeamsLoading.value = false
      classTasksLoading.value = false
    }
  }
}

/* ------------------------------------------------------------------ */
/* 指定团队：队内榜（汇总取 mode=team&teamId，成员取 mode=user&teamId）    */
/* ------------------------------------------------------------------ */
const teamSummary = ref<RankTeamRow | null>(null)
const teamUserRows = ref<RankUserRow[]>([])
const teamDetailLoading = ref(false)
const teamDetailError = ref("")
let teamRequestToken = 0

const teamMemberRows = computed<RankUserRow[]>(() =>
  sortRankRows(teamUserRows.value, rankWindow.value),
)

const ensureTeamDetail = async (): Promise<void> => {
  const teamId = targetId.value
  if (!teamId) return
  const token = ++teamRequestToken
  teamDetailLoading.value = true
  teamDetailError.value = ""
  try {
    // 队内榜最大 10 人：单请求 pageSize=50 即可拿全，无需翻页；sort 与全局榜单一致（C2）
    const [teamResponse, memberResponse] = await Promise.all([
      API.core.statistic.ranking({ mode: "team", teamId, page: 1, pageSize: 1 }),
      API.core.statistic.ranking({
        mode: "user",
        teamId,
        page: 1,
        pageSize: 50,
        sort: rankWindow.value === "week" ? "week" : "life",
      }),
    ])
    if (token !== teamRequestToken) return
    const teamRow =
      teamResponse.success && teamResponse.data?.data?.list.length
        ? mapTeamRankRows(teamResponse.data.data.list)[0]
        : null
    teamSummary.value = teamRow ?? null
    if (!memberResponse.success) {
      teamUserRows.value = []
      teamDetailError.value = memberResponse.message || "获取队内榜失败"
    } else {
      teamUserRows.value = mapUserRankRows(memberResponse.data?.data?.list || [])
    }
  } finally {
    if (token === teamRequestToken) teamDetailLoading.value = false
  }
}

/* ------------------------------------------------------------------ */
/* 分享 / 刷新 / 数据加载编排                                           */
/* ------------------------------------------------------------------ */
const shareBusy = ref(false)

const copyShareLink = async (): Promise<void> => {
  if (shareBusy.value) return
  shareBusy.value = true
  const href = router.resolve({
    path: "/rank",
    query: rankQueryFor({
      range: range.value,
      targetId: targetId.value,
      window: rankWindow.value,
      page:
        range.value === "user" || range.value === "class" || range.value === "team"
          ? state.value.page
          : 1,
    }),
  }).href
  const url = window.location.origin + href
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
    } else {
      const textarea = document.createElement("textarea")
      textarea.value = url
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      document.body.removeChild(textarea)
    }
    Toast.success("分享链接已复制")
  } catch {
    Toast.error("复制失败，请手动复制地址栏链接")
  } finally {
    shareBusy.value = false
  }
}

const currentTitle = computed(() => {
  if (range.value === "class-detail") return classSummary.value.className
  if (range.value === "team-detail") return teamSummary.value?.name || ""
  return ""
})

const anyLoading = computed(
  () => listLoading.value || classDetailLoading.value || teamDetailLoading.value,
)

const reload = (): void => {
  if (isListView.value) {
    void ensureList()
    return
  }
  if (range.value === "class-detail") {
    void ensureClassDetail()
    return
  }
  if (range.value === "team-detail") void ensureTeamDetail()
}

/**
 * 当前视图的取数 key：同一 key 只加载一次，避免「切范围 + 重置页码」同时改多个
 * query 时重复发请求（验收要求切页 / 切模式只发 1 个请求）。
 * 班级详情的成员数据已含全量成员，切时间窗不需要重拉。
 */
const loadKey = computed(() => {
  if (isListView.value) {
    return "list:" + String(listMode.value) + ":" + state.value.page + ":" + rankWindow.value
  }
  if (range.value === "class-detail") return "class-detail:" + targetId.value
  if (range.value === "team-detail") {
    return "team-detail:" + targetId.value + ":" + rankWindow.value
  }
  return ""
})

const loadForRoute = (): void => {
  if (isListView.value) {
    void ensureList()
    return
  }
  if (range.value === "class-detail" && targetId.value > 0) {
    void ensureClassDetail()
    void ensureClassOptions()
    return
  }
  if (range.value === "team-detail" && targetId.value > 0) {
    void ensureTeamDetail()
    void ensureTeamOptions()
  }
}

// 班级详情数据到达后把热力图滚到最近一周（≤640 卡内横向滚动）
watch(
  () => classDetail.value?.dailyAc?.length || 0,
  async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
    scrollHeatToLatest()
  },
)

// 视图 key（范围 / 目标 / 页 / 时间窗 / mode）变化时按需加载一次
watch(loadKey, () => loadForRoute(), { immediate: true })

// 当前页超出总页数时（分享链接陈旧 / 数据缩水）收敛到最后一页
watch(
  () => [listTotalPages.value, state.value.page, isListView.value] as const,
  () => {
    if (!isListView.value) return
    if (listTotalPages.value > 0 && state.value.page > listTotalPages.value) {
      changePage(listTotalPages.value)
    }
  },
)

// PR7：KeepAlive 再次进入（距上次 >60s）刷新当前视图
useActivationRefresh(() => {
  reload()
})
</script>

<style scoped>
/* ===== 顶部工具条 ===== */
.rank-toolbar {
  gap: 8px 12px;
}

.rank-range {
  flex-wrap: wrap;
}

.rank-select {
  width: auto;
  min-width: 132px;
  max-width: 220px;
  height: 32px;
  padding: 0 8px;
  font-size: 13px;
}

.rank-select-target {
  min-width: 180px;
  max-width: 280px;
}

.rank-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}

.rank-current {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-2);
  font-size: 13px;
}

.rank-back {
  text-decoration: none;
  white-space: nowrap;
}

.ct-metric {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  white-space: nowrap;
}

.ct-metric i {
  font-style: normal;
  font-size: 11px;
  color: var(--ink-3);
}

/* ===== 榜单表格 ===== */
.urrow {
  grid-template-columns: 48px minmax(0, 1fr) minmax(0, 128px) minmax(0, 112px) 88px 88px 88px 112px;
  height: 40px;
}

/* B7：用户榜班级 / 团队列（R17：只显示名称，不显示学号；≤1024 隐列） */
.rank-org {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 12px;
}

.clrow {
  grid-template-columns: 48px minmax(0, 1fr) 64px 64px 88px 80px 80px;
  height: 44px;
}

.tmrow {
  grid-template-columns: 48px minmax(0, 1fr) 64px 88px 80px 80px;
  height: 44px;
}

.clrow-btn,
.tmrow-btn {
  width: 100%;
  text-align: left;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--line-soft);
  font-family: var(--font);
  color: inherit;
  cursor: pointer;
  padding: 0;
}

.clrow-btn:hover,
.tmrow-btn:hover {
  background: var(--card-2);
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

/* ===== 汇总条（班级 / 团队详情） ===== */
.rank-metrics {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 4px 0;
}

/* ===== 班级成员表（卡内滚动，首屏不整页滚） ===== */
.cm-scroll {
  max-height: 520px;
  overflow-y: auto;
}

.cmrow {
  grid-template-columns: 48px minmax(0, 1fr) 88px 80px 112px;
  height: 44px;
}

.cm-scroll .tbl.th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--card);
}

.rank-line {
  gap: 8px;
}

.rank-bar {
  flex: none;
  width: 80px;
  height: 6px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  overflow: hidden;
}

.rank-bar i {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: var(--r-pill);
}

.rank-line.top .rank-no {
  color: var(--warn);
  font-weight: var(--fw-bold);
}

/* ===== 热力图 + 活跃曲线 ===== */
.heat-wrap {
  display: flex;
  gap: 20px;
  padding: 4px 0 8px;
}

.heat-wrap .heat-scroll {
  flex: 1;
  min-width: 0;
}

.heat-stats {
  flex: none;
  width: 200px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  line-height: 20px;
}

.heat-stats b {
  color: var(--ink);
}

.heat i.is-empty {
  background: transparent;
}

.active-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 8px 0 4px;
  border-top: 1px solid var(--line-soft);
}

.active-title {
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.active-chart {
  width: 100%;
}

.active-chart svg {
  display: block;
  width: 100%;
  height: auto;
}

.chart-area {
  fill: var(--accent-soft);
}

.chart-line {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.5;
}

.chart-base {
  stroke: var(--line);
  stroke-width: 1;
}

.chart-axis {
  font-size: 9px;
  fill: var(--ink-3);
}

.active-empty {
  padding: 8px 0 4px;
}

/* ===== 任务 / 本班团队 ===== */
.task-rate {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.task-rate-count {
  font-size: 12px;
  color: var(--ink-2);
}

.task-rate-pct {
  font-size: 11px;
  color: var(--ink-3);
}

.task-row {
  gap: 12px;
}

.task-main {
  min-width: 0;
}

.task-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.task-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ct-row {
  gap: 12px;
}

.ct-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ct-metrics {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  color: var(--ink-2);
}

/* ===== 断点（仅 1200 / 1024 / 640；390 不横向滚动） ===== */
@media (max-width: 1024px) {
  .urrow {
    grid-template-columns: 44px minmax(0, 1fr) 80px 80px 96px;
  }

  .clrow {
    grid-template-columns: 44px minmax(0, 1fr) 64px 64px 80px 80px;
  }

  .cmrow {
    grid-template-columns: 44px minmax(0, 1fr) 80px 72px 96px;
  }
}

@media (max-width: 640px) {
  .class-summary .card-t {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* P2-11：390 宽下卡头「导出班级包 + 返回」不压缩、不换行，标题用省略 */
  .class-summary .card-h .r {
    flex: none;
  }

  .class-summary .card-s {
    display: none;
  }

  .rank-select {
    min-width: 112px;
    max-width: 168px;
  }

  .rank-select-target {
    min-width: 150px;
    max-width: 240px;
  }

  .rank-actions {
    width: 100%;
    margin-left: 0;
  }

  .rank-current {
    max-width: 100%;
  }

  .urrow {
    grid-template-columns: 36px minmax(0, 1fr) 56px 56px;
    gap: 8px;
  }

  .clrow {
    grid-template-columns: 36px minmax(0, 1fr) 48px 56px 56px;
    gap: 8px;
  }

  .tmrow {
    grid-template-columns: 36px minmax(0, 1fr) 56px 56px;
    gap: 8px;
  }

  .cmrow {
    grid-template-columns: 36px minmax(0, 1fr) 56px 56px;
    gap: 8px;
  }

  .cm-scroll {
    max-height: none;
  }

  .heat-wrap {
    display: block;
  }

  .heat-wrap .heat-scroll {
    overflow-x: auto;
  }

  .heat-stats {
    width: auto;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0 12px;
    margin-top: 8px;
  }

  .ct-metrics {
    gap: 8px;
  }
}
</style>
