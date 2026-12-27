const test=require('node:test');
const assert=require('node:assert/strict');
const Room=require('../room.js');

function play(game,choice){
  const r=game.room;
  r.choice=choice;
  Room.start(r);
  for(let i=0;i<Room.jobs[choice].seconds && r.run;i++)Room.tick(game);
  return r.result;
}

test('equal budgets: GDD yields and one payment per extra tank',()=>{
  for(const [pos,short,long,spent] of [[-1,1000,1000,0],[4,800,1200,100],[2,800,2000,300]]){
    const game={points:150,room:Room.create()};
    Room.build(game.room,'cpu');
    if(pos>=0){
      game.room.selected=pos;
      Room.build(game.room,'pump');
    }
    assert.equal(play(game,0).gross,short);
    assert.equal(game.room.result.spent,0);
    game.points=150;
    const result=play(game,1);
    assert.equal(result.gross,long);
    assert.equal(result.spent,spent);
    assert.equal(game.points,150+long-spent);
  }
});

test('only two distinct deliveries unlock B3 and replays preserve its building',()=>{
  const game={points:0,room:Room.create()},r=game.room;
  Room.build(r,'cpu');
  play(game,0);
  play(game,0);
  assert.equal(r.tiles[5],'locked');
  Room.build(r,'pump');
  Room.build(r,'swap',2);
  play(game,1);
  assert.equal(r.tiles[5],'empty');
  r.selected=5;
  Room.build(r,'cpu');
  play(game,1);
  assert.equal(r.tiles[5],'cpu');
});

test('shared processor, insufficient credit, no diagonal or row wrap',()=>{
  const game={points:49,room:Room.create()},r=game.room;
  r.tiles=['pump','cpu','cpu','pump','cpu','locked'];
  assert.deepEqual(Room.coverage(r.tiles),[false,true,true,false,false,false]);
  assert.equal(Room.adjacent(1,2),false);
  r.choice=1;
  Room.start(r);
  Room.build(r,'pump');
  assert.equal(r.tiles[4],'cpu');
  r.run.fuel.fill(0);
  Room.tick(game);
  assert.equal(game.points,49);
  game.points=100;
  Room.tick(game);
  assert.equal(r.run.spent,100);
  assert.equal(game.points,40);
  Room.finish(r,true);
  assert.equal(r.done[1],false);
});

test('autonomy needs 60 consecutive productive seconds',()=>{
  const game={points:0,room:Room.create()},r=game.room;
  r.choice=2;
  Room.build(r,'pump');
  Room.start(r);
  for(let i=0;i<59;i++)Room.tick(game);
  assert.equal(r.awakened,false);
  Room.tick(game);
  assert.equal(r.awakened,true);
  assert.equal(Room.refuel(game,0),true);
  assert.equal(r.run.fuel[0],10);
});
