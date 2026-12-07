import {definition} from '../src/embed/definitions/duel.js';
import {mount} from '../src/embed/runtime/mount.js';
mount(definition,undefined,{moduleURL:new URL('../src/embed/definitions/duel.js',import.meta.url).href});
