#!/usr/bin/env bash
# =============================================================================
# .github/scripts/resolve-contract.sh — 跨仓 OpenAPI 契约解析（**唯一实现**）
#
# 背景：前端 src/api/gen/types.ts 是后端 api/openapi/root.yaml 的生成物。GitHub Flow 下
# 特性分支是短期 dev/<主题>，后端仓通常没有同名分支；main 是唯一长期分支，带 api/openapi/。
# 历史实现默认回退到已停用的 refactor/greenfield，短分支会拿到旧契约、CI 必红。
#
# 回退链（按序探测；只有该 ref 上**存在** api/openapi/root.yaml 才会被采用）：
#   1. 显式 --ref / CONTRACT_REF（workflow_dispatch 的 contract_ref 输入）
#   2. 同名分支（PR: GITHUB_HEAD_REF；分支 push / dispatch: GITHUB_REF_NAME）
#   3. main（唯一长期分支；没有契约时不会命中，会在错误里列出）
#   workflow_dispatch 不填 contract_ref 时即走 2→3 自动链；fallback 列表接受逗号/空格分隔。
#
# 输出：
#   - 默认（materialize）模式：把 api/openapi/ 复制到 --dest（默认 .contract），再用
#     与后端生成链一致的 @redocly/cli@2.87.0 bundle 成 <dest>/root.bundle.yaml。
#     目录布局与旧实现一致，workflow 只需把 OPENAPI_BUNDLE 指向 bundle。
#   - --ref-only：只解析 ref / sha，不取回、不 bundle（e2e 要 checkout 整个后端仓时用）。
#   - 设置 GITHUB_OUTPUT 时写出 ref / sha / bundle / contract_dir / repo。
#
# 用法（本地同样可跑，需要 git + npx；本机排障时用 --same-name 模拟分支）：
#   bash .github/scripts/resolve-contract.sh --ref-only
#   bash .github/scripts/resolve-contract.sh --dest .contract
#   bash .github/scripts/resolve-contract.sh --ref-only --same-name w7/ci-arch-fe
#   bash .github/scripts/resolve-contract.sh --ref main --fallbacks "main"   # 验证全失败会红
#
# 失败即红：逐个候选记录「分支不存在 / 契约文件不存在 / fetch 失败」，全部失败时打印
# 完整探测记录并 exit 1；绝不静默退化成「无契约」再让下游报一个含糊的 ENOENT。
# =============================================================================
set -euo pipefail

BACKEND_REPO="${BACKEND_REPO:-Mrldr184/jufe-algo-backend}"
BACKEND_URL="${BACKEND_URL:-https://github.com/${BACKEND_REPO}.git}"
CONTRACT_FILE="api/openapi/root.yaml"
# 与后端生成链同源（backend .github/workflows/ci.yml 的 REDOCLY_CLI）；禁 latest。
REDOCLY_CLI="@redocly/cli@2.87.0"

mode="materialize"
dest=".contract"
explicit_ref="${CONTRACT_REF:-}"
same_name_ref="${CONTRACT_SAME_NAME:-${GITHUB_HEAD_REF:-${GITHUB_REF_NAME:-}}}"
fallbacks="${CONTRACT_FALLBACK_REFS:-main}"
# workflow_dispatch 的 input 用逗号分隔（如 a,b）；本地/HTTP 沿用空格分隔。
fallbacks="${fallbacks//,/ }"

usage() { sed -n '2,31p' "$0"; }

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

while (($# > 0)); do
  case "$1" in
    --ref) explicit_ref="${2:-}"; shift 2 ;;
    --same-name) same_name_ref="${2:-}"; shift 2 ;;
    --fallbacks) fallbacks="${2:-}"; shift 2 ;;
    --dest) dest="${2:-}"; shift 2 ;;
    --ref-only | --no-bundle) mode="ref-only"; shift ;;
    --backend)
      BACKEND_REPO="${2:-}"
      [[ -n "${BACKEND_REPO}" ]] || die "--backend 需要 owner/repo"
      BACKEND_URL="https://github.com/${BACKEND_REPO}.git"
      shift 2
      ;;
    -h | --help) usage; exit 0 ;;
    *) die "未知参数: $1（用 --help 查看用法）" ;;
  esac
done

# --dest 会被 rm -rf，先挡住空值/根目录/上跳路径。
case "${dest}" in
  "" | "/" | "." | "..") die "--dest 非法: '${dest}'" ;;
esac
case "${dest}" in
  *..*) die "--dest 不允许包含 '..': '${dest}'" ;;
esac

declare -a candidates=() probes=()
add_candidate() {
  local ref="$1" existing
  [[ -z "${ref}" ]] && return 0
  for existing in "${candidates[@]}"; do
    [[ "${existing}" == "${ref}" ]] && return 0
  done
  candidates+=("${ref}")
}
add_candidate "${explicit_ref}"
add_candidate "${same_name_ref}"
# fallbacks 是空格分隔的 ref 列表（workflow 只传两个默认值），这里需要按空格拆开。
# shellcheck disable=SC2086
for ref in ${fallbacks}; do
  add_candidate "${ref}"
done
((${#candidates[@]} > 0)) || die "没有可探测的后端 ref（检查 --fallbacks / CONTRACT_FALLBACK_REFS）"

echo "[contract] backend=${BACKEND_REPO}"
echo "[contract] candidates: ${candidates[*]}"
echo "[contract] require: ${CONTRACT_FILE}"

probe_dir="$(mktemp -d)"
cleanup() { rm -rf "${probe_dir}"; }
trap cleanup EXIT
git -C "${probe_dir}" init --quiet --bare

chosen=""
chosen_sha=""
chosen_kind=""
for ref in "${candidates[@]}"; do
  fetch_err="${probe_dir}/fetch.err"
  if ! git -C "${probe_dir}" fetch --quiet --depth=1 --no-tags "${BACKEND_URL}" "refs/heads/${ref}" 2>"${fetch_err}"; then
    err_line="$(head -n 1 "${fetch_err}" 2>/dev/null || true)"
    if grep -qiE "couldn't find remote ref|remote ref.*not found" "${fetch_err}"; then
      probes+=("${ref} -> 分支不存在")
    elif grep -qiE "Authentication failed|Repository not found|could not read Username|terminal prompts disabled" "${fetch_err}"; then
      probes+=("${ref} -> fetch 失败（认证/仓库不可达）: ${err_line}")
    else
      probes+=("${ref} -> fetch 失败: ${err_line}")
    fi
    echo "[contract] probe ${ref}: 不可用（${err_line:-fetch failed}）"
    continue
  fi
  sha="$(git -C "${probe_dir}" rev-parse --verify FETCH_HEAD)"
  if git -C "${probe_dir}" cat-file -e "FETCH_HEAD:${CONTRACT_FILE}" 2>/dev/null; then
    chosen="${ref}"
    chosen_sha="${sha}"
    if [[ "${ref}" == "${explicit_ref}" && -n "${explicit_ref}" ]]; then
      chosen_kind="explicit input"
    elif [[ "${ref}" == "${same_name_ref}" && -n "${same_name_ref}" ]]; then
      chosen_kind="same-name branch"
    else
      chosen_kind="fallback"
    fi
    echo "[contract] probe ${ref}: 命中（${CONTRACT_FILE} 存在）"
    break
  fi
  probes+=("${ref} -> ${CONTRACT_FILE} 不存在")
  echo "[contract] probe ${ref}: 不可用（${CONTRACT_FILE} 不存在）"
done

if [[ -z "${chosen}" ]]; then
  {
    echo ""
    echo "ERROR: 无法解析后端 OpenAPI 契约（不会静默降级为「无契约」）。"
    echo "  backend : ${BACKEND_REPO}"
    echo "  需要文件: ${CONTRACT_FILE}"
    echo "  回退链  : ${candidates[*]}"
    echo "  探测记录:"
    for probe in "${probes[@]}"; do
      echo "    - ${probe}"
    done
    echo ""
    echo "  修复：确认后端仓至少一个候选 ref 含 ${CONTRACT_FILE}；"
    echo "        或在 workflow_dispatch 时显式填写 contract_ref（= 后端分支名）。"
  } >&2
  exit 1
fi

emit_output() {
  local key="$1" value="$2"
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    printf '%s=%s\n' "${key}" "${value}" >>"${GITHUB_OUTPUT}"
  fi
}

emit_output repo "${BACKEND_REPO}"
emit_output ref "${chosen}"
emit_output sha "${chosen_sha}"

echo "[contract] selected: ${BACKEND_REPO}@${chosen} (${chosen_sha:0:12}, ${chosen_kind})"

if [[ "${mode}" == "ref-only" ]]; then
  echo "[contract] ref-only：跳过契约取回与 bundle"
  exit 0
fi

command -v npx >/dev/null 2>&1 || die "需要 npx 运行 ${REDOCLY_CLI}（Node 22）"

extract_dir="$(mktemp -d)"
trap 'rm -rf "${probe_dir}" "${extract_dir}"' EXIT

git -C "${probe_dir}" archive --format=tar FETCH_HEAD -- api/openapi | tar -x -C "${extract_dir}"
[[ -f "${extract_dir}/${CONTRACT_FILE}" ]] || die "取回后找不到 ${CONTRACT_FILE}（${chosen}）"

# 先清空目标再落盘：上一次运行留下的旧契约绝不能被当成这次的结果。
rm -rf "${dest}"
mkdir -p "${dest}"
# 复制 api/ 整棵子树（cp 的目标父目录必须存在；直接写 .../api/openapi 会因缺少 api/ 失败）。
cp -a "${extract_dir}/api" "${dest}/"

bundle="${dest}/root.bundle.yaml"
echo "[contract] bundle ${dest}/${CONTRACT_FILE} -> ${bundle} (${REDOCLY_CLI})"
npx --yes "${REDOCLY_CLI}" bundle "${dest}/${CONTRACT_FILE}" -o "${bundle}"
[[ -s "${bundle}" ]] || die "bundle 产物为空: ${bundle}"

emit_output bundle "${bundle}"
emit_output contract_dir "${dest}/api/openapi"
echo "[contract] bundle ready: ${bundle}"
