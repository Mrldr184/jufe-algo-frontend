# Changelog

本项目按 `v主版本.次版本.修订版本` 编号：

- **修订版本**（如 `v1.1.2 → v1.1.3`）：修 Bug、微调细节。
- **次版本**（如 `v1.1.2 → v1.2.0`）：加一组完整新功能。
- **主版本**（如 `v1.x.x → v2.0.0`）：大改架构或接口不向后兼容。

> **历史范围**：本文件旧 v1 线的 `v3.0.0`（v11 全量 UI 重构）、二期 F1~F6、阶段 1~2 等条目均属旧实现（tag `legacy-before-greenfield`）；greenfield 全量重构后代码已重建，这些条目只作版本追溯，不代表当前实现。

## 未发布（团队列表：成员状态不随翻页失效）

### Fixed

- 团队列表不再因「我的团队」不在当前页而丢掉成员状态：已入队时，任意一页都显示已加入提示、隐藏「申请加入」与建队入口，我的团队在每一页都排第一行；未入队时，任意一页都可申请加入或建队。刷新或重新进入后结果一致。
- 搜索队名时，只有队名命中关键词才置顶我的团队；未命中时不会把「我的团队」插进搜索结果，但已入队的提示与入口隐藏仍然生效。

## 未发布（助教布置任务的班级候选）

- **任务表单（助教）**：布置对象里的班级候选不再按本人选课班收窄，与管理员一致；去掉「只能给自己带的选课班布置」的提示与对应的 fail-closed 分支。权限仍以后端 403 为准。

## 未发布（判定与排行榜的准确性修正）

三处后端修正直接反映在页面上。

### Changed

- 「我的提交」里仍在评测的提交（判定显示「—」）会在判完后的下一次同步改成真实判定，不再一直停在「—」。
- 换绑到**不同的 OJ 账号**会清空该平台旧账号在站内的提交与比赛数据（不可恢复）；换回同一个账号只重新同步、不清数据。

### Fixed

- 排行榜翻页固定使用打开榜单时的那一版快照：刷新期间不再跳过或重复名次；快照被清理后继续翻页会提示翻页位置已失效，并可回到第一页重试。

## 未发布（我的提交页力扣汇总条）

力扣没有提交流水，以前看不到「最近涨了多少题」。现在「我的提交」页在筛选卡下方给力扣一条汇总。

### Added

- 筛选卡下方新增力扣汇总条：生涯 AC、近 24h 增量与上次汇总时间。
- 只有存在至少 24 小时前的汇总时才显示增量（`+K`）；没有可比的基线时只显示生涯 AC 与上次汇总时间——不会把「没有基线」显示成「没有变化」。
- 未绑定力扣、或还没有任何汇总数据时整条不出现；刷新按钮会同时更新提交列表与这条汇总。

## 未发布（任务详情一屏可用性）

任务详情页的两张表不再需要滚到页面底部才能横向拖动。

### Changed

- 成员进度表放进 60vh 限高滚动容器：表头吸顶、成员名首列吸左，横向滚动条常驻表格底部；表格上方显示「共 N 人」。
- 宽屏下题项列表改两列网格（保留序号），状态紧跟题名右对齐；窄屏仍为单列。
- 页面头部的操作按钮在窄屏自动换行，不再撑出页面级横向滚动。

## 未发布（赞助与经费：枫零基金公示）

赞助与经费有了公开页面：谁赞助了、钱花在哪、还剩多少都能查。

### Added

- 新增「赞助与经费」页（登录后可见）：赞助档位与权益、鸣谢墙、经费收支台账（收入 / 支出 / 余额），并写明赞助流程与「赞助不购买功能、排名或权限」的承诺。
- 后台新增「枫零基金」只读台账（仅管理员）：赞助记录与支出台账两张表，可手动刷新。
- **当前为示例数据、待接后端**：公示页与后台台账里的赞助 / 支出记录都是示例，接入后端后显示真实记录。

## 未发布（称号与成就墙）

个人主页新增「称号与成就」页：48 枚成就能看到解锁进度，隐藏项在解锁前不剧透。

### Added

- 新增「称号与成就」页（登录后可见）：展示后端 48 条成就的解锁状态与进度，可按分类（总量 / 时序 / 全站 / 团队）、解锁状态、稀有度筛选，并按最近解锁 / 目录顺序 / 稀有度排序；筛不出结果时给「清除筛选」的出口。
- 隐藏成就在解锁前只给通用锁卡：不显示名称、条件、分类与稀有度，也不给进度；解锁后才用后端名称展示。
- 称号条目尚未接入，本页当前只有成就墙。

## 未发布（运维页服务状态）

后台「运维与系统」页的服务状态卡此前直连 `/healthz`，生产上被 Nginx 对非本机 404，状态永远取不到。

### Fixed

- 服务状态卡改读 `GET /api/admin/system/health`（仅管理员）：降级时照常显示 degraded、DB down、迁移不符与队列深度；`/healthz` 只给本机探针，浏览器不再直接访问它。

## 未发布（私信下线）

私信从产品下线，只保留公告；后端私信接口暂以「弃用」保留一个版本。

### Removed

- 侧栏「私信」入口下线，社区分组不再有未读合计徽标；`/messages` 与 `/messages/:conversationId` 跳到主页（未登录仍先跳登录并带回跳地址），`/messages/notifications` 仍是公告页。
- 用户主页、班级成员、团队成员上的「发私信」按钮删除。
- 未读徽标整套移除：登录后不再轮询未读数，侧栏徽标只剩任务与团队待办。
- 前端不再调用任何私信接口，也不再有会话时间/消息预览的格式化逻辑。

## 未发布（登录「记住我」）

登录页多了一个「记住我（最长 30 天）」选项，默认勾选。

### Added

- 勾选后关浏览器、关电脑再打开仍是登录状态：连续 7 天没用会自动退出，最多 30 天要重新登录一次。
- 公用电脑请取消勾选：取消后是原来的行为，关掉浏览器就退出登录。

## 未发布（文化天地：图片不再变形，归档改删除）

竖版封面、荣誉证书与编辑器预览不再被裁掉；「归档」改成「删除」，删掉的文章不能恢复。

### Changed

- 文化详情页封面、荣誉墙证书图、编辑器预览改为完整等比显示：竖图不再被裁成一条，也不会被放大糊掉。
- 正文图片保持等比缩放，长图延迟加载。
- 后台「文化管理」改为状态 Tab（待审核 / 已发布 / 已驳回），任一状态的文章都能删。

### Removed

- 「删除即归档」下线：删除会真正删掉文章（点赞、收藏一起清），荣誉墙条目保留。

## 未发布（后台名单页：修好错位、可单条新增、导入可取消）

名单页的控件不再被压成两行；加一两个学生不必再做 Excel；导入失败能看清是哪一行。

### Added

- 学生名单卡头新增「新增学生」：直接填学号 / 姓名 / 学院 / 专业 / 行政班 / 选课班（至少一个班），不用先做表格；该学号若已认领账号，会同时更新账号姓名且不可回滚，弹窗里红字写明。
- 导入可取消，并显示已用时；超过 15 秒提示正在排队。

### Changed

- 导入失败原因按「行号 + 原因」逐行列出、可复制；不再整段塞进一句错误。
- 取消或失败都回到第 1 页并刷新导入记录；失败时若只筛了「成功」，会自动取消筛选。
- 更正「教务处名单暂不支持」的过期说明。

### Fixed

- 修复导入区与清空对话框的控件错位：文件框、下拉与输入框不再被压成两行，选文件后表单不再跳动。

## 未发布（洛谷 / QOJ 插件 0.4.0）

自动同步只留 6~12 小时；同步同一批提交少花一半时间。

### Changed

- 自动同步间隔只剩「关闭」与 6~12 小时（默认 6 小时）；旧设置里 1~5 小时的一律按 6 小时执行，不会被意外打开。
- 同步不再先扫一遍全部页数：逐页抓取，下一页抓取与上报重叠，几十页的账号用时约减半，并发请求数也降下来。
- 单页偶发 5xx 或网络失败会退避重试 3 次；遇到人机验证、登录失效、账号不符仍立即停止。

## 未发布（消息中心下线）

群发（消息中心）从产品下线，只保留公告。

### Removed

- 侧栏「消息中心」入口与「发送群发」入口下线，侧栏未读徽标只统计私信；旧 `/messages/notifications` 跳到公告页。
- 发送群发页 `/broadcasts/new` 删除，旧链接跳到「发布公告」（仍仅助教 / 管理员 / 教师可用）。
- 前端不再调用任何群发接口。
- 后端群发接口暂以「弃用」保留一个版本（仍可用，但前端没有入口），下一版本随契约一起删除。

## 未发布（安装指引收口 + 名单管理 + 任务删除）

安装说明页只留一条可点路径；后台名单可浏览、逐行改删、按作用域清空；任务详情可永久删除。

### Added

- 后台名单页新增「学生名单（管理）」tab（`/dashboard/roster?tab=students`）：按班型 / 班级 / 关键字筛选，学号 keyset 游标分页（上一页 / 下一页），行内显示班级、是否已认领与账号。
  编辑弹窗先展示字段变化再保存（学号不可改；改姓名会同时改掉账号姓名、不可恢复）；单行删除需输入学号，并写明账号保留、只清班级归属；按班级清空需输入班级名；
  整档清空（按班型）需输入固定短语，并先预演（只统计不写库）展示命中 / 摘除 / 删除 / 已认领计数。
- 任务详情页新增「永久删除」（仅创建者与管理员）：确认框展示标题原文、状态、布置对象与题项 / 完成人数，写明「永久删除，无法恢复，没有回收站」，
  需手工输入任务标题才能提交；服务端返回 404 时按「已在别处删除」提示，不当作失败。

### Changed

- 插件安装说明页（`/userscript`）重排为三步：装篡改猴 → 点本页唯一按钮装脚本 → 去洛谷 / QOJ 右侧「JUFE 同步」胶囊授权并自动同步；第 3 步按真实点击顺序写全（胶囊 → 「连接 JUFE Algo」→ 授权页确认平台 → 自动同步）。
- 授权页被插件打开时按 URL 里的平台预选并标注「已按插件预选」，避免 QOJ 用户漏选平台导致回传被插件丢弃。
- 任务对象选择器的班级按行政班 / 选课班分组；助教只能选本人选课班，读不到选课班时给提示、不列全量。
- 任务详情页的归档入口改为默认样式「归档（只读留存）」，与「永久删除」的入口和确认文案互相点明区别。

### Fixed

- 修正界面与提示文案里的「选班班」笔误，统一为「选课班」。

### Removed

- 删除安装页的备用安装路径与「去绑定页」引导：整页只保留一条可点路径（授权成功即自动记为已绑定）。
- `/me/oj` 去掉「发起授权」入口与领取码兜底，改为引导到洛谷 / QOJ 页面右侧面板授权；插件授权列表与撤销保留。
- 插件授权页兜底文案不再直接给出脚本地址，改为链接安装说明页。

## 未发布（统计三指标与榜单列名）

### Changed

- 个人统计卡改为三格：已解决题数 / AC 次数 / 提交次数；CAREER 不再单列「生涯 AC」，周期名只做前缀（本周已解决题数…）。
- 平台明细五列：平台 / 绑定 / 已解决 / 提交 / AC 次数；力扣与其它平台同权显示数字，不再有「仅汇总」占位。
- 首页战报：今日 / 本周 / 生涯已解决题数 + 本周提交次数；「生涯 AC」改为「生涯已解决题数」。
- 排行榜：列名改为「已解决题数」（后端 `score` 字段名与排序不变）。

### Removed

- 删除「本周 AC 率」指标与其空态、说明文案。
- 力扣缺席说明改为「今日 / 本周的已解决题数与提交次数不含无提交流水的平台」。

## 未发布（个人资料：删除邮箱、用户名可改、团队归属）

### Changed

- 我的资料页：用户名可自行修改，保存后立即更新页面与账号区显示，并提示下次登录用新用户名；姓名只读（来自教务处名单导入，改名请联系管理员）；页面不再显示邮箱。
- 学籍信息：行政班 / 选课班为空时统一显示“暂无信息”；副标题说明班级来自教务处名单导入。
- 他人资料页：删除“公开资料不展示邮箱与 OJ 账号名”旧说明；资料卡班级为空时显示“暂无信息”；团队归属卡显示队名（可点进团队页）、队内角色与加入时间，无队显示“暂无团队”，加载失败可重试。
- 后台用户表：删除邮箱、学号与行政班列；姓名不可编辑；用户名仅本人可修改，后台不提供改名入口。

### Removed

- 删除邮箱字段、输入框、提示与校验；个人资料保存不再提交姓名（姓名只读）。

## v3.0.0（后台名单导入改为上传即写入）

### Changed

- 后台名单导入 `/dashboard/roster` 改为上传即写入：选择名单类型（行政班 / 选课班）、名单来源（平台模板 / 教务处名单）与文件后直接导入；页面展示本次导入的总行数、新增、更新、未变，失败时显示失败原因；重复导入同一文件不会重复写学生。
- 导入日志保留每次导入的时间、类型、文件、计数、状态与失败原因（解析失败时含文件名和行号），支持按类型 / 状态筛选和翻页查看；解析失败也会留一条失败日志，方便管理员重试。
- 后台首页的「失败导入」入口会带入仅看失败的状态筛选。

### Removed

- 移除名单预览 / 确认提交两步：删除预览页、名单差异表与提交步骤；旧 `/dashboard/roster/:batchId` 与 `/admin/roster/:batchId` 链接会跳到名单导入列表。

## 未发布（品牌更名：JUFE + JUFE 校徽替换）

- 全仓库品牌统一为 **JUFE**（各大小写变体与历史文档一并替换）；保留 `*.jxufe.edu.cn` 真实学校域名与 `WUSTACM/WUST-Algo-*` 上游致谢，不把上游说成 JUFE。
- 主题技术 key 统一为 `jufe`（`theme.ts` / `index.html` 首屏脚本 / `theme.css` 选择器 / DESIGN_SYSTEM）；旧主题 key 读取时自动映射到 `jufe`（兼容老 localStorage），已移除的旧别名不再识别。
- 油猴脚本更名为 `public/userscript/jufe-algo-sync.{user,meta}.js`：`@updateURL/@downloadURL`、GM 存储前缀 `jufe.*`、postMessage `jufe.sync.*`、window name 与 `X-Jufe-*` Header 全部同步；版本 0.1.5，授权页品牌文案与消息接收端同步。
- 校徽替换：`public/favicon.png`（64×64）、`public/apple-touch-icon.png`（180×180）、`public/favicon.ico`（16/32/48）由官方校徽生成；新增 `public/jufe-logo.png`（370×81 横版）、`public/jufe-emblem.png`（182×182 校徽）与 `public/jufe-logo-banner.png`（410×109 红底横版）；删除两张未引用的旧 Logo 文件；侧栏用校徽、登录页用红底横版 logo。
- 页脚删除旧校名/旧协会表述，改为「本项目基于上游开源项目（MIT License）构建，感谢原作者贡献源码」，保留 WUST-Algo 事实致谢。
- 文档 / 部署注释 / CI 名称同步更名；README 酱菜红截图重命名为 `v11-jufe-1440.png`。

## 未发布（v3.0.0 · v11 全量 UI 重构：换皮 + 新壳）

### 换皮验收反馈（2026-12-05）：酱菜红白底定稿 + 字体加粗

- **酱菜红定稿为白底主题**（二次验收反馈：黑底 + 红显脏，要「白主题 + 红」）：页面暖白 `#FAF6F4`、侧栏 `#F5ECEA`、卡片纯白、边框 `#EAD6D2`，红只做链接/选中/主按钮/热力图/数据高亮（`--accent/--primary #C8102E`、`--bad #BC1D5C` 玫红拉开色相）；暖白带一点红调，避免纯白「太白」，也不再回到黑底或整屏红。
- **字体加粗**：正文默认字重 400 → 500，卡头/表头/标签/选中态 600，标题/主数字/徽章 700，数字列 600 + `tabular-nums`；新增 `--fw-body/--fw-medium/--fw-bold/--fw-num` 四个 token，同步调亮夜间与酱菜红主题的 `--ink-2/--ink-3`。
- 同步更新 `DESIGN_SYSTEM.md`（token 表、字重规范、酱菜红 v2 设计说明）与 `AGENTS.md`（UI 规范字重条）；README 界面预览截图按新主题重新生成。

> **TODO（恢复红线）→ 已完成（2026-12-09）**：W6 视觉基线验收后「不改外观」红线已恢复、基线固定为 v11；`AGENTS.md` 不再有「换皮中」状态标记（本行保留作历史记录）。
>
> **backlog（下轮）**：`@fontsource/jetbrains-mono` 与 `@chinese-fonts/maple-mono-cn` 自 PR1 起已无 CSS 字体族引用（全局改系统字体栈），但删除需同步 `package.json` 与 README 致谢，本轮保留不动。

本轮按 v11 评审 demo 全量重构前端外观与壳，接口、路由路径与后端不变；7 个 PR 独立验收、逐个合并。发布版本号 **v3.0.0**。

### PR1 壳 + 三套主题 token + 公共设计系统（#26，已合并）

- 重写 `App.vue`：公告条 40px 通栏置顶 + 侧栏 256 / 折叠 72 + 顶栏 64px（标题 / 副标题 / 去刷题 / 头像）+ ≤860 抽屉导航；删旧 320px 侧栏、页头与搜索框。
- `theme.css` 重写为三套主题 token（白天 / 夜间 / 酱菜红，`html[data-theme]`），附老变量别名兼容层；新增 OJ 平台色 `--oj-*`。
- `design-system.css` 重写为 demo 公共类 + 五断点工具类 + 老按钮兼容层；新增 `AppButton` 适配与四态组件 `EmptyState / LoadingState / ErrorState / NoPermission`。
- `src/utils/theme.ts` 新增四档主题选择（系统 / 白天 / 夜间 / 酱菜红）与旧主题别名映射（nordic → 夜间、github → 白天；樱花粉已删）。

### PR2 首页重画（#29，已合并）

- 6 张 KPI 卡合并为 56px 战报条（周期切换 + AC / 提交 / AC 率）；新增年度热力图卡（方格 + 186px 信息栏）。
- 首页改三列：近期比赛 / 最近提交（8 行照实显示 WA 等非 AC）/ 排行榜 top3 + 平台明细 6 行；公告移到顶部公告条，删快捷入口 2×3。
- 新增可复用 `HeatmapCard` / `PlatformRows`；首屏 1440×900 不滚动，≤640 热力图卡内横滑。

### PR3 我的资料重画（#28，已合并）

- 左 200px 分组导航 + 右内容；OJ 绑定改 6 行列表（色点 / 平台 / 用户名 / AC / 上次同步 / 状态 / 操作），行内换绑 / 解绑。
- 安全 / 偏好 / 隐私合成一张卡、三行默认折叠；删「学号」提示行；390 宽无横向滚动。

### PR4 比赛列表 + 详情重画（#30，已合并）

- 列表：全部 / 即将开始 / 已结束 / 我参加的 4 筛选 + 排序修正（即将开始正序在前、已结束倒序在后）。
- 详情：标题区 + 倒计时 + 站内榜 + 我的参赛记录；站内榜空态 / 错误态 / 数据态三态按 demo。

### PR5 全组状态（新页面）（#27，已合并）

- 新路由 `/coach/overview`（`coachGuard`）：56px 汇总条 + 成员表（行高 48，默认「需关注优先」、可切「AC 降序」）；教练登录默认落地。
- 本周 AC / 最后提交取 `/api/core/statistic/ranking` 的 `period / lastSubmitTime`，零后端改动；学生侧不显示入口。

### PR6 结构级页面 + 五态（#31，已合并）

- 训练 / 排行榜 / 消息 / 登录 / 注册按 demo 结构补齐；任务 / 题目 / 收藏 / 动态 / 数据统计保持模板不动，后台管理非管理员显示 403。
- 五态统一接入：空态 / 加载态（卡头 12px 转圈 + 150px 占位）/ 错误态（卡内 56px 错误条 + 重试）/ 无权限（整页 403 卡）/ 长文本单行省略 + `title`。

### PR7 清理与文档（#32）

- 删除死组件 `Stars / Terminal / Calendar / BulletinBoard / Rank / RankPlus` 与 `rankPages`（含单测）；`heatmapUtils` 因 PR2 首页热力图仍在用而保留；`main.ts` 移除已无 CSS 引用的 JetBrains Mono / Maple Mono CN 字体 import（`package.json` 依赖与 README 致谢保留）。
- `App.vue` 去掉 `:key="route.fullPath"`，router-view 分支接 KeepAlive 白名单 6 页（Home / Contest / Training / Rank / CoachOverview / Tasks）+ 非白名单普通渲染；6 页加 `defineOptions` 与 `onActivated` 60s 节流刷新；`Profile.vue` 补 `?id=` watcher；router 加 `scrollBehavior`；`main.ts` 用 `requestIdleCallback` 预取 6 个页面 chunk（不新增依赖）。
- `DESIGN_SYSTEM.md` 按 v11 基线重写（三套主题 token 表 + 酱菜红取色来源 + 间距 / 断点 / 卡片 / 表格 / 五态 / 长文本规则）；`AGENTS.md` UI 规范换新并加「换皮中 / 红线暂停」状态标记；`CHANGELOG.md` 记录本轮 7 个 PR；`README.md` 增加界面预览截图。

## 未发布（二期 F6：后台 7 页 + 跨页集成 + 导航/文档收尾）

- **后台首页重写**（`/dashboard`，仅管理员 `adminGuard`）：7 张卡片入口（名单导入 / 班级管理 / 用户管理 / 团队管理 / 文化审核 / 任务管理 / 教师账号）+ 待办数（文化待审 + 失败导入批次，B6 口径）；旧版数据统计 / 运维设置 / 公告管理保留为次级入口。
- **名单导入 `/dashboard/roster`**：行政班 / 选班班名单上传（.xlsx/.csv，≤5MB/≤2000 行）、模板下载（CSV Blob）、差异预览（新增 / 变更 / 移除 + 重复学号整批拒绝提示）、确认导入（`markLeft` 勾选）、导入记录状态筛选与分页。
- **班级管理 `/dashboard/classes`**：当前学期切换、行政班 / 选班班列表（含人数）、建班 / 编辑（学院/专业/年级/班主任）/ 合并（同类型、迁移成员）/ 软删（有成员 409 提示）、设置当前学期。
- **用户管理 `/dashboard/users`**：关键词 / 角色 / 班级 / 状态筛选与分页；编辑学号（7/10 位自动映射 + 二次确认）/ 行政班 / 选班班 / 角色 / 状态 / 测试号；重置密码（一次性临时密码弹窗 + 复制）；管理员页头「群发消息」（全站群发、两步确认、`API.user.message.broadcast`，内容 1–1000 字）。
- **团队管理 `/dashboard/teams`**：全站团队搜索 / 状态筛选 / 分页；成员查看与移出（不能移出组长）；强制解散（`confirmName` 二次确认）。
- **文化审核 `/dashboard/culture`**：复用 `CultureReviewQueue` 组件（原 `/culture/review` 抽成组件），待审 / 已通过 / 已驳回筛选、通过 / 驳回（必填理由）、分页。
- **任务管理 `/dashboard/tasks`**：全站任务列表 / 状态筛选 / 关键词搜索 / 分页；管理员可归档任意进行中任务（写只读快照）。
- **教师账号 `/dashboard/teachers`**：教师（roleId=3）列表、关键词 / 状态筛选、禁用 / 启用、重置密码（一次性临时密码）。
- **跨页集成**：`/profile` 他人团队改用 `GET /user/team/of-user`（只读队名，不展示成员/学号）；建任务「班级」改为 `GET /user/classes` 下拉多选（不再手填 ID）；排行榜用户行补「班级 / 团队」列（B7 `classId/className/electiveClassId/electiveClassName/teamId/teamName`，≤1024 隐列，不显示学号）；班级详情「任务完成情况」改用 `GET /core/task/target-summary`（只给计数，显示完成人数 / 完成率，点任务进详情）。
- **侧栏与清理**：`App.vue` 侧栏「后台管理」显示待办红点（`ADMIN_TODO_EVENT` 刷新）；删除旧 `Dashboard/User.vue`，`/dashboard/user` 重定向到 `/dashboard/users`；旧组字段/接口保持 deprecated 兜底（F5 已收口），旧版后台页保留过渡。
- **接口层**：`api.ts` 新增 `API.user.classes.list`、`API.user.team.ofUser`、`API.admin.{user,classes,org,roster}` 与 `API.core.task.targetSummary`；`utils/admin.ts`（后台文案 / 学期校验 / 学号双格式映射 / 待办汇总 / 刷新事件 / 临时密码弹窗组件）。
- **文档/测试**：`AGENTS.md` 增「二期 F6 后台管理速查」；新增 `admin.test.ts`、`adminApi.test.ts` 并更新 `statistics.test.ts`（榜单组织字段）。

## 未发布（二期 F4：文化板块 · 5 栏目 / Markdown / 投稿审核 / 图片 / 收藏 / 荣誉墙）

- **新增 `/culture` 文化页**（spec §9 / §11.2）：5 栏目 Tab（新闻活动 / 题解心得 / 图集照片 / 荣誉墙 / 社团介绍）；文章栏目按后端置顶优先展示卡片（封面 / 标题 / 摘要 / 标签 / 点赞数 / 阅读数 / 时间）；「我的投稿」模式查看全部投稿及待审 / 已通过 / 已驳回状态与驳回理由；教师 / 助教 / 管理员显示待审数 badge 与「审核」入口；荣誉墙 Tab 直接读 `/culture/honors` 结构化记录（category=honor 文章不混入普通列表）。
- **新增 `/culture/:id` 文章详情**：Markdown 渲染前经 `DOMPurify.sanitize(marked.parse(md))` 清洗；点赞 / 收藏 toggle、复制链接分享、阅读数；作者本人可编辑 / 删除，教师 / 管理员可编辑删除所有；待审文章教师 / 助教 / 管理员可直接通过 / 驳回（驳回必填理由）；学生改已发布文章会重新待审（后端状态机）并在详情提示；荣誉长文提示到荣誉墙查看关联记录。
- **新增 `/culture/new` 与 `/culture/:id/edit`**：栏目 / 标题 / 摘要 / 封面图 / 标签 / Markdown 正文（编辑 + 预览双 Tab）/ 置顶（仅教师 / 管理员，≤3 篇）；学生投稿提交后提示等待审核，被驳回时表单展示驳回理由。
- **新增 `/culture/review` 审核队列**（teacherGuard）：待审核 / 已通过 / 已驳回 / 全部 + 分页，通过 / 驳回（驳回必填理由 ≤500 字），审核后广播事件刷新侧栏红点。
- **新增 `/culture/honors` 荣誉墙**：结构化获奖记录（比赛名 / 奖项等级 / 成员 / 时间 / 证书照片 / 比赛链接 / 关联荣誉长文）；所有登录用户只读，教师 / 管理员可新增 / 修改 / 删除（成员按姓名搜索添加、证书走图片上传、证书可弹窗预览）。
- **新增 `/favorites` 我的收藏**：文化文章收藏列表（按收藏时间倒序、分页、可取消收藏）；侧栏「我的」分组新增「我的收藏」入口，文化入口放「全站」分组并显示教师 / 助教 / 管理员待审红点（`CULTURE_UPDATED_EVENT` 事件刷新）。
- **图片上传**：前端 Canvas 等比压缩到 ≤500KB（最长边 1600，逐档降质量/缩尺寸）后 multipart 上传，处理 413 / 类型错误并提示「图片过大」；出图统一 `/api/core/culture/asset?id=`（带 Cookie session）。
- **接口层**：`api.ts` 新增 `API.core.culture.{list,article,favorites,myArticles,reviewList,badge,create,update,remove,review,like,favorite,honors,honorCreate,honorUpdate,honorDelete,assetUpload}`（字段以 openapi Culture 为准）；新增 `utils/culture.ts`（栏目 / 状态文案、时间格式化、图片地址、刷新事件）、`utils/markdown.ts`（marked + DOMPurify 安全渲染，SSR/测试环境保守回退）、`utils/imageCompress.ts`（图片压缩纯函数 + Canvas 压缩）。
- **依赖**：仅新增运行时依赖 `marked`（^16.4.2，Markdown 渲染，R18 授权例外），清洗复用已有 `dompurify`；`npm audit` 0 漏洞。
- **测试**：新增 `culture.test.ts`、`cultureApi.test.ts`、`imageCompress.test.ts`、`markdown.test.ts`。
- **已知接口缺口（不阻塞本 PR）**：荣誉记录关联荣誉长文目前按「长文 ID」填写（后端无「我的 honor 长文列表」接口）；F6 后台文化审核页可复用 `review/list`。

## 未发布（二期 F3：任务页 · 三类任务项 / 自动判定 + 人工确认 / 统计导出 / 红点）

- **重写 `/tasks` 任务列表**（spec §8 / §11.2）：我收到的（进行中 / 已完成两个 Tab，红点数字与「数据同步至」时间）；「我发起的任务」对所有登录用户开放 `scope=created`（教师 / 助教 / 管理员显示「我布置的」，学生 / 组长显示「我创建的」；后端 mine 不含自建任务，故自建任务必须有此入口），进行中 / 已归档服务端分页；任务行展示标题 / 状态（进行中 / 已过期 / 已归档）/ 对象或创建者 / 项数 / 进度条 / 截止时间；空态 / 加载 / 错误五态接入。
- **新增 `/tasks/:id` 任务详情**：任务项清单（指定题 / 刷题量 / 手动项，自动判定 ✓、人工确认、未完成三态 + 我的进度）；管理角色统计卡（完成率 / 分项完成人数进度条 / 按对象对比）+ 未完成名单（缺哪几项，可逐项人工确认并填备注，本次会话内可撤销）+ CSV 导出（带 Cookie 的 Blob 下载，UTF-8 BOM）；创建者 / 管理员可修改（旧任务归档 + 新建，二次确认）与归档；归档任务走 `/task/archive/detail` 只读快照（成员完成记录 / 本人记录）。
- **新增 `/tasks/new` 与 `/tasks/:id/edit` 建任务表单**：标题 / 说明 / 开始与截止时间（北京时间）；多 targets 按角色矩阵限制（学生=本人 / 组长=本队；助教=本人选班班；教师 / 管理员=班级 / 团队 / 个人）；三类 item 编辑器（指定题只可选 CodeForces / AtCoder / 牛客 / 洛谷 / QOJ，力扣只能刷题量或手动项；手动项仅管理角色）；前后端同口径校验与中文错误提示。
- **首页右列新增「我的未完成任务」卡**（R10-A 方案 A）：≤3 条 + 查看全部，v11 右列结构保持不变（任务卡 → 排行榜 top3 → 平台明细 6 行，左列仍是近期比赛）；为保住 1440×900 首屏不滚动（有 / 无公告条、任务卡空 / 满数据均验证），只压缩行高与间距、不移动卡片：任务卡行 40→26、排行榜行 44→28、平台明细行 28→22（`EmptyState` 新增 compact、`PlatformRows` 新增 dense 变体，默认视觉不变），首页卡间距 16→12 / 列内 16→8（均在间距刻度内）。
- **侧栏红点**：「任务」显示别人布置且未完成的任务数（自建 / 归档不计）；任务写操作后广播 `TASK_UPDATED_EVENT`，侧栏红点与首页卡片事件驱动刷新。
- **接口层**：`api.ts` 新增 `API.core.task.{list,detail,create,update,archive,manualCheck,stats,export,badge,archiveDetail}` 与 `API.admin.task.list`（字段以 openapi Task / AdminTask 为准）；新增 `utils/task.ts`（状态 / 来源文案、北京时间与 datetime-local 互转、进度百分比、刷新事件）与 `utils/taskDraft.ts`（表单草稿、提交转换、与后端一致的校验）；新增 `components/task/{TaskTargetPicker,TaskItemEditor}` 与 `components/home/MyTasksCard`；任务页移出 KeepAlive 白名单（返回列表时拉取最新进度）。
- **已知接口缺口（已在 PR 说明，不改后端）**：① 后端没有教师可见的班级列表接口（F6 后台班级页再补），当前班级对象按班级 ID 添加，创建后在任务详情显示后端解析的班级名称；② 后端没有「人工确认记录列表」接口，撤销仅在确认后的本次页面会话内可用，刷新后需后续 member×item source 接口补齐。

## 未发布（二期 F5：排行榜五维 / 班级详情 / 全组状态班级筛选 + 旧组收口）

- **/rank 重写**（spec §10 / §11.2）：范围下拉「全站用户 / 全站班级 / 全站团队 / 指定班级 / 指定团队」+ 时间窗「生涯 / 本周」+ 分页 + 复制分享链接；URL `/rank?scope=class&id=xx`（班级详情）与 `scope=team&id=xx`（队内榜）可分享。
- **五维榜单**：用户行显示姓名 / 账号 / 生涯 / 本周 AC / 提交数 / 最近提交（不展示学号）；班级行显示班级 / 类型 / 学期 / 人数 / 合计 AC / 人均 AC / 本周 AC（默认人均 AC 降序）；团队行显示团队 / 人数 / 合计 AC / 人均 AC / 本周 AC。本周窗前端按 `period.ac.thisWeek` 重排并重排 rank。
- **指定班级同页 6 块**：汇总条 → 成员表（卡内滚动）→ 班内排行 Top10 → 热力图（每日 AC 合计，≤640 卡内横滑默认最近一周）+ 活跃人数曲线（内联 SVG）→ 任务完成情况（task/list 前端按 class target 过滤）→ 本班团队（class-teams）。班级下拉数据取 ranking mode=class，不依赖 B6。
- **指定团队**：队内榜（mode=user&teamId + mode=team&teamId 汇总）。
- **/coach/overview 班级筛选**：全部 / 行政班 / 选班班（数据取 ranking mode=class），复用 `mode=user&classId` + period/lastSubmitTime；保留「需关注优先 / AC 降序」。
- **接口层**：`api.ts` ranking 扩展 mode=class、classId/teamId，新增 `classDetail` / `classTeams`；新增 `utils/rank.ts`（URL 解析与分享、分页、热力图整形、活跃曲线坐标、班级类型文案）；`utils/statistics.ts` 新增五维行映射与时间窗排序（旧映射保留给后台数据统计页）。
- **旧组收口**：删除 Rank 旧「团队 Tab / 组名映射」、`Dashboard/Group.vue` 与 `/dashboard/group` 路由/入口、后台用户页分组弹窗、后台统计页「团队数量」卡、`API.user.group.*` / 分组类型 / 分组单测；`grep -r "/api/user/group/" src` 为空。
- **单测**：新增 rank 纯函数与五维映射/本周排序/热力与曲线坐标断言（vitest 38 files / 308 tests）。

## 未发布（二期 F2：团队页 · 申请制 / 审批 / 红点）

- **新增 `/teams` 团队页**（spec §7 / §11.2）：我的团队（成员 / 本周 AC / 人均 AC / 本周活跃 / 生涯 AC）+ 全站团队列表（搜索 + 分页）+ 我的申请状态；创建团队（自动成为组长）与申请加入（申请理由）使用 v11 风格 `AppModal` 弹窗。
- **新增 `/teams/:id` 团队详情**：成员表（totalAc / weekAc）、统计条、公告、我的申请状态；组长可审批（通过 / 拒绝）、移出、转让、改名 / 简介 / 公告、解散（`confirmName` 二次确认）；管理员可强制解散 / 踢人（不能踢组长），可见待审批但不代替组长审批；教师只读（写按钮全部隐藏，后端同样 403）。
- **红点与空间位**：侧栏「全站 · 团队」显示组长待审批数 / 学生申请结果未读数；打开 `/teams`（我的申请）自动调用 `applications/viewed` 清未读；品牌下方空间位学生显示当前团队（未加入「未分组」）→ 团队详情 / 列表，教师 / 助教 / 管理员保持「全组」。
- **资料页恢复团队行**：`/changeProfile` 账号信息卡恢复「团队」行（当前团队 → `/teams/:id`，未加入 → `/teams`）。
- **接口层**：`api.ts` 将 `API.user.team.*` 重写为申请制（list / detail / my / applications / applicationsViewed / badge / create / apply / review / removeMember / leave / transferOwner / disband / update），新增 `API.admin.team.{list,disband,memberRemove}`；删除邀请制旧接口与 `UserTeamInvite` 类型。消息页下线已废弃的「团队邀请」卡（申请结果改在 `/teams` 查看）。
- **其他**：新增 `AppModal` 公共弹窗；`utils/team.ts` 统一状态文案 / 时间格式化 / 跨组件刷新事件 `TEAM_UPDATED_EVENT`；`/profile` 用户主页团队卡改用 `team/my` + `team/detail`（他人团队信息暂不公开，等排行榜 / 后台接口补齐）。

## 未发布（二期 F1：认领注册 + 资料页学籍 + role3 守卫）

- **注册页拆两个入口**（R1/R21/R23）：学生「学号 + 姓名」认领账号（7/10 位学号都接受，提示填 7 位）、教师「邀请码」注册；错误态用 v11 `ErrorState`（卡内 56px 错误条 + 重试），成功态用 `EmptyState` + 去登录；登录页提示改为「学生认领 / 教师邀请码 / 忘记密码联系管理员」。
- **角色编号扩到 0–3**：`role.ts` 新增 `teacher: 3` / `isTeacherRole`，`roleLabel` 改为 0 学生 / 1 助教（不再显示「教练」）/ 2 管理员 / 3 教师；`stores/user` 新增 `isTeacher`，`/auth/me` 新字段（学号 7/10 位、学院、专业、行政班、选班班、状态）写入类型。
- **路由与落地**：新增 `teacherGuard`（教师/助教/管理员可进 `/coach/overview`），`/dashboard` 父路由从 `coachGuard` 改 `adminGuard`；登录后按角色落地（教师/助教 → 全组状态、管理员 → 后台、学生 → 首页）。
- **侧栏**：「后台管理」仅管理员可见；品牌下方「全组」入口对教师/助教/管理员显示（学生侧等 F2 团队接入）。
- **我的资料**：新增「学籍与班级」只读卡（学号 / 学院 / 专业 / 行政班 / 选班班，教师显示空态），教师账号不再显示 OJ 绑定与插件授权入口；移除已下线的旧 groups「所属组 / 团队」行与请求。
- **接口层**：`API.user.auth.claimRegister` 新增；`register` 改为教师邀请码专用（不再要邮箱/groupId）；`/api/user/auth/claim-register` 加入 401 豁免与 5r/m 限流下的错误透传。

## 未发布（阶段 2：授权码轮询兜底 + 脚本 0.1.4）

- 授权回传改为「轮询为主 + postMessage 快路径」：新增匿名 `GET /api/user/plugin/luogu/claim-code?state=<43 位 state>`（GM_xmlhttpRequest `anonymous:true`、无 Cookie/无自定义 Header、GET；后端 B8 #31）。脚本打开授权页后立刻轮询：每 **1500ms** 一次，失败退避 **3000ms**，最多 **120 秒 / 60 次**；200 拿到 `code` 立即走既有 `exchangeToken`；404（还没生成/已领取/已过期）继续轮询；**400 INVALID_STATE 立即停止并提示「重新连接」**；429/5xx/网络错误退避重试。`settleAttempt` 保证 postMessage 与轮询只结算一次（同一 state 不重复换 token，成功后停轮询+移除监听）。
- 取消处理：授权页仍发 `jufe.sync.denied`（收不到也无妨）；脚本检测 `popup.closed === true` 后**再给 2 次轮询机会**，仍无 code 才停止并提示「已取消或授权未完成」；120 秒超时提示「授权超时，请重试」。
- 油猴脚本 0.1.3 → 0.1.4（`.user.js @version` / `.meta.js @version` / `CLIENT_VERSION` 三处同步）。

## 未发布（阶段 2：授权消息接收加固 + 脚本 0.1.3）

- 修复授权弹窗复用导致 code 回不到脚本：`window.open` 的固定 window name（`jufe-luogu-authorize`）会被浏览器复用旧弹窗（opener 可能指向已刷新的旧页面）→ 改为每次唯一名字 `jufe-authorize-<随机串>`，保证新窗口、opener 正确。
- 放宽授权消息接收校验（Tampermonkey 沙箱下 `event.source` 可能不等于 popup）：`createAuthorizationMessageReceiver` 改为「`event.origin === 本站` + 类型/字段合法 + `state` 匹配」即接受，`event.source === popup` 降级为加分校验（相等立即接受，不等仍接受并 `console.warn` 记录）；安全性由 state 随机不可猜 + origin 精确 + 授权码 2 分钟一次性 + PKCE 保证。denied 分支同样只要求 origin + state。
- 新增参考实现与单测：`src/utils/pluginSync.ts` 的 `evaluatePluginAuthorizationMessage` / `evaluatePluginDeniedMessage` / `isPluginAuthorizedPayload` / `isPluginDeniedPayload`（脚本内联等价逻辑），覆盖合法 / state 不匹配 / 类型不对 / origin 不对 / source 不等但其余正确 五类。
- 油猴脚本 0.1.2 → 0.1.3（三处版本号同步）。

## 未发布（阶段 2：授权回传 P0 修复 + 脚本 0.1.2）

- 修复授权页 `postMessage` 的 `targetOrigin` 方向错误（P0）：原先把本站 origin 当 targetOrigin，而接收方是洛谷/QOJ 页面里的脚本，浏览器会静默丢弃消息、授权码永远回不到脚本，页面却提示「授权成功」。现改为：脚本 `window.open` 时在 query 带 `origin=<运行页 origin>`；授权页按白名单（`www.luogu.com.cn` / `luogu.com.cn` / `qoj.ac`）校验后作为 targetOrigin，缺失/非法时回退 `document.referrer` 的 origin，再不行逐个候选 origin 发送（不匹配的自然丢弃）。消息类型与 state 回传不变，脚本侧仍校验 `event.origin === 本站` + `event.source === popup` + state。
- 新增 `resolvePluginOpenerOrigins` / `isAllowedPluginOpenerOrigin` / `normalizePluginOrigin` 纯函数与 5 组单测（正常/缺参回退/非法被拒/候选列表/归一化）。
- 油猴脚本 0.1.1 → 0.1.2（三处版本号同步）：授权页 query 增加 `origin` 参数。
- Nginx：token 端点 `algo_plugin_token` 的 `burst` 5 → 15，避免校队学生共用 NAT 出口时多人同时首次授权被 429（稳态仍 5r/m）。

## 未发布（阶段 2：油猴脚本 + 静态托管）

- 新增 `public/userscript/jufe-algo-sync.user.js` / `jufe-algo-sync.meta.js`（0.1.0，基于 goalgo 已测试构建产物只改常量）：API base 与授权页指向 `https://47.98.117.254`；端点为 `/api/user/plugin/luogu/*` 与 `/api/core/spider/luogu-sync/*`；插件 Header 改 `X-Jufe-Plugin-Token` / `X-Jufe-Sync-Session`；风险版本 `2026-12-04-v1`、scope `oj.sync`；消息类型 `jufe.sync.authorized` / `jufe.sync.denied`；GM 存储前缀 `goalgo.*` → `jufe.*` 并在首次运行提示卸载旧 GoAlgo 脚本；删除 `document.cookie` 读取（D14，UID 只从页面解析）；「检查更新」改为读取 `.meta.js` 的 `@version`。
- Nginx：`/userscript/` 加 `expires -1` 与 `application/javascript js` 类型；新增 `client_max_body_size 4m`；新增 `algo_plugin_token` 限流 zone（5r/m）与 `/api/user/plugin/luogu/token` 精确匹配。
- ESLint ignores 增加 `public/**`、Prettier 忽略 `public/userscript/`；新增 `userscriptVersion.test.ts` 锁定三处版本一致与关键契约常量（API base / 端点 / Header / 风险版本 / 无 document.cookie 等）。

## 未发布（浏览器插件授权页 + 设备管理）

- 新增插件授权页 `/plugin/sync/authorize`（由油猴脚本 `window.open` 弹窗打开）：解析并校验 `state` / `code_challenge` / `platform` / `oj_uid` 等 query，展示平台、OJ 账号与风险说明；确认后调 `POST /api/user/plugin/luogu/authorize-code`，再通过 `window.opener.postMessage` 回传 `jufe.sync.authorized` / `jufe.sync.denied`（targetOrigin 精确到本站）；query 非法、被弹窗拦截或无 opener 时给中文提示，不静默。
- `api.ts` 新增 `API.user.plugin`（authorizeCode / listAuthorizations / revoke），兼容后端手写 Kratos 响应与旧式 `{code,data}` 包装。
- 「修改个人资料」新增「浏览器同步插件」卡片：安装 / 更新脚本入口、三步指引、已授权设备列表（平台 / 账号 / 插件版本 / 授权时间 / 到期 / 最近使用）、撤销（二次确认）与重新授权入口。
- 个人资料页对未绑定的洛谷 / QOJ 增加「用浏览器插件同步」引导链接（跳到插件卡片并定位）。
- 新增 `src/utils/pluginSync.ts` 纯函数与 26 条单测（query 解析、请求体 / 回传消息构造、设备归一化与状态推导、时间格式化）。

## 未发布（公告后台路由 + 编辑器）

- 挂载后台公告管理路由 `/dashboard/bulletin`（挂在 `/dashboard` 下复用 `coachGuard`，教练/管理员可见），后台侧栏新增「公告管理」入口，修复公告管理页无路由、管理员无法发公告的问题。
- 公告编辑器补工具栏（加粗/斜体/下划线/删除线/h3/链接/有序列表/无序列表/段落/换行）与 DOMPurify 实时预览；纯字符串操作抽到 `src/utils/bulletinEditor.ts`，多行纯文本可一键转 `<ol>`/`<ul>`/`<p>`，并补 11 条单测。

## 未发布（AI 浏览器测试 P1 缺陷修复）

- 修复个人资料页平台明细弹窗被左侧固定侧栏遮挡：详情弹窗遮罩 `z-index` 从 80 提到 1200（高于侧栏 1100），标题与首个「去重 AC」卡片不再被裁切。
- 修复未同步平台最近同步时间显示成 1970-01-01 08:00：后端 int64 时间戳经 JSON 序列化为字符串（`"0"` 在 JS 里是真值），新增 `src/utils/syncTime.ts` 的 `formatSyncTimestamp` 统一先转 Number，非正值回退「未同步」，个人资料页与后台抓取审计卡片共用（含单测）。
- 修复比赛详情页 ≤480px 窄屏整体左溢出：`.contest-detail-page` 补 `width: 100%`，抵消 BaseLayout 在窄屏下的居中收缩，标题/时间/分组筛选不再被负坐标裁切；移动端逐题卡片补 `min-width: 0`，不再被内部内容撑出容器（题签条改为卡片内横向滚动）。
- 后台「运维审计」补分页：用户服务与核心数据服务按同一页码分页请求（每页 50 条）、合并按时间排序，新增上一页/下一页/页码/跳转/总页数控件并显示两服务各自总条数；action 筛选变化回到第 1 页，不再固定只显示两服务第一页。
- 成就抽屉全站解锁率补充人数口径：显示「全站解锁 已解锁人数/总人数（百分比）」，不再只有百分比。
- Nginx `locations.inc` 新增 `location /userscript/ { try_files $uri =404; }`：阶段 2 插件静态资源不存在时返回真 404，不再回退 SPA index.html（避免油猴把 200 HTML 当脚本静默失败）。

## 未发布（阶段 1：力扣中国站接入 + 交互修复）

- 个人资料页开启力扣中国站绑定：提交前自动 trim、粘贴 `https://leetcode.cn/u/<slug>/` 自动提取 userSlug、拦截国际站 `leetcode.com` 并按 `^[A-Za-z0-9_-]+$` 校验；洛谷绑定新增「解析 UID」，失焦或点击即可预览数字 UID（纯数字免调接口），失败给中文提示。
- 全站平台展示名统一为中文（力扣 / 洛谷 / 牛客），近期动态与训练周报不再露英文 `LeetCode`；力扣题名剥离裸 titleSlug 后展示为「1. 两数之和」。
- 力扣提交动态跳转公开题目页 `leetcode.cn/problems/<slug>/`（不跳需本人登录的提交详情页），并排除 `lc-prob-` / `lc-ac-problem-` 等假行前缀生成伪链接；没有跳转链接时不再渲染 `<a href="">`。
- 平台明细弹窗直接渲染后端口径说明（`policy`）并显示「已累计抓取 N 条」；力扣隐藏公开接口不提供的「去重提交题 / 去重过滤」两张推算卡，避免「去重 AC 300 却只列 15 题」的误解。
- 比赛详情对力扣周赛的「通过」列显示 `-`，并注明「力扣周赛公开接口仅提供官方排名，不公开单场过题明细」，修复「4 题比赛显示通过 18 题」的错数。
- 单元测试补齐 `link.test.ts` 边界（假行前缀、多空格、纯空白、单段无空格、非法字符、3 参数调用、未知平台、力扣主页链接提取与 encodeURIComponent）并新增平台名映射测试；`verdict.ts` 判题口径注释改为六平台、`api.ts` 用户链接初始化补上 QOJ。
- 登录页新增 Cookie 可用性预检（HTTPS + `navigator.cookieEnabled` + 写测试 Cookie 读回）：浏览器禁用 Cookie、非 HTTPS 或无痕/隐私模式时给出明确中文提示；登录成功后立即请求 `/auth/me` 二次确认 HttpOnly 会话 Cookie 已生效，并通过 `window.location.replace` 整页跳转进入业务页，避免「登录成功但被弹回登录页」。
- 角色编号按负责人定稿互换：**0 = 普通用户、1 = 教练 / 教师、2 = 管理员**（原为教练 2 / 管理员 1）。新增 `src/utils/role.ts` 作为全站唯一真相源（`ROLE_IDS` / `isAdminRole` / `isCoachRole` / `roleLabel` + 单测），同步修正 Pinia store 的 `isAdmin`/`isCoach` 映射、`adminGuard`/`coachGuard`、后台角色标签、删除用户的管理员保护判断与资料页角色判断，并清理页面里手写的 `roleId === 1/2`。⚠️ 必须与后端 0004 角色互换迁移**同批发布**，单独发前端会导致管理员/教练权限反向。

## v2.0.0（配合后端全面重构，页面外观保持不变）

配合后端合单进程、合单库、换 Cookie 会话完成改造。鉴权和请求层不兼容旧版，但整站页面布局、配色主题和设计系统保持原有风格不变。

### 登录与安全

- 彻底去掉浏览器本地存令牌和每个接口手写令牌请求头的做法，改成 **HttpOnly Cookie 会话（`jufe_sid`）**，所有请求统一经 `httpClient`（`withCredentials: true`）发出，从根源避免 XSS 偷走登录凭证。
- 新增全局登录路由守卫与 `/auth/me` 启动会话恢复，接口返回 401 统一清登录态并跳回登录页；退出登录时一并重置教练标记。
- 公告页配合后端完成 DOMPurify 二次清洗；注册表单补齐密码至少 8 位校验，清理页面里的旧邀请码提示文字。

### 数据口径与性能

- 排行榜改为调用后端单次批量接口 `/api/core/statistic/ranking`，消灭了以前按人数循环发请求的卡顿。
- 统一前端判题通过口径（兼容 CodeForces 的 `OK` 和标准 `AC`），修正训练画像通过率口径；所有日期计算统一按北京时间，消除早上 8 点前差一天的问题。
- 修正热力图日期范围和分组列表全量分页契约；热力图改用 `Map` 加速渲染并使用主题色变量；个人页改成并行加载和分页拉取提交。

### 体验与工程收尾（不改页面长相）

- 修掉编辑资料页刷新白屏、接口失败一直转圈、除零显示 `NaN`、空时间显示 1970 年、弹窗同毫秒撞 ID、重复弹 Toast、卸载漏清定时器等问题；清理 `RankPlus` 里的假榜单占位数据。
- `apiCall` 不再只看 HTTP 2xx，后端返回业务失败码也能准确报错。
- 补齐 ESLint + Prettier + Vitest + CI 秘密扫描（覆盖全提交历史）与文档防回潮门禁；重写 README、DEPLOYMENT、AGENTS、LICENSE 和 CHANGELOG。

## v1.1.5

- 完成 390px / 430px / 768px 手机与平板宽度巡检，补齐资料页、编辑页、比赛矩阵、成就抽屉和团队消息页的小屏适配与卡片不溢出兜底。
- 后台系统设置页接入运维操作日志列表；Profile 和 Statistics 图表改异步分包加载，减轻首屏体积。
- 训练周报与成就全站解锁比例改为读后端快照。

## v1.1.3

- 新增统一按钮组件 `AppButton`、旧页面兼容样式层 `design-system.css` 与 `DESIGN_SYSTEM.md`。
- 统一 API 错误解析与 Toast 空消息兜底；单平台刷新加防连点倒计时与失败重试入口；接入前端 GitHub Actions CI。

## v1.1.2

- 补齐队长转移、退出团队和解散团队交互，并按角色显示按钮。

## v1.1.1

- 修复成就、团队、消息与统计页面的展示和交互细节。

## v1.1.0

- 上线成就徽章、训练周报、团队看板、训练画像与 OJ 同步状态展示。
