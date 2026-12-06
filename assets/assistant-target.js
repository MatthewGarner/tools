/* Which tool a DSL.md section belongs to and where it lives, read from the suite catalogue so the name and address
   are never kept twice. `tool` is the DSL.md section name: the route (`proxy`), or `energy/<route>` for the Energy
   pages, which are served from their own origin. null when the catalogue has no such tool. */
import {SUITE_CATALOG} from './suite-catalog.js';

/* Tools whose section in DSL.md describes a table to paste, not source: Rank's Pounds and weeks mode. They get Copy syntax
   only (no Paste source: the table goes into the page's own spreadsheet box), and a brief that says so. */
export const TABLE_TOOLS = new Set(['rank']);

export function assistantTarget(tool){
  const energy = tool.startsWith('energy/'), route = energy ? tool.slice(7) : tool;
  const entry = SUITE_CATALOG.find(t => t.route === route && t.source === (energy ? 'energy' : 'product'));
  return entry ? {tool, name: entry.title, url: `https://${energy ? 'energy' : 'tools'}.matthewgarner.me/${route}/`, table: TABLE_TOOLS.has(tool)} : null;
}
