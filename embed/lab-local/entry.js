import {definition} from '../definitions/lab-local.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/lab-local.js',import.meta.url).href});
