import {definition} from '../definitions/wardley.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/wardley.js',import.meta.url).href});
