// 그림 확대 창의 이미지에 원래 그림의 대체 텍스트를 붙인다(화면 읽기 도구용).
// GLightbox는 링크의 data-alt를 슬라이드 img의 alt로 쓰므로, 초기화 전에 각 링크에 채워 둔다.
(function () {
  var links = document.querySelectorAll("a.glightbox");
  Array.prototype.forEach.call(links, function (a) {
    var img = a.querySelector("img");
    if (img && img.alt && !a.hasAttribute("data-alt")) a.setAttribute("data-alt", img.alt);
  });
})();
