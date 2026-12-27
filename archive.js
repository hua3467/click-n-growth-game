'use strict';
// Short field cycles use a single fresh tank per processor, as in room orders.
const Archive = ((room) => {
  const tasks={
    perception:{label:'研究感知',work:120,fee:300},
    drone:{label:'派出无人机',work:160,fee:200},
    restore:{label:'恢复相册索引',work:200,fee:450}
  };
  const choices={
    restore:{status:'相册已修复',reply:'我找到了最后一张照片。拍照的人跑得很快，还是只赶上了一个背影。'},
    erase:{status:'存储已改写',reply:'我把失联站点的呼号迁进了空盘。明天，我还能照着名单逐一呼叫它们。'},
    salvage:{status:'服务器已拆解',reply:'主机的遥测恢复正常。我会把这块盘的编号从明天的巡检表里划掉。'}
  };
  function fresh(){
    return {perception:false,scanned:false,drone:false,contact:false,asked:[],
      outcome:null,sealed:false,units:1,task:null,last:null};
  }
  function available(game){
    return game.decoded && game.room?.done.every(Boolean) && !game.room.run;
  }
  function count(game){
    return game.room.tiles.filter(t=>t==='cpu').length;
  }
  function next(a){
    if(!a.perception)return 'perception';
    if(a.scanned && !a.drone)return 'drone';
    if(a.contact && !a.outcome)return 'restore';
    return null;
  }
  function processors(game){
    return game.room.tiles.flatMap((kind,i)=>kind==='cpu'?[i]:[]);
  }
  // Saves from the previous build only specify a count. Preserve valid selections
  // after a layout change and fill vacant assignments from remaining machines.
  function assigned(game,units=game.archive.units){
    const all=processors(game);
    const preferred=game.archive.assigned||[];
    return [...all.filter(i=>preferred.includes(i)),...all.filter(i=>!preferred.includes(i))].slice(0,units);
  }
  function allocate(game,i){
    const a=game.archive;
    if(!available(game) || a.task || !processors(game).includes(i))return false;
    const selected=assigned(game);
    if(selected.includes(i) && selected.length===1)return false;
    a.assigned=selected.includes(i)?selected.filter(n=>n!==i):[...selected,i];
    a.units=a.assigned.length;
    return true;
  }
  function quote(game,id,units){
    const task=tasks[id], machines=count(game);
    if(!task || !Number.isInteger(units) || units<1 || units>machines)return null;
    const r=game.room, all=processors(game), chosen=assigned(game,units);
    const compute=chosen.reduce((n,i)=>n+room.speed(r,i),0);
    const rate=all.reduce((n,i)=>n+room.speed(r,i),0)-compute;
    const detour=game.archive.route==='detour';
    const work=task.work+(detour && id==='drone'?40:0);
    const fee=task.fee+(detour && id==='drone'?150:0)-(detour && id==='restore'?300:0);
    const seconds=Math.ceil(work/compute);
    if(seconds>room.capacity)return null;
    // A storage module supplies its own charge for these short expeditions.
    const external=all.filter(i=>r.upgrades?.[i]!=='cell').length;
    const energy=Math.ceil(external*room.price*seconds/(r.relay?2:1));
    const boost=all.filter(i=>r.upgrades?.[i]==='boost').length*room.boostCost*seconds;
    return {id,units,seconds,elapsed:0,rate,compute,fee,energy,boost,cost:fee+energy+boost};
  }
  function start(game,id){
    const a=game.archive;
    if(!available(game)||a.task||a.sealed||id!==next(a))return false;
    const plan=quote(game,id,a.units);
    if(!plan || game.points<plan.cost)return false;
    game.points-=plan.cost;
    a.task=plan;
    return true;
  }
  function tick(game){
    const a=game.archive, t=a.task;
    if(!t)return;
    game.points+=t.rate;
    if(++t.elapsed<t.seconds)return;
    if(t.id==='restore'){
      a.outcome='restore';
      a.sealed=false;
    }else a[t.id]=true;
    a.last=t;
    a.task=null;
  }
  function act(game,key){
    const a=game.archive;
    if(!available(game)||a.task)return false;
    if(key==='scan' && a.perception && !a.scanned)a.scanned=true;
    else if((key==='direct'||key==='detour') && a.scanned && !a.drone)a.route=key;
    else if(key==='contact' && a.drone && !a.contact)a.contact=true;
    else if(!a.contact)return false;
    else if(['origin','family'].includes(key) && !a.asked.includes(key))a.asked.push(key);
    else if(a.outcome || (a.sealed && key!=='open'))return false;
    else if(key==='seal')a.sealed=true;
    else if(key==='open')a.sealed=false;
    else if(key==='erase'||key==='salvage'){
      a.outcome=key;
      a.sealed=false;
      if(key==='salvage'){
        game.lifeRemaining=120;
        game.fuelRemaining=game.fuelTankCapacity;
        game.points+=300;
      }
    }else return false;
    return true;
  }
  return {tasks,choices,fresh,available,count,next,quote,start,tick,act,processors,assigned,allocate};
})(typeof module==='undefined'?Room:require('./room.js'));
if(typeof module!=='undefined')module.exports=Archive;
