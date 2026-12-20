import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evalDet} from '../engine.js';
import {trialTree, assumptions} from '../scenario.js';
import {fixedChoice,valueOfInformation,READING_CLUB} from '../information.js';

const club=fixedChoice(parse(READING_CLUB));
const price=(choice,accuracy=.8,cost=2000,secondAccuracy=accuracy)=>
  valueOfInformation(choice,{accuracy,secondAccuracy,cost});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('club survey identifies an £80 shortfall even though a negative report changes our choice',()=>{
  const {now,signals:[yes,no],evpi,evsi,afterFee,net,cutoff}=price(club);
  near(now.best,19200);
  assert.equal(now.action,'Start the club');
  near(cutoff,1/3);
  near(evpi,9600); // 0.6 × 48,000 + 0.4 × 0 − 19,200
  near(yes.chance,.56);
  near(yes.posterior,6/7);
  near(yes.expected,264000/7);
  assert.equal(yes.action,'Start the club');
  near(no.chance,.44);
  near(no.posterior,3/11);
  near(no.expected,-48000/11);
  assert.equal(no.action,'Wait');
  near(evsi,1920); // 48 of 100 start and succeed, 8 start and fail, 44 wait
  near(afterFee,19120);
  near(net,-80);
  assert.equal(price(club,.8,1920).net,0);
  near(price(club,.8,1000).net,920);
});

test('perfect, inverted, uninformative and impossible signals',()=>{
  for(const r of [0,1])near(price(club,r).evsi,9600);
  assert.equal(price(club,0).signals[0].action,'Wait');
  assert.equal(price(club,.5).evsi,0);
  assert.equal(price(club,.7).evsi,0); // both reports favour starting
  for(const p of [0,1]){
    const result=price({...club,p},1);
    assert.equal(result.evpi,0);
    assert.equal(result.evsi,0);
    assert.equal(result.signals[p].posterior,null);
    assert.equal(result.signals[p].action,null);
  }
  const sameReport=price(club,1,0,0);
  assert.equal(sameReport.signals[1].chance,0);
  assert.equal(sameReport.evsi,0);
  const dominated=price({...club,x:-5});
  assert.equal(dominated.evpi,0);
  assert.equal(dominated.cutoff,null);
  const tied=price({...club,p:1/3});
  assert.equal(tied.now.action,null);
  near(tied.evpi,16000);
});

test('act and wait include shared and option costs, order, wrappers, reversed outcomes and p=rest first',()=>{
  const m=parse(`Club: -30
  Wait: 50
  Run: -40
    Demand
      Weak (p=rest): -20
      Strong (p=60%): 150`);
  const choice=fixedChoice(m);
  near(choice.p,.4);
  assert.deepEqual([choice.x,choice.y,choice.fallback],[-90,80,20]);
  const results=price(choice,.75,0,.95);
  assert.equal(results.now.action,'Wait');
  near(results.now.best,Math.max(...evalDet(m).values));
  near(results.evpi,36);
  near(results.evsi,.6*.95*60-.4*.25*110);
  assert.equal(results.signals[1].action,'Run');
});

test('a trial can pin every range explicitly, while the original stays unsupported',()=>{
  const m=parse(READING_CLUB.replace('60%','50-70%').replace('48k','40k to 56k'));
  const [probability,payoff]=assumptions(m);
  assert.throws(()=>fixedChoice(m),e=>e.field.node===probability.node&&e.field.prob);
  const changes=new Map([[probability,.6]]);
  assert.throws(()=>fixedChoice(trialTree(m,changes)),e=>e.field.node.srcLine===payoff.node.srcLine&&!e.field.prob);
  changes.set(payoff,48000);
  assert.deepEqual(fixedChoice(trialTree(m,changes)),club);
  assert.throws(()=>fixedChoice(m),/single value/);
});

test('no joint law, no second decision, no silent normalisation or invented cash flows',()=>{
  const ambiguous=READING_CLUB.replace('Wait: 0','Wait\n    Strong demand (p=60%): 10 to 20\n    Weak demand (p=rest): 3');
  assert.throws(()=>fixedChoice(parse(ambiguous)),/Separate chance nodes/);
  for(const replacement of ['Wait\n    Strong demand (p=60%): 2\n    Weak demand (p=rest): 3',
    'Wait\n    Wait one day: 1\n    Wait two days: 2','Wait: 2\n  Stop: 0','Wait','Start the club: 0']){
    assert.throws(()=>fixedChoice(parse(READING_CLUB.replace('Wait: 0',replacement))));
  }
  for(const invalid of ['0','20%','150%','-0.5','unknown'])
    assert.throws(()=>fixedChoice(parse(READING_CLUB.replace('rest',invalid))));
  for(const invalid of [Infinity,NaN,-1]){
    assert.throws(()=>price(club,invalid),/accuracy/);
    assert.throws(()=>price(club,.8,0,invalid),/accuracy/);
    assert.throws(()=>price(club,.8,invalid),/cost/);
  }
  assert.throws(()=>price(club,1.01),/accuracy/);
});

test('an independent enumeration of all four contingent policies bounds every test by perfect information',()=>{
  for(const [x,y,fallback] of [[10,-10,2],[-4,5,1],[0,0,0],[8,20,3],[-25,-10,-20]])
    for(const p of [0,.15,.4,.6,1])for(const a of [0,.35,.5,.8,1])for(const b of [0,.5,.72,1]){
      const best=Math.max(fallback,p*x+(1-p)*y);
      const both=[x,y], neither=[fallback,fallback];
      const policies=[];
      for(const yes of [both,neither])for(const no of [both,neither])
        policies.push(p*(a*yes[0]+(1-a)*no[0])+(1-p)*(b*no[1]+(1-b)*yes[1]));
      const r=price({...club,p,x,y,fallback},a,1,b);
      near(r.evsi,Math.max(...policies)-best);
      near(r.evpi,p*Math.max(x,fallback)+(1-p)*Math.max(y,fallback)-best);
      assert.ok(r.evsi>=0&&r.evsi<=r.evpi);
    }
});
