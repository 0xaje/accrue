'use client';

import {useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {useState} from 'react';
import {isAddress,parseAbi,zeroAddress,zeroHash,type Address} from 'viem';
import {useAccount} from 'wagmi';
import {ConnectButton} from '@/components/connect-button';
import {Sealed} from '@/components/sealed';
import {Badge,Button,Card,Eyebrow,Field,H1,H2,TxStatus} from '@/components/ui';
import {encryptAmount,publicDecrypt} from '@/lib/accrue-client';
import {ACCRUE,chain,addrUrl,LOAN_STATUS,short,TOKEN,tokenAbi,toUnits} from '@/lib/config';
import {accrueAbi} from '@/lib/generated';
import bundle from '@/lib/verified.json';
import {useTx} from '@/lib/use-tx';

const {verified,run}=bundle as {verified:{core:string;ledger:string;hash:string}|null;run:{steps:{action:string;hash?:string;testUSD?:number}[]}|null};
const {current:release,second}=bundle;
const core=process.env.NEXT_PUBLIC_VERIFIED_CORE??release?.core??verified?.core;
const ledger=process.env.NEXT_PUBLIC_VERIFIED_LEDGER??release?.ledger??verified?.ledger;
const extension=parseAbi(['function ledger() view returns(address)','function claimReceipt(uint256) view returns(bytes32)','function defaultHold(address) view returns(bool)']);
const registry=parseAbi([
  'function core() view returns(address)','function provider() view returns(address)','function paused() view returns(bool)',
  'function disputed(address) view returns(bool)','function prepare(address)','function window(address,uint256) view returns(bytes32)',
  'function sales(bytes32) view returns(address,address,uint64,bytes32,bytes32)',
]);

export default function VerifiedPage(){
  const {address,chainId}=useAccount();
  const configured=core && ledger && isAddress(core) && isAddress(ledger) && core.toLowerCase()!==ACCRUE.toLowerCase() && core!==zeroAddress && ledger!==zeroAddress;
  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6">
    <Eyebrow>Verified revenue pilot · BSC testnet</Eyebrow>
    <H1>From checkout to eligible sales</H1>
    <p className="max-w-3xl text-ink-2">A simulated issuer knows the test order amount. On BNB Smart Chain testnet, the contract uses Zama FHE to compare it with the settled payment and subtract refunds while amounts stay encrypted. A match cannot prove the sale was genuine.</p>
    <div className="grid gap-4 sm:grid-cols-3">{[
      ['01 · Receive','Payments repay existing debt. Unconfirmed receipts add nothing to borrowing power.'],
      ['02 · Reconcile','Up to eight confirmations per 30-day window. Returns reduce net sales on the original sale date.'],
      ['03 · Qualify','Two trading days, returns up to 40% and no payer above 80%. Payments from the financing lender are excluded.']
    ].map(([a,b])=><Card key={a}><Eyebrow>{a}</Eyebrow><p className="mt-3">{b}</p></Card>)}</div>
    {release && core===release.core && ledger===release.ledger && <Card>
      <Eyebrow>Current pilot / encrypted repayment limit</Eyebrow>
      <p className="my-2">At the last 30 days' net sales pace, the repayment share must cover principal and fees by maturity. For $500 of net sales, a 20% share over 90 days covers $300. With an 8% fee, the largest whole-cent advance is $277.77. Future sales can fall.</p>
      <a className="underline" href={addrUrl(release.core)}>Current loan contract</a> / <a className="underline" href={addrUrl(release.ledger)}>Current ledger</a>
      <details className="mt-4">
        <summary className="cursor-pointer font-semibold">Upgraded pilot receipts · day one</summary>
        <p className="my-3">Two payments of $300 and $200, less a $150 return, left $350 in confirmed sales. The $50 request failed the two-day requirement. This result alone does not demonstrate the repayment limit.</p>
        <ol>{bundle.receipts.map(({action,hash},i)=><li key={hash} className="py-1">
          <a className="underline" href={'https://testnet.bscscan.com/tx/'+hash}>Pilot transaction {i+1} · {action}</a>
        </li>)}</ol>
      </details>
    </Card>}
    {verified && <Card>
      <Eyebrow>Earlier pilot · before the repayment cap</Eyebrow>
      <p className="mt-2"><a className="underline" href={addrUrl(verified.core)}>Recorded loan contract</a> · <a className="underline" href={addrUrl(verified.ledger)}>Recorded ledger</a></p>
      {second && <details className="mt-4">
        <summary className="cursor-pointer font-semibold">Second day / $50 advanced and $54 collected</summary>
        <p className="my-3">A $50 confirmed sale brought net receipts to $400. A later $270 payment routed $54 into escrow and cleared the debt. The lender collected once. Test wallet changes were +$316 merchant, +$54 lender and -$320 payer.</p>
        <p>Both runs used a synthetic issuer and the original pilot before the affordability upgrade. Amounts are voluntarily disclosed.</p>
        <ol>{second.steps.map(step=><li key={step.hash} className="py-1"><a className="underline" href={'https://testnet.bscscan.com/tx/'+step.hash}>{step.name}</a></li>)}</ol>
      </details>}
      {run&&<details className="mt-4"><summary className="cursor-pointer font-semibold">One-day test · why the $50 request failed</summary>
        <p className="my-3">A synthetic issuer confirmed $300 and $200. A $150 adjustment left $350. Revenue cleared the $250 floor, but all sales occurred on one UTC day. The contract requires two. Test figures are voluntarily disclosed.</p>
        <ol className="divide-y divide-line">{run.steps.map((step,i)=><li key={i} className="flex justify-between gap-3 py-2 text-sm"><span>{i+1}. {step.action}</span>{step.hash?<a className="underline" href={'https://testnet.bscscan.com/tx/'+step.hash}>Receipt</a>:<b>{step.testUSD} USD</b>}</li>)}</ol>
      </details>}
    </Card>}
    {!configured ? <Card tone="gold"><H2>Local pilot</H2><p className="mt-2">This site has no verified deployment configured. The open v2 demo uses its own sales ledger.</p></Card> :
      !address||chainId!==chain.id ? <ConnectButton/> : <Console key={address+chainId} account={address} vault={core as Address} registryAddress={ledger as Address}/>}
    <div className="flex flex-wrap gap-5 underline"><Link href="/sandbox">Try sample underwriting</Link><Link href="/demo">Open v2 demo</Link></div>
  </div>;
}

function Console({account,vault,registryAddress}:{account:Address;vault:Address;registryAddress:Address}){
  const tx=useTx();
  const client=tx.client!;
  const c={address:vault,abi:accrueAbi};
  const reg={address:registryAddress,abi:registry};
  const ext={address:vault,abi:extension};
  const [target,setTarget]=useState('');
  const [amount,setAmount]=useState('5');
  const [loan,setLoan]=useState('');
  const [offer,setOffer]=useState('1');
  const id=/^[1-9]\d{0,17}$/.test(loan)?BigInt(loan):0n;
  const oid=/^[1-9]\d{0,17}$/.test(offer)?BigInt(offer):0n;
  const state=useQuery({queryKey:['pilot',vault,registryAddress,account,oid.toString(),id.toString(),Boolean(loan)],refetchInterval:20000,
    queryFn:async()=>{
      const [bound,back,asset,provider,paused,disputed,hold,me,operator,offers,loans]=await Promise.all([
        client.readContract({...ext,functionName:'ledger'}),client.readContract({...reg,functionName:'core'}),
        client.readContract({...c,functionName:'token'}),client.readContract({...reg,functionName:'provider'}),
        client.readContract({...reg,functionName:'paused'}),client.readContract({...reg,functionName:'disputed',args:[account]}),
        client.readContract({...ext,functionName:'defaultHold',args:[account]}),client.readContract({...c,functionName:'merchantInfo',args:[account]}),
        client.readContract({address:TOKEN,abi:tokenAbi,functionName:'isOperator',args:[account,vault]}),
        client.readContract({...c,functionName:'offerCount'}),client.readContract({...c,functionName:'loanCount'}),
      ]);
      if(bound.toLowerCase()!==registryAddress.toLowerCase()||back.toLowerCase()!==vault.toLowerCase()||asset.toLowerCase()!==TOKEN.toLowerCase())throw Error('Wrong ledger');
      const terms=oid && oid<=offers?await client.readContract({...c,functionName:'offer',args:[oid]}):undefined;
      const current=loan?id:me[5];
      const info=current && current<=loans?await client.readContract({...c,functionName:'loanInfo',args:[current]}):undefined;
      const handles=info?await client.readContract({...c,functionName:'loanHandles',args:[current]}):undefined;
      const receipt=info?.[4]?await client.readContract({...ext,functionName:'claimReceipt',args:[current]}):undefined;
      const credit=await client.readContract({...c,functionName:'pendingPayout',args:[account]});
      const rows=me[0]?await Promise.all(Array.from({length:8},async(_,i)=>{
        const ref=await client.readContract({...reg,functionName:'window',args:[account,BigInt(i)]});
        if(ref===zeroHash)return null;
        const row=await client.readContract({...reg,functionName:'sales',args:[ref]});
        return {ref,day:Number(row[2]),gross:row[3],net:row[4]};
      })):[];
      return {provider,paused,disputed,hold,me,operator,terms,current,info,handles,receipt,credit,rows,offers,loans};
    }});
  if(state.isError)return <Card>Could not verify the contract pair and asset. Actions disabled. <button onClick={()=>state.refetch()} className="underline">Retry</button></Card>;
  if(!state.data)return <p>Checking pilot addresses…</p>;
  const {me,terms,info,handles,receipt,credit,current,rows,provider,operator,offers,loans}=state.data;
  const standard=terms && terms[2]===10000 && terms[3]===2000 && terms[4]===800 && terms[5]===2 && terms[6]===90 && terms[7]===250000000n && terms[8]===1000000000n;
  const suspended=state.data.hold||state.data.paused||state.data.disputed;
  const busy=!['idle','done','error'].includes(tx.phase);
  const valid=/^\d{1,7}(\.\d{1,6})?$/.test(amount)&&Number(amount)>0&&Number(amount)<=1e6;
  const canPay=isAddress(target)&&target!==zeroAddress&&target.toLowerCase()!==account.toLowerCase();
  const action=(label:string,fn:Parameters<typeof tx.run>[1],disabled=false)=><Button disabled={busy||disabled} onClick={()=>tx.run(label,fn)}>{label}</Button>;
  return <section className="space-y-5">
    <Card>
      <Badge tone="info">Separate pilot</Badge>
      <p className="my-3">Test issuer {short(provider)} · <a className="underline" href={addrUrl(vault)}>Contract {short(vault)}</a> · {String(offers)} offers · {String(loans)} applications</p>
      <p className="mb-4 text-sm">Use existing shielded test dollars. This permission applies only to the pilot. Anyone can see wallet addresses, event timing and references.</p>
      <div className="flex flex-wrap gap-2">
        {!me[0]&&action('Register pilot merchant',({send})=>send({...c,functionName:'registerMerchant',args:['Pilot merchant']}))}
        {action(operator?'Revoke pilot permission':'Allow pilot for one hour',({send})=>send({address:TOKEN,abi:tokenAbi,functionName:'setOperator',args:[vault,operator?0:Math.floor(Date.now()/1000)+3600]}))}
      </div>
      {credit!==zeroHash&&<div className="mt-4"><Sealed label="Pending delivery" contract={vault} handle={credit} who="only you"/>{action('Retry delivery',({send})=>send({...c,functionName:'retryPayout'}))}</div>}
    </Card>
    <Card>
      <H2>Checkout and funding</H2>
      <p className="my-3 text-sm">The amount below applies to the next payment, offer deposit or advance request. Confirm the action in your wallet.</p>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Test dollars" value={amount} onChange={e=>setAmount(e.target.value)}/><Field label="Payment recipient" value={target} onChange={e=>setTarget(e.target.value)}/></div>
      <div className="mt-3">{action('Pay merchant',async({send,setPhase})=>{
        setPhase('encrypting');const e=await encryptAmount(tx.sdk,account,toUnits(amount),vault);
        return send({...c,functionName:'pay',args:[target,e.handle,e.proof]});
      },!operator||!valid||!canPay)}</div>
      <p className="mt-4 text-sm">A mined payment can move zero. Check the credited amount before fulfilling an order. The test issuer confirms orders separately.</p>
      {me[0]&&<><h3 className="mt-5 font-semibold">{String(me[3])} receipts · issuer records</h3>
        {rows.map(r=>r&&<div className="mt-3 grid gap-3 border-t border-line py-3 sm:grid-cols-3" key={r.ref}>
          <p>{short(r.ref)} · {new Date(r.day*86400000).toISOString().slice(0,10)} UTC</p>
          <Sealed label="Matched" contract={registryAddress} handle={r.gross} who="merchant"/>
          <Sealed label="After returns" contract={registryAddress} handle={r.net} who="merchant"/>
        </div>)}</>}
    </Card>
    <Card>
      <H2>Verified financing</H2>
      <p className="my-3">Standard offer · 1× net receipts · $250 floor · $1,000 cap · two wallets · 8% flat fee · 20% of sales · 90 days.</p>
      {action('Create standard offer',({send})=>send({...c,functionName:'createOffer',args:['Verified pilot',10000,2000,800,2,90,250000000n,1000000000n]}))}
      <div className="my-4"><Field label="Offer number" value={offer} onChange={e=>setOffer(e.target.value)}/></div>
      {terms&&!standard&&<p>This offer differs from the standard pilot terms. Choose another number.</p>}
      {terms&&standard&&<><p className="mb-3">Selected #{offer} · {short(terms[0])} · {terms[4]/100}% fee · {terms[3]/100}% of sales · {terms[6]} days</p>
        {terms[0].toLowerCase()===account.toLowerCase()?action('Fund selected offer',async({send,setPhase})=>{
          setPhase('encrypting'); const e=await encryptAmount(tx.sdk,account,toUnits(amount),vault);
          return send({...c,functionName:'fundOffer',args:[oid,e.handle,e.proof]});
        },!operator||!valid):action('Prepare and request $'+amount,async({send,setPhase})=>{
          await send({...reg,functionName:'prepare',args:[terms[0]]});
          setPhase('encrypting');const e=await encryptAmount(tx.sdk,account,toUnits(amount),vault);
          setLoan('');
          return send({...c,functionName:'requestAdvance',args:[oid,e.handle,e.proof]});
        },suspended||!terms[1]||!valid||!me[0]||me[5]!==0n)}
      </>}
      {suspended&&<p>New credit suspended. Existing repayment remains available.</p>}
      <p className="mt-3 text-sm">Two signatures prepare a fresh private assessment and request the advance. A change in records or a UTC rollover requires a fresh assessment.</p>
    </Card>
    <Card>
      <p className="mb-2 text-sm">Latest pilot advance #{String(loans)}. Keep your number to access the claim after settlement.</p>
      <Field label="Advance number · blank for your active loan" value={loan} onChange={e=>setLoan(e.target.value)}/>
      {info&&handles&&<div className="mt-3 space-y-3"><H2>#{String(current)} · {LOAN_STATUS[info[2]]}</H2>
        {info[0].toLowerCase()===account.toLowerCase()&&<Sealed label="Remaining debt" contract={vault} handle={handles[2]} who="merchant"/>}
        {info[2]===1&&action('Reveal decision',async({send,setPhase})=>{
          setPhase('revealing');const r=await publicDecrypt(tx.sdk,handles[4]);
          setLoan(String(current));
          return send({...c,functionName:'revealDecision',args:[current,r.value,r.proof]});
        })}
        {info[2]===2&&action('Check and settle',async({send,setPhase})=>{
          if(handles[5]===zeroHash)await send({...c,functionName:'requestSettlement',args:[current]});
          const h=await client.readContract({...c,functionName:'loanHandles',args:[current]});
          setPhase('revealing');const r=await publicDecrypt(tx.sdk,h[5]);
          setLoan(String(current));
          return send({...c,functionName:'finalizeSettlement',args:[current,r.value,r.proof]});
        })}
        {[4,5].includes(info[2])&&!info[4]&&action('Send escrow to fixed lender',({send})=>send({...c,functionName:'claimRepayments',args:[current]}))}
        {receipt&&<Sealed label="Initial amount delivered" handle={receipt} contract={vault} who="lender only. Check pending delivery for any residual."/>}
      </div>}
    </Card>
    <div className="sticky bottom-2 rounded-xl bg-paper shadow-card"><TxStatus phase={tx.phase} hash={tx.hash} error={tx.error}/></div>
  </section>;
}
