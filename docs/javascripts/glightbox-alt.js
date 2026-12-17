// 그림 확대 창의 이미지에 원래 그림의 대체 텍스트를 붙인다(화면 읽기 도구용).
// mkdocs-glightbox가 페이지 끝에서 전역 const lightbox를 만들므로 load 이후에 연결한다.
window.addEventListener("load", function () {
  if (typeof lightbox === "undefined" || !lightbox.on) return;
  lightbox.on("slide_after_load", function (data) {
    var trigger = data && data.trigger;
    if (!trigger) {
      var all = document.querySelectorAll("a.glightbox");
      trigger = all[data && data.index];
    }
    var src = trigger && trigger.querySelector("img");
    var img = data && data.slideNode && data.slideNode.querySelector("img");
    if (src && img && src.alt) img.alt = src.alt;
  });
});
