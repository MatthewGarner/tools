/* A risk joins the register at its rank: the rows below make room, and the new row arrives tinted, then the tint fades.
   Undo closes the gap the same way. */
import {along, blend, mountChange} from '../assets/change.js';
import {motionStill, scrollPageTo} from '../assets/motion.js';

const ROOM = 320, FADE = 220, TINT = 1500;
const rows = panel => [...panel.querySelectorAll('.register tr[data-id]')];

export function mountArrive(panel){
  const change = mountChange(panel);
  const capture = () => new Map(rows(panel).map(row => [row.dataset.id, row.getBoundingClientRect().top + scrollY]));
  /* a table row cannot be moved in every browser; its cells can */
  const movers = row => getComputedStyle(row).display === 'table-row' ? [...row.children] : [row];
  const slide = (row, dy) => {
    const els = movers(row);
    return {at: row, ms: ROOM, frame: t => { for(const el of els) el.style.transform = `translateY(${dy * (1 - along(t, 0, ROOM))}px)`; },
      end: () => { for(const el of els) el.style.transform = ''; }};
  };
  function arrive(id){
    const list = rows(panel), i = list.findIndex(row => row.dataset.id === id), row = list[i];
    if(!row) return;
    const box = row.getBoundingClientRect();
    if(!motionStill()) change.play([
      ...list.slice(i + 1).map(below => ({...slide(below, -box.height), at: row})),   // all of it waits for the new row to be seen
      {at: row, ms: TINT, frame: t => {
        const gone = along(t, 850, 600);
        row.style.opacity = along(t, 180, FADE);
        row.style.background = blend('color-mix(in srgb, var(--accent) 12%, transparent)', 'transparent', gone);
      }, end: () => { row.style.opacity = row.style.background = ''; }}]);
    if(box.bottom > innerHeight || box.top < 0) scrollPageTo(scrollY + box.top - Math.max(16, (innerHeight - box.height) / 2));
  }
  function follow(was){
    change.play(rows(panel).flatMap(row => {
      const dy = (was.get(row.dataset.id) ?? NaN) - row.getBoundingClientRect().top - scrollY;
      return Math.abs(dy) >= 1 ? [slide(row, dy)] : [];
    }));
  }
  return {capture, arrive, follow};
}
