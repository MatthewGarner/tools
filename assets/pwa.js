/* Service-worker registration (a file, not inline, so the CSP can stay strict). A waiting release is announced, never forced. */
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(r=>{if(!r)return;
const t=()=>navigator.serviceWorker.controller&&import('./update-notice.js').then(m=>m.show(),()=>{});
const w=i=>i&&i.addEventListener('statechange',()=>i.state=='installed'&&t());if(r.waiting)t();w(r.installing);r.addEventListener('updatefound',()=>w(r.installing))},()=>{});
