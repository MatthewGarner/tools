import {definition} from '../definitions/paths.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/paths.js',import.meta.url).href});
