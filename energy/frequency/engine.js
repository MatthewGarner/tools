// energy/frequency/engine.js
/* Pure single-bus System Frequency Response (SFR) model. Deterministic.
   Units: power GW, energy/inertia GVA·s (≈GW·s), frequency Hz, time s.
   Swing equation:  2·E_eff/F0 · dΔf/dt = −trip + P_gov + P_dr + P_dm + P_dc + P_ufls − D·Δf
   Constants are ILLUSTRATIVE (the toy teaches shape); pinned by the swing
   identity and the degenerate cases, not by any real-grid dataset. */

export const F0 = 50;                       // nominal frequency, Hz

export const GOV_GAIN = 5;                  // GW/Hz — aggregate primary-response droop gain
export const GOV_TAU = 5;                   // s — primary response lag (≈full by 2·τ = 10 s)
export const HEADROOM_PER_GVAS = 0.012;     // GW primary headroom per GVA·s (couples to synchronous plant)
export const GFM_GVAS_PER_GW = 20;          // grid-forming virtual-inertia soft cap per GW of battery

/* NESO's three Dynamic response services (Response Service Terms Schedule 2).
   Envelope: deadband ±0.015 Hz → (optional shallow segment to breakpoint
   fa/ra) → steep segment to saturation fs (100%), then flat. DR is pre-fault,
   slow and single-slope. DM is pre-fault, fast and two-slope (5% at 0.1 Hz, then
   steep to full at 0.2 Hz). DC is post-fault, fast and two-slope (5% at 0.2 Hz,
   then steep to full at 0.5 Hz). `delay`/`tau` set the first-order-lag arrival:
   DR ≈full by 10 s, DM ≈full by 1 s, DC ≈full by 1 s. */
export const DEADBAND = 0.015;              // Hz — deadband near nominal, all services
export const DR = {fs: 0.2, fa: null, ra: 0, delay: 2.0, tau: 2.7};
export const DM = {fs: 0.2, fa: 0.1, ra: 0.05, delay: 0.5, tau: 0.2};
export const DC = {fs: 0.5, fa: 0.2, ra: 0.05, delay: 0.5, tau: 0.2};

/* Low frequency demand disconnection: the Grid Code, Connection Conditions, Table CC.A.5.5.1a (Issue 6 Revision 32,
   19 May 2025; ECC.A.5.5.1a is the same). The NGET column, England and Wales: shares of that area's demand, 60% in all.
   The Scottish areas cut 40% in four stages from 48.6 or 48.5 Hz; this one-frequency model applies the NGET column to all demand. */
export const UFLS_STAGES = [
  {f: 48.8, shed: 0.05}, {f: 48.75, shed: 0.05}, {f: 48.7, shed: 0.10},
  {f: 48.6, shed: 0.075}, {f: 48.5, shed: 0.075}, {f: 48.4, shed: 0.075},
  {f: 48.2, shed: 0.075}, {f: 48.0, shed: 0.05}, {f: 47.8, shed: 0.05},
];

/* Ofgem, "Frequency Risk and Control Report 2025 Authority Decision" (28 May 2026): secure all BMU-only
   events "to keep resulting frequency deviations within 49.2 Hz and 50.5 Hz". */
export const LIMIT_HZ = 49.2;
/* the label's name for that source: the report's abbreviation. The Frequency Risk and Control Report 2025
   policy was approved by Ofgem (the Authority Decision quoted above), so the label does
   not call it Ofgem's. The quote says deviations are kept "within 49.2 Hz and 50.5 Hz"; it does not call 49.2 an
   operational or statutory limit. */
export const LIMIT_SOURCE_SHORT = 'FRCR';

/* ENA Engineering Recommendation G99: loss-of-mains RoCoF protection at 1 Hz/s (0.5 s delay). Not modelled. */
export const LOM_ROCOF = 1;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function effectiveInertia(eSync, eGfmReq, battMW){
  const cap = GFM_GVAS_PER_GW * battMW;
  return eSync + clamp(eGfmReq, 0, cap);
}
export function govHeadroom(eSync){ return HEADROOM_PER_GVAS * eSync; }        // GW
export function dampingCoeff(load, dampingPu){ return dampingPu * load / F0; } // GW/Hz
export function rocof(trip, eEff){ return trip * F0 / (2 * eEff); }            // Hz/s magnitude

/* Envelope fraction (0..1) of a service's contracted MW delivered at
   deviation magnitude d (Hz). Below DEADBAND: 0. Single-slope services
   (fa == null, i.e. DR) ramp linearly DEADBAND→fs reaching 1.0 at fs.
   Two-slope services (DM, DC) ramp DEADBAND→fa reaching ra, then fa→fs
   reaching 1.0; clamps to 1.0 beyond fs either way. */
export function serviceEnv(d, svc){
  if(d <= DEADBAND) return 0;
  if(svc.fa == null){
    return clamp((d - DEADBAND) / (svc.fs - DEADBAND), 0, 1);
  }
  if(d <= svc.fa){
    return clamp((d - DEADBAND) / (svc.fa - DEADBAND), 0, 1) * svc.ra;
  }
  return svc.ra + clamp((d - svc.fa) / (svc.fs - svc.fa), 0, 1) * (1 - svc.ra);
}

/* A service's target power (GW) for a signed deviation df (Hz) and its
   contracted MW (GW) volume. These are the LOW (under-frequency) services:
   they inject power only when frequency is BELOW nominal (df < 0). Above
   nominal they deliver zero — the High-direction service (which would absorb)
   is not modelled here, since the toy fires an under-frequency event. Using
   |df| would keep injecting above nominal, a positive feedback that spikes
   frequency when a slow service (DR) arrives after the recovery has turned. */
export function serviceResponse(df, mw, svc){
  return df < 0 ? mw * serviceEnv(-df, svc) : 0;
}

/* Forward-Euler integration of the swing equation. dt=10 ms over 30 s.
   UFLS closes the loop: a breached stage disconnects load = a positive
   power step that re-enters the balance and arrests the fall.
   p.parts (optional): return the responses at each integration step as
   `parts` (GW, Float64Arrays): gov, dr, dm, dc, ufls, damp, and the power the spinning mass gives
   up (inertia = trip − the rest), so the parts always sum to the trip. */
export function simulate(p){
  const dt = p.dt ?? 0.01, tEnd = p.tEnd ?? 30;
  const load = p.load ?? 30;
  const eEff = effectiveInertia(p.eSync, p.eGfm ?? 0, p.battMW ?? 0);
  const headroom = govHeadroom(p.eSync);
  const D = dampingCoeff(load, p.dampingPu ?? 1.5);
  const drMw = p.drMw ?? 0, dmMw = p.dmMw ?? 0, dcMw = p.dcMw ?? 0;

  let df = 0, pGov = 0, pDR = 0, pDM = 0, pDC = 0, pUfls = 0, shedIdx = 0, shedTotal = 0;
  const t = [], f = [], shed = [];
  let nadir = {f: F0, t: 0};
  const steps = Math.round(tEnd / dt);
  const parts = p.parts ? Object.fromEntries(['gov', 'dr', 'dm', 'dc', 'ufls', 'damp', 'inertia'].map(k => [k, new Float64Array(steps + 1)])) : null;

  for(let k = 0; k <= steps; k++){
    const time = k * dt;
    const freq = F0 + df;
    t.push(time); f.push(freq);
    if(freq < nadir.f) nadir = {f: freq, t: time};

    // UFLS: trip every stage now breached, in order (positive power step)
    while(shedIdx < UFLS_STAGES.length && freq <= UFLS_STAGES[shedIdx].f){
      const s = UFLS_STAGES[shedIdx];
      pUfls += s.shed * load; shedTotal += s.shed;
      shed.push({f: s.f, t: time, shed: s.shed});
      shedIdx++;
    }

    const govTarget = Math.min(headroom, Math.max(0, GOV_GAIN * (-df)));
    pGov += (govTarget - pGov) * dt / GOV_TAU;
    const drTarget = time >= DR.delay ? serviceResponse(df, drMw, DR) : 0;
    pDR += (drTarget - pDR) * dt / DR.tau;
    const dmTarget = time >= DM.delay ? serviceResponse(df, dmMw, DM) : 0;
    pDM += (dmTarget - pDM) * dt / DM.tau;
    const dcTarget = time >= DC.delay ? serviceResponse(df, dcMw, DC) : 0;
    pDC += (dcTarget - pDC) * dt / DC.tau;
    const pDamp = -D * df;

    const pNet = -p.trip + pGov + pDR + pDM + pDC + pUfls + pDamp;
    if(parts){
      parts.gov[k] = pGov; parts.dr[k] = pDR; parts.dm[k] = pDM; parts.dc[k] = pDC; parts.ufls[k] = pUfls; parts.damp[k] = pDamp;
      parts.inertia[k] = p.trip - (pGov + pDR + pDM + pDC + pUfls + pDamp);
    }
    df += (pNet * F0 / (2 * eEff)) * dt;
  }

  return {
    t, f, eEff,
    rocof: rocof(p.trip, eEff),   // analytic initial magnitude (matches identity)
    nadir, settle: F0 + df,
    shed, shedTotal, shedOccurred: shed.length > 0,
    ...(parts ? {parts} : {}),
  };
}

/* THE formatter for every Hz and Hz/s figure the page prints (the figures, the picture and
   the exports). Rounds the decimal value half-up: 0.075 -> "0.08", where toFixed(2) said "0.07". */
export const fmtHz = v => (Math.round(v * 100 + 1e-7) / 100).toFixed(2);
