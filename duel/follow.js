/* The order after a choice: every row glides from where it was to its new place, and the option just chosen is tinted
   while it passes over the one it beat. Positions are read as drawn, so a choice made mid-glide carries on from there. */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;   // the gate assets/motion.js uses; that module is 14k
const rows = wrap => [...wrap.querySelectorAll('.orow')], named = row => row.querySelector('.olabel').textContent;   // a list never repeats an option
const GLIDE = {duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)'}, TINT = 1100;

export function captureOrder(wrap, fill){
  const list = wrap.querySelector('.orderlist'), top = list?.getBoundingClientRect().top;
  return {rows: new Map(rows(wrap).map(row => [named(row), row.getBoundingClientRect().top - top])),
    width: fill ? fill.getBoundingClientRect().width : null};
}

export function followOrder(wrap, fill, was, chosen = null){
  if(still()) return;
  const list = wrap.querySelector('.orderlist');
  if(!list) return;
  const top = list.getBoundingClientRect().top;
  const moves = rows(wrap).map(row => ({row, dy: was.rows.get(named(row)) - (row.getBoundingClientRect().top - top)}));
  for(const {row, dy} of moves){
    if(Math.abs(dy) >= 1) row.animate([{transform: 'translateY(' + dy + 'px)'}, {transform: 'none'}], GLIDE);
    if(named(row) !== chosen) continue;
    row.classList.add('chosen');
    row.animate([{backgroundColor: 'var(--chosen)'}, {backgroundColor: 'var(--chosen)', offset: .5}, {backgroundColor: 'var(--bg)'}], TINT)
      .finished.then(() => row.classList.remove('chosen'), () => {});
  }
  if(fill && was.width !== null) fill.animate([{width: was.width + 'px'}, {width: fill.getBoundingClientRect().width + 'px'}], {...GLIDE, duration: 240});
}
