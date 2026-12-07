/* A quoted source line in a warning is cut to about 60 characters. */
export const QUOTE_MAX = 60;
export function clipText(text, max = QUOTE_MAX){
  if(text.length <= max) return text;
  const word = text.slice(0, max + 1).replace(/\s\S*$/, '');
  return (word.length > max / 2 && word.length <= max ? word : text.slice(0, max)).replace(/[\s,;:.\-–—]+$/, '') + '…';
}
export const clipQuoted = (message, max = QUOTE_MAX) => String(message ?? '').replace(/"([^"\n]*)"|“([^”\n]*)”|`([^`\n]*)`|\[([^\]\n]*)\]/g,
  (all, ...parts) => { const inner = parts.find(x => typeof x === 'string'); return inner.length > max ? all[0] + clipText(inner, max) + all.at(-1) : all; });
