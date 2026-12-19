import type {Figure} from './v1.js';

export type Dispose = () => void;
export function mount(host: HTMLElement, info: string, source: string): Dispose;
export function mountFigure(host: HTMLElement, figure: Figure): Dispose;
export function enhance(root?: ParentNode): Dispose;
