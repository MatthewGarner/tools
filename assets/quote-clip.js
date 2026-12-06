/* A warning that quotes a source line quotes about 60 characters of it, then an ellipsis, cut on a word where there is one. */
export const QUOTE_MAX = 60;

const QUOTED = /"([^"\n]*)"|“([^”\n]*)”|`([^`\n]*)`|\[([^\]\n]*)\]/g;
const CLOSE = {'"': '"', '“': '”', '`': '`', '[': ']'};

export function clipText(value, max = QUOTE_MAX){
  const text = String(value ?? '');
  if(text.length <= max) return text;
  let cut = text.slice(0, max);
  const at = /\s/.test(text[max]) ? -1 : cut.search(/\s\S*$/);
  if(at > max / 2) cut = cut.slice(0, at);
  return cut.replace(/[\s,;:.\-–—]+$/, '') + '…';
}

export function clipQuoted(message, max = QUOTE_MAX){
  return String(message ?? '').replace(QUOTED, (all, a, b, c, d) => {
    const inner = a ?? b ?? c ?? d;
    return inner.length <= max ? all : all[0] + clipText(inner, max) + CLOSE[all[0]];
  });
}
