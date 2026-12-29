const test=require('node:test');
const assert=require('node:assert/strict');
const Room=require('../room.js');
const Archive=require('../archive.js');
const Save=require('../save.js');

function setup(){
  return {points:1000,lifeRemaining:35,decoded:true,room:Room.create(),archive:Archive.fresh(),
    fuelTankCapacity:20,fuelRemaining:10,unlocked:true,log:[],history:[]};
}
function finishOrder(g){
  for(let i=0;g.room.run && i<30;i++)Room.tick(g);
  assert.equal(g.room.run,null);
  return g.room.result;
}
test('forecast, support and cancellation never spend player points or refill player tanks',()=>{
  const g=setup(),r=g.room;
  r.done[0]=true;
  Room.build(r,'pump');
  r.choice=1;
  r.fuel[0]=1;
  const before=structuredClone(g);
  assert.deepEqual(Room.forecast(g),{gross:1200});
  assert.deepEqual(g,before);
  Room.start(r);
  for(let i=0;i<6;i++)Room.tick(g);
  const running=structuredClone(g);
  assert.equal(Room.forecast(g,2).gross,1200);
  assert.equal(Room.forecast(g,0).gross,1400);
  assert.deepEqual(g,running);
  assert.equal(Room.support(g,2),false);
  assert.ok(Room.support(g,0));
  assert.equal(g.lifeRemaining,15);
  g.lifeRemaining=35;
  const loaded=JSON.parse(JSON.stringify(g));
  assert.equal(Room.support(loaded,1),false);
  assert.equal(loaded.lifeRemaining,35);
  assert.equal(finishOrder(loaded).gross,1400);
  assert.equal(loaded.points,1000);
  Room.finish(r,true);
  assert.equal(r.fuel[0],1);
  assert.equal(g.points,1000);
  assert.ok(!r.done[1]);
});
test('portable power requires a compatible order, actual need and sufficient durability',()=>{
  const g=setup(),r=g.room;
  r.choice=0;
  Room.start(r);
  assert.equal(Room.support(g,0),false);
  Room.finish(r,true);
  r.done[0]=true;
  r.choice=1;
  Room.start(r);
  assert.equal(Room.support(g,4),false);
  g.lifeRemaining=19;
  assert.equal(Room.support(g,1),false);
  g.lifeRemaining=20;
  assert.ok(Room.support(g,1));
  assert.equal(g.lifeRemaining,0);
});
test('relay is one-time and does not discount field energy or pay out boosted production',()=>{
  const g=setup(),r=g.room;
  r.choice=3;
  r.done=[true,true];
  r.slots=1;
  r.tiles=['cpu','cpu','pump','pump','cpu','cpu'];
  Room.expand(g);
  for(const i of [4,5]){
    r.selected=i;
    Room.equip(r,'boost');
  }
  assert.equal(Room.forecast(g).gross,3600);
  assert.equal(Room.plan(g).net,80);
  Room.start(r);
  assert.equal(Room.expand(g),false);
  assert.equal(Room.equip(r,'boost'),false);
  finishOrder(g);
  assert.equal(r.relay,true);
  assert.equal(g.points,400);
  assert.equal(Room.plan(g).net,80);
  assert.equal(Room.start(r),false);
});
test('old saves migrate paid work and module gates, newer saves are rejected',()=>{
  const g=setup(),r=g.room;
  delete r.upgrades;
  delete r.fuel;
  r.slots=2;
  r.done=[true,false];
  const early=Save.read(JSON.stringify(g));
  assert.equal(early.room.slots,0);
  assert.equal(early.points,1600);
  r.done=[true,true];
  r.tiles[5]='empty';
  g.archive.task={id:'perception',elapsed:3,seconds:6};
  const migrated=Save.read(JSON.stringify(g));
  assert.equal(migrated.room.slots,2);
  assert.ok(Archive.start(migrated,'perception'));
  assert.equal(Archive.remaining(migrated),60);
  assert.equal(migrated.points,1000);
  assert.deepEqual(Save.read(JSON.stringify(migrated)),migrated);
  assert.throws(()=>Save.read('{"version":99}'),/更新版本/);
  assert.throws(()=>Save.read('bad'));
});
test('a legacy order resumes once without replaying past income',()=>{
  const g=setup(),r=g.room;
  Room.build(r,'cpu');
  r.choice=0;
  r.run={gross:600,elapsed:6,fuel:[4,4,4,4,4,0]};
  const migrated=Save.read(JSON.stringify(g));
  assert.equal(finishOrder(migrated).gross,1000);
  assert.equal(migrated.points,1000);
  assert.equal(migrated.room.done[0],true);
  assert.equal(Room.start(migrated.room),false);
});

test('pre-gate saves keep installed equipment and active long orders',()=>{
  for(const state of ['pump','running','selected']){
    const g=setup(), r=g.room;
    g.version=Save.version;
    r.choice=1;
    if(state==='pump')r.tiles[4]='pump';
    if(state==='running')r.run={elapsed:4,gross:320,fuel:[6,6,6,6,0,0]};
    const restored=Save.read(JSON.stringify(g));
    assert.equal(Room.supplyAvailable(restored.room),state!=='selected');
    assert.equal(restored.room.choice,state==='selected'?0:1);
    if(state==='pump')assert.equal(restored.room.tiles[4],'pump');
    if(state==='running')assert.equal(finishOrder(restored).gross,800);
  }
});
