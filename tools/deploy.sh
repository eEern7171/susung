#!/bin/bash
# 사이트에 올리기: bash tools/deploy.sh "바뀐 내용"
set -e
cd "$(dirname "$0")/.."
v=$(date +%Y%m%d%H%M%S)
sed -i "s/const VERSION = \"[0-9]*\"/const VERSION = \"$v\"/; s/?v=[0-9]*\"/?v=$v\"/g" index.html
echo "$v" > version.txt
git add -A 2>/dev/null
git commit -q -m "${1:-업데이트}" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git push -q origin main main:gh-pages 2>&1 | grep -v warning || true
for i in $(seq 45); do
  [ "$(curl -s "https://eeern7171.github.io/susung/version.txt?$i" | tr -d '\r\n')" = "$v" ] && echo "반영됨: $v" && exit 0
  sleep 2
done
echo "올렸지만 아직 반영 전: $v"
