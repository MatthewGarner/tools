/* Lines clipped to `maxLines`: the last kept line ends at a word boundary and carries an ellipsis (a word is cut only when
   one word is wider than the line). Returns the lines and whether anything was left out. */
export function clipLines(full, maxLines, fontStr, width, measure){
  const clipped = full.length > maxLines, lines = full.slice(0, maxLines);
  if(clipped){
    const last = lines.length - 1;
    let s = lines[last];
    const fits = t => measure(t + '…', fontStr) <= width;
    if(!fits(s)){
      const words = s.split(' ');
      while(words.length > 1 && !fits(words.join(' '))) words.pop();
      s = words.join(' ');
      while(s.length > 1 && !fits(s)) s = s.slice(0, -1);
    }
    lines[last] = s.replace(/[\s,.;:]+$/, '') + '…';
  }
  return {lines, clipped};
}
