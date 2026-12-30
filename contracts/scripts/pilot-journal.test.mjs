import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligible,reconcile,step} from './pilot-journal.mjs';

test('UTC day, near-midnight and 30-day expiry gates',()=>{
  assert.equal(eligible(80000n,86399n),false);
  assert.equal(eligible(80000n,86400n),true);
  assert.equal(eligible(80000n,86400n+84600n),false);
  assert.equal(eligible(80000n,86400n*30n),false);
});
test('uncertain broadcast resumes from durable hash without signing again',async()=>{
  const j={steps:[]};
  let saved,signatures=0;
  const client={sendRawTransaction:async()=>{assert.ok(saved.steps[0].hash);throw Error('timeout')}};
  const resume=()=>step(j,()=>{saved=structuredClone(j)},client,'sale','0xaa','0xbb',async()=>{signatures++;return '0x1234'});
  await assert.rejects(resume(),/timeout/);
  const receipt={transactionHash:saved.steps[0].hash,from:'0xaa',to:'0xbb',status:'success',blockNumber:42n};
  client.waitForTransactionReceipt=async()=>receipt;
  await resume();
  assert.equal(saved.steps[0].block,42);
  for(const patch of [{blockNumber:41n},{status:'reverted'},{transactionHash:'0xff'},{from:'0xff'},{to:'0xff'}]){
    client.waitForTransactionReceipt=async()=>({...receipt,...patch});
    await assert.rejects(resume());
  }
  assert.equal(signatures,1);
});
test('failed durable save prevents broadcast',async()=>{
  let sent=false;
  await assert.rejects(step({steps:[]},()=>{throw Error('disk')},{sendRawTransaction:()=>{sent=true}},'sale','a','b',async()=>'0xab'),/disk/);
  assert.equal(sent,false);
});
test('exact wallet deltas, full principal, zero debt and exact collection',()=>{
  const before=[100n,200n,500000000n],after=[316000100n,54000200n,180000000n];
  const args=[before,after,50000000n,0n,54000000n];
  assert.deepEqual(reconcile(...args),[316,54,-320]);
  for(let i=2;i<=4;i++){const copy=[...args];copy[i]++;assert.throws(()=>reconcile(...copy))}
  for(let i=0;i<3;i++){const copy=[...after];copy[i]--;assert.throws(()=>reconcile(before,copy,...args.slice(2)))}
});
