/* Public Delivery Lens renderer: readiness is derived from the Why projection. */
import {renderReadinessLedger} from './readiness-ledger.js';

export function renderDeliveryLens(model, projection, ctx, diff = null){
  return renderReadinessLedger(model, projection, ctx, diff);
}
