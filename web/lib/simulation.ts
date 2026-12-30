// One signer pool per deployment. The lease outlives the 60s function.
// A reserved receipt number remains unavailable while a transaction may be pending.
const acquire = `
if redis.call('EXISTS',KEYS[1],KEYS[2],KEYS[3])>0 then return 0 end
if tonumber(redis.call('GET',KEYS[4]) or 0)>=tonumber(ARGV[2]) then return 0 end
if tonumber(redis.call('GET',KEYS[5]) or 0)>=tonumber(ARGV[3]) then return 0 end
redis.call('SET',KEYS[1],ARGV[1],'EX',90)
redis.call('SET',KEYS[2],ARGV[1],'EX',300)
redis.call('SET',KEYS[3],ARGV[1],'EX',20)
for i=4,5 do
  if redis.call('INCR',KEYS[i])==1 then redis.call('EXPIRE',KEYS[i],86400) end
end
return 1`;
const release = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0`;
const memory=new Map<string,{value:number;until:number}>();
export async function reserve(contract:string,merchant:string,count:string,env:NodeJS.ProcessEnv=process.env,now=Date.now(),request=fetch){
  const root='{accrue:97:'+contract.toLowerCase()+'}';
  const who=root+':'+merchant.toLowerCase();
  const keys=[root+':lock',who+':receipt:'+count,who+':cooldown',who+':day',root+':day'];
  const limit=Number(env.SIMULATOR_DAILY_LIMIT??25),budget=Number(env.SIMULATOR_GLOBAL_LIMIT??150);
  if(![limit,budget].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Invalid simulator limits');
  const url=env.UPSTASH_REDIS_REST_URL, token=env.UPSTASH_REDIS_REST_TOKEN;
  if(url||token||env.SIMULATOR_REQUIRE_SHARED==='1'){
    if(!url||!token||!url.startsWith('https://'))throw Error('Shared simulator store unavailable');
    const run=async(command:string[])=>{
      const r=await request(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(command),signal:AbortSignal.timeout(4000),cache:'no-store',redirect:'error'});
      if(!r.ok)throw Error('Simulator store rejected command');
      const result=await r.json();
      if(result.error||![0,1].includes(result.result))throw Error('Invalid simulator store response');
      return result.result;
    };
    const ticket=crypto.randomUUID();
    if(!await run(['EVAL',acquire,'5',...keys,ticket,String(limit),String(budget)]))return null;
    return async()=>{await run(['EVAL',release,'1',keys[0],ticket])};
  }
  for(const [k,entry] of memory)if(entry.until<=now)memory.delete(k);
  if(keys.slice(0,3).some(k=>memory.has(k))||(memory.get(keys[3])?.value??0)>=limit||(memory.get(keys[4])?.value??0)>=budget)return null;
  const lock={value:1,until:now+90000};
  memory.set(keys[0],lock);
  memory.set(keys[1],{value:1,until:now+300000});
  memory.set(keys[2],{value:1,until:now+20000});
  for(const k of keys.slice(3)){
    const entry=memory.get(k)??{value:0,until:now+86400000};
    entry.value++;memory.set(k,entry);
  }
  return async()=>{if(memory.get(keys[0])===lock)memory.delete(keys[0])};
}
