/* File-name slug: lowercase, runs of non-alphanumerics become '-'. Capped in bytes (file names allow 255, and callers
   add a suffix and extension or join two slugs), cut at a word where there is one, never ending on a hyphen. */
export const SLUG_MAX_BYTES = 80;

export function slugify(s, fallback){
  const slug = (s || fallback).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return capBytes(slug, SLUG_MAX_BYTES) || fallback;
}

function capBytes(slug, max){
  const size = s => new TextEncoder().encode(s).length;
  if(size(slug) <= max) return slug;
  let cut = '';
  for(const ch of slug){ if(size(cut + ch) > max) break; cut += ch; }
  const at = cut.lastIndexOf('-');
  return (slug[cut.length] === '-' || at <= max / 2 ? cut : cut.slice(0, at)).replace(/-+$/, '');
}
