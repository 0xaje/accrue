// Offline order file + server-side Paystack test verification. No webhook body is trusted.
// Do not put provider IDs, keys or customer data in public evidence.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isAddress, zeroAddress, createPublicClient, createWalletClient, http, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk';
import { bscTestnet as fhe } from '@zama-fhe/sdk/chains';
import { createConfig } from '@zama-fhe/sdk/viem';
import { node } from '@zama-fhe/sdk/node';

function check(ok) { if (!ok) throw new Error('Rejected provider record'); }
const positive=n=>Number.isSafeInteger(n)&&n>0;
function validateOrder(order,secret) {
  check(order && (order.kind==='sale'||order.kind==='refund'));
  check(positive(order.cents)&&order.cents<=100000000);
  if(order.kind==='sale')check(typeof order.reference==='string' && /^[A-Za-z0-9._=-]{1,128}$/.test(order.reference)
    && order.reference!=='.' && order.reference!=='..');
  else check(positive(order.refundId));
  check(typeof secret==='string' && secret.length>=32);
  check(order.chainId===97 && order.currency==='USD' && positive(order.payment) &&
    [order.core,order.ledger,order.payer,order.merchant].every(a=>isAddress(a)&&a.toLowerCase()!==zeroAddress));
  check(order.payer.toLowerCase()!==order.merchant.toLowerCase() && positive(order.transactionId));
  check(order.core.toLowerCase()!==order.ledger.toLowerCase());
}
export function reconcile(order, result, secret) {
  validateOrder(order,secret);
  const d=result.data;
  check(result.status===true && d?.domain==='test' && positive(d.id) && d.currency==='USD'
    && positive(d.amount) && d.amount<=100000000 && d.amount===order.cents);
  const id=(type,n)=>'0x'+createHmac('sha256',secret).update(['paystack-test',97,order.ledger.toLowerCase(),type,n].join('|')).digest('hex');
  const ref=id('charge',order.transactionId);
  const amount=BigInt(d.amount)*10000n;
  if(order.kind==='refund'){
    check(positive(order.refundId)&&d.id===order.refundId&&d.transaction===order.transactionId&&d.status==='processed');
    return {ref,amount,correction:id('refund',d.id)};
  }
  check(order.kind==='sale'&&d.id===order.transactionId && d.status==='success' && typeof order.reference==='string'
    && /^[A-Za-z0-9._=-]{1,128}$/.test(order.reference) && d.reference===order.reference);
  return {ref,amount};
}

export async function verify(order, env, request=fetch){
  check(env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_'));
  validateOrder(order,env.ACCRUE_REFERENCE_SECRET);
  const path=order.kind==='sale'?'transaction/verify/'+encodeURIComponent(order.reference):'refund/'+encodeURIComponent(order.refundId);
  const r=await request('https://api.paystack.co/'+path,{headers:{Authorization:'Bearer '+env.PAYSTACK_SECRET_KEY},
    redirect:'error',signal:AbortSignal.timeout(12000)});
  check(r.ok);
  return reconcile(order,await r.json(),env.ACCRUE_REFERENCE_SECRET);
}

async function submit(order,record,env){
  check(order.ledger.toLowerCase()===env.ACCRUE_VERIFIED_LEDGER?.toLowerCase() &&
    order.core.toLowerCase()===env.ACCRUE_VERIFIED_CORE?.toLowerCase());
  const account=privateKeyToAccount(env.ACCRUE_ISSUER_KEY);
  const transport=http('https://bsc-testnet-dataseed.bnbchain.org');
  const publicClient=createPublicClient({chain:bscTestnet,transport});
  const walletClient=createWalletClient({account,chain:bscTestnet,transport});
  const artifact=new URL('../artifacts/contracts/VerifiedAccrue.sol/VerifiedLedger.json',import.meta.url);
  const contract={address:order.ledger,abi:JSON.parse(readFileSync(artifact)).abi};
  const read=(functionName,...args)=>publicClient.readContract({...contract,functionName,args});
  check(await publicClient.getChainId()===97);
  check((await read('core')).toLowerCase()===order.core.toLowerCase());
  check((await read('provider')).toLowerCase()===account.address.toLowerCase());
  if(await read('used',record.correction??record.ref)){
    console.log('Reference consumed. Reconcile the original receipt before continuing.');
    return;
  }
  if(record.correction){
    const [merchant,payer]=await read('sales',record.ref);
    check(merchant.toLowerCase()===order.merchant.toLowerCase() && payer.toLowerCase()===order.payer.toLowerCase());
  }
  const sdk=new ZamaSDK(createConfig({chains:[{...fhe,network:'https://bsc-testnet-dataseed.bnbchain.org'}],publicClient,walletClient,
    storage:memoryStorage,relayers:{97:node()}}));
  const encrypted=await sdk.encrypt({values:[{type:'euint64',value:record.amount}],contractAddress:contract.address,userAddress:account.address});
  const hex=v=>typeof v==='string'?v:toHex(v);
  const payload=[hex(encrypted.encryptedValues[0]),hex(encrypted.inputProof)];
  const args=record.correction?[record.ref,record.correction,...payload]:
    [record.ref,order.merchant,order.payer,BigInt(order.payment),(await publicClient.getBlock()).timestamp+900n,...payload];
  const hash=await walletClient.writeContract({...contract,functionName:record.correction?'adjust':'confirm',args,gasPrice:100000000n});
  console.log('Submitted on chain 97',hash);
  check((await publicClient.waitForTransactionReceipt({hash})).status==='success');
  console.log('Recorded. The merchant must check the credited amount privately.');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const order=JSON.parse(readFileSync(process.argv[2],'utf8'));
    const record=await verify(order,process.env);
    if(process.argv[3]==='--submit'){await submit(order,record,process.env);process.exit(0)}
    else console.log('Test record reconciled. No transaction sent.');
  }catch{
    console.error('Provider check failed. Review test credentials, order, receipt and ledger state before retrying.');
    process.exit(1);
  }
}
