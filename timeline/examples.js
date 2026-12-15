export const gallery = `title: East Wing reopening
today: 2026-12-15
palette: tide
font: Chapter
style: field

Exhibition: Lighting installed 2027-01-19 .. 2027-02-05 [started: 2026-12-07] // Two rooms still need rewiring
Exhibition: Gallery installation [after: Lighting installed] [takes: 4w..6w] [before: Opening night by 3d] // Hang the collection and sign off lighting
Collections: Loan agreements 2027-01-29 .. 2027-02-12
Collections: Art in transit [after: Loan agreements] [takes: 3w..5w] [before: Opening night by 5d]
Visitor services: Ticketing live 2027-02-15 .. 2027-03-01
Visitor services: Staff training [after: Ticketing live] [takes: 1w..3w] [before: Opening night]
Building: Safety inspection 2027-03-03 .. 2027-03-19 [before: Opening night] // External assessor has yet to confirm
Opening night 2027-03-12 [fixed] [lead: 4w]`;

/* The File > Examples list. Pure data, so the browser suites read the names from here. */
export const EXAMPLES = [
  {name: 'App launch programme', src:
`title: Lantern — launch forecast
today: 2026-09-05
style: field
font: Chapter
palette: sage
App: Beta cut 2026-09-18 .. 2026-10-02 [started: 2026-08-14]
App: Store review 2026-10-19 .. 2026-11-16 // External review timing
Assurance: Privacy audit 2026-10-12 .. 2026-11-23 [started: 2026-08-24] // Independent assessment
Launch: Campaign ready 2026-11-02 .. 2026-11-16
Launch: Launch forecast 2026-11-20 .. 2026-12-11
Launch: Conference 2026-12-15 [fixed]`},
  {name: 'Six-quarter programme', src:
`title: Northstar — six-quarter programme
today: 2026-09-05
style: field
font: DM Sans
Platform: Architecture approved 2026-10-12 .. 2026-11-16 [started: 2026-08-24]
Platform: Pilot ready 2027-02 .. 2027-03 // Validate with the first cohort
Platform: General availability 2027-05 .. 2027-07
Experience: Research complete 2026-11 .. 2026-12 [started: 2026-09-01]
Experience: New onboarding 2027-03 .. 2027-05
Experience: International launch 2027-09 .. 2027-12 // Localisation and support readiness
Assurance: External audit 2027-08 .. 2027-10
Assurance: Contract renewal 2027-12-15 [fixed] [lead: 8w]`},
  {name: 'Office move', src:
`title: Office move
today: 2026-07-01
Lease signed 2026-06-20 [done]
Old lease expires 2027-02-28 [fixed] [lead: 6w]
Fit-out: Design approved 2026-07 .. 2026-08
Fit-out: Construction done 2026-09 .. 2026-12 // contractor's range, not ours
IT: Network installed 2026-11 .. 2027-01
IT: Desks and AV 2026-12 .. 2027-01
Move-in day 2027-01 .. 2027-02`},
  {name: 'Offline launch, a chain', src:
`title: Offline launch
today: 2027-02-01
Product: Spec signed off 2027-01-20 [done]
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w]
App: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference] // took three weeks last time
App: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Publisher conference 2027-07-10 [fixed] [lead: 2w]`},
  {name:'East Wing reopening',src:gallery}
];
