import {definition} from '../definitions/alarm.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/alarm.js',import.meta.url).href});
