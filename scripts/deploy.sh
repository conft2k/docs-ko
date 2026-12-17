#!/usr/bin/env bash
# 사이트를 Zensical로 새로 빌드하고, 빌드가 성공했을 때만 gh-pages 브랜치에 올린다.
set -euo pipefail
cd "$(dirname "$0")/.."

git fetch origin gh-pages          # 다른 곳에서 먼저 배포했어도 최신 gh-pages 위에 쌓는다
rm -rf site                         # 이전 빌드가 남아 그대로 배포되지 않게 지운다
.venv/bin/zensical build -c
test -f site/index.html
grep -qx 'docs.nettfc.net' site/CNAME
.venv/bin/ghp-import -n -p -m "사이트 배포: $(git rev-parse --short HEAD)" site
