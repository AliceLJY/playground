#!/bin/bash
# 小橘四点要饭：命令行无界面构建 Web 版，拷进 playground/xiaoju-4am/，并把 C# 源码镜像到 xiaoju-4am/unity/
#   bash build.sh            构建并拷贝
#   DEST=/别的目录 bash build.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJ="$HERE/XiaojuFeed"
UNITY="/Volumes/ColdData/Unity/Editors/6000.3.30f1/Unity.app/Contents/MacOS/Unity"
OUT="$HERE/Builds/web"
DEST="${DEST:-$HOME/Projects/playground/xiaoju-4am}"
STAMP="$(date +%Y%m%d-%H%M%S)"
LOG="$HERE/logs/build-$STAMP.log"
mkdir -p "$HERE/logs" "$HERE/Builds" "$DEST"
# 旧产物挪到外接盘自己的废纸篓
if [ -d "$OUT" ]; then mkdir -p /Volumes/ColdData/.Trashes/501; mv "$OUT" "/Volumes/ColdData/.Trashes/501/xiaoju-web-$STAMP"; fi

echo "[build] $(date '+%H:%M:%S') Unity 构建开始，日志 ${LOG}"
start=$(date +%s)
set +e
"$UNITY" -batchmode -quit -buildTarget WebGL -projectPath "$PROJ" -executeMethod XJBuild.BuildWeb -xjOut "$OUT" -logFile "$LOG"
code=$?
set -e
end=$(date +%s)
echo "[build] Unity 退出码 ${code}，用时 $((end-start)) 秒"
errs=$(grep -c "error CS" "$LOG" || true)
fail=$(grep -c "Build Finished, Result: Failure\|\[XJBuild\] failed\|result=Failed" "$LOG" || true)
echo "[build] 日志里 error CS: ${errs} 条，构建失败标记: ${fail} 条"
grep -E "\[XJBuild\]" "$LOG" | tail -5 || true
if [ "$code" != "0" ] || [ "$errs" != "0" ] || [ "$fail" != "0" ] || [ ! -f "$OUT/index.html" ]; then
  echo "[build] 构建失败，见 ${LOG}"; exit 1
fi

# 拷进 playground：旧的 index.html 和 Build/ 先挪进 ~/.Trash/
TR="$HOME/.Trash/xiaoju-4am-$STAMP"; mkdir -p "$TR"
if [ -f "$DEST/index.html" ]; then mv "$DEST/index.html" "$TR/"; fi
if [ -d "$DEST/Build" ]; then mv "$DEST/Build" "$TR/"; fi
cp "$OUT/index.html" "$DEST/index.html"
cp -R "$OUT/Build" "$DEST/Build"
for extra in TemplateData StreamingAssets; do if [ -d "$OUT/$extra" ]; then echo "[build] 注意：产物里有 ${extra}/，未拷贝"; fi; done

# C# 源码、着色器、网页模板镜像到仓里（只读镜像，改动请在 Unity 工程里改）
M="$DEST/unity"
if [ -d "$M" ]; then mv "$M" "$TR/unity"; fi
mkdir -p "$M/Assets" "$M/Packages" "$M/ProjectSettings"
for d in Scripts Editor Plugins WebGLTemplates; do rsync -a --exclude '*.meta' "$PROJ/Assets/$d" "$M/Assets/"; done
mkdir -p "$M/Assets/Resources/XJ"; rsync -a --exclude '*.meta' "$PROJ/Assets/Resources/XJ/Shaders" "$M/Assets/Resources/XJ/"
cp "$PROJ/Assets/link.xml" "$M/Assets/"
cp "$PROJ/Packages/manifest.json" "$M/Packages/"
cp "$PROJ/ProjectSettings/ProjectVersion.txt" "$M/ProjectSettings/"
cp "$HERE/build.sh" "$M/build.sh"

echo "[build] 产物："
(cd "$DEST" && find index.html Build -type f -exec ls -l {} \; | awk '{printf "  %10d  %s\n", $5, $9}')
du -sh "$DEST/Build" | sed 's/^/[build] Build\/ 合计 /'
echo "[build] 完成"
