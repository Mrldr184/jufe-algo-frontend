<template>
  <section class="page page-narrow">
    <PageHeader :crumbs="crumbs" />

    <p class="lede" data-testid="userscript-scope">
      只有<template v-for="item in pluginPlatforms" :key="item.code"
        ><strong>{{ item.label }}</strong
        >{{ item.suffix }}</template
      >的提交记录需要插件同步；其他 OJ 绑定账号后由平台自动抓取，不用装插件。
    </p>

    <section class="card" data-testid="userscript-steps">
      <div class="card-h">
        <div class="card-t">三步装好</div>
        <div class="card-s">按顺序做完即可，做过的可以跳过（刷新能解决 90% 的问题）</div>
      </div>
      <div class="card-b">
        <ol class="steps">
          <li class="step" data-testid="userscript-step-1">
            <span class="no" aria-hidden="true">1</span>
            <div class="step-body">
              <h3>安装篡改猴</h3>
              <p>
                在 Chrome 或 Edge 安装篡改猴（Tampermonkey）扩展：
                <a
                  href="https://chromewebstore.google.com/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="userscript-chrome-link"
                  >Chrome 应用商店</a
                >
                ·
                <a
                  href="https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="userscript-edge-link"
                  >Edge 加载项</a
                >。
                <br />
                安装成功后，请跟随篡改猴的指引，开启「允许用户脚本」开关（开启后需要刷新页面才生效）。
                <br />
                商店里装不上时，打开 edge://extensions/ 或
                chrome://extensions，在左下角打开「开发人员模式」再试一次。
              </p>
            </div>
          </li>

          <li class="step" data-testid="userscript-step-2">
            <span class="no" aria-hidden="true">2</span>
            <div class="step-body">
              <h3>安装同步脚本</h3>
              <p>这一页只需要点下面这一个按钮：篡改猴会弹出安装页，确认安装即可。</p>
              <div class="step-cta">
                <AppButton
                  variant="primary"
                  size="lg"
                  block
                  data-testid="userscript-install"
                  @click="installScript"
                >
                  安装同步脚本
                </AppButton>
              </div>
              <p>
                脚本只在{{ PLUGIN_PLATFORM_LIST_TEXT }}
                页面运行；在其他页面（包括本站）篡改猴显示「此脚本还未被执行」是正常的。
              </p>
              <p>没弹出安装页？先确认篡改猴扩展已启用，再点一次。</p>
            </div>
          </li>

          <li class="step" data-testid="userscript-step-3">
            <span class="no" aria-hidden="true">3</span>
            <div class="step-body">
              <h3>去{{ PLUGIN_PLATFORM_LIST_TEXT }} 授权并同步</h3>
              <p>打开并登录{{ PLUGIN_PLATFORM_LIST_TEXT }} 的官网，然后按顺序做四件事：</p>
              <ol class="substeps">
                <li>页面右侧有一个「JUFE 同步」小胶囊，先点它展开同步面板。</li>
                <li>点面板里的「连接 JUFE Algo」，会弹出授权页。</li>
                <li>
                  在授权页确认「平台」选的是你正在用的{{
                    PLUGIN_PLATFORM_LIST_TEXT
                  }}（不是就切换），点「发起授权」，等页面显示「已生效」。
                </li>
                <li>
                  回到 OJ
                  页面：如已开启自动同步且到达设定间隔，插件会自动开始同步；也可在插件面板点「同步」立即开始，等面板显示同步完成即可。
                </li>
              </ol>
              <p>
                授权成功后这个平台会自动记为已绑定，授权一直有效，直到你在「OJ
                绑定与同步」页撤销或解绑；以后打开这些 OJ
                时，如已开启自动同步且到达设定间隔，插件会自动同步，也可在插件面板点「同步」立即同步。
              </p>
              <p>
                不打开 OJ 页面时不会同步；同步会话 30
                分钟未完成会自动结束，不影响授权；下次打开页面时，如已开启自动同步且到达设定间隔，插件会自动同步，也可在插件面板点「同步」立即继续。
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <p class="trust" data-testid="userscript-trust">
      Cookie 仅在本机用于识别当前登录账号，不会上传；不读取、不上传你的密码，只上报提交记录。
    </p>

    <section class="card folds" data-testid="userscript-faq">
      <div class="fold" :class="{ open: faqOpen }">
        <button
          class="fold-h"
          type="button"
          :aria-expanded="faqOpen"
          aria-controls="userscript-faq-body"
          data-testid="userscript-faq-toggle"
          @click="faqOpen = !faqOpen"
        >
          <span class="card-t">授权与同步常见问题</span>
          <span class="chev" aria-hidden="true">▾</span>
        </button>
        <div id="userscript-faq-body" class="fold-b">
          <ul class="faq">
            <li>
              <strong>授权会过期吗？</strong>不会，除非你在「OJ
              绑定与同步」页撤销或解绑，或授权规则更新时需要重新确认。
            </li>
            <li>
              <strong>显示同步未完成怎么办？</strong>离开页面或超过 30
              分钟会话会结束，不影响授权；下次打开平台页面时，如已开启自动同步且到达设定间隔，插件会自动同步，也可在插件面板点「同步」立即继续。
            </li>
            <li>
              <strong>上次同步失败怎么办？</strong
              >按页面提示检查登录状态、人机验证、网络、页面变化或数据量后重试。
            </li>
            <li>
              <strong>提示需要重新连接怎么办？</strong>确认浏览器登录的是同一个账号，回到{{
                PLUGIN_PLATFORM_LIST_TEXT
              }}
              页面点右侧「JUFE 同步」，再点「连接 JUFE Algo」重新授权。
            </li>
            <li>
              <strong>提示脚本需要更新怎么办？</strong>回到第 2 步重新安装一次，覆盖安装即可。
            </li>
            <li><strong>提示操作太频繁怎么办？</strong>等几分钟再试，别连续点授权。</li>
          </ul>
        </div>
      </div>

      <div class="fold" :class="{ open: manualOpen }">
        <button
          class="fold-h"
          type="button"
          :aria-expanded="manualOpen"
          aria-controls="userscript-manual-body"
          data-testid="userscript-manual-toggle"
          @click="manualOpen = !manualOpen"
        >
          <span class="card-t">点「安装同步脚本」没反应怎么办</span>
          <span class="chev" aria-hidden="true">▾</span>
        </button>
        <div id="userscript-manual-body" class="fold-b">
          <ol class="substeps manual">
            <li>
              复制脚本全部源代码：点下面的「复制脚本源代码」。
              <span class="manual-cta">
                <AppButton
                  size="sm"
                  :disabled="copying"
                  data-testid="userscript-copy-source"
                  @click="copyScriptSource"
                >
                  {{ copyLabel }}
                </AppButton>
              </span>
              <span v-if="copyState === 'failed'" class="manual-hint" role="status">
                复制失败，请手动打开脚本链接复制
              </span>
            </li>
            <li>
              打开篡改猴的脚本编辑器：点浏览器工具栏的篡改猴图标 →「管理面板」→
              点右上角「+」新建用户脚本。
            </li>
            <li>删掉编辑器里自带的模板代码。</li>
            <li>把刚复制的源代码全部粘贴进去。</li>
            <li>点左上角「文件」→「保存」。</li>
            <li>回到篡改猴的「已安装脚本」列表，确认这个脚本处于启用状态。</li>
          </ol>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
/**
 * 插件安装说明：面向学生的「照着做」三步安装页。
 *
 * - 页面不发起任何 API 请求；只有点「复制脚本源代码」时才读取站内脚本静态文件；
 * - 安装地址用站内相对路径常量，不写死域名 / IP；
 * - 第 3 步按真实点击顺序写全：右侧「JUFE 同步」胶囊 → 「连接 JUFE Algo」→
 *   授权页确认平台并点「发起授权」→ 开启自动同步且到达间隔时自动同步，也可在面板点「同步」；
 *   授权永久有效，只有撤销或解绑会让它失效；
 * - 主路径只有一条（装扩展 → 装脚本 → 去 OJ 授权同步）：不提供站内备用下载链接，
 *   也不把人引去绑定页 —— 授权成功后平台会自动记为已绑定；
 * - 装不上扩展、点安装没反应时，页面底部折叠区给手动兜底（开发人员模式 / 粘贴源码），
 *   失败提示只说下一步，不讲脚本怎么跑；
 * - 不展示版本、协议与实现细节：学生只需要知道装什么、点哪里。
 */
import { computed, onUnmounted, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { PLUGIN_PLATFORM_LIST_TEXT, PLUGIN_PLATFORMS, platformLabelOf } from "@/shared/oj/catalog"
import {
  fetchUserscriptSource,
  USERSCRIPT_DOWNLOAD_PATH as DOWNLOAD_PATH,
} from "@/shared/utils/userscript"

const crumbs = [{ label: "插件安装说明" }]

/** 帮助页列出的插件平台：顺序与展示名都取自共享目录，不另写一份平台清单。 */
const pluginPlatforms = PLUGIN_PLATFORMS.map((code, index, list) => ({
  code,
  label: platformLabelOf(code),
  suffix: index === list.length - 1 ? "" : index === list.length - 2 ? "和" : "、",
}))

const faqOpen = ref(false)
const manualOpen = ref(false)

const copyState = ref<"idle" | "copied" | "failed">("idle")
const copying = ref(false)
let copyResetTimer: ReturnType<typeof window.setTimeout> | undefined

const copyLabel = computed(() => (copyState.value === "copied" ? "已复制" : "复制脚本源代码"))

/** 直接打开 .user.js：Tampermonkey 会接管并弹出安装页。 */
const installScript = (): void => {
  const link = document.createElement("a")
  link.href = DOWNLOAD_PATH
  link.rel = "noopener"
  link.click()
}

/**
 * 点按钮时才读脚本原文写入剪贴板：页面不预载整个脚本；
 * 失败（取不到文件 / 无剪贴板权限）只提示下一步，不假装已复制。
 */
const copyScriptSource = async (): Promise<void> => {
  if (copying.value) return
  copying.value = true
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
  copyResetTimer = undefined
  try {
    const source = await fetchUserscriptSource()
    if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable")
    await navigator.clipboard.writeText(source)
    copyState.value = "copied"
    copyResetTimer = window.setTimeout(() => {
      copyState.value = "idle"
      copyResetTimer = undefined
    }, 2000)
  } catch {
    copyState.value = "failed"
  } finally {
    copying.value = false
  }
}

onUnmounted(() => {
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer)
})
</script>

<style scoped>
.lede {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.lede strong {
  color: var(--ink);
  font-weight: var(--fw-bold);
}
.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}
.step {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 12px;
  padding: 16px 0;
}
.step + .step {
  border-top: 1px solid var(--line-soft);
}
.step:last-child {
  padding-bottom: 4px;
}
.no {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 13px;
  font-weight: var(--fw-bold);
}
.step-body {
  min-width: 0;
}
.step-body h3 {
  margin: 4px 0 8px;
  font-size: 14px;
  line-height: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.step-body p {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.step-body p + p {
  margin-top: 8px;
}
.substeps {
  margin: 8px 0;
  padding: 0 0 0 20px;
  list-style: lower-alpha;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.step-cta {
  margin: 12px 0 8px;
}
.trust {
  margin: 0;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 13px;
  line-height: 20px;
}
.faq {
  margin: 0;
  padding: 0 0 0 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.faq strong {
  color: var(--ink);
  font-weight: var(--fw-medium);
}
.manual {
  list-style: decimal;
}
.manual-cta {
  display: block;
  margin-top: 8px;
}
.manual-hint {
  display: block;
  margin-top: 8px;
  color: var(--warn);
}
.manual-url {
  display: block;
  margin-top: 4px;
  font-family: var(--mono);
  overflow-wrap: anywhere;
}
</style>
