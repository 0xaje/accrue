import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reserve} from '../lib/simulation.ts';
test('pool serialization, cooldown, receipt replay and global budget',async()=>{
  const lock=(wallet,index,t)=>reserve('pilot',wallet,String(index),{SIMULATOR_GLOBAL_LIMIT:'2'},t);
  const done=await lock('a',0,0);
  assert.equal(await lock('b',0,1),null);
  await done();
  assert.equal(await lock('a',1,10000),null);
  assert.equal(await lock('a',0,23000),null);
  await (await lock('a',1,24000))();
  assert.equal(await lock('b',0,60000),null);
  assert.ok(await lock('b',0,86401000));
});
test('shared mode fails closed and releases by ticket',async()=>{
  await assert.rejects(reserve('x','a','0',{SIMULATOR_REQUIRE_SHARED:'1'}));
  const commands=[];
  const done=await reserve('x','a','0',{UPSTASH_REDIS_REST_URL:'https://example.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'},0,async(_,req)=>{
    commands.push(JSON.parse(req.body));return Response.json({result:1});
  });
  await done();
  assert.equal(commands[0][8],commands[1][4]);
  assert.equal(commands[0][3],commands[1][3]);
});
