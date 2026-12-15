/* A newer release has installed and is waiting: open pages keep the release they started on, so the new one
   takes over only once every page of this site is closed (ARCHITECTURE.md). Say that once, quietly; never reload.
   Styled here, from the shared tokens, because not every page loads the shared controls. */
export function show(){
  if(document.getElementById('mg-update')) return;
  const box = document.createElement('div'), text = document.createElement('p'), close = document.createElement('button');
  box.id = 'mg-update'; box.setAttribute('role', 'status');
  close.type = 'button'; close.textContent = 'Dismiss';
  Object.assign(box.style, {position: 'fixed', insetInline: '12px', bottom: 'max(12px, env(safe-area-inset-bottom))', zIndex: '1000', display: 'flex',
    gap: '12px', alignItems: 'center', justifyContent: 'space-between', maxWidth: '640px', margin: '0 auto', padding: '8px 8px 8px 16px',
    background: 'var(--bg, Canvas)', color: 'var(--ink, CanvasText)', border: '1px solid var(--ink, CanvasText)', borderRadius: '0',
    font: '15px/1.4 var(--ui, system-ui, sans-serif)'});
  Object.assign(close.style, {flex: 'none', minHeight: '44px', padding: '0 16px', font: '500 14px/1.2 var(--ui, system-ui, sans-serif)',
    background: 'transparent', color: 'inherit', border: '1px solid var(--border, GrayText)', borderRadius: '0', cursor: 'pointer'});
  text.style.margin = '0';
  box.append(text, close);
  document.body.append(box);
  const pad = document.body.style.paddingBottom;
  // The region is in the page before its words, so a screen reader announces them; then the page makes room for it.
  requestAnimationFrame(() => {
    text.textContent = 'A new version is ready. It loads once every tab of this site is closed and opened again.';
    if(box.isConnected) document.body.style.paddingBottom = box.offsetHeight + 24 + 'px';
  });
  close.addEventListener('click', () => {
    const had = box.contains(document.activeElement);
    box.remove(); document.body.style.paddingBottom = pad;
    if(!had) return;
    // Keyboard focus goes to the page's main content, not to the document.
    const main = document.querySelector('main') || document.body;
    if(!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.focus({preventScroll: true});
  });
}
