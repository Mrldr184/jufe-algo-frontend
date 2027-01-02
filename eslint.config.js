import js from "@eslint/js"
import globals from "globals"
import tseslint from "typescript-eslint"
import vue from "eslint-plugin-vue"

export default [
  {
    // public/** 是原样拷贝的静态资源（含 94KB 油猴构建产物），不参与 ESLint。
    ignores: [
      "dist/**",
      "node_modules/**",
      "coverage/**",
      "*.tsbuildinfo",
      "public/**",
      "packages/userscript/dist/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs["flat/essential"],
  {
    files: ["**/*.{ts,vue}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
        __GIT_HASH__: "readonly",
        __GIT_DATE__: "readonly",
      },
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "vue/multi-word-component-names": "off",
      "vue/no-undef-components": "error",
    },
  },
  {
    // 构建/生成脚本是 Node ESM（scripts/gen-api.mjs 等），需要 Node globals（process/console/…）；
    // 之前的 **/*.{ts,vue} 块只覆盖 ts/vue，导致 .mjs 脚本报 no-undef（W0-16 D2）。
    files: ["scripts/**/*.{mjs,cjs,js}", "packages/**/*.{mjs,cjs,js}", "*.mjs", "*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ["*.config.*", "vite.config.ts"],
    rules: {
      "@typescript-eslint/no-var-requires": "off",
    },
  },

  /*
   * 分层边界（ADR-013 / W1-F01，核心 no-restricted-imports，不引新插件）：
   * - features 之间禁止互相 import（只能走 shared 或自己域内）
   * - pages 只能 import feature 的 index.ts（禁止深挖 feature 内部实现）
   * - 页面/组件禁止直接 fetch / axios（只经 shared/api/client）
   * - 页面禁止直接 import 生成类型（传输转换只在 feature api 层）
   */
  {
    files: ["src/features/**/*.{ts,vue}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*/*", "@/features/*/**"],
              message:
                "禁止深路径引用 feature 内部实现（含本域）：域内用相对路径；跨域只允许 @/features/<domain> 桶。",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/*/index.ts"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    files: ["src/pages/**/*.{ts,vue}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*/*", "@/features/*/*/*"],
              message: "pages 只能 import feature 的 index.ts（@/features/<domain>）。",
            },
            {
              group: ["@/api/gen/types"],
              message: "生成类型只在 feature api 层使用；pages 用领域模型。",
            },
            {
              group: ["axios", "axios/*"],
              message: "禁止直接 axios；统一走 shared/api/client（openapi-fetch）。",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/shared/**/*.{ts,vue}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*", "@/pages/*", "@/app/*"],
              message: "shared 是底层：禁止反向依赖 features/pages/app。",
            },
          ],
        },
      ],
    },
  },
  {
    // 业务代码禁止 any（测试与生成物除外）
    files: ["src/**/*.{ts,vue}"],
    ignores: ["src/api/gen/**", "src/test/**", "src/**/__tests__/**", "src/**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "禁止直接 fetch；统一走 shared/api/client（openapi-fetch）。" },
      ],
    },
  },

  {
    files: ["**/*.vue"],
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
]
