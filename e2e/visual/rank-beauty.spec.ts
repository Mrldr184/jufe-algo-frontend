import { expect, test, type Page } from "@playwright/test"
import {
  FIXED_NOW_ISO,
  MOCK_IDS,
  VISUAL_ROUTES,
  VISUAL_THEMES,
  installApiMocks,
  openVisualRoute,
  type VisualRoute,
  type VisualTheme,
} from "./mocks"

/**
 * 排行榜「安静的计分板」视觉验收：三主题 × 1440/390。
 * 只断言用户能感知的几何/可读结果（表头去灰底、列宽与行高、奖牌圆章、题数条、
 * 390 两行列表、信息完整不溢出、空/错/加载态），不锁 class 名或像素截图。
 */

const routeOf = (name: string): VisualRoute => {
  const route = VISUAL_ROUTES.find((item) => item.name === name)
  if (!route) throw new Error("VISUAL_ROUTES 缺少路由：" + name)
  return route
}

const RANK = routeOf("rank")
const CLASSES = routeOf("rank-classes")

const expectNoPageOverflow = async (page: Page, label: string): Promise<void> => {
  const sizes = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }))
  expect(sizes.doc, label + "：页面出现横向滚动").toBeLessThanOrEqual(sizes.inner + 1)
  expect(sizes.body, label + "：body 出现横向滚动").toBeLessThanOrEqual(sizes.inner + 1)
}

const rowRects = (page: Page) =>
  page.getByTestId("data-row").evaluateAll((rows) =>
    rows.map((row) => {
      const rect = row.getBoundingClientRect()
      return {
        top: rect.top,
        height: rect.height,
        width: rect.width,
        scrollWidth: (row as HTMLElement).scrollWidth,
        clientWidth: (row as HTMLElement).clientWidth,
        display: getComputedStyle(row).display,
      }
    }),
  )

for (const theme of VISUAL_THEMES as readonly VisualTheme[]) {
  test("排行榜 · " + theme + " · 1440 计分板与班级总览", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openVisualRoute(page, RANK, theme)
    await expect(page.getByTestId("data-row").first()).toBeVisible()

    // 工具栏：低矮卡片；分段轨道用 --card-2、滑块 --card，不是 --primary 反白块
    const toolbar = await page.evaluate(() => {
      const root = document.querySelector(".rank-toolbar") as HTMLElement
      const seg = root.querySelector(".seg") as HTMLElement
      const active = seg.querySelector("[aria-selected='true']") as HTMLElement
      const labels = Array.from(root.querySelectorAll(".rank-field-label")) as HTMLElement[]
      const selects = Array.from(root.querySelectorAll(".rank-field select")) as HTMLElement[]
      const probe = document.createElement("span")
      probe.style.position = "absolute"
      probe.style.visibility = "hidden"
      document.body.append(probe)
      const token = (name: string): string => {
        probe.style.background = "var(" + name + ")"
        return getComputedStyle(probe).backgroundColor
      }
      const result = {
        height: root.getBoundingClientRect().height,
        segBg: getComputedStyle(seg).backgroundColor,
        activeBg: getComputedStyle(active).backgroundColor,
        card: token("--card"),
        card2: token("--card-2"),
        primary: token("--primary"),
        aligned: labels.every((label, index) => {
          const l = label.getBoundingClientRect()
          const s = selects[index]!.getBoundingClientRect()
          return Math.abs(l.top + l.height / 2 - (s.top + s.height / 2)) <= 2
        }),
      }
      probe.remove()
      return result
    })
    expect(toolbar.height).toBeGreaterThanOrEqual(54)
    expect(toolbar.height).toBeLessThanOrEqual(60)
    expect(toolbar.aligned).toBe(true)
    expect(toolbar.segBg).toBe(toolbar.card2)
    expect(toolbar.activeBg).toBe(toolbar.card)
    expect(toolbar.activeBg).not.toBe(toolbar.primary)

    // 我的排名置顶条：56 高、3px 左侧 accent 条、1px 边框、柔和垫色
    const bar = await page.evaluate(() => {
      const el = document.querySelector("[data-testid='my-rank-bar']") as HTMLElement
      const style = getComputedStyle(el)
      return {
        height: el.getBoundingClientRect().height,
        leftBorder: style.borderLeftWidth,
        topBorder: style.borderTopWidth,
        background: style.backgroundColor,
      }
    })
    expect(Math.round(bar.height)).toBe(56)
    expect(bar.leftBorder).toBe("3px")
    expect(bar.topBorder).toBe("1px")
    expect(bar.background).not.toBe("rgba(0, 0, 0, 0)")

    // 表头：去灰底，40 高，13/600 --ink-3，底 1px --line；列宽按设计
    const header = await page.evaluate(() => {
      const cells = Array.from(document.querySelectorAll(".rank-table thead th")) as HTMLElement[]
      return {
        widths: cells.map((cell) => Math.round(cell.getBoundingClientRect().width)),
        heights: cells.map((cell) => Math.round(cell.getBoundingClientRect().height)),
        backgrounds: cells.map((cell) => getComputedStyle(cell).backgroundColor),
        fontSizes: cells.map((cell) => getComputedStyle(cell).fontSize),
        fontWeights: cells.map((cell) => getComputedStyle(cell).fontWeight),
        borderBottoms: cells.map((cell) => getComputedStyle(cell).borderBottomWidth),
      }
    })
    expect(header.widths).toEqual([56, expect.any(Number), 120, 88, 140])
    expect(header.widths[1]).toBeGreaterThan(300)
    expect(header.heights).toEqual([40, 40, 40, 40, 40])
    expect(header.backgrounds.every((bg) => bg === "rgba(0, 0, 0, 0)")).toBe(true)
    expect(header.fontSizes.every((size) => size === "13px")).toBe(true)
    expect(header.fontWeights.every((weight) => weight === "600")).toBe(true)
    expect(header.borderBottoms.every((width) => width === "1px")).toBe(true)

    // 数据行 56 高；姓名 15/600 + 次行 12 --ink-3；头像 28
    const rows = await rowRects(page)
    expect(rows.length).toBe(12)
    expect(rows.slice(0, 5).every((row) => Math.round(row.height) === 56)).toBe(true)
    const nameStyles = await page.evaluate(() => {
      const row = document.querySelector("[data-testid='data-row']") as HTMLElement
      const name = row.querySelector(".user-link-name") as HTMLElement
      const sub = row.querySelector(".cell-sub") as HTMLElement
      const avatar = row.querySelector(".rank-name-line .avatar") as HTMLElement
      return {
        nameSize: getComputedStyle(name).fontSize,
        nameWeight: getComputedStyle(name).fontWeight,
        subSize: getComputedStyle(sub).fontSize,
        avatar: [avatar.getBoundingClientRect().width, avatar.getBoundingClientRect().height],
      }
    })
    expect(nameStyles.nameSize).toBe("15px")
    expect(nameStyles.nameWeight).toBe("600")
    expect(nameStyles.subSize).toBe("12px")
    expect(nameStyles.avatar).toEqual([28, 28])

    // 前三名只在名次列用 24px 圆形奖牌章；第 4 名起是普通数字
    const medals = await page.evaluate(() => {
      const rows = Array.from(
        document.querySelectorAll("[data-testid='data-row']"),
      ) as HTMLElement[]
      return rows.slice(0, 5).map((row) => {
        const cell = row.querySelector("td") as HTMLElement
        const medal = cell.querySelector(".rank-medal") as HTMLElement | null
        const nameMedal = row.querySelector("td:nth-child(2) .rank-medal")
        const r = medal?.getBoundingClientRect()
        return {
          rankText: cell.textContent?.trim(),
          hasMedal: Boolean(medal),
          box: r ? [Math.round(r.width), Math.round(r.height)] : null,
          radius: medal ? getComputedStyle(medal).borderRadius : null,
          nameMedal: Boolean(nameMedal),
        }
      })
    })
    expect(medals.slice(0, 3).map((item) => item.hasMedal)).toEqual([true, true, true])
    expect(medals.slice(3).every((item) => !item.hasMedal)).toBe(true)
    expect(medals.slice(0, 3).every((item) => item.box?.join("x") === "24x24")).toBe(true)
    expect(medals.slice(0, 3).every((item) => item.radius === "50%")).toBe(true)
    expect(medals.every((item) => !item.nameMedal)).toBe(true)

    // 题数条：4px 高，长度按当前页最大 score 归一
    const bars = await page.evaluate(() => {
      const rows = Array.from(
        document.querySelectorAll("[data-testid='data-row']"),
      ) as HTMLElement[]
      return rows.slice(0, 2).map((row) => {
        const track = row.querySelector(".rank-score-bar") as HTMLElement
        const fill = row.querySelector(".rank-score-fill") as HTMLElement
        const score = Number(
          (row.querySelector(".rank-score-value .num")?.textContent ?? "0").replace(/,/g, ""),
        )
        return {
          score,
          trackHeight: track.getBoundingClientRect().height,
          trackWidth: track.getBoundingClientRect().width,
          fillWidth: fill.getBoundingClientRect().width,
        }
      })
    })
    const maxScore = Math.max(...bars.map((item) => item.score))
    for (const item of bars) {
      expect(Math.round(item.trackHeight)).toBe(4)
      expect(item.fillWidth / item.trackWidth).toBeCloseTo(item.score / maxScore, 2)
    }
    expect(bars[0]!.fillWidth).toBeCloseTo(bars[0]!.trackWidth, 1)

    // 切到本周：本人行与普通行等高、高亮且左侧有 accent 条，[我] 紧跟姓名；可定位
    await page.getByTestId("rank-period").selectOption("WEEK")
    await expect(page.locator("tr[data-testid='data-row'].rank-self-row")).toHaveCount(1)
    const selfState = await page.evaluate(() => {
      const self = document.querySelector("tr.rank-self-row") as HTMLElement
      const other = Array.from(document.querySelectorAll("[data-testid='data-row']")).find(
        (row) => !row.classList.contains("rank-self-row"),
      ) as HTMLElement
      const firstCell = self.querySelector("td") as HTMLElement
      const locate = document.querySelector("[data-testid='my-rank-locate']") as HTMLElement
      return {
        selfHeight: self.getBoundingClientRect().height,
        otherHeight: other.getBoundingClientRect().height,
        selfBg: getComputedStyle(self).backgroundColor,
        otherBg: getComputedStyle(other).backgroundColor,
        inset: getComputedStyle(firstCell).boxShadow,
        locate: Boolean(locate),
        locateHeight: locate?.getBoundingClientRect().height,
        me: self.querySelector(".me-tag")?.textContent?.trim(),
      }
    })
    expect(Math.round(selfState.selfHeight)).toBe(56)
    expect(Math.round(selfState.otherHeight)).toBe(56)
    expect(selfState.selfBg).not.toBe(selfState.otherBg)
    expect(selfState.inset).toContain("inset")
    expect(selfState.locate).toBe(true)
    expect(selfState.locateHeight).toBeGreaterThanOrEqual(28)
    expect(selfState.me).toBe("我")

    const selfRow = page.locator("tr[data-testid='data-row'].rank-self-row")
    await page.getByTestId("my-rank-locate").click()
    await expect(selfRow).toHaveClass(/rank-self-located/)
    await expect(selfRow).not.toHaveClass(/rank-self-located/, { timeout: 3_000 })

    // 切回生涯：本人不在当前页，定位按钮不显示
    await page.getByTestId("rank-period").selectOption("CAREER")
    await expect(page.getByTestId("my-rank-locate")).toHaveCount(0)
    await expect(page.getByTestId("my-rank-bar")).toContainText("第 65 名")

    // 班级总览复用同一套工具栏、置顶条与表格语言
    await openVisualRoute(page, CLASSES, theme)
    await expect(
      page.getByTestId("coach-class-ranking").getByTestId("data-row").first(),
    ).toBeVisible()
    const classHead = await page.evaluate(() => {
      const table = document.querySelector("[data-testid='coach-class-ranking']") as HTMLElement
      const th = table.querySelector(".rank-table thead th") as HTMLElement
      const bar = table.querySelector("[data-testid='my-rank-bar']") as HTMLElement
      const firstRow = table.querySelector("[data-testid='data-row']") as HTMLElement
      return {
        bg: getComputedStyle(th).backgroundColor,
        thWidths: Array.from(table.querySelectorAll(".rank-table thead th")).map((cell) =>
          Math.round(cell.getBoundingClientRect().width),
        ),
        barHeight: bar?.getBoundingClientRect().height,
        rowHeight: firstRow.getBoundingClientRect().height,
        medals: table.querySelectorAll(".rank-medal").length,
      }
    })
    expect(classHead.bg).toBe("rgba(0, 0, 0, 0)")
    expect(classHead.thWidths.slice(0, 1)).toEqual([56])
    expect(Math.round(classHead.barHeight)).toBe(56)
    expect(Math.round(classHead.rowHeight)).toBe(56)
    expect(classHead.medals).toBe(3)
    await expectNoPageOverflow(page, theme + " 班级总览 1440")
  })

  test("排行榜 · " + theme + " · 390 两行列表与班级总览", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openVisualRoute(page, RANK, theme)
    await expect(page.getByTestId("data-row").first()).toBeVisible()
    await expectNoPageOverflow(page, theme + " 排行榜 390")

    // 工具栏两行：页签一行，两下拉各占半行；标签与下拉同行
    const toolbar = await page.evaluate(() => {
      const root = document.querySelector(".rank-toolbar") as HTMLElement
      const seg = root.querySelector(".rank-toolbar-tabs") as HTMLElement
      const filters = root.querySelector(".rank-toolbar-filters") as HTMLElement
      const fields = Array.from(root.querySelectorAll(".rank-field")) as HTMLElement[]
      const segRect = seg.getBoundingClientRect()
      const filterRect = filters.getBoundingClientRect()
      return {
        segBottom: segRect.bottom,
        filterTop: filterRect.top,
        fieldWidths: fields.map((field) => field.getBoundingClientRect().width),
        sameRow: fields.every(
          (field) =>
            Math.abs(field.getBoundingClientRect().top - fields[0]!.getBoundingClientRect().top) <=
            1,
        ),
        inline: fields.every((field) => {
          const label = field.querySelector(".rank-field-label") as HTMLElement
          const select = field.querySelector("select") as HTMLElement
          const l = label.getBoundingClientRect()
          const s = select.getBoundingClientRect()
          return (
            Math.abs(l.left + l.width / 2 - (s.left + s.width / 2)) <= 2 ||
            Math.abs(l.top + l.height / 2 - (s.top + s.height / 2)) <= 2
          )
        }),
      }
    })
    expect(toolbar.segBottom).toBeLessThanOrEqual(toolbar.filterTop)
    expect(Math.abs(toolbar.fieldWidths[0]! - toolbar.fieldWidths[1]!)).toBeLessThanOrEqual(2)
    expect(toolbar.sameRow).toBe(true)
    expect(toolbar.inline).toBe(true)

    // 表头视觉隐藏；保留排序说明；数据行变两行网格
    const mobileTable = await page.evaluate(() => {
      const thead = document.querySelector(".rank-table thead") as HTMLElement
      const theadRect = thead.getBoundingClientRect()
      const note = document.querySelector(".rank-sort-note") as HTMLElement
      const rows = Array.from(
        document.querySelectorAll("[data-testid='data-row']"),
      ) as HTMLElement[]
      const first = rows[0]!
      const firstMeta = first.querySelector(".rank-row-meta") as HTMLElement
      const firstAvatar = first.querySelector(".rank-name-line .avatar") as HTMLElement
      const firstScoreCell = first.querySelector("td:nth-child(3)") as HTMLElement
      const firstRowRect = first.getBoundingClientRect()
      const metaRect = firstMeta.getBoundingClientRect()
      const avatarRect = firstAvatar.getBoundingClientRect()
      return {
        theadWidth: theadRect.width,
        theadHeight: theadRect.height,
        note: note?.textContent?.trim(),
        noteVisible: getComputedStyle(note).display !== "none",
        rowCount: rows.length,
        rowDisplay: getComputedStyle(first).display,
        avatar: [avatarRect.width, avatarRect.height],
        metaText: firstMeta.textContent?.trim(),
        metaBelow: metaRect.top >= avatarRect.bottom,
        metaColor: getComputedStyle(firstMeta).color,
        metaFontSize: getComputedStyle(firstMeta).fontSize,
        scoreRightGap: firstRowRect.right - firstScoreCell.getBoundingClientRect().right,
        metaOverflow: firstMeta.scrollWidth - firstMeta.clientWidth,
        rowOverflow: first.scrollWidth - first.clientWidth,
      }
    })
    expect(mobileTable.theadWidth).toBeLessThanOrEqual(1)
    expect(mobileTable.theadHeight).toBeLessThanOrEqual(1)
    expect(mobileTable.note).toBe("排序：已解决题数")
    expect(mobileTable.noteVisible).toBe(true)
    expect(mobileTable.rowCount).toBe(12)
    expect(mobileTable.rowDisplay).toBe("grid")
    expect(mobileTable.avatar).toEqual([32, 32])
    // null week / null last 显示 —，不是 0
    expect(mobileTable.metaText).toContain("本周 —")
    expect(mobileTable.metaText).toContain("最近 —")
    expect(mobileTable.metaText).not.toMatch(/(^|\s)0(\s|$)/)
    expect(mobileTable.metaText).toContain("AC 自动机")
    expect(mobileTable.metaBelow).toBe(true)
    expect(mobileTable.metaFontSize).toBe("12px")
    expect(mobileTable.scoreRightGap).toBeGreaterThanOrEqual(0)
    expect(mobileTable.scoreRightGap).toBeLessThanOrEqual(20)
    expect(mobileTable.metaOverflow).toBeLessThanOrEqual(1)
    expect(mobileTable.rowOverflow).toBeLessThanOrEqual(1)

    // 长姓名不靠省略号丢信息：可换行、不撑破行宽
    const longName = page.getByTestId("data-row").filter({ hasText: "阿卜杜热合曼·买买提艾力" })
    await expect(longName).toHaveCount(1)
    const longNameState = await longName.evaluate((row) => {
      const text = row.querySelector(".user-link-name .long-text") as HTMLElement
      const meta = row.querySelector(".rank-row-meta") as HTMLElement
      const rowEl = row as HTMLElement
      return {
        whiteSpace: getComputedStyle(text).whiteSpace,
        textOverflow: getComputedStyle(text).textOverflow,
        rowOverflow: rowEl.scrollWidth - rowEl.clientWidth,
        metaOverflow: meta.scrollWidth - meta.clientWidth,
      }
    })
    expect(longNameState.whiteSpace).toBe("normal")
    expect(longNameState.textOverflow).toBe("clip")
    expect(longNameState.rowOverflow).toBeLessThanOrEqual(1)
    expect(longNameState.metaOverflow).toBeLessThanOrEqual(1)

    // 本人行：本周榜单里在第 4 名；高亮、左条、[我] 与可定位动作都在
    await page.getByTestId("rank-period").selectOption("WEEK")
    const selfRow = page.locator("tr[data-testid='data-row'].rank-self-row")
    await expect(selfRow).toHaveCount(1)
    await expect(selfRow.getByText("我", { exact: true })).toBeVisible()
    const mobileSelf = await page.evaluate(() => {
      const row = document.querySelector("tr.rank-self-row") as HTMLElement
      const other = Array.from(document.querySelectorAll("[data-testid='data-row']")).find(
        (item) => !item.classList.contains("rank-self-row"),
      ) as HTMLElement
      const style = getComputedStyle(row)
      const bar = document.querySelector("[data-testid='my-rank-bar']") as HTMLElement
      const locate = document.querySelector("[data-testid='my-rank-locate']") as HTMLElement
      return {
        display: style.display,
        borderLeft: style.borderLeftWidth,
        bg: style.backgroundColor,
        otherBg: getComputedStyle(other).backgroundColor,
        rowOverflow: row.scrollWidth - row.clientWidth,
        barOverflow: bar.scrollWidth - bar.clientWidth,
        barWidth: bar.getBoundingClientRect().width,
        barRight: bar.getBoundingClientRect().right,
        barText: bar.textContent ?? "",
        locate: Boolean(locate),
        locateInside: locate
          ? locate.getBoundingClientRect().right <= bar.getBoundingClientRect().right + 1
          : false,
      }
    })
    expect(mobileSelf.display).toBe("grid")
    expect(mobileSelf.borderLeft).toBe("3px")
    expect(mobileSelf.bg).not.toBe(mobileSelf.otherBg)
    expect(mobileSelf.rowOverflow).toBeLessThanOrEqual(1)
    expect(mobileSelf.barOverflow).toBeLessThanOrEqual(1)
    expect(mobileSelf.barRight).toBeLessThanOrEqual(390)
    expect(mobileSelf.barText).toContain("我的排名")
    expect(mobileSelf.barText).toContain("第 4 名")
    expect(mobileSelf.barText).toContain("已解决题数")
    expect(mobileSelf.barText).toContain("本周")
    expect(mobileSelf.locate).toBe(true)
    expect(mobileSelf.locateInside).toBe(true)
    await page.getByTestId("my-rank-locate").click()
    await expect(selfRow).toHaveClass(/rank-self-located/)
    await expect(selfRow).not.toHaveClass(/rank-self-located/, { timeout: 3_000 })
    await expectNoPageOverflow(page, theme + " 排行榜 390 本周")

    // 班级总览的班内榜同样是 390 两行列表，置顶条不溢出
    await openVisualRoute(page, CLASSES, theme)
    const classCard = page.getByTestId("coach-class-ranking")
    await expect(classCard.getByTestId("data-row").first()).toBeVisible()
    await expect(classCard.getByTestId("my-rank-bar")).toBeVisible()
    const classMobile = await classCard.evaluate((card) => {
      const rows = Array.from(card.querySelectorAll("[data-testid='data-row']")) as HTMLElement[]
      const thead = card.querySelector(".rank-table thead") as HTMLElement
      const bar = card.querySelector("[data-testid='my-rank-bar']") as HTMLElement
      return {
        rows: rows.length,
        display: rows[0] ? getComputedStyle(rows[0]).display : null,
        meta: rows[0]?.querySelector(".rank-row-meta")?.textContent ?? "",
        theadWidth: thead.getBoundingClientRect().width,
        barOverflow: bar.scrollWidth - bar.clientWidth,
        overflow: rows.filter((row) => row.scrollWidth - row.clientWidth > 1).length,
      }
    })
    expect(classMobile.rows).toBe(7)
    expect(classMobile.display).toBe("grid")
    expect(classMobile.meta).toContain("本周")
    expect(classMobile.theadWidth).toBeLessThanOrEqual(1)
    expect(classMobile.barOverflow).toBeLessThanOrEqual(1)
    expect(classMobile.overflow).toBe(0)
    await expectNoPageOverflow(page, theme + " 班级总览 390")
  })
}

test("排行榜切周期与范围：my_rank 始终对应登录者，同页自己行高亮并标 [我]", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openVisualRoute(page, RANK, "light")
  const bar = page.getByTestId("my-rank-bar")
  const period = page.getByTestId("rank-period")
  const scope = page.getByTestId("rank-scope")
  const selfRow = page.getByTestId("data-row").filter({ hasText: "林晓" })
  const selfLink = bar.getByRole("link", { name: /林晓/ })

  // 第 65 名不在当前页：置顶条显示排名、[我] 与本人链接，表里没有自己；置顶条在表格上方
  await expect(bar).toBeVisible()
  await expect(bar).toContainText("我的排名")
  await expect(bar).toContainText("第 65 名")
  await expect(bar).toContainText("林晓")
  await expect(bar.getByText("我", { exact: true })).toBeVisible()
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)
  await expect(bar).toContainText("已解决题数")
  expect(await bar.locator("dd").allTextContents()).toEqual(["182", "12"])
  await expect(page.getByTestId("data-row")).toHaveCount(12)
  await expect(selfRow).toHaveCount(0)
  const barBox = await bar.boundingBox()
  const firstRowBox = await page.getByTestId("data-row").first().boundingBox()
  expect(barBox).not.toBeNull()
  expect(firstRowBox).not.toBeNull()
  expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(firstRowBox!.y + 1)

  // 切到本周：登录者进入当前页（第 4 名），置顶条与行内是同一用户、同一名次
  await period.selectOption("WEEK")
  await expect(period).toHaveValue("WEEK")
  await expect(bar).toContainText("第 4 名")
  await expect(bar).toContainText("林晓")
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)
  expect(await bar.locator("dd").allTextContents()).toEqual(["101", "101"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByRole("cell").first()).toHaveText("4")
  await expect(selfRow.getByRole("link", { name: /林晓/ })).toHaveAttribute(
    "href",
    "/users/" + MOCK_IDS.student,
  )
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()
  const otherRow = page.getByTestId("data-row").filter({ hasNotText: "林晓" }).first()
  expect(await selfRow.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
    await otherRow.evaluate((el) => getComputedStyle(el).backgroundColor),
  )

  // 切到我的班级（本周）：置顶条随同一用户更新，表内仍高亮自己
  await expect(scope.locator('option[value="CLASS"]')).toHaveCount(1)
  await scope.selectOption("CLASS")
  await expect(scope).toHaveValue("CLASS")
  await expect(bar).toContainText("第 7 名")
  await expect(bar).toContainText("林晓")
  expect(await bar.locator("dd").allTextContents()).toEqual(["50", "50"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByRole("cell").first()).toHaveText("7")
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)

  // 同范围内切回生涯：名次仍是第 7，分值随快照更新
  await period.selectOption("CAREER")
  await expect(period).toHaveValue("CAREER")
  await expect(bar).toContainText("第 7 名")
  expect(await bar.locator("dd").allTextContents()).toEqual(["700", "55"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()

  // 切回全站生涯：自己不在当前页，置顶条回到第 65 名且表内不再有 [我]
  await scope.selectOption("GLOBAL")
  await expect(scope).toHaveValue("GLOBAL")
  await expect(bar).toContainText("第 65 名")
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)
  await expect(selfRow).toHaveCount(0)
  await expect(page.getByTestId("data-row").getByText("我", { exact: true })).toHaveCount(0)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(bar).toBeVisible()
  await expect(bar).toContainText("第 65 名")
  await expectNoPageOverflow(page, "排行榜置顶条 390")
})

test("my_rank 为 null：排行榜不渲染置顶条，也不为空条占位", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  // 教师不在榜单资格集合中：接口返回 my_rank: null（见 mocks.ts rankingSnapshot）
  await installApiMocks(page, "teacher")
  await page.goto("/rank")
  await expect(page.getByTestId("rank-refresh")).toBeVisible()
  await expect(page.getByTestId("data-row").first()).toBeVisible()
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expect(page.getByText("我的排名", { exact: true })).toHaveCount(0)
  const gap = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="layout-card"]') as HTMLElement
    const table = document.querySelector('[data-testid="table-scroll"]') as HTMLElement
    return table.getBoundingClientRect().top - card.getBoundingClientRect().top
  })
  expect(gap, "置顶条为 null 时表格应直接从卡片顶部开始，不留空位").toBeLessThanOrEqual(2)
  await expectNoPageOverflow(page, "无置顶条排行榜 1440")
})

test("排行榜 · 390 空 / 错 / 加载态可用且不横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await installApiMocks(page, "student")

  let mode: "error" | "empty" | "slow" = "error"
  const emptyPage = {
    items: [],
    scope: "GLOBAL",
    period: "CAREER",
    generated_at: "2026-12-09T01:30:00Z",
    expires_at: "2026-12-09T02:30:00Z",
    self: "/api/rankings?limit=20",
    first: "/api/rankings?limit=20",
    prev: null,
    next: null,
    last: "",
    my_rank: null,
  }
  await page.route(
    (url) => url.pathname === "/api/rankings",
    async (route) => {
      if (mode === "error") {
        await route.fulfill({
          status: 500,
          contentType: "application/problem+json; charset=utf-8",
          body: JSON.stringify({
            type: "about:blank",
            title: "请求失败",
            status: 500,
            code: "INTERNAL",
            detail: "榜单服务暂时不可用",
            trace_id: "mock-visual-trace",
          }),
        })
        return
      }
      if (mode === "slow") await new Promise((resolve) => setTimeout(resolve, 700))
      await route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify(emptyPage),
      })
    },
  )

  await page.goto("/rank")
  await expect(page.getByTestId("rank-refresh")).toBeVisible()
  await expect(page.getByTestId("table-error")).toBeVisible()
  await expect(page.getByTestId("table-error")).toContainText("榜单服务暂时不可用")
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expectNoPageOverflow(page, "排行榜 390 错误态")

  mode = "empty"
  await page.getByTestId("error-retry").click()
  await expect(page.getByTestId("table-empty")).toBeVisible()
  await expect(page.getByTestId("table-empty")).toContainText("还没有排名数据")
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expectNoPageOverflow(page, "排行榜 390 空态")

  mode = "slow"
  await page.getByTestId("empty-refresh-rank").click()
  await expect(page.getByTestId("table-scroll")).toHaveAttribute("aria-busy", "true")
  await expect(page.getByTestId("loading-state")).toBeVisible()
  await expectNoPageOverflow(page, "排行榜 390 加载态")
  await expect(page.getByTestId("table-empty")).toBeVisible()
  await expect(page.getByTestId("table-scroll")).not.toHaveAttribute("aria-busy", "true")
  await expect(page.getByTestId("loading-state")).toHaveCount(0)
  await expectNoPageOverflow(page, "排行榜 390 加载结束")
})

test("排行榜 · 390 超长姓名与空字段换行不丢信息", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await installApiMocks(page, "student")

  const longName = "阿卜杜热合曼·买买提艾力·阿布都拉·艾山江超长姓名测试"
  const longClass = "计算机科学与技术 2401 班（算法方向·示范班）超长班级名称测试"
  const longTeam = "红黑树护卫队（2026 冬季集训一队·长队名测试）超长团队名称"
  const row = {
    rank: 1,
    user_id: MOCK_IDS.student,
    username: "s2024001",
    name: longName,
    role: "STUDENT",
    class_id: null,
    class_name: longClass,
    team_id: null,
    team_name: longTeam,
    score: 123456,
    week_score: null,
    last_submit_at: null,
  }
  const snapshot = {
    items: [row],
    scope: "GLOBAL",
    period: "CAREER",
    generated_at: "2026-12-09T01:30:00Z",
    expires_at: "2026-12-09T02:30:00Z",
    self: "/api/rankings?limit=20",
    first: "/api/rankings?limit=20",
    prev: null,
    next: null,
    last: "",
    my_rank: row,
  }
  await page.route(
    (url) => url.pathname === "/api/rankings",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify(snapshot),
      }),
  )

  await page.goto("/rank")
  const dataRow = page.getByTestId("data-row")
  await expect(dataRow).toHaveCount(1)
  const bar = page.getByTestId("my-rank-bar")
  await expect(bar).toBeVisible()
  await expect(bar).toContainText(longName)
  await expect(bar).toContainText("已解决题数")
  await expect(dataRow).toContainText(longName)

  const metrics = await page.evaluate(() => {
    const row = document.querySelector("[data-testid='data-row']") as HTMLElement
    const meta = row.querySelector(".rank-row-meta") as HTMLElement
    const bar = document.querySelector("[data-testid='my-rank-bar']") as HTMLElement
    const rowName = row.querySelector(".user-link-name") as HTMLElement
    const barName = bar.querySelector(".user-link-name") as HTMLElement
    const longText = row.querySelector(".user-link-name .long-text") as HTMLElement
    return {
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      inner: window.innerWidth,
      rowOverflow: row.scrollWidth - row.clientWidth,
      barOverflow: bar.scrollWidth - bar.clientWidth,
      metaOverflow: meta.scrollWidth - meta.clientWidth,
      rowNameOverflow: rowName.scrollWidth - rowName.clientWidth,
      barNameOverflow: barName.scrollWidth - barName.clientWidth,
      meta: meta.textContent?.trim() ?? "",
      textWhiteSpace: getComputedStyle(longText).whiteSpace,
      textOverflow: getComputedStyle(longText).textOverflow,
    }
  })
  expect(metrics.doc).toBeLessThanOrEqual(metrics.inner + 1)
  expect(metrics.body).toBeLessThanOrEqual(metrics.inner + 1)
  expect(metrics.rowOverflow).toBeLessThanOrEqual(1)
  expect(metrics.barOverflow).toBeLessThanOrEqual(1)
  expect(metrics.metaOverflow).toBeLessThanOrEqual(1)
  expect(metrics.rowNameOverflow).toBeLessThanOrEqual(1)
  expect(metrics.barNameOverflow).toBeLessThanOrEqual(1)
  expect(metrics.meta).toContain(longClass)
  expect(metrics.meta).toContain(longTeam)
  expect(metrics.meta).toContain("本周 —")
  expect(metrics.meta).toContain("最近 —")
  expect(metrics.textWhiteSpace).toBe("normal")
  expect(metrics.textOverflow).toBe("clip")
  await expectNoPageOverflow(page, "排行榜 390 超长姓名")
})
