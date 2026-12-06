/* The words on a milestone's card menu, in one place so the browser suites read them from the source. */
export const ROW = {rename: 'Rename…', dates: 'Dates…', duration: 'Duration…', after: 'Comes after…', due: 'Due before…',
  addStart: 'Add actual start…', editStart: 'Edit actual start…', status: 'Status…', lane: 'Lane…',
  addNote: 'Add note…', editNote: 'Edit note…', remove: 'Remove milestone'};
/* the rows for one milestone, in order */
export function menuLabels(it){
  return [ROW.rename, it?.derived ? ROW.duration : ROW.dates, ROW.after,
    ...(it?.status === 'fixed' || it?.status === 'done' ? [] : [ROW.due]),
    ...(it?.status === 'fixed' ? [] : [it?.started != null ? ROW.editStart : ROW.addStart]),
    ROW.status, ROW.lane, it?.note ? ROW.editNote : ROW.addNote, ROW.remove];
}
