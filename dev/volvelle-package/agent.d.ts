import type {Brand, Figure, Engine, format} from './v1.js';

export interface Connection {
  id: string;
  from: number | undefined;
  to: number;
  status: 'missing' | 'review' | 'reviewed';
}
export interface CheckedFigure {
  figure: Figure;
  line: number;
  report: ReturnType<Engine['check']>;
}
export function checkMarkdown(text: string, options?: {today?: string}): {
  format: typeof format; figures: CheckedFigure[]; connections: Connection[];
  unread?: {line: number; message: string}[];
};
export function editMarkdown(
  text: string, id: string, changes: ReadonlyArray<readonly [string, string]>,
  options?: {expectedSource?: string; today?: string}
): Omit<CheckedFigure, 'line'> & {markdown: string; connections: Connection[]};

export function styleMarkdown(text:string,profile:Brand,options?:{expectedMarkdown?:string}):{
  markdown:string; brand:Brand; figures:{line:number;tool:string;changed:boolean}[]; connections:Connection[];
};
