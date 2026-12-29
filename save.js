'use strict';
const Save = ((Room,Archive) => {
  const version=3;
  function read(raw){
    const g=JSON.parse(raw);
    if(g?.version>version)throw new RangeError('存档来自更新版本');
    if(!g || !Array.isArray(g.log) || !Array.isArray(g.history) ||
      ![10,20].includes(g.fuelTankCapacity) || ![g.points,g.fuelRemaining,g.lifeRemaining].every(Number.isSafeInteger))
      throw new Error('存档内容不完整');
    const r=g.room, a=g.archive;
    const six=list=>Array.isArray(list) && list.length===6;
    if(r && (!six(r.tiles) || !Array.isArray(r.done) || r.done.length!==2 || !Room.jobs[r.choice]))throw new Error('机房数据不完整');
    // Keep existing equipment and in-flight jobs usable under the new unlock order.
    if(r && !r.done.some(Boolean) && (r.tiles.includes('pump') || (r.choice===1 && r.run)))r.legacySupply=true;
    if(r && r.choice===1 && !Room.supplyAvailable(r)){
      r.choice=0;
      r.result=null;
    }
    if(g.version!==version){
      g.outages=Number(!!g.unlocked);
      g.frozen=g.unlocked && !g.fuelRemaining?g.fuelTankCapacity:0;
      g.best=Math.max(g.active||0,g.decoded?15:g.detected?11:g.frozen);
      if(r){
        const old=r.run;
        g.room={...Room.create(),...r,run:null,result:null,choice:Room.WATCH};
        const next=g.room;
        if(!Room.unlocked(r)){
          if(r.slots===2)g.points+=600;
          next.upgrades.fill(null);
          next.slots=0;
        }else next.slots=r.slots||1;
        if(old && r.choice===Room.WATCH){
          next.watching=true;
          next.fuel=old.fuel;
          next.best=next.streak=old.quiet||0;
        }else if(old && !Room.delivered(r,r.choice)){
          next.choice=r.choice;
          next.run={elapsed:old.elapsed,gross:old.gross,fuel:old.fuel,fast:!!old.fast,support:old.support??null};
        }
        if(a){
          g.archive={...Archive.fresh(),...a,last:null,task:null};
          if(a.task){
            // Legacy work was prepaid. Carry its completed fraction to the new scale.
            const {id,elapsed,seconds}=a.task;
            const plan=Archive.quote(g,id,1);
            if(plan)g.archive.paused={id,elapsed,progress:Math.floor(plan.work*elapsed/seconds)};
          }
          if(a.outcome==='restore'){
            if(!r.tiles.includes('cpu'))r.tiles[0]='cpu';
            next.index=Archive.assigned(g,1)[0];
          }
          if(a.outcome==='salvage'){next.slots++;next.bonus=true}
        }
      }
      g.version=version;
    }
    const room=g.room, field=g.archive;
    if(room && (!six(room.fuel) || !six(room.upgrades) ||
      ![room.streak,room.best,room.quiet,room.slots].every(Number.isSafeInteger) ||
      (room.run && (room.choice===Room.WATCH || !six(room.run.fuel) || !Number.isInteger(room.run.elapsed)))))
      throw new Error('机房数据不完整');
    if(field && (!room || !Array.isArray(field.asked) || !Array.isArray(field.called) ||
      (field.task && (!Archive.tasks[field.task.id] || !Array.isArray(field.task.machines))) ||
      (field.outcome && !Archive.choices[field.outcome])))throw new Error('探索数据不完整');
    if(g.inRoom && !g.room || g.outside && !g.archive)throw new Error('区域数据不完整');
    return g;
  }
  return {version,read};
})(typeof module==='undefined'?Room:require('./room.js'),
   typeof module==='undefined'?Archive:require('./archive.js'));
if(typeof module!=='undefined')module.exports=Save;
