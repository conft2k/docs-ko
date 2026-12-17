// 헤더 왼쪽에 메뉴 버튼을 넣고, 사이트 내비게이션으로 드롭다운 패널을 만든다.
(function () {
  var header = document.querySelector(".md-header__inner");
  var list = document.querySelector(".md-nav--primary > .md-nav__list");
  if (!header || !list || document.querySelector(".tn-menu")) return;

  var here = location.pathname.replace(/index\.html$/, "");
  function isCurrent(a) {
    return new URL(a.href, location.href).pathname.replace(/index\.html$/, "") === here;
  }
  function makeLink(a, cls) {
    var link = document.createElement("a");
    link.href = a.getAttribute("href");
    link.className = cls;
    link.textContent = a.textContent.trim();
    if (isCurrent(a)) link.setAttribute("aria-current", "page");
    return link;
  }

  var wrap = document.createElement("div");
  wrap.className = "tn-menu";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tn-menu__btn";
  btn.setAttribute("aria-label", "메뉴 열기");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "tn-menu-panel");
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  var panel = document.createElement("nav");
  panel.id = "tn-menu-panel";
  panel.className = "tn-menu__panel";
  panel.setAttribute("aria-label", "사이트 메뉴");
  panel.hidden = true;
  var ul = document.createElement("ul");

  Array.prototype.forEach.call(list.children, function (li) {
    var top = li.querySelector(":scope > a.md-nav__link, :scope > .md-nav__container > a.md-nav__link");
    if (!top) return;
    var item = document.createElement("li");
    item.appendChild(makeLink(top, "tn-menu__link"));
    var subs = li.querySelectorAll(":scope > nav > .md-nav__list > .md-nav__item > a.md-nav__link");
    if (subs.length) {
      var sub = document.createElement("ul");
      Array.prototype.forEach.call(subs, function (a) {
        var s = document.createElement("li");
        s.appendChild(makeLink(a, "tn-menu__link tn-menu__link--sub"));
        sub.appendChild(s);
      });
      item.appendChild(sub);
    }
    ul.appendChild(item);
  });
  panel.appendChild(ul);

  // 좁은 화면(60em 미만)에서는 목차 열이 없으므로 이 글의 목차를 메뉴에 함께 넣는다.
  var toc = document.querySelectorAll(
    ".md-sidebar--secondary .md-nav--secondary > .md-nav__list > .md-nav__item > a.md-nav__link"
  );
  if (toc.length) {
    var tocBox = document.createElement("div");
    tocBox.className = "tn-menu__toc";
    var tocTitle = document.createElement("p");
    tocTitle.className = "tn-menu__heading";
    tocTitle.textContent = "이 글의 목차";
    var tocList = document.createElement("ul");
    Array.prototype.forEach.call(toc, function (a) {
      var li = document.createElement("li");
      var link = document.createElement("a");
      link.href = a.getAttribute("href");
      link.className = "tn-menu__link tn-menu__link--sub";
      link.textContent = a.textContent.trim();
      li.appendChild(link);
      tocList.appendChild(li);
    });
    tocBox.appendChild(tocTitle);
    tocBox.appendChild(tocList);
    panel.appendChild(tocBox);
  }
  wrap.appendChild(btn);
  wrap.appendChild(panel);
  header.insertBefore(wrap, header.firstChild);
  // 메뉴가 준비된 뒤에만 Material 기본 햄버거와 내비게이션 열을 숨긴다(스크립트 실패 시 기본 메뉴 유지).
  document.body.classList.add("tn-menu-ready");

  function setOpen(open) {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  }
  btn.addEventListener("click", function () { setOpen(panel.hidden); });
  document.addEventListener("click", function (e) {
    if (!panel.hidden && !wrap.contains(e.target)) setOpen(false);
  });
  // 포커스가 메뉴 밖으로 나가면(검색 단축키, Tab 이동) 포커스를 옮기지 않고 닫는다.
  document.addEventListener("focusin", function (e) {
    if (!panel.hidden && !wrap.contains(e.target)) setOpen(false);
  });
  panel.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });
  wrap.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { setOpen(false); btn.focus(); }
  });
})();
