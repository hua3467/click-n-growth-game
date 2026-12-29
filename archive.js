'use strict';
const Archive = ((room) => {
  const tasks={
    perception:{label:'研究感知',work:120,fee:3000},
    drone:{label:'派出无人机',work:180,fee:4500},
    restore:{label:'恢复相册索引',work:240,fee:6000}
  };
  const choices={
    restore:{status:'相册已修复',reply:'我找到了最后一张照片。拍照的人跑得很快，还是只赶上了一个背影。'},
    erase:{status:'呼号已备份',reply:'明天，我还能照着名单逐一呼叫它们。'},
    salvage:{status:'档案馆离线',reply:'七号柜的灯熄灭了。线路上只剩下底噪。'},
    lost:{status:'索引已损坏',reply:'最后一张照片也读不出来了。'}
  };
  const stations={
    ferry:['北岸渡口','07:42','船已靠岸。最后一班要等对岸的灯亮了才开。'],
    school:['第四小学','08:00','课表收到了。今天是星期日。我又把铃关掉了。'],
    weather:['沿海气象站','08:11','明日有雾。航标灯已经移到旧站台的屋顶。']
  };
  function fresh(){
    return {perception:false,scanned:false,drone:false,contact:false,asked:[],
      outcome:null,called:[],sealed:false,units:1,route:'direct',task:null,paused:null,last:null};
  }
  const available=g=>g.decoded && room.unlocked(g.room) && !g.room.run;
  const processors=g=>g.room.tiles.flatMap((t,i)=>t==='cpu' && i!==g.room.index?[i]:[]);
  const count=g=>processors(g).length;
  function next(a){
    if(!a.perception)return 'perception';
    if(a.scanned && !a.drone)return 'drone';
    if(a.contact && !a.outcome)return 'restore';
    return null;
  }
  function assigned(game,units=game.archive.units){
    const all=processors(game), preferred=game.archive.assigned||[];
    return [...all.filter(i=>preferred.includes(i)),...all.filter(i=>!preferred.includes(i))].slice(0,Math.min(4,units));
  }
  function allocate(game,i){
    const a=game.archive;
    if(!available(game) || a.task || !processors(game).includes(i))return false;
    const selected=assigned(game);
    if(selected.includes(i)?selected.length===1:selected.length===4)return false;
    a.assigned=selected.includes(i)?selected.filter(n=>n!==i):[...selected,i];
    a.units=a.assigned.length;
    return true;
  }
  // 120 subunits per ordinary CPU-second keeps mixed groups exact (1–4 CPUs).
  const scale=120;
  function compute(r,machines){
    const n=machines.length;
    if(!n)return 0;
    const power=machines.reduce((sum,i)=>sum+room.speed(r,i)/room.rate,0);
    return [0,10,17,22,25][n]*12*power/n;
  }
  function quote(game,id,units=game.archive.units){
    const a=game.archive, task=tasks[id], r=game.room;
    if(!task || !Number.isInteger(units) || units<1 || units>4 || units>count(game))return null;
    const previous=a.paused?.id===id?a.paused:null;
    const machines=assigned(game,units), progress=previous?.progress||0;
    const work=scale*(id==='drone' && a.route==='detour'?225:task.work);
    const seconds=Math.ceil((work-progress)/compute(r,machines));
    const lost=seconds*machines.reduce((sum,i)=>sum+room.speed(r,i),0);
    return {id,machines,seconds,work,progress,lost,fee:previous?0:task.fee,elapsed:previous?.elapsed||0};
  }
  function start(game,id){
    const a=game.archive, r=game.room;
    if(!available(game)||a.task||a.sealed||id!==next(a))return false;
    const plan=quote(game,id);
    if(!plan || game.points<plan.fee)return false;
    if(!r.watching && !room.watch(r))return false;
    game.points-=plan.fee;
    a.task=plan;
    a.paused=null;
    return true;
  }
  function recall(game){
    const a=game.archive;
    if(!a?.task)return false;
    a.paused=a.task;
    a.task=null;
    return true;
  }
  function active(game,powered=room.plan(game).active){
    return game.archive.task.machines.filter(i=>powered.includes(i));
  }
  function remaining(game){
    const t=game.archive.task, rate=compute(game.room,active(game));
    return rate?Math.ceil((t.work-t.progress)/rate):null;
  }
  function tick(game){
    const powered=room.tick(game), a=game.archive, t=a?.task;
    if(!t || !powered.length)return;
    const working=active(game,powered);
    if(!working.length)return;
    t.progress+=compute(game.room,working);
    t.elapsed++;
    if(t.progress<t.work)return;
    if(t.id==='restore'){
      game.room.index=working[0];
      a.outcome='restore';
    }else a[t.id]=true;
    a.last={id:t.id,elapsed:t.elapsed};
    a.task=null;
  }
  function act(game,key){
    const a=game.archive, r=game.room;
    if(!available(game)||a.task||a.outcome==='salvage')return false;
    if(key==='scan' && a.perception && !a.scanned)a.scanned=true;
    else if(['direct','detour'].includes(key) && a.scanned && !a.drone && !a.paused)a.route=key;
    else if(key==='contact' && a.drone && !a.contact)a.contact=true;
    else if(!a.contact)return false;
    else if(a.outcome==='erase' && Object.hasOwn(stations,key)){
      if(!a.called.includes(key))a.called.push(key);
    }else if(['origin','family'].includes(key) && !a.asked.includes(key)){
      if(key==='origin' && r.best<300)return false;
      a.asked.push(key);
    }else if(key==='withdraw' && a.outcome==='restore'){
      r.index=null;
      a.outcome='lost';
    }else if(a.outcome || a.paused || (a.sealed && key!=='open'))return false;
    else if(key==='seal')a.sealed=true;
    else if(key==='open')a.sealed=false;
    else if(key==='erase'||key==='salvage'){
      a.outcome=key;
      if(key==='salvage' && r.slots<3){
        r.bonus=true;
        r.slots++;
      }
    }else return false;
    return true;
  }
  return {tasks,choices,stations,fresh,available,count,next,quote,start,tick,act,processors,assigned,allocate,
    recall,remaining,active};
})(typeof module==='undefined'?Room:require('./room.js'));
if(typeof module!=='undefined')module.exports=Archive;
