// Start only the requested grammar while the guide downloads its examples.
// Invalid fragments follow the guide's normal fallback. They can never
// supply a module path. The full guide owns rendering and failure recovery.
import {allFigures} from './gallery-index.js';
import {loadGuide} from './guide-preview.js';

const name=location.hash.slice(1);
const tool=allFigures.includes(name)?name:allFigures[0];
loadGuide(tool).catch(()=>{});
