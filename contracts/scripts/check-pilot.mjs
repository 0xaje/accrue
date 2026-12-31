// Public, read-only smoke test. No wallet, signing API or local environment needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPublicClient, decodeFunctionData, fallback, http, parseAbi} from 'viem';

const record = name => JSON.parse(readFileSync(new URL('../../deployments/'+name+'.json',import.meta.url)));
const d = record('verified-bsc-testnet');
const run = record('verified-run');
const open = record('bsc-testnet');
const same = (actual,expected) => assert.equal(actual.toLowerCase(),expected.toLowerCase());
assert.equal(d.chainId,97);
assert.equal(run.chainId,97);
assert.equal(run.completed,true);
assert.equal(run.synthetic,true);
same(run.core,d.core);
same(run.ledger,d.ledger);
same(d.token,open.token);
same(d.admin,open.deployer);
assert.notEqual(open.accrue.toLowerCase(),d.core.toLowerCase());

const rpc = createPublicClient({transport:fallback([
  http('https://data-seed-prebsc-1-s1.bnbchain.org:8545',{batch:true,timeout:15000}),
  http('https://bsc-testnet-dataseed.bnbchain.org',{batch:true,timeout:15000})
])});
assert.equal(await rpc.getChainId(),97);
const deployment = await rpc.getTransactionReceipt({hash:d.hash});
assert.equal(deployment.status,'success');
assert.equal(String(deployment.blockNumber),d.block);
same(deployment.contractAddress,d.core);
same(deployment.from,d.admin);
for (const [address,field,expected] of [
  [d.core,'ledger',d.ledger],[d.core,'token',d.token],[d.ledger,'core',d.core],
  [d.ledger,'admin',d.admin],[d.ledger,'provider',d.provider]
]) {
  same(await rpc.readContract({address,abi:parseAbi(['function '+field+'() view returns (address)']),functionName:field}),expected);
}
const dayOf = async block => (await rpc.getBlock({blockNumber:BigInt(block)})).timestamp / 86400n;
const operatorAbi = parseAbi(['function setOperator(address operator,uint48 until)']);
async function verifyFirstDay(d,run) {
  assert.equal(run.chainId,97);
  assert.equal(run.completed,true);
  assert.equal(run.synthetic,true);
  same(run.core,d.core);
  same(run.ledger,d.ledger);
  const transactions = run.steps.filter(s=>s.hash);
  assert.equal(transactions.length,17);
  assert.equal(new Set(transactions.map(s=>s.hash.toLowerCase())).size,17);
  const actions = ['registerMerchant','createOffer','setOperator','setOperator','setOperator','fundOffer',
    'pay','confirm','pay','confirm','adjust','prepare','requestAdvance','revealDecision','setOperator','setOperator','setOperator'];
  const operators=[];
  const receipts=await Promise.all(transactions.map(({hash})=>rpc.getTransactionReceipt({hash})));
  for (const [i,{action,hash,block}] of transactions.entries()) {
    assert.equal(action,actions[i]);
    const receipt=receipts[i];
    same(receipt.transactionHash,hash);
    assert.equal(receipt.status,'success');
    assert.equal(receipt.blockNumber,BigInt(block));
    same(receipt.to,action==='setOperator'?d.token:['confirm','adjust','prepare'].includes(action)?d.ledger:d.core);
    if (['confirm','adjust'].includes(action)) same(receipt.from,d.provider);
    if (action==='setOperator') operators.push(receipt.from);
  }
  assert.deepEqual(operators.slice(0,3),operators.slice(3));
  assert.equal(new Set(operators).size,3);
  const saleDays=await Promise.all(transactions.filter(t=>t.action==='pay').map(t=>dayOf(t.block)));
  assert.equal(saleDays[0],saleDays[1],'First-day payments span different UTC days');
  // An expired allowance also reads as inactive. Check the actual revoke calls.
  for(const step of transactions.slice(-3)){
    const tx=await rpc.getTransaction({hash:step.hash});
    const {args}=decodeFunctionData({abi:operatorAbi,data:tx.input});
    same(args[0],d.core);
    assert.equal(Number(args[1]),0);
  }
  for(const account of operators.slice(0,3)){
    const active=await rpc.readContract({address:d.token,abi:parseAbi(['function isOperator(address,address) view returns(bool)']),functionName:'isOperator',args:[account,d.core]});
    assert.equal(active,false,'Unexpected active pilot operator grant');
  }
  const decision=await rpc.readContract({address:d.core,abi:parseAbi(['function loanInfo(uint256) view returns(address,uint256,uint8,uint64,bool,uint16,uint16)']),functionName:'loanInfo',args:[1n]});
  assert.equal(decision[2],3,'First request must be rejected');
  return transactions;
}
const transactions=await verifyFirstDay(d,run);
const second=record('verified-second-day');
assert.equal(second.chainId,97);
const firstDay=await dayOf(transactions.find(t=>t.action==='pay').block);
const nextDay=await dayOf(second.steps.find(t=>t.name==='sale').block);
assert.ok(nextDay>firstDay && nextDay-firstDay<30n,'Expected two trading days in the same revenue window');
same(second.core,d.core);
same(second.ledger,d.ledger);
assert.equal(second.completed,true);
assert.equal(second.synthetic,true);
assert.equal(second.steps.length,13);
assert.equal(new Set(second.steps.map(t=>t.hash)).size,13);
for(const {hash,name,block} of second.steps){
  const receipt=await rpc.getTransactionReceipt({hash});
  assert.equal(receipt.status,'success');
  assert.equal(receipt.blockNumber,BigInt(block));
  same(receipt.to,/grant|revoke/.test(name)?d.token:/^confirm|^prepare/.test(name)?d.ledger:d.core);
}
const loan=await rpc.readContract({address:d.core,abi:parseAbi(['function loanInfo(uint256) view returns(address,uint256,uint8,uint64,bool,uint16,uint16)']),functionName:'loanInfo',args:[BigInt(second.loan)]});
assert.equal(loan[2],4);
assert.equal(loan[4],true);
const capped=record('affordability-bsc-testnet');
assert.equal(capped.chainId,97);
same(capped.core,'0xc9d45b190968e04264bcb7c3036a8998201818bd');
same(capped.token,d.token);
const upgraded=await verifyFirstDay(capped,record('affordability-run'));
const creation=await rpc.getTransactionReceipt({hash:capped.hash});
assert.equal(creation.blockNumber,BigInt(capped.block));
same(creation.contractAddress,capped.core);
same(creation.from,d.admin);
assert.equal(creation.status,'success');
for (const [address,field,expected] of [[capped.core,'ledger',capped.ledger],[capped.ledger,'core',capped.core],[capped.core,'token',d.token],[capped.ledger,'provider',d.provider]]){
  same(await rpc.readContract({address,abi:parseAbi(['function '+field+'() view returns (address)']),functionName:field}),expected);
}
const site=process.argv.includes('--local')?'http://127.0.0.1:3197':'https://accrue-credit.vercel.app';
for (const path of ['/verified','/sandbox','/judge']) {
  const response=await fetch(site+path,{redirect:'error',signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,path);
  const body=(await response.text()).toLowerCase();
  assert.ok(body.includes('<html'),path);
  if (path==='/verified') {
    for (const id of [d.core,d.ledger,capped.core,capped.ledger,...second.steps.map(t=>t.hash),...transactions.map(t=>t.hash),...upgraded.map(t=>t.hash)]) assert.ok(body.includes(id.toLowerCase()),id);
  }
}
console.log('Verified chain 97 deployment, contract bindings, 47 historical receipts, operator revocations and three public pages.');
