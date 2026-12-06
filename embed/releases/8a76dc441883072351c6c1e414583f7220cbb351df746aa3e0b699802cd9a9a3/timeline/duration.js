/* One duration formatter for every Timeline surface. A whole number of weeks
   prints as weeks; otherwise under 28 days prints days; otherwise the nearest whole
   week. Zero is "0 days", and no non-zero duration ever prints as zero. Sign is the
   caller's: pass the size. */
export function duration(days){
  const a = Math.abs(Math.round(days));
  if(a === 0) return '0 days';
  if(a % 7 === 0) return (a / 7) + (a === 7 ? ' week' : ' weeks');
  if(a < 28) return a + (a === 1 ? ' day' : ' days');
  const w = Math.round(a / 7);
  return w + (w === 1 ? ' week' : ' weeks');
}
/* A written duration range in words, the way it was written: "6 to 8 weeks", "1.5 weeks", "10 days to 3 weeks". */
export function takesText(takes){
  const w = takes.written;
  if(!w) return duration(takes.p50) + (takes.single ? '' : ' to ' + duration(takes.p90));
  const word = (n, u) => (u === 'w' ? 'week' : 'day') + (n === 1 ? '' : 's');
  const a = w.n50 + ' ' + word(w.n50, w.u50), b = w.n90 + ' ' + word(w.n90, w.u90);
  if(takes.single) return a;
  return (w.u50 === w.u90 ? String(w.n50) : a) + ' to ' + b;
}
