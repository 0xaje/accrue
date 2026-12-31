// Existing verified pilot only. No signing before the next UTC trading day.
import {mkdirSync,renameSync,unlinkSync} from 'node:fs';
import {encodeFunctionData} from 'viem';
import {eligible,reconcile,step,withOperator} from './pilot-journal.mjs';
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
  const capped=process.argv.includes('--affordability');
  const release=capped?'affordability':'verified';
  const d=json('../../deployments/'+release+'-bsc-testnet.json');
  const first=json('../../deployments/'+release+'-run.json');
  const {core,ledger,token}=d;
  function check(ok){if(!ok)throw Error('Unexpected pilot state')}
  check(first.completed && first.synthetic && first.core===core && first.ledger===ledger && d.chainId===97);
  check(core.toLowerCase()===(capped?'0xc9d45b190968e04264bcb7c3036a8998201818bd':'0xe848772c673651ad5014cf8b72fff170a9f84054'));
  const network='https://bsc-testnet-dataseed.bnbchain.org';
  const transport=http(network,{timeout:30000});
  const chain={...bscTestnet,fees:{...bscTestnet.fees,defaultPriorityFee:100000000n}};
  const publicClient=createPublicClient({chain,transport});
  check(await publicClient.getChainId()===97);
  const clock=async()=>(await publicClient.getBlock()).timestamp;
  const prior=first.steps.filter(s=>s.action==='pay')[1];
  const r=await publicClient.getTransactionReceipt({hash:prior.hash});
  check(r.status==='success' && Number(r.blockNumber)===prior.block && r.to.toLowerCase()===core.toLowerCase());
  const start=(await publicClient.getBlock({blockHash:r.blockHash})).timestamp;
  const now=await clock();
  const dir=new URL('../../private-orders/',import.meta.url);
  const prefix=capped?'affordability-':'';
  const file=new URL(prefix+'second-day.json',dir);
  const output=new URL('../../deployments/'+release+'-second-day.json',import.meta.url);
  if(existsSync(output)){console.log('Second-day evidence already exists');return}
  if(!existsSync(file)&&!eligible(start,now)){console.log('Outside second-day window',String(start/86400n),String(now/86400n));return}
  if(process.argv[2]!=='--execute'){console.log('Read-only preflight complete');return}
  check(process.env.ACCRUE_EXPECTED_ADDRESS?.toLowerCase()===core.toLowerCase());
  mkdirSync(dir,{recursive:true});
  const lock=new URL(prefix+'second-day.lock',dir);
  writeFileSync(lock,String(process.pid),{flag:'wx'});
  try{
    await execute();
  }finally{unlinkSync(lock)}
  async function execute(){
  const wallets=JSON.parse(readFileSync(process.env.ACCRUE_WALLETS_FILE)).wallets;
  const abi={
    [core]:json('../artifacts/contracts/VerifiedAccrue.sol/VerifiedAccrue.json').abi,
    [ledger]:json('../artifacts/contracts/VerifiedAccrue.sol/VerifiedLedger.json').abi,
    [token]:parseAbi(['function isOperator(address,address) view returns(bool)','function setOperator(address,uint48)','function confidentialBalanceOf(address) view returns(bytes32)'])
  };
  const read=(address,functionName,...args)=>publicClient.readContract({address,abi:abi[address],functionName,args});
  function role(name,second=false){
    const w=wallets.find(w=>w.role===name);
    const account=privateKeyToAccount(second?keccak256(concat([w.privateKey,toHex('accrue-customer-1')])):w.privateKey);
    const walletClient=createWalletClient({chain,transport,account});
    const sdk=new ZamaSDK(createConfig({chains:[{...fhe,network}],publicClient,walletClient,storage:memoryStorage,relayers:{97:node()}}));
    return {walletClient,sdk,address:account.address};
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
  const [m,l,a,issuer]=[role('merchant'),role('lender'),role('simulator'),role('auditor')];
  const same=(x,y)=>check(x.toLowerCase()===y.toLowerCase());
  same(await read(core,'ledger'),ledger);
  same(await read(core,'token'),token);
  same(await read(ledger,'core'),core);
  same(await read(ledger,'provider'),issuer.address);
  same(await read(ledger,'admin'),d.admin);
  same((await read(core,'payment',m.address,1n)).payer,a.address);
  const original=await read(core,'loanInfo',1n);
  same(original[0],m.address);
  check(original[2]===3);
  const offer=await read(core,'offer',1n);
  same(offer[0],l.address);
  check(offer[1]&&offer[3]===2000&&offer[4]===800);
  const users=[m,l,a];
  const balances=()=>Promise.all(users.map(w=>read(token,'confidentialBalanceOf',w.address)));
  const amounts=handles=>Promise.all(users.map((w,i)=>decrypt(w,token,handles[i])));
  const operator=()=>read(token,'isOperator',a.address,core);
  const info=()=>read(core,'merchantInfo',m.address);
  const j=existsSync(file)?json(file):{core,steps:[],before:await balances()};
  check(j.core===core);
  const save=()=>{
    const tmp=new URL(prefix+'second-day.tmp',dir);
    writeFileSync(tmp,JSON.stringify(j),{flush:true});
    renameSync(tmp,file);
  };
  const before=await amounts(j.before);
  if(!j.steps.length){
    check(before[2]>=usd(320)&&!(await operator())&&(await info())[3]===2n&&(await info())[5]===0n);
    check(await decrypt(l,core,await read(core,'offerLiquidity',1n))>=usd(capped?250:50));
    check(!await read(ledger,'paused')&&!await read(ledger,'disputed',m.address));
    save();
  }
  const has=name=>j.steps.some(s=>s.name===name);
  async function send(name,w,address,functionName,args){
    const receipt=await step(j,save,publicClient,name,w.address,address,async()=>{
      const data=encodeFunctionData({abi:abi[address],functionName,args:await args()});
      const request=await w.walletClient.prepareTransactionRequest({to:address,data,type:'legacy',gasPrice:100000000n});
      check(request.chainId===97);
      return w.walletClient.signTransaction(request);
    });
    console.log(name,receipt.transactionHash);
    return receipt;
  }
  async function payment(name,n,amount){
    if(!has(name))check((await info())[3]===BigInt(n-1));
    const receipt=await withOperator({
      name,has,active:operator,
      grant:key=>send(key,a,token,'setOperator',async()=>[core,Number(await clock())+900]),
      revoke:key=>send(key,a,token,'setOperator',async()=>[core,0]),
      pay:()=>send(name,a,core,'pay',async()=>{
        check(await operator());
        return [m.address,...await encrypt(a,core,amount)];
      })
    });
    const row=await read(core,'payment',m.address,BigInt(n));
    same(row.payer,a.address);
    check(BigInt(row.blockNumber)===receipt.blockNumber);
  }
  if(!has('sale'))check(eligible(start,await clock()));
  await payment('sale',3,50);
  const ref=keccak256(toHex(core+'-synthetic-day-two'));
  await send('confirm',issuer,ledger,'confirm',async()=>[ref,m.address,a.address,3n,await clock()+900n,...await encrypt(issuer,ledger,50)]);
  const sale=await read(ledger,'sales',ref);
  check(BigInt(sale[2])>start/86400n && await decrypt(m,ledger,sale[4])===usd(50));
  if(capped){
    // $400 confirmed net and $250 liquidity. Only the $222.22 affordability cap binds.
    if(!has('capacity request')){
      check(eligible(start,await clock()));
      check(await decrypt(l,core,await read(core,'offerLiquidity',1n))>=usd(250));
      await send('capacity prepare '+String(await clock()/86400n),m,ledger,'prepare',async()=>[l.address]);
    }
    await send('capacity request',m,core,'requestAdvance',async()=>[1n,...await encrypt(m,core,250)]);
    const denied=(await read(core,'loansOf',m.address))[1];
    const h=await read(core,'loanHandles',denied);
    await send('capacity decline',m,core,'revealDecision',async()=>{
      const result=await retry(()=>m.sdk.decryption.decryptPublicValues([h[4]]));
      check(result.clearValues[h[4]]===false);
      return [denied,false,result.decryptionProof];
    });
    check((await read(core,'loanInfo',denied))[2]===3 && await decrypt(m,core,h[1])===0n);
    if(!has('request') && await clock()<(await info())[6]+600n){
      console.log('Capacity decline confirmed. Resume after cooldown.');
      return;
    }
  }
  const day=has('request')?j.day:String(await clock()/86400n);
  if(!has('request')){
    check(eligible(start,await clock()) && (await info())[5]===0n);
    j.day=day;
  }
  await send('prepare '+day,m,ledger,'prepare',async()=>[l.address]);
  await send('request',m,core,'requestAdvance',async()=>[1n,...await encrypt(m,core,50)]);
  const ids=await read(core,'loansOf',m.address);
  check(ids.length===(capped?3:2)&&ids[0]===1n);
  const id=ids.at(-1);
  const handles=()=>read(core,'loanHandles',id);
  const loan=()=>read(core,'loanInfo',id);
  const proof=async index=>{
    const handle=(await handles())[index];
    const out=await retry(()=>m.sdk.decryption.decryptPublicValues([handle]));
    check(out.clearValues[handle]===true);
    return [id,true,out.decryptionProof];
  };
  const principal=await decrypt(m,core,(await handles())[1]);
  check(principal===usd(50));
  await send('approve',m,core,'revealDecision',()=>proof(4));
  if(!has('repay'))check((await loan())[2]===2 && await decrypt(m,core,(await handles())[2])===usd(54));
  await payment('repay',4,270);
  const owed=await decrypt(m,core,(await handles())[2]);
  check(owed===0n);
  await send('settle',m,core,'requestSettlement',async()=>[id]);
  await send('finalize',m,core,'finalizeSettlement',()=>proof(5));
  check((await loan())[2]===4 && (await info())[5]===0n);
  if(!(await loan())[4]||has('collect'))await send('collect',l,core,'claimRepayments',async()=>[id]);
  check((await loan())[4]&&!await operator());
  const claim=await decrypt(l,core,await read(core,'claimReceipt',id));
  const delta=reconcile(before,await amounts(await balances()),principal,owed,claim);
  const evidence={chainId:97,core,ledger,synthetic:true,loan:String(id),steps:j.steps,
    principalUSD:50,collectedUSD:54,merchantDelta:delta[0],lenderDelta:delta[1],payerDelta:delta[2],completed:true};
  writeFileSync(output,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
  }
}
run().then(()=>process.exit(0)).catch(e=>{
  console.error('Stopped. Reconcile private journal and chain before retry.',e.name);
  process.exit(1);
});
