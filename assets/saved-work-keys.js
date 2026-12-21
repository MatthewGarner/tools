// Native stores shared by the read-only work library and backup transport.
export const SOURCE_TOOLS = ['bets', 'case', 'cycles', 'gauge', 'map', 'paths', 'proxy', 'risk', 'roadmap', 'timeline', 'tree', 'wardley', 'why'];
// keep no draft now; an old one stays listed until the page adopts it
export const RETIRED_SOURCE_TOOLS = ['cycles', 'risk'];
export const NAMED_TOOLS = ['bets', 'gauge', 'map', 'paths', 'proxy', 'roadmap', 'tree', 'why'];
export const BASELINE_TOOLS = ['bets', 'map', 'roadmap', 'timeline', 'wardley', 'why'];
export const LAB_TITLES = {
  authority:'Decision authority',context:'Report context',consistency:'Team consistency',alignment:'Plan alignment',possibilities:'Work prerequisites',clocks:'Organisation clocks',
  commitment:'Commitment spiral', teams:'Team boundaries', exploration:'Exploration versus delivery',
  flexibility:'Battery flexibility', delay:'Feedback delay', exceptions:'Exception upkeep',
  knowledge:'Specialist cover', local:'Local wins, collective losses', predictions:'Forecast feedback',
  accuracy:'Forecast accuracy', reliability:'Dependency reliability', adoption:'Adoption network',
  reframe:'Reframing workbench', mixer:'Possibility mixer', constraints:'Constraint playground', analogy:'Analogy workshop',
  interventions:'Intervention workbench', answers:'Three different answers', objections:'Alternatives workbench',
  territory:'Unexplored territory', scenes:'Scene-first invention', family:'Idea family tree', questions:'Questions before answers', disagreement:'Productive disagreement',
};
export const REGISTER_KEY = /^premortem:(?:[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}|d\d{10,16}|imp\d{10,16}[a-z\d]{4}|example-lantern)$/i;

// Generated identifiers only. A tab recovery copy never enters a backup.
export const FILE_TITLES={linked:'Linked decision',metrics:'Metric tree',register:'Decision register',document:'Volvelle document'};
export const FILE_KEY=new RegExp('^mg:file:1:('+Object.keys(FILE_TITLES).join('|')+'):([0-9a-f]{32})$');
