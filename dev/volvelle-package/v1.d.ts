export const apiVersion: 1;
export const format: 'volvelle/1';
export type Tool = 'why' | 'map' | 'paths' | 'roadmap' | 'timeline' | 'tree' | 'wardley' | 'bets' | 'case';
export const tools: readonly Tool[];
export interface Figure<T extends Tool = Tool> {
  tool: T;
  source: string;
  id?: string;
  from?: string;
  view?: string;
  /** UTC days since 1970-01-01. Forecast only. */
  target?: number;
  level?: 50 | 60 | 70 | 75 | 80 | 85 | 90 | 95;
  heading?: string;
  body?: string;
  caption?: string;
}
export interface Narrative {
  brief: boolean;
  title: string;
  subtitle: string;
  lead: string;
  closing: string;
}
export interface Description<T extends Tool = Tool> {
  format: typeof format;
  tool: T;
  views: Record<string, string>;
  settings: string[];
  itemFields?: string[];
  decisionFields?: string[];
  forecastFields?: string[];
}
export interface CheckOptions {
  today?: string;
  baseline?: { source: string; label?: string };
}
export interface RenderOptions extends CheckOptions {
  /** Use article typography and reflow fixed-width boards that exceed the column. */
  article?: boolean;
  /** Set to false to leave the title out of a roadmap or tree that sits under your own. */
  title?: boolean;
  width?: number;
  dark?: boolean;
  prefix?: string;
  measure?: (text: string, font: string) => number;
  colors?: Record<string, string | Record<string, string>>;
}
export interface Diagnostics {
  view: string;
  warnings: string[];
  diagnostics: {severity: 'warning'; code: string; line?: number; message: string}[];
  /** Findings for the author. A figure draws none of them unless its source asks. */
  notes: Note[];
}
export interface Note {
  /** `verdict` is the line `verdict: auto` publishes. */
  code: 'verdict' | 'condition' | 'plan' | 'risk';
  message: string;
  line?: number;
  /** On a `verdict` note, unless the author wrote their own line. */
  inFigure?: boolean;
}
export interface Brand {
  palette?: 'house' | 'sage' | 'ocean' | 'slate' | 'ember' | 'plum' | 'tide' | 'plain';
  accent?: string;
  paper?: string;
  ink?: string;
  'display-font'?: string;
  'body-font'?: string;
  'number-font'?: string;
}
export interface Engine<T extends Tool = Tool> {
  readonly tool: T;
  describe(): Description<T>;
  check(figure: Figure<T>, options?: CheckOptions): Diagnostics & { tool: T };
  render(figure: Figure<T>, options?: RenderOptions): Diagnostics & { svg: string };
  change(figure: Figure<T>, key: string, value: string): Figure<T>;
  readBrand(figure: Figure<T>): Brand;
  /** Return a new figure, resetting omitted brand settings to defaults. */
  withBrand(figure: Figure<T>, profile: Brand): Figure<T>;
}
export function load<T extends Tool>(tool: T): Promise<Engine<T>>;
export function parseFence(info: string): Omit<Figure, 'source'> | null;
export function blocks(markdown: string): Figure[];
type MarkdownOptions = {language?: 'volvelle'};
export function fence(figure: Figure, options?: MarkdownOptions): string;
export function markdown(document: Partial<Narrative> & {figures: readonly Figure[]}, options?: MarkdownOptions): string;
export function readBrief(text: string): {figures: Figure[]; meta: Narrative} | null;
export function readSource(text: string, tool: Tool): Promise<Figure>;
export function toolState(figure: Figure): {t: string; e: number; v?: string; view?: string; target?: number; level?: number};
