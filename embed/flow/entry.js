import {definition} from '../definitions/flow.js';
import {mount} from '../runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../definitions/flow.js',import.meta.url).href});
