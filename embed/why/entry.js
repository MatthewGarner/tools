import {definition} from '../definitions/why.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/why.js',import.meta.url).href});
