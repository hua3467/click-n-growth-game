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

function openRoom(){
  // Only ids present in index.html resolve, so a renamed element fails here too.
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const page=new Element(), store=new Map(), timers=new Map();
  let nextTimer=1;
  const save={points:5000,fuelTankCapacity:20,fuelRemaining:20,lifeRemaining:120,
    unlocked:true,detected:true,decoded:true,records:true,round:1,log:[],history:[],
    inRoom:true,room:{...Room.create(),done:[true,true],
      tiles:['cpu','cpu','pump','cpu','cpu','empty']}};
  store.set('eleventh_second_m1_v1',JSON.stringify(save));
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

for(const [i,job] of Room.jobs.entries()){
  test(job.name+' can be selected, run, saved and stopped from the page',()=>{
    const {$,saved,advance}=openRoom();
    // Start from another job, since a selected one ignores its own button.
    $('orders').children[i?0:1].click();
    $('orders').children[i].click();
    assert.equal($('orders').children[i].attributes['aria-pressed'],'true');
    assert.ok($('launch').textContent.includes(job.name));
    assert.equal(saved().room.choice,i);

    $('launch').click();
    assert.equal($('launch').textContent,'停止'+job.name);
    advance(3);
    assert.equal(saved().room.run.elapsed,3);
    assert.ok($('account').textContent.includes('用时 3 秒'));

    $('launch').click();
    assert.equal(saved().room.run,null);
    assert.equal($('result').textContent,'已停止，保留本轮收益。');
  });
}

test('自主值守 shows its message after 60 quiet seconds and runs to the end',()=>{
  const {$,saved,advance}=openRoom();
  $('orders').children[2].click();
  $('launch').click();
  advance(59);
  assert.equal($('journal').hidden,true);
  assert.equal($('total').textContent,'59 / 60 秒');
  advance(1);
  assert.equal($('journal').hidden,false);
  assert.equal(saved().room.awakened,true);
  advance(60);
  assert.equal(saved().room.run,null);
  assert.equal($('result').textContent,'值守结束，设备已停机。');
});
