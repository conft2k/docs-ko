# docs-ko

AWS Networking Services 한국어 기술 자료와 번역 자료 사이트(https://docs.nettfc.net)의 소스입니다. [Zensical](https://zensical.org/)(Material for MkDocs의 후속 도구)로 만듭니다. 설정은 `mkdocs.yml`을 그대로 씁니다.

## 로컬 미리보기

```bash
uv venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/zensical serve
```

## 글 추가

1. `templates/article.md` 또는 `templates/translation.md`를 복사해 `docs/articles/` 또는 `docs/translations/` 아래에 둡니다.
2. 내용을 작성합니다.
3. `mkdocs.yml`의 `nav`에 새 글을 추가합니다.
4. 섹션 첫 페이지(`docs/articles/index.md` 또는 `docs/translations/index.md`)의 목록에 새 글 링크를 추가합니다. 첫 글이면 `준비 중` 안내를 목록으로 바꿉니다.
5. `.venv/bin/zensical build -c`가 "No issues found"로 끝나는지 확인합니다.

## 배포

```bash
scripts/deploy.sh
```

스크립트는 최신 `gh-pages`를 가져오고, 이전 빌드를 지운 뒤 새로 빌드합니다. 빌드가 실패하거나 `site/index.html`·`site/CNAME`이 없으면 배포하지 않습니다. `docs/CNAME`이 함께 배포되어 커스텀 도메인이 유지됩니다.

그림 확대(GLightbox 3.3.1, MIT)는 `docs/assets/vendor/glightbox/`에 포함해 외부 CDN 없이 동작합니다.
