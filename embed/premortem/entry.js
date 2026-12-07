import {definition} from '../definitions/premortem.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/premortem.js',import.meta.url).href});
