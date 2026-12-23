import {TOOL_DIRS} from './tool-dirs.mjs';
import {LAB_ROUTES} from './suite-pages.mjs';

/* Single source of truth for the two-origin path map. vercel.json's rewrites,
   serve.mjs's emulation and gen-sw's precache lists all derive from this table
   (origins.test.mjs enforces).

   Production facts baked in (2026-07-06):
   - Vercel serves the FILESYSTEM before rewrites: a rewrite whose source path
     collides with a real file never fires. So the tools root trio lives in
     home/ (no root index.html/sw.js/manifest.webmanifest), served back by the
     unconditioned FALLBACK rows — previews (*.vercel.app) match no host and
     get the fallback too, i.e. previews behave as the tools origin.
   - `:path*` does not match the bare trailing-slash URL, so prefix routes
     emit an exact `/x/` row alongside `/x/:path*` (vercelRewrites does this).
   - Deliberately NO catch-all: /assets/* (and tool dirs) resolve unrewritten.
   Every new energy tool adds one prefix row here + the matching vercel.json
   rows (the test prints the exact shape). */
export const ENERGY_HOST = 'energy.matthewgarner.me';
export const TOOLS_HOST = 'tools.matthewgarner.me';
export const EMBED_ROUTES = ['/embed/v1/flow'];

/* Embed pages load their whole module graph through /embed/src/<repo path>, a rewrite to the live file. The
   installed offline cache holds the app's own paths (/rank/engine.js) and never answers from the network, so a
   graph that mixed those with /embed/ files could pair new embed code with old cached modules. No cache entry
   exists under /embed/src/. Static module assets only: never HTML, never a directory. */
export const EMBED_SRC_PREFIX = '/embed/src/';
export const EMBED_SRC_EXTENSIONS = ['js', 'mjs', 'json', 'css', 'svg', 'png', 'webp', 'jpg', 'jpeg', 'woff2'];
export const EMBED_SRC_REWRITE = {source: EMBED_SRC_PREFIX + ':path(.+\\.(?:' + EMBED_SRC_EXTENSIONS.join('|') + '))', destination: '/:path'};
const EMBED_SRC_PATTERN = new RegExp('^' + EMBED_SRC_PREFIX + '(.+\\.(?:' + EMBED_SRC_EXTENSIONS.join('|') + '))$');
/* request path → repo path for the alias, or null when the path is not an alias request */
export function embedSrcPath(p){
  const match = EMBED_SRC_PATTERN.exec(p);
  return match && !match[1].split('/').includes('..') ? '/' + match[1] : null;
}

export const ENERGY_ROUTES = [
  {from: '/risk/', to: '/energy/risk/'},
  {from: '/cycles/', to: '/energy/cycles/'},
  {from: '/frequency/', to: '/energy/frequency/'},
  {from: '/merit-order/', to: '/energy/merit-order/'},
  {from: '/icons/', to: '/energy/icons/'},
  {from: '/', to: '/energy/', exact: true},
  {from: '/sw.js', to: '/energy/sw.js', exact: true},
  {from: '/manifest.webmanifest', to: '/energy/manifest.webmanifest', exact: true},
];

/* the tools origin's (and previews') view of the relocated root trio */
export const SHARED_ROUTES = [
  // Vercel's wildcard capture drops the terminal slash. Explicit page rows
  // preserve directory-index resolution; the broad row handles asset files.
  ...LAB_ROUTES.map(route=>({from:`/lab/${route}/`,to:`/lab/dist/${route}/`,exact:true})),
  {from: '/lab/', to: '/lab/dist/'},
];
export const FALLBACK_ROUTES = [
  ...SHARED_ROUTES,
  {from: '/', to: '/home/', exact: true},   // the front door; /explore/ is the full catalogue and a real directory
  {from: '/sw.js', to: '/home/sw.js', exact: true},
  {from: '/manifest.webmanifest', to: '/home/manifest.webmanifest', exact: true},
];

function applyRoutes(routes, p){
  for(const r of routes){
    if(r.exact){ if(p === r.from) return r.to; }
    else if(p.startsWith(r.from)) return r.to + p.slice(r.from.length);
  }
  return p;
}

/* energy-origin request path → repo path; unmapped paths pass through (/assets/…) */
export function toRepoPath(p){
  const mapped=applyRoutes(ENERGY_ROUTES,p);
  return mapped===p ? applyRoutes(SHARED_ROUTES,p) : mapped;
}

/* tools-origin (and preview) request path → repo path */
export function toToolsPath(p){ return applyRoutes(FALLBACK_ROUTES, p); }

/* repo path → URL as served on the energy origin; null = repo file not exposed
   there (an energy/ file with no route — the precache test will surface it) */
export function toOriginUrl(repo){
  if(!repo.startsWith('/energy/')) return repo;
  for(const r of ENERGY_ROUTES){
    if(r.exact){ if(repo === r.to) return r.from; }
    else if(repo.startsWith(r.to)) return r.from + repo.slice(r.to.length);
  }
  return null;
}

/* the vercel.json rewrite entries the tables imply (test asserts equality):
   host-conditioned energy rows first (prefix routes get an exact `/x/` row
   AND a `/x/:path*` row), then the unconditioned fallback trio */
export function vercelRewrites(){
  const energy = ENERGY_ROUTES.flatMap(r => {
    const has = [{type: 'host', value: ENERGY_HOST}];
    if(r.exact) return [{source: r.from, has, destination: r.to}];
    return [
      {source: r.from, has, destination: r.to},
      {source: r.from + ':path*', has, destination: r.to + ':path*'},
    ];
  });
  const fallback = FALLBACK_ROUTES.flatMap(r => r.exact ? [{source:r.from,destination:r.to}] : [{source:r.from,destination:r.to},{source:r.from+':path*',destination:r.to+':path*'}]);
  return [...energy, EMBED_SRC_REWRITE, ...fallback];
}

/* Energy tool paths (/risk, /cycles, /frequency) are REWRITES, not real
   directories, so Vercel never auto-appends the trailing slash the way it does
   for a real dir like the tools origin's /flow. Without the slash, a page's own
   relative assets — style.css, ./app.js — resolve against the site root and 404
   (the climbing ../../assets/ paths clamp to /assets and survive, which is why
   the page half-renders unstyled with no canvas). Redirect the bare path to the
   canonical trailing-slash form. serve.mjs emulates this; origins.test enforces
   it. Icons is an asset dir, not a page — excluded. */
export function energyRedirectSources(){
  return ENERGY_ROUTES
    .filter(r => !r.exact && r.from !== '/icons/')
    .map(r => r.from.replace(/\/$/, ''));
}

/* Tool directories are physical directories, so Vercel serves `/paths` as the
   page rather than redirecting it to `/paths/`. Relative module and stylesheet
   URLs then resolve at the site root. Canonicalise every bare tool URL before
   that filesystem handling happens; this applies to previews too. */
export function toolRedirectSources(){
  return [...TOOL_DIRS.map(name => '/' + name),'/decisions','/decisions/launch','/decisions/service','/decisions/linked','/decisions/metrics','/decisions/register','/explore','/models','/lab','/backup','/privacy',...LAB_ROUTES.map(name=>'/lab/'+name),...EMBED_ROUTES];
}

/* The old Product index is gone: its tools are on the front door. Both spellings redirect, because
   Vercel matches `/product` and `/product/` as different sources. */
export const PRODUCT_REDIRECT_TARGET = '/';
export function legacyRedirects(){
  return ['/product', '/product/'].map(source => ({source, destination: PRODUCT_REDIRECT_TARGET, permanent: false}));
}

/* Energy tools folded into another: every spelling of the old route goes to the tool that replaced it.
   The browser keeps a link's #fragment across the redirect, so an old shared model arrives with it and the
   new page upgrades it (merit-order/state.js fromIntraday). */
export const RETIRED_ENERGY_ROUTES = [{from: '/intraday', to: '/merit-order/'}];
export function retiredRedirects(){
  return RETIRED_ENERGY_ROUTES.flatMap(({from, to}) => [from, from + '/', from + '/:path*'].map(source => ({
    source, has: [{type: 'host', value: ENERGY_HOST}], destination: to, permanent: false,
  })));
}
/* the retired route a request path falls under, or null (serve.mjs emulates the redirect) */
export function retiredTarget(p){
  const r = RETIRED_ENERGY_ROUTES.find(({from}) => p === from || p.startsWith(from + '/'));
  return r ? r.to : null;
}

export function vercelRedirects(){
  const energy = energyRedirectSources().map(source => ({
    source,
    has: [{type: 'host', value: ENERGY_HOST}],
    destination: source + '/',
    permanent: false,
  }));
  const tools = toolRedirectSources().map(source => ({
    source,
    destination: source + '/',
    permanent: false,
  }));
  return [...energy, ...retiredRedirects(), ...tools, ...legacyRedirects()];
}
