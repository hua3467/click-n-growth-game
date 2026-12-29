// Loads the real page scripts against a minimal DOM stand-in, then clicks through every job.
// It covers script errors and displayed text. It does not cover layout or styles.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const Room=require('../room.js');

const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

function classes(){
  const names=new Set();
  return {add:n=>names.add(n),remove:n=>names.delete(n),contains:n=>names.has(n),
    toggle:(n,on=!names.has(n))=>{on?names.add(n):names.delete(n);return on}};
}
class Element{
  constructor(){
    Object.assign(this,{children:[],parts:new Map(),attributes:{},dataset:{},style:{},
      classList:classes(),textContent:'',hidden:false,disabled:false,open:false});
  }
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  remove(){}
  setAttribute(name,value){this.attributes[name]=value}
  querySelector(selector){
    // The room asks for wires only to learn whether one has already been drawn.
    if(selector.startsWith('.wire'))return null;
    if(!this.parts.has(selector))this.parts.set(selector,new Element());
    return this.parts.get(selector);
  }
  getBoundingClientRect(){return {top:0,left:0,width:0,height:0}}
  scrollIntoView(){}
  showModal(){this.open=true}
  close(){this.open=false}
  getContext(){
    return new Proxy({},{get:(o,key)=>o[key]??(()=>({addColorStop(){}})),
      set:(o,key,value)=>{o[key]=value;return true}});
  }
  click(){if(!this.disabled)this.onclick?.()}
}

function openRoom(initial){
  // Only ids present in index.html resolve, so a renamed element fails here too.
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const page=new Element(), store=new Map(), timers=new Map();
  let nextTimer=1;
  const save={points:5000,fuelTankCapacity:20,fuelRemaining:20,lifeRemaining:120,
    unlocked:true,detected:true,decoded:true,records:true,round:1,log:[],history:[],
    inRoom:true,room:{...Room.create(),done:[true,true],
      tiles:['cpu','cpu','pump','cpu','cpu','empty']}};
  if(initial!==null)store.set('eleventh_second_m1_v1',JSON.stringify(initial||save));
  const context=vm.createContext({
    console,URLSearchParams,location:{search:''},
    document:{body:new Element(),getElementById:id=>elements.get(id)??null,
      querySelector:s=>page.querySelector(s),createElement:()=>new Element(),addEventListener(){}},
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    setInterval:fn=>{timers.set(nextTimer,fn);return nextTimer++},
    clearInterval:id=>timers.delete(id),setTimeout(){},
    matchMedia:()=>({matches:true}),scrollTo(){}
  });
  context.window=context;
  for(const [,src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)){
    vm.runInContext(fs.readFileSync(path.join(root,src),'utf8'),context,{filename:src});
  }
  return {
    $:id=>elements.get(id),
    saved:()=>JSON.parse(store.get('eleventh_second_m1_v1')),
    advance(seconds){for(let i=0;i<seconds;i++)for(const fn of [...timers.values()])fn()}
  };
}

test('first blackout freezes the clock, second hints, both GDD routes decode on time',()=>{
  for(const turbo of [true,false]){
    let {$,advance,saved}=openRoom(null);
    assert.ok($('power').hidden);
    $('run').click();
    advance(10);
    assert.equal($('time').textContent,'00:10');
    assert.equal($('goal').textContent,'连接在第 10 秒中断');
    assert.ok(!$('power').hidden);
    assert.ok($('manual').hidden);
    assert.equal(openRoom(saved()).$('time').textContent,'00:10');
    if(turbo)$('turbo').click();
    $('run').click();
    advance(10);
    assert.match($('goal').textContent,/储能可以扩容/);
    if(!turbo)for(let i=0;i<3;i++){$('run').click();advance(10)}
    $('upgrade').click();
    assert.equal(saved().points,turbo?100:0);
    $('run').click();
    advance(11);
    assert.equal(saved().detected,true);
    assert.equal(saved().decoded,false);
    advance(4);
    assert.equal(saved().decoded,true);
    assert.match($('goal').textContent,/让线路保持畅通/);
  }
});
test('manual recovery stops at the price of the missing supply',()=>{
  const g=openRoom(null);
  g.$('run').click();g.advance(10);
  const {$,saved}=openRoom({...g.saved(),points:45});
  assert.equal($('manual').hidden,false);
  $('manual').click();
  assert.equal($('manual').hidden,true);
  $('manual').click();
  assert.equal(saved().points,50);
});
test('jobs can be run, saved and cancelled, completed orders cannot be repeated',()=>{
  for(const i of [0,1,3]){
    const base=openRoom().saved();
    if(i!==3)base.room.done=[i===1,false];
    const {$,saved,advance}=openRoom(base);
    const order=$('orders').children[i===3?2:i];
    order.click();
    assert.equal(order.attributes['aria-pressed'],'true');
    assert.ok($('launch').textContent.includes(Room.jobs[i].name));
    $('launch').click();
    advance(3);
    assert.equal(saved().room.run.elapsed,3);
    assert.ok($('account').textContent.includes('用时 3 秒'));
    $('launch').click();
    assert.equal(saved().room.run,null);
    assert.match($('result').textContent,/委托已取消/);
  }
  const {$}=openRoom();
  assert.ok($('orders').children[0].disabled);
});
test('watch, exploration and reload share one clock, reset clears it',()=>{
  const {$,saved,advance}=openRoom();
  $('watch').click();
  advance(59);
  assert.equal($('journal').hidden,true);
  assert.match($('watchInfo').textContent,/59 \/ 60 秒/);
  advance(1);
  assert.equal($('journal').hidden,false);
  $('explore').click();
  $('begin').click();
  advance(35);
  $('home').click();
  assert.ok($('grid').children[0].classList.contains('busy'));
  advance(35);
  $('explore').click();
  const again=openRoom(saved());
  assert.equal(again.$('time').textContent,'02:10');
  again.advance(50);
  assert.equal(again.saved().archive.perception,true);
  assert.equal(again.saved().room.streak,180);
  again.$('reset').click();
  again.$('confirm').click();
  again.advance(2);
  assert.equal(again.saved().points,0);
  assert.ok(!again.saved().room);
});

test('watch has a separate control and the first delivery unlocks the supply tools and long order',()=>{
  const {$,saved,advance}=openRoom({...openRoom().saved(),room:Room.create()});
  const [rush,long,relay]=$('orders').children;
  assert.equal($('orders').children.length,3);
  assert.equal(rush.attributes['aria-pressed'],'true');
  assert.ok(long.disabled && relay.hidden && $('pump').hidden && $('supplyMetric').hidden);
  assert.match($('request').textContent,/10 秒内至少产出 1,000 点/);
  assert.equal($('total').textContent,'800 / 1,000 点');
  assert.match($('reason').textContent,/产速不足/);
  $('watch').click();
  advance(3);
  assert.equal(saved().room.choice,0);
  assert.equal(saved().room.streak,3);
  $('launch').click();
  assert.ok($('watch').disabled);
  advance(10);
  assert.equal(saved().room.streak,3);
  assert.equal($('watchState').textContent,'运行中');
  assert.match($('forecast').textContent,/未达标.*200 点/);
  assert.match($('reason').textContent,/产速不足/);
  assert.ok($('pump').hidden);
  $('watch').click();
  $('cpu').click();
  assert.equal($('reason').textContent,'');
  assert.match($('forecast').textContent,/可达标/);
  $('launch').click();
  advance(10);
  assert.ok(rush.disabled && !long.disabled && !$('pump').hidden && !$('supplyMetric').hidden);
  $('nextJob').click();
  assert.equal(saved().room.choice,1);
  assert.match($('request').textContent,/30 秒内至少产出 1,800 点/);
  assert.match($('reason').textContent,/断电/);
  $('launch').click();
  advance(11);
  assert.match($('forecast').textContent,/预计产量 1,000 点/);
  advance(19);
  assert.match($('forecast').textContent,/未达标.*800 点/);
  assert.match($('reason').textContent,/断电/);
  assert.doesNotMatch($('reason').textContent,/补给站|[AB][123]/);
  $('grid').children[2].click();
  $('pump').click();
  assert.equal($('total').textContent,'2,000 / 1,800 点');
  $('launch').click();
  advance(30);
  assert.deepEqual(saved().room.done,[true,true]);
  assert.equal($('explore').hidden,false);
  assert.equal($('watch').disabled,false);
});
