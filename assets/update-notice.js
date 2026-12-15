/* A newer release has installed and is waiting: open pages keep the release they started on, so the new one
   takes over only once every page of this site is closed (ARCHITECTURE.md). Say that once, quietly; never reload. */
export function show(){
  if(document.getElementById('mg-update')) return;
  const box = document.createElement('div'), text = document.createElement('p'), close = document.createElement('button');
  box.id = 'mg-update'; box.setAttribute('role', 'status');
  text.textContent = 'An update is ready. Save anything you are working on, close every tab of this site, then reopen it.';
  close.type = 'button'; close.textContent = 'Dismiss'; close.className = 'btn';
  close.addEventListener('click', () => box.remove());
  Object.assign(box.style, {position: 'fixed', insetInline: '12px', bottom: 'max(12px, env(safe-area-inset-bottom))', zIndex: '1000', display: 'flex',
    gap: '12px', alignItems: 'center', justifyContent: 'space-between', maxWidth: '640px', margin: '0 auto', padding: '10px 12px 10px 16px',
    background: 'var(--card, Canvas)', color: 'var(--ink, CanvasText)', border: '1px solid var(--border, GrayText)', borderRadius: '6px',
    font: '15px/1.4 var(--ui, system-ui, sans-serif)', boxShadow: '0 4px 16px rgb(0 0 0 / .14)'});
  text.style.margin = '0';
  box.append(text, close);
  document.body.append(box);
}
