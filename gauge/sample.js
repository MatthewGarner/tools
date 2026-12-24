/* Deterministic, synthetic answers for the non-live Sample reveal. Pure: this
   fixture inspects a question schema and is never part of a participant room. */
import {mulberry32} from '../assets/series.js';

export function sampleResponses(model){
  const rand = mulberry32(20260704);
  const names = ['Ana', 'Ben', 'Chika', 'Dev', 'Elle', 'Fin', 'Gus', 'Hana'];
  const shapes = model.questions.map(question => question.type === 'rank' ? {}
    : question.type === 'prob'
    ? {split: rand() < 0.4, a: 15 + rand() * 25, b: 60 + rand() * 30}
    : {base: Math.pow(10, 1 + Math.floor(rand() * 2)) * (0.5 + rand()) / (/week|month|sprint|year/i.test(question.unit || '') ? 10 : 1),   // a duration reads as a duration
      outlier: rand() < 0.5 ? Math.floor(rand() * names.length) : -1});

  return names.map((name, participant) => {
    const values = model.questions.map((question, index) => {
      const shape = shapes[index];
      if(question.type === 'prob'){
        const center = shape.split ? (participant % 2 ? shape.a : shape.b) : (shape.a + shape.b) / 2;
        return Math.max(2, Math.min(98, Math.round(center + (rand() - 0.5) * 18)));
      }
      if(question.type === 'rank') return sampleRanking(question.options.length, participant);
      if(question.type === 'chips'){
        const raw = question.options.map(() => 1 + Math.floor(rand() * 20));
        const total = raw.reduce((sum, value) => sum + value, 0);
        const allocated = raw.map(value => Math.floor(value * 100 / total));
        allocated[0] += 100 - allocated.reduce((sum, value) => sum + value, 0);
        return allocated;
      }
      const midpoint = shape.base * (participant === shape.outlier ? 2.6 : 0.9 + rand() * 0.2);
      const half = midpoint * (0.25 + rand() * 0.3);
      const rounded = value => Math.round(value * 10) / 10;
      return [rounded(midpoint - half), rounded(midpoint + half)];
    });
    return model.names ? {values, name} : {values};
  });
}

/* A ranking sample with a clear first place and exactly one contested pair. Everyone
   puts the first option first; three of the eight swap the next two (a 5–3 split — the
   pair for two options is the first and second instead); the last participant also
   swaps the bottom two when there are four or more, which stays well agreed (7–1). No
   rand() draws, so adding a rank question never moves the other questions' samples. */
function sampleRanking(k, participant){
  const order = Array.from({length: k}, (_, j) => j);       // option indices, best first
  const swap = (a, b) => { [order[a], order[b]] = [order[b], order[a]]; };
  const at = k === 2 ? 0 : 1;
  if([1, 4, 6].includes(participant)) swap(at, at + 1);
  if(k >= 4 && participant === 7) swap(k - 2, k - 1);
  const ranks = Array.from({length: k}, () => 0);
  order.forEach((opt, place) => { ranks[opt] = place + 1; });
  return ranks;
}
