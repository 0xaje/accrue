import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimate,paymentLabel} from '../lib/finance.ts';
import {readFileSync} from 'node:fs';
test('receipt labels describe movement, including zero and fractional cents',()=>{
  assert.equal(paymentLabel(0n),'No funds moved');
  assert.equal(paymentLabel(12500000n),'Paid $12.50');
  assert.equal(paymentLabel(1n),'Paid $0.000001');
});
test('eligibility limit does not imply affordable repayment',()=>{
  const p=estimate(500/30,400,1,20,8,1000,90);
  assert.equal(p.days,130);
  assert.ok(Math.abs(p.shortfall-132)<0.01);
  assert.equal(p.requiredDaily,24);
  assert.equal(p.suggested,277.77);
});
test('cap, invalid terms and zero sales',()=>{
  for(const args of [[0,1,1,20,8,1000,90],[20,400,1,20,8,100,90],[50,10,1,0,8,100,90],[50,10,1,20,8,100,0]]) assert.equal(estimate(...args).approved,false);
});
test('every recorded stage links to a real archived transaction reference',()=>{
  const run=JSON.parse(readFileSync(new URL('../lib/replay-v1.json', import.meta.url)));
  const judge=readFileSync(new URL('../app/judge/page.tsx',import.meta.url),'utf8');
  const refs=[...judge.matchAll(/tx: '([^']+)'/g)];
  assert.equal(refs.length,6);
  for(const [,name] of refs) assert.match(run.steps.find(s=>s.step.startsWith(name))?.tx ?? '',/^0x[a-f0-9]{64}$/i);
});
