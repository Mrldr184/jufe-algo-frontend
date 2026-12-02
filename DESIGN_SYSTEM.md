# JUXFE Algo 界面设计规范（Design System）

我们的网页追求四个字：**克制、清晰、统一、专业**——像一套顺手的校队算法训练系统，而不是五花八门拼起来的网页。
加新功能时直接复用现成组件和颜色变量，不要在每个页面里重新画一套按钮、边框和弹窗。

## 必须守住的 7 条原则

1. **同类操作长一个样**：按钮、输入框、分页、弹窗确认区全站统一，别一个页面一套风格。
2. **颜色全走主题 CSS 变量**：比如 `--neon-cyan`、`--divider-color`、`--background-color-2`、`--text-default-color`，这样切换 4 套主题才不会露馅。
3. **字体全站统一**：继承全局的 `Jetbrains Mono + Maple Mono CN`，千万别在某个组件里局部改成 Arial、system-ui 或微软雅黑。
4. **鼠标悬停反馈一致**：普通和主按钮 hover 变当前主题色，危险操作（删除、解散等）hover 变红色。
5. **少堆装饰，先帮用户做事**：别套一层又一层无意义的边框和色块。
6. **卡片随内容长高，宽内容在里面滚**：普通卡片不要写死 `height`（只设 `min-height`），内容多了自然撑开；表格、热力图、很长的题号这类宽内容必须放在卡片内部的滚动容器里，绝对不能戳出卡片边界。
7. **照顾手机屏幕**：改完卡片、表格和按钮区，记得拉窄浏览器检查 `900px / 640px / 420px` 断点，整页不能出现横向滚动条。

## 按钮怎么用（新代码必须用 `AppButton`）

```vue
<script setup lang="ts">
import AppButton from "@/components/ui/AppButton.vue"
</script>

<template>
  <AppButton>取消</AppButton>
  <AppButton variant="primary">确认</AppButton>
  <AppButton variant="danger">删除</AppButton>
</template>
```

各档位分工：

- 普通按钮：`variant="default"`
- 主操作（提交、保存）：`variant="primary"`
- 危险操作（删除、解绑、解散）：`variant="danger"`
- 弱强调按钮：`variant="ghost"`
- 小号按钮：`size="sm"`，表单提交记得加 `type="submit"`
- **不要再自己写 `.xxx-btn` 的按钮外观样式**；如果确实需要类名，只用来排位置，不管颜色、圆角和 hover。

## 老页面的样式兼容层

`src/assets/css/design-system.css` 帮历史老页面统一了这些旧类名，防止老页面风格跑偏：
`.btn`、`.login-btn`、`.register-btn`、`.team-edit`、`.team-action`、`.invite-action`、`.achievement-action-button`、`.page-nav-btn`、`.modal-close`、`.ranking-switch button`。

这层只是给老代码兜底用的，**写新页面时不要再继续用这些旧类名**。

## 推荐的页面排版骨架

1. **顶部标题区**：图标 + 中文标题，右边只放一两个最重要的操作按钮。
2. **内容卡片区**：统一圆角和浅边框，别卡片里套卡片套三层。
3. **表单区**：标题、输入框、提示文字竖着对齐，输入框别撑出卡片。
4. **按钮区**：主按钮放在同一侧保持全站顺手，危险按钮离主按钮稍微拉开，避免误点。
5. **没数据时**：告诉用户下一步该干嘛（比如“去编辑资料绑定 OJ 账号”），别只丢四个字“暂无数据”。

## 给新功能开发（含 AI）的速查口诀

> 写新界面遵守 `DESIGN_SYSTEM.md`：按钮用 `AppButton`，颜色用主题变量，字体继承全局，不引第三方 UI 组件库。普通卡片只设 `min-height` 不写死 `height`，超宽表格和热力图在卡片内部滚动。报错一律走 `Toast.stdResponse` 或 `normalizeApiError`，改完测四套主题和手机宽度。

## 以后有空可以继续抽的公共组件

- `AppInput`：统一输入框、多行文本框和下拉框
- `AppModal`：统一弹窗样式
- `AppPagination`：统一分页栏
- 顺手把老页面里残留的旧 `.btn` 逐步换成 `AppButton`
