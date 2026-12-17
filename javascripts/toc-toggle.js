// 넓은 화면에서 목차 열을 접고 펴는 버튼. 마지막 상태는 localStorage에 저장한다.
(function () {
  var KEY = "toc-hidden";
  var toc = document.querySelector(".md-sidebar--secondary:not([hidden]) .md-nav__list");
  var inner = document.querySelector(".md-content__inner");
  if (!toc || !toc.children.length || !inner) return;

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "toc-toggle";

  function apply(hidden) {
    document.body.classList.toggle("toc-hidden", hidden);
    btn.textContent = hidden ? "☰ 목차 보기" : "☰ 목차 숨기기";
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

  inner.insertBefore(btn, inner.firstChild);
})();
