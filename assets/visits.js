/* Counts a page visit. Only page footers load this (dev/sync-identity.mjs). Work lives after ? and #, so both stay here. */
(() => {
  const energy = location.hostname === 'energy.matthewgarner.me';
  const off = () => { try { return localStorage.getItem('mg:visits') === 'off'; } catch { return false; } };
  if(!energy && location.hostname !== 'tools.matthewgarner.me' || navigator.globalPrivacyControl || off()) return;
  // One Vercel project serves both addresses, so Energy pages are named by their folder.
  const path = (energy && !/^\/(privacy|backup)\//.test(location.pathname) ? '/energy' : '') + location.pathname;
  const va = window.va = (...args) => (window.vaq ||= []).push(args);
  va('beforeSend', event => off() ? null : {...event, url: location.origin + path});
  va('pageview', {path});
  const script = document.createElement('script');
  script.src = '/_vercel/insights/script.js';
  script.dataset.disableAutoTrack = '1';
  document.head.append(script);
})();
