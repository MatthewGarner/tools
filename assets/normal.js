/* The normal curve, to double precision (error below 1e-13). Q(x) = P(Z > x) for x >= 0: a Taylor series for the body,
   the Lentz continued fraction beyond, and the log of it from the same fraction, so a value 60 standard deviations out
   never underflows. */
const LN_SQ2PI = 0.5 * Math.log(2 * Math.PI);
function bodyQ(x){                                       // x in [0, 2): 1/2 - phi(x) * (x + x^3/3 + x^5/15 + ...)
  let term = x, sum = x;
  for(let n = 1; n < 200 && Math.abs(term) > 1e-18; n++){ term *= x * x / (2 * n + 1); sum += term; }
  return 0.5 - Math.exp(-x * x / 2) / Math.SQRT2 / Math.sqrt(Math.PI) * sum;
}
function tailCF(x){                                      // x >= 2: 1 / (x + 1/(x + 2/(x + 3/(x + ...))))
  const K = x < 3 ? 400 : x < 6 ? 120 : 40;
  let f = 0; for(let k = K; k >= 1; k--) f = k / (x + f);
  return 1 / (x + f);
}
const logQ = x => x < 2 ? Math.log(bodyQ(x)) : -x * x / 2 - LN_SQ2PI + Math.log(tailCF(x));   // x >= 0
export function normCdf(z){
  if(Number.isNaN(z)) return NaN;
  const x = Math.abs(z);
  const q = x < 2 ? bodyQ(x) : x > 40 ? 0 : Math.exp(logQ(x));
  return z < 0 ? q : 1 - q;
}
/* ln(1 − Φ(z)): the log of the chance of NOT being done by z standard deviations. */
export function logSurvival(z){
  return z >= 0 ? logQ(z) : Math.log1p(-(Math.abs(z) < 2 ? bodyQ(-z) : Math.exp(logQ(-z))));
}
