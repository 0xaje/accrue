import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligible,reconcile,step,withOperator} from './pilot-journal.mjs';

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

function fixture(keys=[],enabled=false){
  const seen=new Set(keys),signed=[];
  const record=(key,state)=>{
    if(seen.has(key))return;
    seen.add(key);
    signed.push(key);
    enabled=state;
  };
  return {name:'sale',signed,has:key=>seen.has(key),active:async()=>enabled,
    grant:key=>record(key,true),revoke:key=>record(key,false),
    pay:async()=>{record('sale',enabled);return 42}};
}
test('expired grant and pre-sign interruption recover without duplicate payments',async()=>{
  const f=fixture(['sale grant']);
  await assert.rejects(withOperator({...f,pay:async()=>{throw Error('offline')}}),/offline/);
  assert.equal(await f.active(),false);
  assert.equal(await withOperator(f),42);
  assert.equal(await withOperator(f),42);
  assert.deepEqual(f.signed,['sale revoke','sale grant 2','sale revoke 2','sale grant 3','sale','sale revoke 3']);
  assert.equal(await f.active(),false);
});
test('confirmed sale replay leaves later grant intact and never grants on uncertain payment',async()=>{
  const complete=fixture(['sale grant','sale','sale revoke'],true);
  await withOperator(complete);
  assert.deepEqual(complete.signed,[]);
  const pending=fixture(['sale grant','sale'],true);
  await assert.rejects(withOperator({...pending,pay:async()=>{throw Error('timeout')}}),/timeout/);
  assert.deepEqual(pending.signed,['sale revoke']);
  await withOperator(pending);
  assert.deepEqual(pending.signed,['sale revoke']);
});
test('existing external allowance, missing grant and exhausted retries stop before signing',async()=>{
  for(const f of [fixture([],true),fixture(['sale']),fixture(['sale grant','sale revoke','sale grant 2','sale revoke 2','sale grant 3','sale revoke 3'])]){
    await assert.rejects(withOperator(f));
    assert.deepEqual(f.signed,[]);
  }
});
