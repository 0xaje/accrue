/** Local planning assumptions only. Amounts on chain use integer token units. */
export function estimate(daily:number,ask:number,ratio:number,share:number,fee:number,cap:number,term:number) {
  const valid = [daily,ask,ratio,share,fee,cap,term].every(x => Number.isFinite(x) && x >= 0 && x <= 1e12)
    && term > 0 && Number.isInteger(term) && ratio > 0 && ratio <= 2 && share >= 1 && share <= 50 && fee <= 50;
  const limit = valid ? Math.min(daily * 30 * ratio,cap) : 0;
  const approved = valid && ask > 0 && ask <= limit;
  const owed = approved ? ask * (1 + fee/100) : 0;
  const perDay = valid ? daily * share / 100 : 0;
  const days = approved ? Math.ceil(owed/perDay - 1e-9) : 0;
  const curve = Array.from({length:Math.min(days+1,365)},(_,i)=>Math.max(0,owed-perDay*i));
  const shortfall = Math.max(0,owed-perDay*term);
  return {limit,approved,owed,perDay,days,curve,keep:daily-perDay,shortfall,
    requiredDaily:approved ? owed*100/(share*term) : 0,
    suggested:valid ? Math.floor(100*Math.min(limit,perDay*term/(1+fee/100)))/100 : 0};
}

export function paymentLabel(amount:bigint) {
  if (amount === 0n) return 'No funds moved';
  const cents = (amount % 1000000n).toString().padStart(6,'0').replace(/0{1,4}$/,'').padEnd(2,'0');
  return 'Paid $'+(amount/1000000n).toLocaleString('en-US')+'.'+cents;
}
