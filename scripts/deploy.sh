#!/usr/bin/env bash
# 사이트를 Zensical로 새로 빌드하고, 빌드가 성공했을 때만 gh-pages 브랜치에 올린다.
set -euo pipefail
# CDPATH가 다른 폴더를 고르지 않도록 스크립트가 있는 저장소의 절대 경로로 이동한다.
ROOT=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd -- "$ROOT"

# 다른 곳에서 먼저 배포했어도 최신 gh-pages 위에 쌓도록 추적 브랜치를 명시적으로 갱신한다.
git fetch origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages
rm -rf site                         # 이전 빌드가 남아 그대로 배포되지 않게 지운다
.venv/bin/zensical build -c
test -f site/index.html
# CNAME 파일 전체가 운영 도메인 한 줄인지 확인한다.
if [ "$(cat site/CNAME)" != "docs.nettfc.net" ]; then
  echo "site/CNAME이 docs.nettfc.net 한 줄이 아닙니다. 배포하지 않습니다." >&2
  exit 1
fi
.venv/bin/ghp-import -n -p -m "사이트 배포: $(git rev-parse --short HEAD)" site
