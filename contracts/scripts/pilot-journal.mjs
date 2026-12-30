import assert from 'node:assert/strict';
import {keccak256} from 'viem';

export function eligible(first, now) {
  const gap=now/86400n-first/86400n;
  return gap>0n && gap<30n && now%86400n<84600n;
}

// Save a deterministic hash before sending anything. An ambiguous broadcast
// requires reconciliation and can never cause another signature on resume.
export async function step(journal,save,client,name,from,to,sign){
  let entry=journal.steps.find(s=>s.name===name);
  if(!entry){
    const raw=await sign();
    entry={name,hash:keccak256(raw)};
    journal.steps.push(entry);
    save();
    const hash=await client.sendRawTransaction({serializedTransaction:raw});
    assert.equal(hash,entry.hash);
  }
  const receipt=await client.waitForTransactionReceipt({hash:entry.hash,timeout:90000,confirmations:2});
  assert.equal(receipt.transactionHash,entry.hash);
  assert.equal(receipt.status,'success');
  assert.equal(receipt.from.toLowerCase(),from.toLowerCase());
  assert.equal(receipt.to.toLowerCase(),to.toLowerCase());
  if(entry.block!==undefined)assert.equal(entry.block,Number(receipt.blockNumber));
  entry.block=Number(receipt.blockNumber);
  save();
  return receipt;
}

export function reconcile(before,after,principal,owed,claim){
  assert.equal(principal,50000000n);
  assert.equal(owed,0n);
  assert.equal(claim,54000000n);
  // Merchant receives 50 + 50 + (270 - 54). Lender funded the prior day.
  assert.equal(before.length,3);
  assert.equal(after.length,3);
  const deltas=after.map((v,i)=>v-before[i]);
  assert.deepEqual(deltas,[316000000n,54000000n,-320000000n]);
  return deltas.map(n=>Number(n/1000000n));
}

// A timeout before payment signing can leave a grant expired or revoked.
// Only renew after resolving every previous grant and revoke. Once a payment
// hash exists, reconcile it without ever granting again.
export async function withOperator({name,has,active,grant,revoke,pay}){
  const grants=['',' 2',' 3'].map(s=>[name+' grant'+s,name+' revoke'+s]);
  const sent=has(name);
  const last=grants.findLastIndex(([g])=>has(g));
  assert.ok(!sent||last>=0,'Missing grant history');
  for(const [i,[g,r]] of grants.entries()){
    if(i<last){
      assert.ok(has(g)&&has(r),'Incomplete grant history');
      await grant(g);
      await revoke(r);
      continue;
    }
    if(!has(g))assert.ok(!await active(),'Unexpected existing allowance');
    await grant(g);
    const closed=has(r);
    if(!sent && (closed||!await active())){
      await revoke(r);
      continue;
    }
    try{
      return await pay();
    }finally{
      await revoke(r);
      // A later payment may already hold a different recorded grant.
      if(!closed)assert.ok(!await active(),'Allowance still active');
    }
  }
  throw Error('Grant retry limit reached');
}
