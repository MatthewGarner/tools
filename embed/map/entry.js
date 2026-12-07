import {definition} from '../definitions/map.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/map.js',import.meta.url).href});
