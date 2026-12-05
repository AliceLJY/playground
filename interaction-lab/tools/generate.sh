#!/bin/bash
# 生成段：按种子从 kinds.json 抽 N 种，填好 generate-prompt.md，交给 AGY 写进 <轮目录>/candidates/。
# 用法：tools/generate.sh <轮目录> [种子] [N=8]
# 生成者是 AGY（2026-12-06 起；此前是 Codex，12-02 随 GPT 订阅停用）；判官必须换另一个端（见 tools/judge-brief.cjs）。
# 为什么不是 Claude 无头进程：每周任务经 ssh 回连本机跑，那个会话读不到钥匙串，`claude -p` 报 Not logged in（12-06 实测，
#   借 agy-gui-run.sh 的临时图形会话任务也一样）；agy-acp-run.sh 本来就为后台 / ssh 环境处理过登录。
# 环境变量 LAB_GEN_TIMEOUT 改生成时限（默认 3600s）。
set -euo pipefail
LAB="$(cd "$(dirname "$0")/.." && pwd)"
ROUND="${1:?用法: generate.sh <轮目录> [种子] [N]}"; SEED="${2:-$(date +%Y%m%d)}"; N="${3:-8}"
OUT="$ROUND/candidates"; mkdir -p "$OUT"
PROMPT="$ROUND/generate-prompt.filled.md"
node "$LAB/tools/fill-prompt.cjs" "$LAB" "$OUT" "$SEED" "$N" > "$PROMPT"
GATES=()
for s in $(node -e 'const m=require(process.argv[1]);console.log(m.map(x=>x.slug).join(" "))' "$OUT/.plan.json"); do
  GATES+=(-e "$OUT/$s/index.html:1500")
done
cd "$OUT"
exec ~/scripts/agy-acp-run.sh --allow-edits --timeout "${LAB_GEN_TIMEOUT:-3600s}" "${GATES[@]}" -e "$OUT/manifest.json" -p "$(cat "$PROMPT")"
