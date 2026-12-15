/* Service-worker registration (a file, not inline, so the CSP can stay strict). A waiting release is announced, never forced. */
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(r=>{if(!r)return;
const t=()=>navigator.serviceWorker.controller&&import('./update-notice.js').then(m=>m.show(),()=>{});
if(r.waiting)t();r.addEventListener('updatefound',()=>{const w=r.installing;w&&w.addEventListener('statechange',()=>w.state=='installed'&&t())})},()=>{});
