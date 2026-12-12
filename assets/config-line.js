/* One setting line in a tool's source, by the rules in verdict-edit.js: set rewrites the last match (the one the parser
   reads), clear deletes every match, a new line lands after the leading settings (configRe) before the first content line.
   The verdict and the Appearance menu write through it. */
export function setConfigLine(text, key, value, configRe){
  const v = value == null ? '' : String(value).replace(/[\r\n]+/g, ' ').trim();
  const line = key + ': ' + v;
  if(!String(text).trim()) return v ? line : text;
  const lines = String(text).split(/\r?\n/);
  const re = new RegExp('^' + key + '\\s*:', 'i');
  const hits = [];
  for(let i = 0; i < lines.length; i++)
    if(re.test(lines[i].trim())) hits.push(i);
  if(hits.length){
    if(!v){ for(let i = hits.length - 1; i >= 0; i--) lines.splice(hits[i], 1); }
    else {
      /* preserve a trailing comment — the value is the author's, the aside too */
      const old = lines[hits[hits.length - 1]];
      const cm = old.match(/(\s\/\/.*)$/);
      lines[hits[hits.length - 1]] = line + (cm ? cm[1] : '');
    }
    return lines.join('\n');
  }
  if(!v) return text;
  let at = lines.length, last = -1;   // straight after the last leading setting, else before the first content line
  for(let i = 0; i < lines.length; i++){
    const t = lines[i].trim();
    if(!t || t.startsWith('//')) continue;
    if(configRe && configRe.test(t)){ last = i; continue; }
    at = i; break;
  }
  if(last >= 0) at = last + 1;
  lines.splice(at, 0, line);
  return lines.join('\n');
}
