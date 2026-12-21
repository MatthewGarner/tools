/* Each renderer owns a face. Resolve it afresh at the start of every drawing
   so a reader rendering several figures never borrows another one's type. */
import {txt as svgTxt} from './svg.js';
import {faces, isNumberLabel, portableMeasure} from './typography.js';

export function createFace(defaults){
  const {sans, serif = sans, mono = "ui-monospace,'SF Mono',Menlo,Consolas,monospace"} = defaults || {};
  const house = faces();
  let H, live, on, selected, active = defaults ? null : house;
  const body = () => active?.sans || (on ? H : sans);
  const display = () => active?.serif || (on ? H : serif);
  const number = () => active?.number || (on ? H : mono);
  return {
    registerHouseFace(f){ H = f; },
    useHouseLive(){ on = live = !!H; },
    setFaces(f){ selected = active = f; },
    useFace(ctx, model){
      const i = typeof ctx === 'string' ? ctx : ctx?.intent;
      on = !!H && (live || i === 'native' || i === 'presentation');
      const type = ctx?.type ?? model?.type;
      active = type ? faces(type,model) : selected || (defaults ? null : house);
      if(!type || !ctx?.measure) return ctx;
      // The body can contain a mix of labels and independently styled values.
      // Reserve enough room for the value and its portable fallback.
      const measure = portableMeasure(ctx.measure,type), {sans,number} = active;
      return {...ctx, measure: (value, font) => {
        const width = measure(value, font);
        if(number === sans || !String(font).endsWith(sans) || !isNumberLabel(value)) return width;
        return Math.max(width, measure(value,String(font).slice(0,-sans.length) + number));
      }};
    },
    SANS: {toString: body},
    SERIF: {toString: display},
    MONO_FONT: {toString: number},
    FIG: {toString: () => active || on ? ' style="font-variant-numeric:tabular-nums"' : ''},
    txt(x, y, s, z, f, o = {}){
      const family = o.family || ((o.mono && (active || on)) || (active && number() !== body() && isNumberLabel(s)) ? number() : null);
      return svgTxt(x, y, s, z, f, family ? {...o,mono:String(family)} : o);
    },
  };
}
