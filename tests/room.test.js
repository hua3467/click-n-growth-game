const test=require('node:test');
const assert=require('node:assert/strict');
const Room=require('../room.js');

function advance(g,n){
  for(let i=0;i<n;i++)Room.tick(g);
}
function order(g,choice){
  const r=g.room;
  r.choice=choice;
  const before=structuredClone(g), expected=Room.forecast(g);
  assert.deepEqual(g,before);
  assert.ok(Room.start(r));
  advance(g,Room.jobs[choice].seconds);
  assert.equal(r.run,null);
  assert.equal(g.points,before.points);
  assert.deepEqual(r.fuel,before.room.fuel);
  assert.equal(r.result.gross,expected.gross);
  return r.result.gross;
}
test('GDD examples use customer power, restore charge and award no points',()=>{
  for(const [pos,short,long] of [[-1,1000,1000],[4,800,1200],[2,800,2000]]){
    const g={points:0,room:Room.create()},r=g.room;
    r.fuel.fill(2);
    Room.build(r,'cpu');
    if(pos>=0){
      r.selected=pos;
      r.tiles[pos]='pump'; // Compare the same hypothetical board under both deadlines.
    }
    assert.equal(order(g,0),short);
    r.done[0]=true;
    assert.equal(order(g,1),long);
  }
});
test('all five-tile layouts have 1 short and 6 long solutions, never both',()=>{
  let short=0,long=0;
  for(let mask=0;mask<3**5;mask++){
    const g={points:0,room:Room.create()},r=g.room;
    for(let i=0;i<5;i++)r.tiles[i]=['cpu','pump','empty'][Math.floor(mask/3**i)%3];
    r.choice=0;
    const a=Room.forecast(g).gross>=1000;
    r.done[0]=true;
    r.choice=1;
    const b=Room.forecast(g).gross>=1800;
    assert.ok(!a||!b);
    short+=a;long+=b;
  }
  assert.deepEqual([short,long],[1,6]);
});
test('one-time deliveries gate B3, modules and relay',()=>{
  const g={points:5000,room:Room.create()},r=g.room;
  r.choice=3;
  assert.equal(Room.start(r),false);
  Room.build(r,'cpu');
  order(g,0);
  assert.equal(Room.start(r),false);
  assert.equal(Room.equip(r,'boost'),false);
  assert.equal(Room.expand(g),false);
  assert.equal(r.tiles[5],'locked');
  Room.build(r,'pump');
  Room.build(r,'swap',2);
  order(g,1);
  assert.equal(r.tiles[5],'empty');
  assert.equal(r.slots,1);
  r.selected=0;
  assert.ok(Room.equip(r,'boost'));
  r.selected=1;
  assert.equal(Room.equip(r,'cell'),false);
  assert.ok(Room.expand(g));
  assert.equal(g.points,4400);
  assert.ok(Room.equip(r,'cell'));
  assert.ok(Room.expand(g));
  assert.equal(g.points,400);
  assert.equal(Room.expand(g),false);
  assert.ok(Room.refuel(g,1));
  assert.equal(g.points,300);
  assert.ok(Room.build(r,'swap',0));
  assert.equal(r.upgrades[0],'cell');
  assert.equal(r.fuel[0],30);
  Room.build(r,'empty');
  assert.equal(Room.free(r),2);
});
test('no diagonal or row wrap, automatic supply charged once and storage survives restarts',()=>{
  const g={points:100,room:Room.create()},r=g.room;
  r.tiles=['pump','cpu','cpu','pump','cpu','locked'];
  assert.deepEqual(Room.coverage(r.tiles),[false,true,true,false,false,false]);
  assert.equal(Room.adjacent(1,2),false);
  Room.watch(r);
  assert.equal(Room.build(r,'pump'),false);
  advance(g,4);
  assert.equal(g.points,300);
  Room.stop(r);
  assert.equal(r.fuel[4],6);
  Room.build(r,'empty');
  Room.build(r,'cpu');
  Room.watch(r);
  advance(g,7);
  assert.equal(r.fuel[4],0);
  assert.equal(g.points,630);
  assert.ok(Room.refuel(g,4));
  assert.equal(r.fuel[4],10);
  assert.equal(g.points,580);
});
test('watch continues past 120, freezes for orders and resets only current streak on shutdown',()=>{
  const g={points:100,room:Room.create()},r=g.room;
  r.done[0]=true;
  Room.build(r,'pump');
  Room.watch(r);
  advance(g,59);
  assert.equal(r.awakened,false);
  advance(g,1);
  assert.ok(r.awakened);
  advance(g,90);
  order(g,1);
  assert.equal(r.streak,150);
  assert.ok(r.watching);
  advance(g,1);
  Room.stop(r);
  assert.equal(r.streak,0);
  assert.equal(r.best,151);
});
test('relay bridges 30 powerless seconds only, never a manual shutdown',()=>{
  for(const [relay,delay,expected] of [[false,1,1],[true,30,11],[true,31,1]]){
    const g={points:0,room:Room.create()},r=g.room;
    r.relay=relay;
    Room.watch(r);
    advance(g,10+delay);
    assert.ok(Room.refuel(g,0));
    Room.tick(g);
    assert.equal(r.streak,expected);
    Room.stop(r);
    assert.equal(r.streak,0);
  }
});

test('supply stations and the long order are locked in the simulation until the first delivery',()=>{
  const r=Room.create(),g={room:r};
  assert.equal(Room.build(r,'pump'),false);
  r.choice=1;
  assert.equal(Room.start(r),false);
  assert.equal(Room.forecast(g),null);
  order(g,0);
  assert.equal(Room.build(r,'pump'),false);
  Room.build(r,'cpu');
  order(g,0);
  assert.ok(Room.build(r,'pump'));
  assert.equal(order(g,1),1200);
});
