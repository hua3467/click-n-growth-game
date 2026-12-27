const test=require('node:test');
const assert=require('node:assert/strict');
const Room=require('../room.js');
const Archive=require('../archive.js');

function setup(){
  return {points:1000,lifeRemaining:35,decoded:true,room:Room.create(),archive:Archive.fresh()};
}
function finishOrder(g){
  for(let i=0;g.room.run && i<120;i++)Room.tick(g);
  assert.equal(g.room.run,null);
  return g.room.result;
}

test('forecast agrees with live spending and never changes the job or unlocks rewards',()=>{
  const g=setup(),r=g.room;
  Room.build(r,'pump');
  r.selected=2;
  assert.ok(Room.equip(r,'boost'));
  r.choice=1;
  const before=structuredClone(g);
  assert.deepEqual(Room.forecast(g),{gross:1800,net:1400,elapsed:30});
  assert.deepEqual(g,before);
  Room.start(r);
  for(let i=0;i<6;i++)Room.tick(g);
  const running=structuredClone(g);
  assert.deepEqual(Room.forecast(g,2),{gross:1800,net:1450,elapsed:30});
  assert.deepEqual(Room.forecast(g,0),{gross:2000,net:1600,elapsed:30});
  assert.deepEqual(g,running);
  assert.ok(Room.support(g,0));
  assert.equal(g.lifeRemaining,15);
  g.lifeRemaining=35; // Test the one-use limit independently of the remaining durability.
  const loaded=JSON.parse(JSON.stringify(g));
  assert.equal(Room.support(loaded,1),false);
  assert.equal(loaded.lifeRemaining,35);
  const result=finishOrder(loaded);
  assert.equal(result.spent,400);
  assert.equal(result.gross,2000);
  assert.equal(loaded.points,2600);
  assert.deepEqual(loaded.room.done,[false,true]);
});

test('portable power requires a compatible order, an actual need and sufficient durability',()=>{
  const g=setup(),r=g.room;
  for(const choice of [0,2]){
    r.choice=choice;
    Room.start(r);
    assert.equal(Room.support(g,0),false);
    Room.finish(r,true);
  }
  assert.equal(g.lifeRemaining,35);
  r.choice=1;
  r.selected=0;
  Room.equip(r,'cell');
  Room.start(r);
  assert.equal(Room.support(g,0),false);
  assert.equal(Room.support(g,4),false);
  g.lifeRemaining=19;
  assert.equal(Room.support(g,1),false);
  assert.equal(g.lifeRemaining,19);
  g.lifeRemaining=20;
  assert.ok(Room.support(g,1));
  assert.equal(g.lifeRemaining,0);
});

test('a paid second slot enables a station-free long order, follows a swap and is reusable',()=>{
  const g=setup(),r=g.room;
  Room.build(r,'cpu');
  assert.equal(Room.expand(g),false);
  Room.start(r);
  finishOrder(g);
  assert.ok(Room.equip(r,'cell'));
  r.selected=0;
  assert.equal(Room.equip(r,'cell'),false);
  assert.ok(Room.expand(g));
  assert.equal(Room.expand(g),false);
  assert.equal(g.points,1400);
  assert.ok(Room.equip(r,'cell'));
  Room.build(r,'swap',1);
  assert.equal(r.upgrades[1],'cell');
  assert.equal(r.upgrades[0],null);
  r.choice=1;
  assert.deepEqual(Room.forecast(g),{gross:1800,net:1800,elapsed:30});
  assert.equal(r.tiles[5],'locked');
  Room.start(r);
  r.selected=1;
  assert.equal(Room.equip(r,'boost'),false);
  finishOrder(g);
  assert.equal(r.tiles[5],'empty');
  Room.build(r,'empty');
  assert.equal(Room.free(r),1);
  assert.equal(r.upgrades[1],null);
});

test('relay is optional and halves only energy, assigning a boosted machine exchanges income for speed',()=>{
  const g=setup(),r=g.room;
  r.choice=3;
  r.done=[true,false];
  Room.start(r);
  assert.equal(r.run,null);
  r.done[1]=true;
  r.tiles=['cpu','cpu','pump','pump','cpu','cpu'];
  Room.expand(g);
  for(const i of [4,5]){
    r.selected=i;
    Room.equip(r,'boost');
  }
  const base=Archive.quote(g,'perception',1);
  assert.equal(base.energy,120);
  assert.deepEqual(Room.forecast(g),{gross:3600,net:2600,elapsed:30});
  assert.equal(r.relay,false);
  Room.start(r);
  finishOrder(g);
  assert.equal(r.relay,true);
  assert.deepEqual(Archive.quote(g,'perception',1),{...base,energy:60,cost:480});
  assert.equal(Archive.allocate(g,0),false);
  assert.ok(Archive.allocate(g,4));
  assert.ok(Archive.allocate(g,0));
  assert.ok(Archive.start(g,'perception'));
  assert.equal(Archive.allocate(g,1),false);
  assert.equal(g.archive.task.seconds,3);
  assert.equal(g.archive.task.rate,80);
  assert.equal(g.archive.task.cost,390);
});

test('legacy room and allocation load without upgrades, detour is locked on launch',()=>{
  const g=setup(),r=g.room,a=g.archive;
  delete r.upgrades;
  delete r.slots;
  delete r.relay;
  r.done=[true,true];
  a.units=2;
  a.scanned=a.perception=true;
  assert.deepEqual(Archive.assigned(g),[0,1]);
  r.selected=0;
  Room.build(r,'pump');
  assert.deepEqual(Archive.assigned(g),[1,2]);
  r.selected=1;
  Room.equip(r,'cell');
  assert.equal(Archive.quote(g,'drone',2).cost,240);
  assert.ok(Archive.act(g,'detour'));
  assert.ok(Archive.start(g,'drone'));
  assert.equal(a.task.seconds,5);
  assert.equal(a.task.cost,400);
  assert.equal(Archive.act(g,'direct'),false);
  for(let i=0;i<5;i++)Archive.tick(g);
  assert.equal(g.points,700);
  assert.equal(Archive.act(g,'direct'),false);
  assert.ok(Archive.act(g,'contact'));
  assert.equal(Archive.quote(g,'restore',2).fee,150);
});
