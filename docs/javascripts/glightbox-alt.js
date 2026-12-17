// 그림 확대 창의 이미지에 원래 그림의 대체 텍스트를 붙인다(화면 읽기 도구용).
// 확대 창이 만드는 img를 지켜보다가, 같은 주소를 가리키는 a.glightbox 안 그림의 alt를 복사한다.
// (Material은 전역 lightbox 객체를, Zensical은 지역 변수만 쓰므로 DOM 감시로 둘 다 처리한다.)
(function () {
  function copyAlt(img) {
    if (img.alt || !img.src) return;
    var links = document.querySelectorAll("a.glightbox");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if (a.href === img.src) {
        var src = a.querySelector("img");
        if (src && src.alt) img.alt = src.alt;
        return;
      }
    }
  }
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches && root.matches(".gslide img")) copyAlt(root);
    var imgs = root.querySelectorAll ? root.querySelectorAll(".gslide img") : [];
    Array.prototype.forEach.call(imgs, copyAlt);
  }
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      Array.prototype.forEach.call(m.addedNodes, scan);
      if (m.type === "attributes") scan(m.target);
    });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
})();
