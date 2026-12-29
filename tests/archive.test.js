const test=require('node:test');
const assert=require('node:assert/strict');
const Archive=require('../archive.js');
const Room=require('../room.js');
function setup(){
  const room=Room.create();
  room.done=[true,true];
  room.slots=1;
  room.tiles=['cpu','cpu','pump','pump','cpu','cpu'];
  return {decoded:true,points:20000,room,archive:Archive.fresh()};
}
function advance(g,n){for(let i=0;i<n;i++)Archive.tick(g)}
function complete(g,id,n){
  assert.ok(Archive.start(g,id));
  advance(g,n-1);
  assert.ok(g.archive.task);
  advance(g,1);
  assert.equal(g.archive.task,null);
}
function contacted(){
  const g=setup();
  complete(g,'perception',120);
  assert.ok(Archive.act(g,'scan'));
  complete(g,'drone',180);
  assert.ok(Archive.act(g,'contact'));
  return g;
}
test('M2 gates, funds and available processors are required',()=>{
  const g=setup();
  g.room.done[0]=false;
  assert.equal(Archive.start(g,'perception'),false);
  g.room.done[0]=true;
  assert.equal(Archive.act(g,'scan'),false);
  assert.equal(Archive.act(g,'salvage'),false);
  assert.equal(Archive.start(g,'drone'),false);
  g.points=2999;
  assert.equal(Archive.start(g,'perception'),false);
  g.points=3000;
  g.room.tiles.fill('empty');
  assert.equal(Archive.start(g,'perception'),false);
  assert.equal(g.points,3000);
});
test('GDD travel times, fixed fees, lost production and boost speed',()=>{
  for(const [id,route,fee,times] of [
    ['perception','direct',3000,[120,71,55,48]],['drone','direct',4500,[180,106,82,72]],
    ['drone','detour',4500,[225,133,103,90]],['restore','detour',6000,[240,142,110,96]]]){
    const g=setup();
    g.archive.route=route;
    times.forEach((seconds,i)=>{
      const q=Archive.quote(g,id,i+1);
      assert.equal(q.seconds,seconds);
      assert.equal(q.fee,fee);
      assert.equal(q.lost,seconds*20*(i+1));
    });
    g.room.selected=0;
    Room.equip(g.room,'boost');
    assert.equal(Archive.quote(g,id,1).seconds,Math.ceil(times[0]/2));
  }
});
test('dispatch only advances on powered ticks, even if all machines are assigned',()=>{
  const g=setup();
  g.room.tiles=['cpu','empty','empty','empty','empty','empty'];
  Archive.start(g,'perception');
  advance(g,12);
  assert.equal(Archive.remaining(g),null);
  assert.equal(g.room.best,10);
  assert.equal(g.points,17000);
  Room.refuel(g,0);
  assert.equal(Archive.remaining(g),110);
  advance(g,1);
  assert.equal(g.room.streak,1);
  assert.equal(g.points,16950);
});
test('recall, reload and reallocation preserve work, route and payment',()=>{
  const g=setup();
  g.archive.perception=g.archive.scanned=true;
  Archive.act(g,'detour');
  Archive.start(g,'drone');
  advance(g,55);
  assert.equal(Archive.allocate(g,1),false);
  assert.ok(Archive.recall(g));
  assert.equal(Archive.act(g,'direct'),false);
  const restored=JSON.parse(JSON.stringify(g));
  assert.ok(Archive.allocate(restored,1));
  assert.equal(Archive.quote(restored,'drone').fee,0);
  complete(restored,'drone',100);
  assert.equal(restored.points,20000-4500+55*40+100*20);
});
test('540-second economy, including long-term index and irreversible withdrawal',()=>{
  for(const boosts of [0,2]){
    const g=setup(),r=g.room;
    if(boosts){
      r.slots=2;
      for(const i of [4,5]){r.selected=i;Room.equip(r,'boost')}
    }
    complete(g,'perception',120);
    Archive.act(g,'scan');
    complete(g,'drone',180);
    Archive.act(g,'contact');
    complete(g,'restore',240);
    assert.equal(g.points,20000-13500+(boosts?32400:21600));
    assert.equal(r.index,0);
    assert.equal(Room.plan(g).net,boosts?60:40);
    Room.stop(r);
    r.selected=0;
    assert.equal(Room.build(r,'empty'),false);
    r.selected=1;
    assert.equal(Room.build(r,'swap',0),false);
    assert.ok(Archive.act(g,'withdraw'));
    assert.equal(r.index,null);
    assert.equal(g.archive.outcome,'lost');
    assert.equal(Archive.act(g,'erase'),false);
  }
});
test('seal, unlock question and mutually exclusive decisions survive a reload',()=>{
  for(const choice of ['restore','erase','salvage']){
    const g=contacted();
    g.room.best=299;
    assert.equal(Archive.act(g,'origin'),false);
    g.room.best=300;
    assert.ok(Archive.act(g,'origin'));
    assert.ok(Archive.act(g,'seal'));
    assert.equal(Archive.start(g,'restore'),false);
    assert.equal(Archive.act(g,'erase'),false);
    assert.ok(Archive.act(g,'open'));
    const before=g.points;
    if(choice==='restore'){
      Archive.start(g,'restore');
      Archive.recall(g);
      assert.equal(Archive.act(g,'erase'),false);
      complete(g,choice,240);
    }else{
      assert.ok(Archive.act(g,choice));
      assert.equal(g.points,before);
    }
    if(choice==='salvage'){
      assert.equal(g.room.slots,2);
      assert.equal(Archive.act(g,'family'),false);
      Room.stop(g.room);
      assert.ok(Room.expand(g));
      assert.equal(g.points,before-600);
      assert.equal(g.room.slots,3);
    }
    const again=JSON.parse(JSON.stringify(g));
    assert.equal(Archive.start(again,'restore'),false);
    assert.equal(Archive.act(again,'salvage'),false);
    assert.equal(Archive.act(again,'erase'),false);
    assert.equal(again.archive.outcome,choice);
    assert.deepEqual(again.archive.asked,['origin']);
  }
});
test('only a retained call book can reach the former stations',()=>{
  const g=contacted();
  assert.equal(Archive.act(g,'school'),false);
  assert.ok(Archive.act(g,'erase'));
  for(const id of ['school','weather','ferry','school'])assert.ok(Archive.act(g,id));
  assert.deepEqual(g.archive.called,['school','weather','ferry']);
});
test('mixed parallel speed changes when a dispatched machine runs dry',()=>{
  const g=setup(),r=g.room;
  r.selected=0;
  Room.equip(r,'boost');
  r.tiles[3]='empty';
  Archive.allocate(g,1);
  Archive.start(g,'perception');
  assert.equal(Archive.remaining(g),48);
  advance(g,10);
  assert.deepEqual(Archive.active(g),[0]);
  assert.equal(Archive.remaining(g),48);
  advance(g,48);
  assert.equal(g.archive.perception,true);
});
