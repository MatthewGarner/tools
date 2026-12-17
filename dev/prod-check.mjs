/* One-shot post-deploy probe (run after every prod confirm — the deploy ritual):
   headers, PWA plumbing, and a real relay round-trip against Upstash. The relay
   is the only piece that can rot invisibly. Usage: node dev/prod-check.mjs */
import {createHash, randomBytes} from 'node:crypto';

const BASE = 'https://tools.matthewgarner.me';
const out = [];
const check = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n);
/* Soft: a served public doc is untidy, not harmful — report, never fail the check. */
const note = (n, ok) => out.push((ok ? 'NOTE ' : 'WARN ') + n);

/* A substring test passed `script-src 'self' 'unsafe-inline'` — the exact loosening it
   was meant to catch (dev/headers.test.mjs pins the served value; this checks what
   production actually returns). */
const scriptSrcIsSelf = csp => (csp || '').split(';').map(d => d.trim())
  .find(d => d.startsWith('script-src')) === "script-src 'self'";

const home = await fetch(BASE + '/');
check('homepage 200', home.status === 200);
check('CSP script-src is exactly self', scriptSrcIsSelf(home.headers.get('content-security-policy')));
check('nosniff', home.headers.get('x-content-type-options') === 'nosniff');
check('sw.js served', (await fetch(BASE + '/sw.js')).status === 200);
check('manifest served', (await fetch(BASE + '/manifest.webmanifest')).status === 200);
for(const path of ['/explore/','/backup/','/lab/','/lab/about.html','/lab/knowledge/','/lab/reframe/','/lab/answers/'])
  check(path+' 200', (await fetch(BASE+path)).status===200);
{
  const door = await (await fetch(BASE + '/')).text();
  check('front door at / has its three groups', ['tools-g0', 'tools-g1', 'tools-g2'].every(id => door.includes(`id="${id}"`)));
}
for(const path of ['/product/','/product']){
  const legacy = await fetch(BASE + path, {redirect: 'manual'});
  check(path + ' redirects to the front door', [301, 302, 307, 308].includes(legacy.status) && new URL(legacy.headers.get('location') ?? '', 'https://x.test').pathname === '/');
}
const labBare=await fetch(BASE+'/lab/knowledge?source=route-check',{redirect:'manual'});
check('Lab bare-path redirect retains query',new URL(labBare.headers.get('location')||'/',BASE).pathname==='/lab/knowledge/'&&new URL(labBare.headers.get('location')||'/',BASE).search==='?source=route-check');
note('ARCHITECTURE.md off the served site (tools)', (await fetch(BASE + '/ARCHITECTURE.md')).status === 404);
check('/DSL.md served (the syntax reference Roadmap hands to an assistant)', (await fetch(BASE + '/DSL.md')).status === 200);

const hex = n => randomBytes(n).toString('hex');
const id = hex(16), key = hex(16);
const call = (m, p, b) => fetch(BASE + '/api/gauge' + p, {method: m,
  headers: b ? {'content-type': 'application/json'} : undefined,
  body: b ? JSON.stringify(b) : undefined});
const created = await call('POST', '', {id, keyHash: createHash('sha256').update(key).digest('hex'), names: false});
check('relay create', created.status === 200);
check('relay responses are explicitly non-cacheable', created.headers.get('cache-control') === 'no-store, max-age=0');
check('relay submit', (await call('PUT', '/' + id + '/response', {participantId: hex(8), values: [50]})).status === 200);
check('relay reveal', (await call('POST', '/' + id + '/reveal', {key})).status === 200);
check('relay cleanup', (await call('POST', '/' + id + '/end', {key})).status === 200);

/* energy origin (fails until the DNS record + Vercel domain exist — that's the point) */
const EBASE = 'https://energy.matthewgarner.me';
try{
  const eh = await fetch(EBASE + '/');
  check('energy homepage 200', eh.status === 200);
  check('energy CSP script-src is exactly self', scriptSrcIsSelf(eh.headers.get('content-security-policy')));
  check('energy sw.js served', (await fetch(EBASE + '/sw.js')).status === 200);
  const em = await (await fetch(EBASE + '/manifest.webmanifest')).json();
  check('energy manifest is the energy app', em.short_name === 'Energy tools');
  check('energy /risk/ 200', (await fetch(EBASE + '/risk/')).status === 200);
  check('energy /cycles/ 200', (await fetch(EBASE + '/cycles/')).status === 200);
  check('energy /frequency/ 200', (await fetch(EBASE + '/frequency/')).status === 200);
  check('energy /merit-order/ 200', (await fetch(EBASE + '/merit-order/')).status === 200);
  { const r = await fetch(EBASE + '/intraday/', {redirect: 'manual'});   // Intraday folded into Merit order, 2026-12
    check('energy /intraday/ redirects to /merit-order/', r.status >= 300 && r.status < 400 && /\/merit-order\/$/.test(r.headers.get('location') || '')); }
  note('ARCHITECTURE.md off the served site (energy)', (await fetch(EBASE + '/ARCHITECTURE.md')).status === 404);
  const red = await fetch('https://tools.matthewgarner.me/energy/', {redirect: 'manual'});
  check('tools /energy/* redirects to energy origin',
    (red.headers.get('location') || '').startsWith(EBASE));
}catch(e){ check('energy origin reachable (DNS live?)', false); }

console.log(out.join('\n'));
process.exit(out.some(r => r.startsWith('FAIL')) ? 1 : 0);
