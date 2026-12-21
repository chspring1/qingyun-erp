#!/usr/bin/env bash
# 一键推送：在任意位置运行 "bash /path/to/push.sh [提交信息]" 即可
set -e
cd "$(dirname "$0")"

MSG="${1:-更新: $(date '+%Y-%m-%d %H:%M')}"

git add -A
if git diff --cached --quiet; then
  echo "[push] 没有待提交的变更，直接推送..."
else
  git commit -m "$MSG"
fi

echo "[push] 推送到 origin/main ..."
git push -u origin main
echo "[push] 完成"
