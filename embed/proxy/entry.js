import {definition} from '../definitions/proxy.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/proxy.js',import.meta.url).href});
