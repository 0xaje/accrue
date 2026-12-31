import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examples,evaluate,trackedLoan,isStarter,starterLender} from '../lib/pilot.ts';
test('a declined request has an estimated cost but creates no debt',()=>{
  const quote=(ask,refund=0)=>evaluate({...examples[0],open:0,ask,refund});
  const initial=quote(400);
  assert.equal(initial.requestedCost,432);
  assert.equal(initial.projected,300);
  assert.equal(initial.due,0);
  assert.equal(quote(277.77).approved,true);
  assert.equal(quote(277.78).approved,false);
  assert.equal(quote(250).due,270);
  const refunded=quote(250,150);
  assert.equal(refunded.projected,210);
  assert.equal(refunded.approved,false);
  assert.equal(refunded.limit,194.44);
  assert.equal(quote(250,100).limit,222.22);
});
test('six synthetic cases separate approval from cash flow',()=>{
  const cases=examples.map(evaluate);
  assert.deepEqual(cases.map(s=>s.approved),[true,false,false,false,true,true]);
  assert.equal(cases[2].gross,1000);
  assert.equal(cases[2].net,350);
  assert.equal(cases[4].remaining,90);
  assert.equal(cases[5].days,90);
  assert.equal(cases[5].keep,777.6);
  assert.equal(cases[5].remaining,0);
});
test('no demo revenue, over-returns or non-finite values affect eligibility',()=>{
  const s=examples[0];
  assert.equal(evaluate({...s,open:5000,ask:501}).approved,false);
  for(const patch of [{refund:301},{first:NaN},{share:0},{term:0},{ask:1.123}])assert.equal(evaluate({...s,...patch}),null);
  assert.equal(evaluate({...s,daily:0}).remaining,270);
  assert.equal(evaluate({...s,days:1}).approved,false);
});
test('pin the known offer and never substitute a historical success for a fresh attempt',()=>{
  const contract='0x5ec478c8651697d3655ce57f2a548d8a959c788a';
  assert.ok(isStarter({id:2n,lender:starterLender},contract));
  assert.ok(!isStarter({id:2n,lender:'other'},contract));
  const old={id:3n,merchant:'Ada',offerId:2n,status:'Repaid'};
  assert.equal(trackedLoan([old],'ada',null),undefined);
  assert.equal(trackedLoan([old],'ada','3'),old);
  for(const status of ['Pending','Rejected','Defaulted'])assert.equal(trackedLoan([{...old,id:4n,status},old],'ada','3'),undefined);
});

test('affordability floors to cents and uses historical net, not the future forecast',()=>{
  const sample=examples[0];
  assert.equal(evaluate({...sample,ask:277.77}).approved,true);
  assert.equal(evaluate({...sample,ask:277.78,daily:10000}).approved,false);
  assert.equal(evaluate({...sample,ask:400}).limit,277.77);
  assert.equal(evaluate({...sample,refund:150}).limit,194.44);
  assert.equal(evaluate({...sample,term:30}).limit,92.59);
  assert.equal(evaluate({...sample,term:365,share:50}).limit,500);
});
