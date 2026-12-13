#!/bin/bash
# 判官段：生成判官输入 → 交给 Kimi（只读，最后只写 scores.json）→ 校验每一分的出处。
# 用法：tools/judge.sh <轮目录> <审美账.md> <制作意见账.md> [history.json]
# 判官不能是生成者（AGY；旧轮次是 Codex）。Kimi 失败或打分没过校验就直接失败退出，由每周脚本报警；同一天重跑是安全的。
# 2026-12-13 起没有第二判官：原来的兜底 Grok 随退订停用，AGY 是生成者不能自己判自己。
set -euo pipefail
LAB="$(cd "$(dirname "$0")/.." && pwd)"
ROUND="$(cd "${1:?用法: judge.sh <轮目录> <审美账> <制作意见账> [history]}" && pwd)"
node "$LAB/tools/judge-brief.cjs" "$ROUND" "$2" "$3" "${4:-}" > "$ROUND/judge-brief.md"
if ~/scripts/kimi-run.sh -C "$ROUND" -t 300 -T 1800 -e "$ROUND/scores.json:200" \
  "读 $ROUND/judge-brief.md，严格照里面的要求当判官：逐个打开每个候选的联系表和首帧图片、读源码，打分后把结果写进 $ROUND/scores.json。除了这个文件不要改任何东西。" \
  && node "$LAB/tools/validate-scores.cjs" "$ROUND"; then
  exit 0
fi
echo "Kimi 判官没成（撞额度、超时或打分没过校验），没有第二判官，这一轮停在这里" >&2
[ -f "$ROUND/scores.json" ] && mv "$ROUND/scores.json" "$ROUND/scores.kimi-rejected.json"
exit 1
