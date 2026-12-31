// BSC testnet only. These synthetic processor entries are not Paystack transactions.
// Run once on a fresh deployment. A submitted hash is saved before waiting.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createWalletClient,createPublicClient,http,parseAbi,keccak256,concat,toHex} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {bscTestnet} from 'viem/chains';
import {ZamaSDK,memoryStorage} from '@zama-fhe/sdk';
import {bscTestnet as fhe} from '@zama-fhe/sdk/chains';
import {node} from '@zama-fhe/sdk/node';
import {createConfig} from '@zama-fhe/sdk/viem';

async function run(){
  const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
  const capped=process.argv[2]==='--affordability';
  const d=json(capped?'../../deployments/affordability-bsc-testnet.json':'../../deployments/verified-bsc-testnet.json');
  const funding=capped?250:100;
  const file=new URL(capped?'../../deployments/affordability-run.json':'../../deployments/verified-run.json',import.meta.url);
  const {core,ledger,token}=d;
  const records={chainId:97,core,ledger,synthetic:true,steps:[]};
  const save=()=>writeFileSync(file,JSON.stringify(records,null,2)+'\n');
  function check(ok){if(!ok)throw Error('Unexpected result')}
  check(!existsSync(file)&&core.toLowerCase()===process.env.ACCRUE_EXPECTED_ADDRESS?.toLowerCase());
  const network='https://bsc-testnet-dataseed.bnbchain.org';
  const transport=http(network,{timeout:30000});
  const chain={...bscTestnet,fees:{...bscTestnet.fees,defaultPriorityFee:100000000n}};
  const publicClient=createPublicClient({chain,transport});
  const wallets=JSON.parse(readFileSync(process.env.ACCRUE_WALLETS_FILE)).wallets;
  const abi={
    [core]:json('../artifacts/contracts/VerifiedAccrue.sol/VerifiedAccrue.json').abi,
    [ledger]:json('../artifacts/contracts/VerifiedAccrue.sol/VerifiedLedger.json').abi,
    [token]:parseAbi(['function setOperator(address,uint48)','function confidentialBalanceOf(address) view returns(bytes32)'])
  };
  const read=(address,functionName,...args)=>publicClient.readContract({address,abi:abi[address],functionName,args});
  function role(name,second=false){
    const w=wallets.find(w=>w.role===name);
    const account=privateKeyToAccount(second?keccak256(concat([w.privateKey,toHex('accrue-customer-1')])):w.privateKey);
    const walletClient=createWalletClient({chain,transport,account});
    const sdk=new ZamaSDK(createConfig({chains:[{...fhe,network}],publicClient,walletClient,storage:memoryStorage,relayers:{97:node()}}));
    return {walletClient,sdk,address:account.address};
  }
  async function send(w,address,functionName,...args){
    const hash=await w.walletClient.writeContract({address,abi:abi[address],functionName,args,gasPrice:100000000n});
    const step={action:functionName,hash};
    records.steps.push(step);save();console.log(functionName,hash);
    const r=await publicClient.waitForTransactionReceipt({hash,timeout:150000});
    check(r.status==='success');step.block=Number(r.blockNumber);save();
  }
  const usd=n=>BigInt(n)*1000000n;
  const hex=v=>typeof v==='string'?v:toHex(v);
  async function encrypt(w,address,n){
    const result=await w.sdk.encrypt({values:[{type:'euint64',value:usd(n)}],contractAddress:address,userAddress:w.address});
    return [hex(result.encryptedValues[0]),hex(result.inputProof)];
  }
  async function retry(fn){
    for(let i=0;i<18;i++){
      try{return await fn()}catch{await new Promise(resolve=>setTimeout(resolve,4000))}
    }
    throw Error('KMS timeout');
  }
  const decrypt=(w,address,handle)=>retry(async()=>{
    const v=await w.sdk.decryption.decryptValues([{encryptedValue:handle,contractAddress:address}]);
    return BigInt(v[handle]??v[handle.toLowerCase()]);
  });
  const [m,l,a,b,issuer]=[role('merchant'),role('lender'),role('simulator'),role('simulator',true),role('auditor')];
  check(await publicClient.getChainId()===97 && (await read(core,'ledger')).toLowerCase()===ledger.toLowerCase());
  check((await read(ledger,'provider')).toLowerCase()===issuer.address.toLowerCase());
  check((await read(core,'token')).toLowerCase()===token.toLowerCase() && await read(core,'offerCount')===0n);
  check(!(await read(core,'merchantInfo',m.address))[0]);
  for(const [wallet,amount] of [[a,300],[b,200],[l,funding]]){
    if(await decrypt(wallet,token,await read(token,'confidentialBalanceOf',wallet.address))<usd(amount)){console.error('Insufficient mock funds for',wallet===l?'lender':'customer');check(false)}
  }
  const now=(await publicClient.getBlock()).timestamp;
  check(now%86400n<84600n);
  const ref=n=>keccak256(toHex(core+'-synthetic-'+n));
  const authorized=[];
  try{
    await send(m,core,'registerMerchant','Ada · processor pilot');
    await send(l,core,'createOffer','Verified pilot',10000,2000,800,2,90,usd(250),usd(1000));
    for(const w of [l,a,b]){
      await send(w,token,'setOperator',core,Number(now)+3600);
      authorized.push(w);
    }
    await send(l,core,'fundOffer',1n,...await encrypt(l,core,funding));
    for(const [w,amount,n] of [[a,300,1],[b,200,2]]){
      await send(w,core,'pay',m.address,...await encrypt(w,core,amount));
      await send(issuer,ledger,'confirm',ref(n),m.address,w.address,BigInt(n),now+3600n,...await encrypt(issuer,ledger,amount));
      const row=await read(ledger,'sales',ref(n));
      check(await decrypt(m,ledger,row[4])===usd(amount));
      records.steps.push({action:'Matched by merchant',testUSD:amount});save();
    }
    await send(issuer,ledger,'adjust',ref(1),ref(3),...await encrypt(issuer,ledger,150));
    const net=(await read(ledger,'sales',ref(1)))[4];
    check(await decrypt(m,ledger,net)===usd(150));
    let denied=false;
    try{await l.sdk.decryption.decryptValues([{encryptedValue:net,contractAddress:ledger}])}
    catch(e){denied=/not entitled|NotEntitledError/i.test(e.message)}
    check(denied);
    records.steps.push({action:'First net verified by merchant, lender denied',testUSD:150});save();
    await send(m,ledger,'prepare',l.address);
    await send(m,core,'requestAdvance',1n,...await encrypt(m,core,50));
    const h=await read(core,'loanHandles',1n);
    const out=await retry(()=>m.sdk.decryption.decryptPublicValues([h[4]]));
    check(out.clearValues[h[4]]===false);
    await send(m,core,'revealDecision',1n,false,out.decryptionProof);
    check((await read(core,'loanInfo',1n))[2]===3 && await decrypt(m,core,h[1])===0n);
    records.steps.push({action:'Single-day request declined, zero principal',testUSD:0});save();
  }finally{
    for(const w of authorized)await send(w,token,'setOperator',core,0);
  }
  records.completed=true;save();
}
// The SDK keeps workers alive after all receipts are saved synchronously.
run().then(()=>process.exit(0)).catch(()=>{console.error('Pilot stopped. Inspect saved public receipts before any retry.');process.exit(1)});
