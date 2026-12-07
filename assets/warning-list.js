import {renderWarningList as list} from './app-common.js';
import {clipQuoted} from './input-clip.js';
export const renderWarningList = (el, ws) => list(el, ws.map(w => clipQuoted(w)));
