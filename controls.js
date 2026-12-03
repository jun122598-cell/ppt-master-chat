(() => {
  const body = document.body;
  const sidebarSwitch = document.getElementById('sidebar-switch');
  sidebarSwitch.addEventListener('click', () => {
    const collapsed = body.classList.toggle('sidebar-collapsed');
    sidebarSwitch.setAttribute('aria-expanded', String(!collapsed));
    sidebarSwitch.setAttribute('aria-label', collapsed ? '展开侧栏' : '收起侧栏');
    sidebarSwitch.title = sidebarSwitch.getAttribute('aria-label');
  });
  const wrap = document.querySelector('.usage-wrap');
  const button = document.getElementById('usage-button');
  const detail = document.getElementById('usage-detail');
  let pinned = false;
  function show(open) {
    detail.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  function syncUsageExample() {
    pinned = location.hash === '#usage-70';
    show(pinned);
  }
  syncUsageExample();
  window.addEventListener('hashchange', syncUsageExample);
  document.getElementById('sidebar').addEventListener('click', event => {
    if (event.target.closest('#new-chat, .history-item')) {
      pinned = false;
      show(false);
    }
  });
  wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(true); });
  wrap.addEventListener('pointerleave', () => { if (!pinned) show(false); });
  button.addEventListener('focus', () => show(true));
  button.addEventListener('blur', () => { pinned = false; show(false); });
  button.addEventListener('click', () => { pinned = !pinned; show(pinned); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { pinned = false; show(false); }
  });
})();

(() => {
  const viewer = document.getElementById('image-viewer');
  const image = document.getElementById('viewer-image');
  const close = document.getElementById('viewer-close');
  const prev = document.getElementById('viewer-prev');
  const next = document.getElementById('viewer-next');
  const notice = document.getElementById('image-notice');
  let files = [];
  let index = 0;
  let trigger;
  let timeout;
  function notify(text) {
    clearTimeout(timeout);
    notice.textContent = text;
    notice.hidden = false;
    timeout = setTimeout(() => { notice.hidden = true; }, 2600);
  }
  function paint() {
    const file = files[index];
    image.alt = file.name;
    image.src = file.url;
    document.getElementById('viewer-title').textContent = file.name;
    document.getElementById('viewer-count').textContent = (index + 1) + ' / ' + files.length;
    prev.hidden = next.hidden = files.length < 2;
    prev.disabled = index === 0;
    next.disabled = index === files.length - 1;
  }
  function move(step) {
    const candidate = index + step;
    if (candidate < 0 || candidate >= files.length) return;
    index = candidate;
    paint();
  }
  function open(items, at, opener) {
    if (!items[at]) return;
    trigger = opener;
    files = items.slice();
    index = at;
    paint();
    if (!viewer.open) viewer.showModal();
    close.focus({preventScroll: true});
  }
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  close.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', e => {
    if (e.target === viewer || e.target.classList.contains('viewer-stage')) viewer.close();
  });
  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      move(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  viewer.addEventListener('close', () => {
    image.removeAttribute('src');
    files = [];
    if (trigger?.isConnected) trigger.focus({preventScroll: true});
  });
  image.addEventListener('error', () => { if (viewer.open) notify('浏览器无法预览这张图片。'); });
  window.PPTImages = {open, notify};
})();
