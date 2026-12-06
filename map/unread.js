/* Lines the parser made nothing of (a label with no position or field), for the "not read" line. From the model; 1-based. */
export const unreadLines = model => model.items.filter(it => it.x === null && !it.fields.length).map(it => it.srcLine + 1);
