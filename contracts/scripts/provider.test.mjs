import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcile,verify} from './provider.mjs';
const addr=x=>'0x'+x.repeat(40);
const order={kind:'sale',transactionId:18,chainId:97,payment:1,core:addr('1'),ledger:addr('2'),payer:addr('3'),merchant:addr('4'),currency:'USD',reference:'sample-18',cents:30000};
const data={id:18,reference:'sample-18',amount:30000,currency:'USD',domain:'test',status:'success'};
const secret='fixture'.repeat(6);
test('exact USD cents and a stable opaque key for a settled sandbox order',async()=>{
  const record=reconcile(order,{status:true,data},secret);
  assert.equal(record.amount,300000000n);
  const r=await verify(order,{PAYSTACK_SECRET_KEY:'sk_test_fixture',ACCRUE_REFERENCE_SECRET:secret},async url=>{
    assert.equal(url,'https://api.paystack.co/transaction/verify/sample-18');
    return {ok:true,json:async()=>({status:true,data})};
  });
  assert.deepEqual(r,record);
  assert.equal(reconcile({...order,payment:2},{status:true,data},secret).ref,r.ref);
});
test('reject mismatched, pending, real and foreign-currency records',async()=>{
  for(const patch of [{id:44},{amount:0},{amount:100},{domain:'live'},{status:'pending'},{currency:'NGN'},{reference:'wrong'}]){
    assert.throws(()=>reconcile(order,{status:true,data:{...data,...patch}},secret));
  }
  await assert.rejects(verify(order,{},()=>assert.fail('unexpected network call')),/Rejected/);
});
test('refund must be processed and attached to the original charge',()=>{
  const change={...order,kind:'refund',refundId:3,cents:15000};
  const row={...data,id:3,status:'processed',transaction:18,amount:15000};
  const r=reconcile(change,{status:true,data:row},secret);
  assert.equal(r.ref,reconcile(order,{status:true,data},secret).ref);
  assert.notEqual(r.ref,r.correction);
  for(const patch of [{transaction:8},{status:'pending'},{id:9}])assert.throws(()=>reconcile(change,{status:true,data:{...row,...patch}},secret));
});

test('invalid orders never contact a processor',async()=>{
  const env={PAYSTACK_SECRET_KEY:'sk_test_fixture',ACCRUE_REFERENCE_SECRET:secret};
  let calls=0;
  for(const patch of [{kind:'unknown'},{kind:'refund',refundId:-1},{reference:'..'},{reference:''},
    {chainId:56},{currency:'EUR'},{payment:0},{cents:1.5},{payer:order.merchant},{ledger:order.core}]){
    await assert.rejects(verify({...order,...patch},env,async()=>{calls++}),/Rejected/);
  }
  assert.equal(calls,0);
});
