// Creates a separate pilot. Never rewrites the open ledger or its evidence.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createPublicClient,createWalletClient,http,encodeDeployData,keccak256,isAddress,zeroAddress} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {bscTestnet as chain} from 'viem/chains';

const output=new URL('../../deployments/affordability-bsc-testnet.json',import.meta.url);
const journal=new URL('../../deployments/affordability-pending.json',import.meta.url);
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const open=load('../../deployments/bsc-testnet.json');
const pilot=load('../artifacts/contracts/VerifiedAccrue.sol/VerifiedAccrue.json');
const ledger=load('../artifacts/contracts/VerifiedAccrue.sol/VerifiedLedger.json');
function requireState(ok,label){if(!ok)throw Error(label)}
async function deploy(){
  for(const c of [pilot,ledger])requireState((c.deployedBytecode.length-2)/2<=24576,'Runtime too large');
  requireState((pilot.bytecode.length-2)/2+96<=49152,'Init code too large');
  if(process.argv[2]==='--check'){
    console.log('Pilot and ledger runtime bytes',...[pilot,ledger].map(c=>(c.deployedBytecode.length-2)/2));
    return;
  }
  requireState(process.argv[2]==='--affordability','Explicit deployment flag required');
  requireState(!existsSync(output),'Already recorded');
  const transport=http('https://bsc-testnet-dataseed.bnbchain.org');
  const client=createPublicClient({chain,transport});
  requireState(await client.getChainId()===97 && open.chainId===97,'Chain mismatch');
  let pending;
  if(existsSync(journal)) pending=JSON.parse(readFileSync(journal,'utf8'));
  else {
    const provider=process.env.ACCRUE_PROVIDER_ADDRESS;
    requireState(isAddress(provider)&&provider!==zeroAddress&&provider.toLowerCase()!==open.deployer.toLowerCase(),'Use a separate test provider');
    const key=process.env.ACCRUE_WALLETS_FILE
      ?JSON.parse(readFileSync(process.env.ACCRUE_WALLETS_FILE,'utf8')).wallets.find(w=>w.role==='deployer').privateKey
      :process.env.BSC_TESTNET_PRIVATE_KEY;
    const account=privateKeyToAccount(key);
    requireState(account.address.toLowerCase()===open.deployer.toLowerCase(),'Expected original testnet deployer');
    const wallet=createWalletClient({chain,account,transport});
    const data=encodeDeployData({abi:pilot.abi,bytecode:pilot.bytecode,args:[open.token,provider,account.address]});
    const request=await wallet.prepareTransactionRequest({data,type:'legacy',gasPrice:100000000n});
    requireState(request.chainId===97 && request.gas<15000000n,'Check chain and gas');
    const signed=await wallet.signTransaction(request);
    const hash=keccak256(signed);
    pending={hash,provider};
    writeFileSync(journal,JSON.stringify(pending),{flag:'wx',flush:true});
    requireState(await client.sendRawTransaction({serializedTransaction:signed})===hash,'Check hash');
    console.log('Submitted',hash);
  }
  const {hash,provider}=pending;
  const receipt=await client.waitForTransactionReceipt({hash,timeout:180000});
  const core=receipt.contractAddress;
  requireState(receipt.status==='success'&&core&&receipt.from.toLowerCase()===open.deployer.toLowerCase(),'Check receipt');
  const read=(address,abi,functionName)=>client.readContract({address,abi,functionName});
  const registry=await read(core,pilot.abi,'ledger');
  for(const [address,abi,field,expected] of [[core,pilot.abi,'token',open.token],[registry,ledger.abi,'core',core],[registry,ledger.abi,'provider',provider],[registry,ledger.abi,'admin',open.deployer]]){
    requireState((await read(address,abi,field)).toLowerCase()===expected.toLowerCase(),'Contract binding mismatch');
  }
  const record={chainId:97,core,ledger:registry,token:open.token,provider,admin:open.deployer,hash,block:String(receipt.blockNumber)};
  writeFileSync(output,JSON.stringify(record,null,2)+'\n',{flag:'wx'});
  console.log(record);
}
deploy().catch(()=>{console.error('Pilot deployment stopped. Check configuration, journal and deployment receipt before retrying.');process.exitCode=1});
