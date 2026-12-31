// Synthetic scenarios use integer cents. On-chain amounts have six decimals.
// Offer assumptions match the local VerifiedAccrue tests, including the two-day floor.
export type Sample = { label:string; first:number; second:number; open:number; refund:number; ask:number; daily:number; days:number; share:number; fee:number; term:number };
const base = {first:300,second:200,open:500,refund:0,ask:250,daily:30,days:2,share:20,fee:8,term:90};
export const examples: Sample[] = [
  {...base,label:'Healthy sales'},
  {...base,label:'Unverified sales',first:100,second:100,open:800},
  {...base,label:'Refund',refund:150},
  {...base,label:'One large buyer',first:460,second:40},
  {...base,label:'Slow month',daily:10},
  {...base,label:'Full payoff',refund:150,ask:180,daily:10.8},
];
export function evaluate(s: Sample) {
  const values=[s.first,s.second,s.open,s.refund,s.ask,s.daily];
  if(values.some(v=>!Number.isFinite(v)||v<0||v>1e6||Math.abs(v*100-Math.round(v*100))>1e-6)
    || s.refund>s.first || s.ask===0 || !Number.isInteger(s.days)||s.days<1||s.days>2
    || !Number.isInteger(s.term)||s.term<1||s.term>365
    || !Number.isInteger(s.fee)||s.fee<0||s.fee>50||!Number.isInteger(s.share)||s.share<1||s.share>50) return null;
  const [a,b,open,refund,ask,daily]=values.map(v=>Math.round(v*100));
  const net=a+b-refund;
  // Use whole cents for inputs and floor the affordable principal to cents.
  const affordable=Math.floor(net*s.term*s.share/(30*(100+s.fee)));
  const limit=Math.min(net,100000,affordable);
  const checks:[string,boolean][]=[
    ['At least $250 in net sales',net>=25000],
    ['Two funded wallets',a>refund&&b>0],
    ['Two active days',s.days===2&&a>refund&&b>0],
    ['Returns at most 40%',refund*5<=(a+b)*2],
    ['Largest buyer at most 80%',Math.max(a-refund,b)*5<=net*4],
    ['Within the 1× limit and $1,000 cap',ask<=Math.min(net,100000)],
    ['Projected repayments cover principal and fee',ask<=affordable],
  ];
  const approved=checks.every(([,ok])=>ok);
  // cents × percent gives hundredths of a cent.
  const cost=ask*(100+s.fee);
  const due=approved?cost:0;
  const perDay=daily*s.share;
  const paid=Math.min(due,perDay*s.term);
  return {gross:(a+b+open)/100,net:net/100,limit:limit/100,checks,approved,due:due/10000,paid:paid/10000,
    requestedCost:cost/10000,projected:net*s.term*s.share/300000,
    remaining:(due-paid)/10000,keep:(daily*100*s.term-paid)/10000,
    days:due&&perDay?Math.ceil(due/perDay):null};
}

export const starterLender='0xc837ce0eb8a058c5739c990687f21f414f4497b9';
export function isStarter(offer:{id:bigint;lender:string},contract:string){
  return contract.toLowerCase()==='0x5ec478c8651697d3655ce57f2a548d8a959c788a' && offer.id===2n && offer.lender.toLowerCase()===starterLender;
}
export function demoKey(contract:string,address:string){return ('accrue:97:'+contract+':starter:'+address).toLowerCase()}
export function trackedLoan<T extends {id:bigint;merchant:string;offerId:bigint;status:string}>(loans:T[],wallet:string,selected:string|null){
  const latest=loans.find(l=>l.merchant.toLowerCase()===wallet.toLowerCase()&&l.offerId===2n);
  return latest && latest.id.toString()===selected && ['Active','Repaid'].includes(latest.status)?latest:undefined;
}
