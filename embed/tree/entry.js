import {definition} from '../definitions/tree.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/tree.js',import.meta.url).href});
