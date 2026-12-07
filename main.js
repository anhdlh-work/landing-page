// Nhân bản các phần tử placeholder (thẻ khuyến mãi, banner) theo data-repeat
document.querySelectorAll('[data-repeat]').forEach((el) => {
  const track = el.matches('.carousel__track') ? el : el.querySelector('.promo__track');
  const tpl = track.firstElementChild;
  const n = Number(el.dataset.repeat) || 1;
  for (let i = 1; i < n; i++) track.appendChild(tpl.cloneNode(true));
});

// Kéo bằng chuột để cuộn ngang (cảm ứng đã cuộn sẵn nên chỉ xử lý chuột)
function enableDragScroll(el) {
  let startX = 0, startLeft = 0, dragging = false, moved = false;

  el.addEventListener('dragstart', (e) => e.preventDefault()); // chặn kéo ảnh/link mặc định

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragging = true; moved = false;
    startX = e.clientX; startLeft = el.scrollLeft;
  });

  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) < 5) return; // ngưỡng nhỏ để vẫn bấm được link
    if (!moved) {
      moved = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('is-dragging');
      // Tắt snap + cuộn mượt trong lúc kéo để vị trí bám theo chuột ngay lập tức.
      el.style.scrollSnapType = 'none';
      el.style.scrollBehavior = 'auto';
    }
    el.scrollLeft = startLeft - dx;
  });

  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    if (!moved) return;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    el.classList.remove('is-dragging');
    // Cuộn mượt tới thẻ gần nhất, rồi bật lại snap khi đã tới nơi.
    const track = el.matches('.promo') ? el.firstElementChild : el;
    const items = Array.from(track.children);
    const base = items[0].offsetLeft;
    const max = el.scrollWidth - el.clientWidth;
    const target = items
      .map((it) => Math.min(it.offsetLeft - base, max))
      .reduce((best, x) => (Math.abs(x - el.scrollLeft) < Math.abs(best - el.scrollLeft) ? x : best), 0);
    el.style.scrollBehavior = '';
    el.scrollTo({ left: target, behavior: 'smooth' });
    setTimeout(() => { el.style.scrollSnapType = ''; }, 400);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // Vừa kéo xong thì không tính là bấm vào banner/thẻ.
  el.addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
  }, true);
}

document.querySelectorAll('.carousel__track, .promo').forEach(enableDragScroll);

// Banner carousel: chấm chỉ báo đồng bộ với vị trí cuộn
(function initCarousel() {
  const track = document.querySelector('.carousel__track');
  const dotsWrap = document.querySelector('.carousel__dots');
  if (!track || !dotsWrap) return;

  const slides = Array.from(track.children);
  let dots = [];

  function pageCount() {
    const max = track.scrollWidth - track.clientWidth;
    if (max <= 0) return 1;
    const step = slides[0].offsetWidth + 16;
    return Math.min(slides.length, Math.ceil(max / step) + 1);
  }

  function render() {
    const count = pageCount();
    dotsWrap.innerHTML = '';
    dots = [];
    for (let i = 0; i < count; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', `Banner ${i + 1}`);
      b.addEventListener('click', () => {
        track.scrollTo({ left: slides[i].offsetLeft - slides[0].offsetLeft });
      });
      dotsWrap.appendChild(b);
      dots.push(b);
    }
    dotsWrap.hidden = count < 2;
    update();
  }

  function update() {
    const max = track.scrollWidth - track.clientWidth;
    const step = slides[0].offsetWidth + 16;
    let idx = Math.round(track.scrollLeft / step);
    if (track.scrollLeft >= max - 2) idx = dots.length - 1;
    dots.forEach((d, i) => d.setAttribute('aria-selected', String(i === idx)));
  }

  track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  window.addEventListener('resize', render);
  render();

  // Tự động chuyển banner mỗi 5 giây (dừng khi người dùng hover)
  let paused = false;
  track.addEventListener('mouseenter', () => (paused = true));
  track.addEventListener('mouseleave', () => (paused = false));
  setInterval(() => {
    if (paused || dots.length < 2) return;
    const cur = dots.findIndex((d) => d.getAttribute('aria-selected') === 'true');
    const next = (cur + 1) % dots.length;
    track.scrollTo({ left: slides[next].offsetLeft - slides[0].offsetLeft });
  }, 5000);
})();
