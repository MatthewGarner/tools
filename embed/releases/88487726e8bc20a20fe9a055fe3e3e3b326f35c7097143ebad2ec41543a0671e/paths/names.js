/* Lookups keyed by a name the author typed. A decision may be called "constructor" (and a
   document can name anything), so no such lookup may use a plain object: it would answer for
   Object.prototype's own properties. Build these maps with nameMap(); read an object that might
   be a plain one through own(). */

export function nameMap(entries = []){
  const out = Object.create(null);
  for(const [key, value] of entries) out[key] = value;
  return out;
}

/* the one title an untitled plan carries in every view and export */
export const UNTITLED = 'Untitled paths';

export const hasOwn = (object, key) => object != null && Object.prototype.hasOwnProperty.call(object, key);

/* the value stored under `key` on the object itself, never one inherited from a prototype */
export const own = (object, key) => hasOwn(object, key) ? object[key] : undefined;

/* a copy that is still prototype-free (an object spread would hand back a plain object) */
export const cloneNames = object => Object.assign(Object.create(null), object);

/* Markdown: one escaping rule, identical in Bets, Tree and Paths (each keeps its own copy): a backslash before each of
   \ | * _ ` [ ] < >, a newline as a space, and no HTML entities. */
export const mdEscape = value => String(value == null ? '—' : value).replace(/\r?\n/g, ' ').replace(/[\\|*_`[\]<>]/g, '\\$&');

/* How a decision is named to a reader, in every view and sentence: its name with the hyphens as
   spaces and a capital first letter ("bm-registration" reads "Bm registration"). The question is
   never substituted for it: the question sentence belongs in the inspector and the dossiers, and a
   diamond, chip or crumb carries the short name (render-tree.test.mjs pins that). `subject` is a
   decision, a condition term, or just a name. */
export function displayName(subject, fallback = 'Decision'){
  const object = subject !== null && typeof subject === 'object' ? subject : {name:subject};
  const text = String(object.name || object.key || '').replace(/[-_\s]+/g, ' ').trim() || fallback;
  return text[0].toUpperCase() + text.slice(1);
}
