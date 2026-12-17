// 넓은 화면에서 목차 열을 접고 펴는 버튼. 본문 카드의 왼쪽 경계선 가운데에 둔다.
// 마지막 상태는 localStorage에 저장한다.
(function () {
  var KEY = "toc-hidden";
  var toc = document.querySelector(".md-sidebar--secondary:not([hidden]) .md-nav__list");
  var content = document.querySelector(".md-content");
  if (!toc || !toc.children.length || !content) return;

  var rail = document.createElement("div");
  rail.className = "toc-rail";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "toc-toggle";
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M14.5 6.5 9 12l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  rail.appendChild(btn);

  function apply(hidden) {
    document.body.classList.toggle("toc-hidden", hidden);
    var label = hidden ? "목차 보기" : "목차 숨기기";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.setAttribute("aria-expanded", String(!hidden));
  }

  var saved = false;
  try { saved = localStorage.getItem(KEY) === "1"; } catch (e) {}
  apply(saved);

  btn.addEventListener("click", function () {
    var hidden = !document.body.classList.contains("toc-hidden");
    apply(hidden);
    try { localStorage.setItem(KEY, hidden ? "1" : "0"); } catch (e) {}
  });

  content.insertBefore(rail, content.firstChild);
})();
