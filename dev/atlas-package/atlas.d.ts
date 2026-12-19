import type {Tool, Engine, Description, Figure, Narrative} from './v1.js';
import type {Connection} from './agent.js';

export {format, tools, parseFence, blocks, fence, markdown, readBrief, readSource, toolState} from './v1.js';
export type {Tool, Figure, Narrative, Description, CheckOptions, RenderOptions, Diagnostics} from './v1.js';
export const check: Engine['check'];
export const render: Engine['render'];
export const change: Engine['change'];
export type {Brand} from './v1.js';
export const readBrand: Engine['readBrand'];
export const withBrand: Engine['withBrand'];
export function withBriefBrand(figures: readonly Figure[], profile: import('./v1.js').Brand): Figure[];
export function describe<T extends Tool>(tool: T): Description<T>;
export function specimen<T extends Tool>(tool: T): Figure<T>;
export function setView<T extends Tool>(figure: Figure<T>, view: string): Figure<T>;
export function estimate(text: string, font?: string): number;
export function scopeSvg(svg: string, prefix?: string): string;
export interface Draft {meta: Narrative; figures: Figure[]}
export function cleanDraft(raw: unknown): Draft;
export function readDocument(raw: string, tool?: Tool): Promise<Draft>;
export function inspect(figure: Figure, today?: string, comparing?: boolean): {
  m: unknown; p: unknown; view: string; warnings: string[];
};
export function links(figures: Figure[]): Connection[];
export function connect(figures: Figure[], from: number, to: number): Figure[];
export function disconnect(figure: Figure, id: string): Figure;
export function choices(parent: Figure, child: Figure): {label: string; values: string[]; targets: string[]} | undefined;
export function adopt(parent: Figure, child: Figure, valueIndex: number, targetIndex: number): string;
