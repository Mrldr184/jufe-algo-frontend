import { expect, test, type Page } from "@playwright/test"

const nextPaint = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
import {
  CURRENT_YEAR,
  PREVIOUS_YEAR,
  columnCount,
  openHome,
  pageOverflow,
  readHomeHeatmapStyles,
  translateYOf,
} from "./home-helpers"
import {
  FIXED_NOW_ISO,
  MOCK_IDS,
  VISUAL_ROUTES,
  VISUAL_THEMES,
  installApiMocks,
  openVisualRoute,
} from "./mocks"

/**
 * 首页验收回归：统计卡四行层级 / 双面指示器 / 换面不抖 / 焦点环 / 减少动态 / 触屏点按 /
 * 390 两列三行与无横向滚动；排行窗口去发光、共享「我」徽标与前三名奖牌色；
 * 年度热力图 53×7 与内部滚动、读数不出视口与 computed style。
 */
const tokenColors = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("span")
    probe.style.position = "absolute"
    probe.style.visibility = "hidden"
    document.body.appendChild(probe)
    const color = (name: string) => {
      probe.style.color = "var(" + name + ")"
      return getComputedStyle(probe).color
    }
    const values = {
      line: color("--line"),
      accentLine: color("--accent-line"),
      card: color("--card"),
      card2: color("--card-2"),
      ink: color("--ink"),
      ink2: color("--ink-2"),
      ink3: color("--ink-3"),
      ok: color("--ok"),
      bad: color("--bad"),
      medal1: color("--medal-1"),
      medal2: color("--medal-2"),
      medal3: color("--medal-3"),
    }
    probe.remove()
    return values
  })

test("宽屏统计卡：hover 与键盘聚焦整组换面、几何不抖、焦点环清晰、减少动态仍即时", async ({
  page,
}) => {
  await openHome(page, 1440)
  const metrics = page.getByTestId("home-dashboard-metrics")
  const cards = metrics.locator("[data-card]")
  await expect(cards).toHaveCount(6)
  expect(await columnCount(page, "home-dashboard-metrics")).toBe(6)
  const colors = await tokenColors(page)

  const first = cards.first()
  const value = page.getByTestId("dashboard-career-ac")
  const geometry = () =>
    first.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        transform: getComputedStyle(el).transform,
      }
    })
  const expectNoShift = (
    before: Awaited<ReturnType<typeof geometry>>,
    after: Awaited<ReturnType<typeof geometry>>,
  ): void => {
    expect(before.transform).toBe("none")
    expect(after.transform).toBe("none")
    expect(Math.abs(after.left - before.left)).toBeLessThan(0.5)
    expect(Math.abs(after.top - before.top)).toBeLessThan(0.5)
    expect(Math.abs(after.width - before.width)).toBeLessThan(0.5)
    expect(Math.abs(after.height - before.height)).toBeLessThan(0.5)
  }
  const styleOf = () =>
    first.evaluate((el) => {
      const card = getComputedStyle(el)
      const valueEl = el.querySelector<HTMLElement>(
        '.home-stat-face[data-active="true"] .home-stat-value',
      )!
      return {
        borderColor: card.borderTopColor,
        background: card.backgroundColor,
        shadow: card.boxShadow,
        transform: card.transform,
        valueWeight: getComputedStyle(valueEl).fontWeight,
        valueTop: valueEl.getBoundingClientRect().top,
      }
    })
  const faceState = (face: "ac" | "submits") =>
    first.locator(".home-stat-face[data-face='" + face + "']").evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      visibility: getComputedStyle(el).visibility,
    }))
  const thumbX = async () => (await first.locator(".home-stat-switch-thumb").boundingBox())!.x

  await expect(first).toHaveAttribute("data-showing", "ac")
  await expect(first).toHaveAttribute("aria-pressed", "false")
  await expect(value).toHaveText("712")
  await expect(first.locator(".home-stat-face[data-active='true']")).toContainText("累计 AC 次数")
  await expect(first.locator(".home-stat-switch-opt[data-on='true']")).toHaveText("AC")
  expect(await translateYOf(first)).toBe(0)
  const base = await geometry()
  const resting = await styleOf()
  expect(resting.borderColor).toBe(colors.line)
  expect(resting.background).toBe(colors.card)
  expect(resting.transform).toBe("none")
  const thumbBefore = await thumbX()

  await first.hover()
  await expect(first).toHaveAttribute("data-showing", "submits")
  await expect(first).toHaveAttribute("aria-pressed", "true")
  await expect(value).toHaveText("1,024")
  const active = first.locator(".home-stat-face[data-active='true']")
  await expect(active).toContainText("累计提交次数")
  await expect(active).not.toContainText("累计 AC 次数")
  await expect(first.locator(".home-stat-face[data-face='ac']")).toHaveAttribute(
    "aria-hidden",
    "true",
  )
  await expect(first.locator(".home-stat-face[data-face='ac']")).toHaveAttribute(
    "data-active",
    "false",
  )
  await expect(first.locator(".home-stat-switch-opt[data-on='true']")).toHaveText("提交")
  await expect.poll(async () => (await faceState("submits")).opacity).toBe("1")
  await expect.poll(async () => (await faceState("ac")).opacity).toBe("0")
  await expect.poll(async () => (await faceState("ac")).visibility).toBe("hidden")
  await expect.poll(async () => (await thumbX()) - thumbBefore).toBeGreaterThan(30)
  await expect.poll(async () => (await styleOf()).borderColor).toBe(colors.accentLine)
  const hovered = await styleOf()
  expect(hovered.background).toBe(resting.background)
  expect(hovered.shadow).toBe(resting.shadow)
  expect(hovered.transform).toBe("none")
  expect(hovered.valueWeight).toBe(resting.valueWeight)
  expect(hovered.valueTop).toBeCloseTo(resting.valueTop, 1)
  expectNoShift(base, await geometry())

  // 总题数卡没有备选：hover 也不换面、不改边框、不出现指示器
  const solved = metrics.locator("[data-card='career-solved']")
  await solved.hover()
  await nextPaint(page)
  await expect(solved).not.toHaveAttribute("data-showing")
  await expect(solved).not.toHaveAttribute("aria-pressed")
  await expect(solved.locator(".home-stat-switch")).toHaveCount(0)
  expect(await solved.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(colors.line)
  await page.mouse.move(0, 0)
  await expect(first).toHaveAttribute("data-showing", "ac")
  await expect(value).toHaveText("712")

  // 减少动态：卡片 / 换面 / 指示器过渡全部即时（≤0.001s），悬停仍能换面且不位移
  await page.emulateMedia({ reducedMotion: "reduce" })
  const reducedDurations = await first.evaluate((el) => {
    const seconds = (value: string) =>
      Math.max(
        ...value.split(",").map((part) => {
          const text = part.trim()
          return text.endsWith("ms") ? parseFloat(text) / 1000 : parseFloat(text)
        }),
      )
    return {
      card: seconds(getComputedStyle(el).transitionDuration),
      face: seconds(
        getComputedStyle(el.querySelector('.home-stat-face[data-face="submits"]')!)
          .transitionDuration,
      ),
      thumb: seconds(
        getComputedStyle(el.querySelector(".home-stat-switch-thumb")!).transitionDuration,
      ),
    }
  })
  expect(Math.max(...Object.values(reducedDurations))).toBeLessThanOrEqual(0.001)
  await first.hover()
  await expect(first).toHaveAttribute("data-showing", "submits")
  await expect(value).toHaveText("1,024")
  await expect.poll(async () => (await faceState("submits")).opacity).toBe("1")
  await expect.poll(async () => (await faceState("ac")).opacity).toBe("0")
  expectNoShift(base, await geometry())

  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.mouse.move(0, 0)
  await expect(first).toHaveAttribute("data-showing", "ac")
  await expect(value).toHaveText("712")

  // 键盘聚焦：立即换面并显示清晰焦点环
  let keyboardFocus = false
  for (let step = 0; step < 80 && !keyboardFocus; step += 1) {
    await page.keyboard.press("Tab")
    keyboardFocus = await page.evaluate(
      () =>
        document.activeElement?.matches('[data-testid="home-dashboard-metrics"] [data-card]') ??
        false,
    )
  }
  expect(keyboardFocus, "Tab 应能到达可切换的数据卡").toBe(true)
  const focused = page.locator('[data-testid="home-dashboard-metrics"] [data-card]:focus')
  await expect(focused).toHaveAttribute("data-card", "career-ac")
  await expect(focused).toHaveAttribute("data-showing", "submits")
  await expect(value).toHaveText("1,024")
  // 边框颜色有 120ms 过渡：等它到终态后再读焦点环与其它属性
  await expect
    .poll(() => focused.evaluate((el) => getComputedStyle(el).borderTopColor))
    .toBe(colors.accentLine)
  const focusStyle = await focused.evaluate((el) => {
    const card = getComputedStyle(el)
    return {
      borderColor: card.borderTopColor,
      boxShadow: card.boxShadow,
      transform: card.transform,
    }
  })
  expect(focusStyle.borderColor).toBe(colors.accentLine)
  expect(focusStyle.boxShadow).not.toBe("none")
  expect(focusStyle.boxShadow).toContain("3px")
  expect(focusStyle.transform).toBe("none")
  await expect.poll(async () => (await faceState("submits")).opacity).toBe("1")
})

test("统计卡四行层级：六卡等高、数值基线与底部对比行对齐，双面指示器按层级着色", async ({
  page,
}) => {
  await openHome(page, 1440)
  const metrics = page.getByTestId("home-dashboard-metrics")
  await expect(metrics.locator("[data-card]")).toHaveCount(6)
  const data = await metrics.evaluate((grid) => {
    const px = (value: string) => parseFloat(value)
    const rectOf = (el: Element) => {
      const rect = el.getBoundingClientRect()
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      }
    }
    const probe = document.createElement("span")
    probe.style.position = "absolute"
    probe.style.visibility = "hidden"
    document.body.appendChild(probe)
    const color = (name: string) => {
      probe.style.color = "var(" + name + ")"
      return getComputedStyle(probe).color
    }
    const tokens = {
      line: color("--line"),
      card: color("--card"),
      card2: color("--card-2"),
      ink: color("--ink"),
      ink2: color("--ink-2"),
      ink3: color("--ink-3"),
      ok: color("--ok"),
      bad: color("--bad"),
    }
    probe.remove()
    const cards = Array.from(grid.querySelectorAll<HTMLElement>("[data-card]")).map((card) => {
      const face = card.querySelector<HTMLElement>('.home-stat-face[data-active="true"]')!
      const kicker = card.querySelector<HTMLElement>(".home-stat-kicker")!
      const label = face.querySelector<HTMLElement>(".home-stat-label")!
      const value = face.querySelector<HTMLElement>(".home-stat-value")!
      const foot = face.querySelector<HTMLElement>(".home-stat-foot")!
      const delta = face.querySelector<HTMLElement>(".home-stat-delta")
      const caption = face.querySelector<HTMLElement>(".home-stat-caption")
      const sw = card.querySelector<HTMLElement>(".home-stat-switch")
      const thumb = sw?.querySelector<HTMLElement>(".home-stat-switch-thumb") ?? null
      const opts = sw ? Array.from(sw.querySelectorAll<HTMLElement>(".home-stat-switch-opt")) : []
      const styleOf = (el: Element) => getComputedStyle(el)
      return {
        key: card.dataset.card!,
        card: rectOf(card),
        kicker: rectOf(kicker),
        label: rectOf(label),
        value: rectOf(value),
        foot: rectOf(foot),
        switchBox: sw ? rectOf(sw) : null,
        switchStyle: sw
          ? {
              track: styleOf(sw).backgroundColor,
              thumbBg: styleOf(thumb!).backgroundColor,
              thumbBorder: styleOf(thumb!).borderTopColor,
              thumbWidth: styleOf(thumb!).borderTopWidth,
              onColor: styleOf(opts.find((opt) => opt.dataset.on === "true")!).color,
              offColor: styleOf(opts.find((opt) => !opt.dataset.on)!).color,
            }
          : null,
        styles: {
          kicker: {
            fontSize: px(styleOf(kicker).fontSize),
            lineHeight: px(styleOf(kicker).lineHeight),
            weight: styleOf(kicker).fontWeight,
            color: styleOf(kicker).color,
          },
          label: {
            fontSize: px(styleOf(label).fontSize),
            lineHeight: px(styleOf(label).lineHeight),
            weight: styleOf(label).fontWeight,
            color: styleOf(label).color,
          },
          value: {
            fontSize: px(styleOf(value).fontSize),
            lineHeight: px(styleOf(value).lineHeight),
            weight: styleOf(value).fontWeight,
            color: styleOf(value).color,
            fontFamily: styleOf(value).fontFamily,
            numeric: styleOf(value).fontVariantNumeric,
          },
          foot: {
            fontSize: px(styleOf(foot).fontSize),
            lineHeight: px(styleOf(foot).lineHeight),
            weight: styleOf(foot).fontWeight,
            height: px(styleOf(foot).height),
            color: styleOf(foot).color,
          },
          delta: delta ? { color: styleOf(delta).color, weight: styleOf(delta).fontWeight } : null,
          caption: caption ? styleOf(caption).color : null,
        },
      }
    })
    return { cards, tokens, gap: getComputedStyle(grid).columnGap }
  })

  expect(data.cards).toHaveLength(6)
  expect(data.gap).toBe("16px")
  const first = data.cards[0]
  for (const item of data.cards) {
    expect(Math.abs(item.card.top - first.card.top), item.key + " top").toBeLessThan(0.5)
    expect(Math.abs(item.card.height - first.card.height), item.key + " height").toBeLessThan(0.5)
    expect(Math.abs(item.card.bottom - first.card.bottom), item.key + " bottom").toBeLessThan(0.5)
    expect(Math.abs(item.label.top - first.label.top), item.key + " label").toBeLessThan(0.5)
    expect(Math.abs(item.value.top - first.value.top), item.key + " value top").toBeLessThan(0.5)
    expect(
      Math.abs(item.value.bottom - first.value.bottom),
      item.key + " value baseline",
    ).toBeLessThan(0.5)
    expect(Math.abs(item.foot.top - first.foot.top), item.key + " foot top").toBeLessThan(0.5)
    expect(Math.abs(item.foot.bottom - first.foot.bottom), item.key + " foot bottom").toBeLessThan(
      0.5,
    )
    expect(Math.abs(item.foot.height - 20), item.key + " foot height").toBeLessThan(0.5)
    const s = item.styles
    expect(s.kicker.fontSize).toBe(13)
    expect(s.kicker.lineHeight).toBe(20)
    expect(s.kicker.weight).toBe("600")
    expect(s.kicker.color).toBe(data.tokens.ink3)
    expect(s.label.fontSize).toBe(14)
    expect(s.label.lineHeight).toBe(20)
    expect(s.label.weight).toBe("600")
    expect(s.label.color).toBe(data.tokens.ink2)
    expect(s.value.fontSize).toBe(28)
    expect(s.value.lineHeight).toBe(36)
    expect(s.value.weight).toBe("700")
    expect(s.value.color).toBe(data.tokens.ink)
    expect(s.value.fontFamily).toContain("Inter Variable")
    expect(s.value.numeric).toBe("tabular-nums")
    expect(s.foot.fontSize).toBe(13)
    expect(s.foot.lineHeight).toBe(20)
    expect(s.foot.weight).toBe("600")
    expect(s.foot.height).toBe(20)
    expect(s.foot.color).toBe(data.tokens.ink3)
    if (item.key === "career-solved") {
      expect(item.switchBox, "总题数卡不显示双面指示器").toBeNull()
    } else {
      expect(item.switchBox, item.key + " 指示器").not.toBeNull()
      expect(Math.abs(item.switchBox!.width - 76)).toBeLessThan(0.5)
      expect(Math.abs(item.switchBox!.height - 24)).toBeLessThan(0.5)
      const sw = item.switchStyle!
      expect(sw.track).toBe(data.tokens.card2)
      expect(sw.thumbBg).toBe(data.tokens.card)
      expect(sw.thumbBorder).toBe(data.tokens.line)
      expect(sw.onColor).toBe(data.tokens.ink)
      expect(sw.offColor).toBe(data.tokens.ink3)
    }
  }
  expect(first.card.height).toBeGreaterThanOrEqual(144)
  expect(first.card.height).toBeLessThan(148)
  expect(data.cards.find((item) => item.key === "year-ac")!.styles.delta!.color).toBe(
    data.tokens.ok,
  )
  // 本月 AC 与上月持平（FLAT）用中性 --ink-2；--bad 由样式测试与换面后的 DOWN 数据覆盖
  expect(data.cards.find((item) => item.key === "month-ac")!.styles.delta!.color).toBe(
    data.tokens.ink2,
  )
  expect(data.cards.find((item) => item.key === "year-ac")!.styles.caption).toBe(data.tokens.ink3)
  // 本周上期为 0：不渲染 delta（没有涨跌色），只留中性的 --ink-3 说明
  const weekCard = data.cards.find((item) => item.key === "week-ac")!
  expect(weekCard.styles.delta).toBeNull()
  expect(weekCard.styles.caption).toBe(data.tokens.ink3)
  for (const key of ["career-ac", "career-solved", "today-ac"]) {
    expect(
      data.cards.find((item) => item.key === key)!.styles.delta,
      key + " 没有对比行也保留 20px 占位",
    ).toBeNull()
  }
})

test("触屏：提示改为点按切换，tap 在 AC / 提交之间钉住，总题数卡不响应", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
  })
  const page = await context.newPage()
  try {
    await openHome(page, 390, 844)
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true)
    await expect(page.locator(".home-stats-hint-hover")).toBeHidden()
    await expect(page.locator(".home-stats-hint-touch")).toBeVisible()
    await expect(page.locator(".home-stats-hint-touch")).toHaveText("点按卡片切换 AC / 提交")
    const career = page.locator('[data-card="career-ac"]')
    const value = page.getByTestId("dashboard-career-ac")
    await expect(career).toHaveAttribute("data-showing", "ac")
    await career.tap()
    await expect(career).toHaveAttribute("data-showing", "submits")
    await expect(career).toHaveAttribute("aria-pressed", "true")
    await expect(value).toHaveText("1,024")
    await expect(career.locator(".home-stat-face[data-active='true']")).toContainText(
      "累计提交次数",
    )
    await expect(career.locator(".home-stat-switch-opt[data-on='true']")).toHaveText("提交")
    await career.tap()
    await expect(career).toHaveAttribute("data-showing", "ac")
    await expect(career).toHaveAttribute("aria-pressed", "false")
    await expect(value).toHaveText("712")
    await expect(career.locator(".home-stat-face[data-active='true']")).toContainText(
      "累计 AC 次数",
    )
    const solved = page.locator('[data-card="career-solved"]')
    await solved.tap()
    await expect(solved).not.toHaveAttribute("data-showing")
    await expect(solved).not.toHaveAttribute("aria-pressed")
    await expect(page.getByTestId("dashboard-career-solved")).toHaveText("642")
    expect(await columnCount(page, "home-dashboard-metrics")).toBe(2)
    const overflow = await pageOverflow(page)
    expect(overflow.doc).toBeLessThanOrEqual(overflow.inner + 1)
    expect(overflow.body).toBeLessThanOrEqual(overflow.inner + 1)
  } finally {
    await context.close()
  }
})

test("首页排行榜窗口：去掉发光装饰与彩色强边，前三名只给名次奖牌色，不渲染置顶条", async ({
  page,
}) => {
  await openHome(page, 1440)
  const card = page.getByTestId("home-ranking")
  await expect(card).toBeVisible()
  const rows = page.getByTestId("home-ranking-row")
  await expect(rows).toHaveCount(10)
  const colors = await tokenColors(page)
  const result = await card.evaluate((el) => {
    const cardStyle = getComputedStyle(el)
    const rectOf = (node: Element) => {
      const rect = node.getBoundingClientRect()
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      }
    }
    return {
      beforeContent: getComputedStyle(el, "::before").content,
      backgroundImage: cardStyle.backgroundImage,
      cardBorder: cardStyle.borderTopColor,
      rows: Array.from(el.querySelectorAll<HTMLElement>('[data-testid="home-ranking-row"]')).map(
        (row) => {
          const rank = row.querySelector<HTMLElement>(".rank-no")!
          const score = row.querySelector<HTMLElement>('[data-testid="home-ranking-score"]')!
          const name = row.querySelector<HTMLElement>(".rank-name")!
          return {
            rect: rectOf(row),
            rank: rectOf(rank),
            name: rectOf(name),
            score: rectOf(score),
            medal: row.dataset.medal ?? null,
            background: getComputedStyle(row).backgroundColor,
            rankColor: getComputedStyle(rank).color,
            rankWeight: getComputedStyle(rank).fontWeight,
            rankRadius: getComputedStyle(rank).borderRadius,
            scoreColor: getComputedStyle(score).color,
            scoreWeight: getComputedStyle(score).fontWeight,
            scoreAlign: getComputedStyle(score).textAlign,
            nameWeight: getComputedStyle(name).fontWeight,
          }
        },
      ),
      pinnedBars: el.querySelectorAll('[data-testid="my-rank-bar"]').length,
    }
  })
  expect(result.beforeContent).toBe("none")
  expect(result.backgroundImage).toBe("none")
  expect(result.cardBorder).toBe(colors.line)
  expect(result.rows).toHaveLength(10)
  expect(result.pinnedBars).toBe(0)
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expect(page.getByText("我的排名", { exact: true })).toHaveCount(0)
  const firstRow = result.rows[0]
  const scoreRight = firstRow.score.right
  for (const [index, row] of result.rows.entries()) {
    expect(Math.abs(row.rect.height - 40), "行高 40 · " + String(index + 1)).toBeLessThan(0.5)
    expect(
      Math.abs(row.score.right - scoreRight),
      "分数右对齐 · " + String(index + 1),
    ).toBeLessThan(0.5)
    expect(row.scoreAlign).toBe("right")
    expect(row.scoreWeight).toBe("600")
    expect(row.nameWeight).toBe("600")
    expect(row.rankRadius).toBe("999px")
    expect(Math.abs(row.rank.width - 24)).toBeLessThan(0.5)
    expect(Math.abs(row.rank.height - 24)).toBeLessThan(0.5)
    expect(row.background).toBe("rgba(0, 0, 0, 0)")
    const rowMid = (row.rect.top + row.rect.bottom) / 2
    const nameMid = (row.name.top + row.name.bottom) / 2
    const scoreMid = (row.score.top + row.score.bottom) / 2
    expect(Math.abs(nameMid - rowMid), "姓名垂直居中 · " + String(index + 1)).toBeLessThan(1)
    expect(Math.abs(scoreMid - rowMid), "分数垂直居中 · " + String(index + 1)).toBeLessThan(1)
  }
  expect(result.rows[0].medal).toBe("1")
  expect(result.rows[1].medal).toBe("2")
  expect(result.rows[2].medal).toBe("3")
  expect(result.rows[0].rankColor).toBe(colors.medal1)
  expect(result.rows[1].rankColor).toBe(colors.medal2)
  expect(result.rows[2].rankColor).toBe(colors.medal3)
  expect(result.rows[3].medal).toBeNull()
  expect(result.rows[3].rankColor).toBe(colors.ink3)
  expect(result.rows[3].rankWeight).toBe("600")
})

test("首页排行榜：本人进入前 10 时用共享「我」徽标紧跟姓名，且不加置顶条", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await page.addInitScript(() => {
    window.localStorage.setItem("theme", "light")
  })
  await installApiMocks(page, "student")
  const items = [
    {
      rank: 1,
      user_id: "0192f0c4-0000-7000-8000-000000000901",
      username: "chen",
      name: "陈嘉豪",
      role: "STUDENT",
      score: 1287,
    },
    {
      rank: 2,
      user_id: MOCK_IDS.student,
      username: "s20230001",
      name: "林晓",
      role: "STUDENT",
      score: 1190,
    },
    {
      rank: 3,
      user_id: "0192f0c4-0000-7000-8000-000000000902",
      username: "wang",
      name: "王志强",
      role: "STUDENT",
      score: 1093,
    },
    {
      rank: 4,
      user_id: "0192f0c4-0000-7000-8000-000000000903",
      username: "zhang",
      name: "张学琪",
      role: "STUDENT",
      score: 996,
    },
  ]
  await page.route(
    (url) => url.pathname === "/api/rankings",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
          items,
          scope: "GLOBAL",
          period: "CAREER",
          generated_at: FIXED_NOW_ISO,
          expires_at: FIXED_NOW_ISO,
          self: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
          first: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
          prev: null,
          next: null,
          last: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
          my_rank: null,
        }),
      }),
  )
  await page.goto("/")
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const rows = page.getByTestId("home-ranking-row")
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0).locator(".me-tag")).toHaveCount(0)
  await expect(rows.nth(2).locator(".me-tag")).toHaveCount(0)
  await expect(rows.nth(3).locator(".me-tag")).toHaveCount(0)
  const meRow = rows.nth(1)
  const badge = meRow.locator(".me-tag")
  await expect(badge).toBeVisible()
  await expect(badge).toHaveText("我")
  const badgeBox = await badge.boundingBox()
  const nameBox = await meRow.locator(".rank-name").boundingBox()
  expect(badgeBox).not.toBeNull()
  expect(nameBox).not.toBeNull()
  expect(badgeBox!.height).toBeGreaterThanOrEqual(20)
  expect(badgeBox!.height).toBeLessThanOrEqual(21)
  const gap = badgeBox!.x - (nameBox!.x + nameBox!.width)
  expect(gap).toBeGreaterThanOrEqual(6)
  expect(gap).toBeLessThanOrEqual(10)
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expect(page.getByText("我的排名", { exact: true })).toHaveCount(0)
})

test("桌面年度热力图：53 周 × 7 天完整显示，标签对齐，卡在视口内且不压排行榜", async ({ page }) => {
  await openHome(page, 1440)
  expect((await pageOverflow(page)).doc).toBeLessThanOrEqual(1441)

  const geo = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
    const grid = document.querySelector('[data-testid="home-heatmap-grid"]') as HTMLElement
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    const ranking = document.querySelector('[data-testid="home-ranking"]')
    const cells = Array.from(grid.querySelectorAll<HTMLElement>("[data-date]"))
    const rects = cells.map((cell) => cell.getBoundingClientRect())
    const months = Array.from(
      root.querySelectorAll<HTMLElement>('[data-testid="home-heatmap-month"]'),
    ).map((el) => {
      const rect = el.getBoundingClientRect()
      return { text: el.textContent?.trim() ?? "", left: rect.left, right: rect.right }
    })
    const weekdays = Array.from(
      root.querySelectorAll<HTMLElement>('[data-testid="home-heatmap-weekday"]'),
    ).map((el) => el.textContent?.trim() ?? "")
    const rootRect = root.getBoundingClientRect()
    const gridRect = grid.getBoundingClientRect()
    return {
      root: { left: rootRect.left, right: rootRect.right, bottom: rootRect.bottom },
      grid: { left: gridRect.left, right: gridRect.right },
      rankingLeft: ranking ? ranking.getBoundingClientRect().left : null,
      childCount: grid.children.length,
      datedCount: cells.length,
      columns: new Set(rects.map((rect) => Math.round(rect.left))).size,
      rows: new Set(rects.map((rect) => Math.round(rect.top))).size,
      minLeft: Math.min(...rects.map((rect) => rect.left)),
      maxRight: Math.max(...rects.map((rect) => rect.right)),
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      months,
      weekdays,
      viewportHeight: window.innerHeight,
    }
  })
  expect(geo.childCount).toBe(53 * 7)
  expect(geo.datedCount).toBe(365)
  expect(geo.columns).toBe(53)
  expect(geo.rows).toBe(7)
  expect(geo.grid.left).toBeGreaterThanOrEqual(geo.root.left - 1)
  expect(geo.grid.right).toBeLessThanOrEqual(geo.root.right + 1)
  expect(geo.minLeft).toBeGreaterThanOrEqual(geo.root.left - 1)
  expect(geo.maxRight).toBeLessThanOrEqual(geo.root.right + 1)
  expect(geo.scrollWidth).toBeLessThanOrEqual(geo.clientWidth + 1)
  expect(geo.root.bottom).toBeLessThanOrEqual(geo.viewportHeight)
  expect(geo.rankingLeft).not.toBeNull()
  expect(geo.root.right).toBeLessThanOrEqual(geo.rankingLeft! + 0.5)
  expect(geo.weekdays).toEqual(["周一", "周三", "周五"])
  expect(geo.months).toHaveLength(12)
  expect(geo.months[0].text).toBe("1月")
  expect(geo.months[11].text).toBe("12月")
  for (const [index, month] of geo.months.entries()) {
    expect(month.left).toBeGreaterThanOrEqual(geo.grid.left - 1)
    expect(month.right).toBeLessThanOrEqual(geo.root.right + 1)
    if (index > 0) expect(month.left).toBeGreaterThanOrEqual(geo.months[index - 1].right - 1)
  }

  const cell = page.locator('[data-date="2026-01-05"]')
  await expect(cell).toHaveAttribute("title", /2026-01-05/)
  await cell.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-01-05")
  await expect(page.getByTestId("heatmap-readout")).toContainText("3 次提交")
  const readoutBox = await page.getByTestId("heatmap-readout").boundingBox()
  expect(readoutBox).not.toBeNull()
  expect(readoutBox!.x).toBeGreaterThanOrEqual(0)
  expect(readoutBox!.x + readoutBox!.width).toBeLessThanOrEqual(1441)
  expect(readoutBox!.x + readoutBox!.width).toBeLessThanOrEqual(geo.root.right + 1)

  await page.locator('[data-date="2026-01-08"]').focus()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2 次提交")
  await page.keyboard.press("ArrowRight")
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-date")))
    .toBe("2026-01-15")
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-01-15")
  await expect(page.getByTestId("heatmap-readout")).toContainText("1 次提交")
})

test("年度热力图可切换去年与 AC 口径：每日明细不可用时不显示负数", async ({ page }) => {
  await openHome(page, 1440)
  await page.getByTestId("heatmap-year-" + PREVIOUS_YEAR).click()
  await expect(page.locator('[data-date="' + PREVIOUS_YEAR + '-01-01"]')).toBeVisible()
  await expect(page.locator('[data-date="' + CURRENT_YEAR + '-01-01"]')).toHaveCount(0)
  await expect(page.getByTestId("heatmap-year-" + PREVIOUS_YEAR)).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.getByTestId("heatmap-mode-ac").click()
  await expect(page.getByTestId("heatmap-aggregate-note")).toContainText("仅汇总")
  const cell = page.locator('[data-date="' + PREVIOUS_YEAR + '-01-01"]')
  await cell.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("明细不可用")
  await expect(page.getByTestId("home-heatmap")).not.toContainText("-1")
})

test("热力图格子不被旧按钮 reset 覆盖：等比 3px 圆角、l1-l4 色阶互异、不可用斜纹可见", async ({
  page,
}) => {
  await openHome(page, 1440)
  const styles = await readHomeHeatmapStyles(page)
  const levels = [styles.l1, styles.l2, styles.l3, styles.l4]
  expect(new Set(levels.map((level) => level.background)).size).toBe(4)
  for (const level of levels) {
    expect(level.background).not.toBe(styles.empty.background)
    expect(level.background).not.toBe(styles.card)
    expect(level.radius).toBeCloseTo(3, 1)
    expect(level.paddingTop).toBe(0)
    expect(level.borderTop).toBe(0)
    expect(Math.abs(level.width - level.height)).toBeLessThan(1.5)
    expect(level.height).toBeLessThan(24)
  }
  expect(styles.empty.background).not.toBe(styles.card)

  const l1 = page.locator('[data-date="2026-01-03"]')
  await l1.hover()
  await expect.poll(() => l1.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset")
  await page.locator('[data-date="2026-01-08"]').focus()
  await page.keyboard.press("ArrowRight")
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-date")))
    .toBe("2026-01-15")
  const focusShadow = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    return getComputedStyle(el).boxShadow
  })
  expect(focusShadow).toContain("inset")

  await page.getByTestId("heatmap-mode-ac").click()
  const unavailable = page.locator('[data-date="2026-01-01"]')
  await expect
    .poll(() => unavailable.evaluate((el) => getComputedStyle(el).backgroundImage))
    .toContain("gradient")
  await expect(unavailable).toHaveAttribute("aria-label", /明细不可用/)
  expect(await unavailable.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset")
})

test("热力图年份与口径切换使用统一分段轨道：三主题 × 1440/390 可读、紧凑并排且不溢出", async ({
  browser,
}) => {
  const homeRoute = VISUAL_ROUTES.find((route) => route.name === "home")
  if (!homeRoute) throw new Error("缺少首页 visual route")
  for (const theme of VISUAL_THEMES) {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        locale: "zh-CN",
        timezoneId: "Asia/Shanghai",
        colorScheme: "light",
      })
      const page = await context.newPage()
      try {
        await openVisualRoute(page, homeRoute, theme)
        await expect(page.getByTestId("home-heatmap-grid")).toBeVisible()
        const colors = await tokenColors(page)
        const data = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
          const controls = root.querySelector(".hhm-controls") as HTMLElement
          const rect = (el: Element) => {
            const r = el.getBoundingClientRect()
            return {
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            }
          }
          return {
            root: rect(root),
            controls: rect(controls),
            groups: Array.from(controls.querySelectorAll<HTMLElement>('[role="group"]')).map(
              (group) => ({
                label: group.getAttribute("aria-label"),
                rect: rect(group),
                background: getComputedStyle(group).backgroundColor,
                borderColor: getComputedStyle(group).borderTopColor,
                buttons: Array.from(group.querySelectorAll<HTMLButtonElement>("button")).map(
                  (button) => {
                    const style = getComputedStyle(button)
                    return {
                      text: (button.textContent ?? "").trim(),
                      type: button.getAttribute("type"),
                      pressed: button.getAttribute("aria-pressed"),
                      rect: rect(button),
                      background: style.backgroundColor,
                      color: style.color,
                      borderColor: style.borderTopColor,
                    }
                  },
                ),
              }),
            ),
          }
        })
        const label = theme + " / " + width + "px"
        expect(data.groups, label + " 两组切换").toHaveLength(2)
        expect(data.groups.map((group) => group.label)).toEqual(["年份", "统计口径"])
        const [yearsGroup, modeGroup] = data.groups
        expect(yearsGroup.buttons.map((button) => button.text)).toEqual([
          CURRENT_YEAR + " 年",
          PREVIOUS_YEAR + " 年",
        ])
        expect(yearsGroup.buttons.map((button) => button.pressed)).toEqual(["true", "false"])
        expect(modeGroup.buttons.map((button) => button.text)).toEqual(["提交", "AC"])
        expect(modeGroup.buttons.map((button) => button.pressed)).toEqual(["true", "false"])
        for (const group of data.groups) {
          // 轨道 --card-2 + 1px --line；激活滑块 --card + 1px --line，不是 primary 反白块
          expect(group.background, label + " 轨道底色").toBe(colors.card2)
          expect(group.borderColor, label + " 轨道描边").toBe(colors.line)
          expect(group.buttons, label + " 两个选项").toHaveLength(2)
          expect(group.buttons.filter((button) => button.pressed === "true")).toHaveLength(1)
          for (const button of group.buttons) {
            expect(button.type, label + " button type").toBe("button")
            expect(button.rect.width, label + " " + button.text + " 宽度").toBeGreaterThan(0)
            expect(button.rect.height, label + " " + button.text + " 高度").toBeGreaterThan(0)
            expect(button.rect.left).toBeGreaterThanOrEqual(group.rect.left - 0.5)
            expect(button.rect.right).toBeLessThanOrEqual(group.rect.right + 0.5)
            expect(button.rect.top).toBeGreaterThanOrEqual(group.rect.top - 0.5)
            expect(button.rect.bottom).toBeLessThanOrEqual(group.rect.bottom + 0.5)
            if (button.pressed === "true") {
              expect(button.background, label + " 激活滑块底色").toBe(colors.card)
              expect(button.borderColor, label + " 激活滑块描边").toBe(colors.line)
              expect(button.color, label + " 激活文字").toBe(colors.ink)
            } else {
              expect(button.color, label + " 未激活文字").toBe(colors.ink2)
              expect(button.background, label + " 未激活不反白").not.toBe(colors.card)
            }
          }
        }
        // 两组控件紧凑并排（同一行），并完整落在卡片内
        expect(Math.abs(yearsGroup.rect.top - modeGroup.rect.top), label + " 并排").toBeLessThan(
          0.5,
        )
        expect(
          modeGroup.rect.left - yearsGroup.rect.right,
          label + " 组间距",
        ).toBeGreaterThanOrEqual(0)
        expect(modeGroup.rect.left - yearsGroup.rect.right, label + " 组间距").toBeLessThanOrEqual(
          12,
        )
        for (const group of data.groups) {
          expect(group.rect.left, label + " 不越出卡片左缘").toBeGreaterThanOrEqual(
            data.root.left - 0.5,
          )
          expect(group.rect.right, label + " 不越出卡片右缘").toBeLessThanOrEqual(
            data.root.right + 0.5,
          )
        }
        expect(data.controls.right).toBeLessThanOrEqual(data.root.right + 0.5)
        const overflow = await pageOverflow(page)
        expect(overflow.doc, label + " 页面横向滚动").toBeLessThanOrEqual(overflow.inner + 1)
        expect(overflow.body, label + " body 横向滚动").toBeLessThanOrEqual(overflow.inner + 1)
      } finally {
        await context.close()
      }
    }
  }
})

test("响应式统计卡：1440 六列、1024 三列两行、600/390/360 两列三行且页面不横向滚动", async ({
  page,
}) => {
  const cases = [
    { width: 1440, columns: 6, rows: 1 },
    { width: 1024, columns: 3, rows: 2 },
    { width: 600, columns: 2, rows: 3 },
    { width: 390, columns: 2, rows: 3 },
    { width: 360, columns: 2, rows: 3 },
  ]
  for (const item of cases) {
    await openHome(page, item.width, item.width <= 640 ? 844 : 900)
    await expect(page.locator('[data-testid="home-dashboard-metrics"] [data-card]')).toHaveCount(6)
    expect(await columnCount(page, "home-dashboard-metrics"), item.width + "px 列数").toBe(
      item.columns,
    )
    const gridMetrics = await page.getByTestId("home-dashboard-metrics").evaluate((grid) => {
      const cards = Array.from(grid.querySelectorAll<HTMLElement>("[data-card]"))
      const rects = cards.map((card) => card.getBoundingClientRect())
      const gridRect = grid.getBoundingClientRect()
      const gridStyle = getComputedStyle(grid)
      const cardStyle = getComputedStyle(cards[0])
      const valueStyle = getComputedStyle(
        cards[0].querySelector<HTMLElement>(
          '.home-stat-face[data-active="true"] .home-stat-value',
        )!,
      )
      return {
        rows: new Set(rects.map((rect) => Math.round(rect.top))).size,
        gridLeft: gridRect.left,
        gridRight: gridRect.right,
        minLeft: Math.min(...rects.map((rect) => rect.left)),
        maxRight: Math.max(...rects.map((rect) => rect.right)),
        heights: rects.map((rect) => Math.round(rect.height)),
        columnGap: gridStyle.columnGap,
        minHeight: cardStyle.minHeight,
        paddingTop: cardStyle.paddingTop,
        paddingLeft: cardStyle.paddingLeft,
        valueFont: valueStyle.fontSize,
        valueLine: valueStyle.lineHeight,
      }
    })
    expect(gridMetrics.rows, item.width + "px 行数").toBe(item.rows)
    expect(gridMetrics.minLeft).toBeGreaterThanOrEqual(gridMetrics.gridLeft - 0.5)
    expect(gridMetrics.maxRight).toBeLessThanOrEqual(gridMetrics.gridRight + 0.5)
    expect(new Set(gridMetrics.heights).size, item.width + "px 六卡等高").toBe(1)
    if (item.width <= 640) {
      expect(gridMetrics.columnGap).toBe("12px")
      expect(gridMetrics.paddingTop).toBe("12px")
      expect(gridMetrics.paddingLeft).toBe(item.width <= 380 ? "12px" : "16px")
      expect(gridMetrics.minHeight).toBe("128px")
      expect(gridMetrics.valueFont).toBe("24px")
      expect(gridMetrics.valueLine).toBe("32px")
      expect(gridMetrics.heights[0]).toBeGreaterThanOrEqual(128)
      expect(gridMetrics.heights[0]).toBeLessThan(132)
    } else {
      expect(gridMetrics.columnGap).toBe("16px")
      expect(gridMetrics.paddingTop).toBe("16px")
      expect(gridMetrics.paddingLeft).toBe("16px")
      expect(gridMetrics.minHeight).toBe("144px")
      expect(gridMetrics.valueFont).toBe("28px")
      expect(gridMetrics.valueLine).toBe("36px")
      expect(gridMetrics.heights[0]).toBeGreaterThanOrEqual(144)
      expect(gridMetrics.heights[0]).toBeLessThan(148)
    }
    const overflow = await pageOverflow(page)
    expect(overflow.doc, item.width + "px 页面 scrollWidth").toBeLessThanOrEqual(overflow.inner + 1)
    expect(overflow.body, item.width + "px body scrollWidth").toBeLessThanOrEqual(
      overflow.inner + 1,
    )
    const card = await page.getByTestId("home-heatmap").boundingBox()
    expect(card).not.toBeNull()
    expect(card!.x).toBeGreaterThanOrEqual(-1)
    expect(card!.x + card!.width).toBeLessThanOrEqual(item.width + 1)
  }
})

test("窄屏只在热力图内部横向滚动，卡片与读数都不越出视口", async ({ page }) => {
  await openHome(page, 390, 844)
  const initial = await page.evaluate(() => {
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
    return {
      overflowX: getComputedStyle(scroll).overflowX,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      rootLeft: root.getBoundingClientRect().left,
      rootRight: root.getBoundingClientRect().right,
      scrollLeft: scroll.getBoundingClientRect().left,
      scrollRight: scroll.getBoundingClientRect().right,
      innerWidth: window.innerWidth,
    }
  })
  expect(["auto", "scroll"]).toContain(initial.overflowX)
  expect(initial.scrollWidth).toBeGreaterThan(initial.clientWidth)
  expect(initial.rootLeft).toBeGreaterThanOrEqual(-1)
  expect(initial.rootRight).toBeLessThanOrEqual(initial.innerWidth + 1)
  expect(initial.scrollLeft).toBeGreaterThanOrEqual(initial.rootLeft - 1)
  expect(initial.scrollRight).toBeLessThanOrEqual(initial.rootRight + 1)

  const scrolled = await page.evaluate(() => {
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    scroll.scrollLeft = scroll.scrollWidth
    return {
      left: scroll.scrollLeft,
      doc: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }
  })
  expect(scrolled.left).toBeGreaterThan(0)
  expect(scrolled.doc).toBeLessThanOrEqual(scrolled.inner + 1)

  const last = page.locator('[data-date="2026-12-31"]')
  await expect(last).toHaveAttribute("title", /2026-12-31/)
  await last.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-12-31")
  await page.getByTestId("heatmap-readout").scrollIntoViewIfNeeded()
  const readout = await page.getByTestId("heatmap-readout").boundingBox()
  expect(readout).not.toBeNull()
  expect(readout!.x).toBeGreaterThanOrEqual(0)
  expect(readout!.x + readout!.width).toBeLessThanOrEqual(391)
  expect(readout!.y).toBeGreaterThanOrEqual(0)
  expect(readout!.y + readout!.height).toBeLessThanOrEqual(845)
  const overflow = await pageOverflow(page)
  expect(overflow.doc).toBeLessThanOrEqual(overflow.inner + 1)
  expect(overflow.body).toBeLessThanOrEqual(overflow.inner + 1)
})
