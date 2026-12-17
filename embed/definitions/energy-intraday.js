/* Intraday ("A day through the stack") was folded into Merit order in December 2026. Articles that
   embed it keep working: its states upgrade to the nearest Merit order day and draw with that view. */
import {meritDefinition} from './energy-merit-order.js';
const v1 = meritDefinition('energy-intraday', 'Intraday storage, now part of Merit order', 'See how storage changes the prices that it trades against.');
v1.status = 'merged';
export const definition = v1;
