const test=require('node:test');
const assert=require('node:assert/strict');
const Archive=require('../archive.js');
const Room=require('../room.js');

function setup(){
  const room=Room.create();
  room.done=[true,true];
  room.tiles[5]='empty';
  return {decoded:true,points:3000,room,archive:Archive.fresh(),fuelTankCapacity:20,lifeRemaining:18,fuelRemaining:0};
}
function complete(g,id){
  assert.ok(Archive.start(g,id));
  const duration=g.archive.task.seconds;
  for(let i=0;i<duration;i++)Archive.tick(g);
  assert.equal(g.archive.task,null);
}
function contacted(){
  const g=setup();
  complete(g,'perception');
  assert.ok(Archive.act(g,'scan'));
  complete(g,'drone');
  assert.ok(Archive.act(g,'contact'));
  return g;
}

test('M2 gates, funds and idle processors are required',()=>{
  const g=setup();
  g.room.done[0]=false;
  assert.equal(Archive.start(g,'perception'),false);
  g.room.done[0]=true;
  assert.equal(Archive.act(g,'scan'),false);
  assert.equal(Archive.act(g,'salvage'),false);
  assert.equal(Archive.start(g,'drone'),false);
  Room.start(g.room);
  assert.equal(Archive.start(g,'perception'),false);
  Room.finish(g.room,true);
  g.points=0;
  assert.equal(Archive.start(g,'perception'),false);
  g.points=3000;
  g.room.tiles.fill('empty');
  assert.equal(Archive.start(g,'perception'),false);
  assert.equal(g.points,3000);
});
test('sharing compute, progress and fees survive a reload',()=>{
  const g=setup();
  assert.equal(Archive.quote(g,'perception',4).rate,0);
  assert.ok(Archive.start(g,'perception'));
  assert.equal(Archive.start(g,'perception'),false);
  Archive.tick(g);
  const restored=JSON.parse(JSON.stringify(g));
  for(let i=0;i<5;i++)Archive.tick(restored);
  assert.equal(restored.points,3000-300-4*5*6+3*20*6);
  assert.equal(restored.archive.perception,true);
  assert.equal(Archive.start(restored,'perception'),false);
});
test('sealing defers the decision, all three outcomes persist and exclude each other',()=>{
  for(const choice of ['restore','erase','salvage']){
    const g=contacted();
    assert.ok(Archive.act(g,'family'));
    assert.ok(Archive.act(g,'seal'));
    assert.equal(Archive.start(g,'restore'),false);
    assert.equal(Archive.act(g,'erase'),false);
    assert.ok(Archive.act(g,'open'));
    const before=g.points;
    if(choice==='restore')complete(g,choice);
    else assert.ok(Archive.act(g,choice));
    if(choice==='salvage'){
      assert.equal(g.lifeRemaining,120);
      assert.equal(g.fuelRemaining,20);
      assert.equal(g.points,before+300);
    }
    const again=JSON.parse(JSON.stringify(g));
    assert.equal(Archive.start(again,'restore'),false);
    assert.equal(Archive.act(again,'salvage'),false);
    assert.equal(Archive.act(again,'erase'),false);
    assert.equal(again.points,g.points);
    assert.equal(again.archive.outcome,choice);
    assert.deepEqual(again.archive.asked,['family']);
  }
});
