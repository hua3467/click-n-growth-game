'use strict';
let roomTimer=null, swapping=false;
const slots=['A1','B1','A2','B2','A3','B3'];
const kinds={cpu:'处理器',pump:'补给站',empty:'空地',locked:'封闭'};
const format=n=>n.toLocaleString('en-US');
const icons={
  cpu:'<path fill="#63574a" d="M2 4h26v24H2z"/><path fill="#ddaa6f" d="M2 4l5-4h22l-3 4z"/><path fill="#443a33" d="M26 4l4-4v23l-4 5z"/><path fill="#222222" d="M4 6h20v5H4zm0 7h20v5H4zm0 7h20v5H4z"/><path fill="#b2885d" d="M6 8h10v1H6zm0 7h10v1H6zm0 7h10v1H6z"/><path fill="currentColor" d="M19 7h3v3h-3zm0 7h3v3h-3zm0 7h3v3h-3z"/>',
  pump:'<path fill="#81b8aa" d="M4 3h3V1h12v2h2v22h3v3H1v-3h3z"/><path fill="#213835" d="M7 5h11v7H7zM7 15h11v10H7z"/><path fill="#ffca79" d="M9 7h7v3H9zm4 9h2l-2 3h2l-4 5 1-4h-2z"/><path fill="#b5dbc7" d="M21 16v-2h4v7h3V10h-3V5h-2V2h3v2h2v2h2v17h-7v-7z"/>',
  empty:'<path fill="currentColor" d="M14 4h3v9h9v3h-9v9h-3v-9H5v-3h9z"/>',
  locked:'<path fill="currentColor" fill-rule="evenodd" d="M6 13h3V8l3-3h7l3 3v5h3v13H6zm6 0h7V9l-1-1h-5l-1 1zm2 4v5h3v-5z"/>'
};
function showPrologue(){
  clearInterval(roomTimer);
  roomTimer=null;
  swapping=false;
  game.inRoom=false;
  game.outside=false;
  $('outside').hidden=true;
  document.body.classList.remove('inside');
  $('prologue').hidden=false;
  $('room').hidden=true;
  document.querySelector('.clock span').textContent='连续运行';
  window.scrollTo(0,0);
}
function enterRoom(){
  if(!game.decoded)return;
  if(timer!==null)stop('CONTROL TRANSFER / 已切换至机房');
  game.room ||= Room.create();
  game.outside=false;
  $('outside').hidden=true;
  game.inRoom=true;
  document.body.classList.add('inside');
  $('prologue').hidden=true;
  $('room').hidden=false;
  resumeRoom();
  updateRoom();
  window.scrollTo(0,0);
}
$('restore').onclick=enterRoom;
$('mobilePlan').onclick=()=>$('dispatch').scrollIntoView({block:'center'});
$('back').onclick=()=>{if(Room.stopped(game.room)){showPrologue();render()}};
function resumeRoom(){
  clearInterval(roomTimer);
  if(Room.stopped(game.room))return;
  roomTimer=setInterval(()=>{
    const r=game.room, awake=r.awakened, run=r.run, task=game.archive?.task;
    Archive.tick(game);
    if(run?.fast && r.run)Archive.tick(game);
    if(Room.stopped(r))clearInterval(roomTimer);
    if((run && !r.run) || (task && !game.archive.task))beep(660,.25);
    if(!awake && r.awakened)beep(900,.45);
    if(game.outside)paintField();
    else updateRoom();
  },1000);
}
function lineStatus(r){
  const p=Room.plan(game);
  document.querySelector('.clock span').textContent='连续运行';
  $('time').textContent=clock(r.streak);
  $('best').textContent='最长 '+clock(r.best);
  $('signal').classList.toggle('lit',r.watching && !!p.active.length);
  $('signal').textContent=r.run?'委托中 · 计时暂停':!r.watching?'已停机':
    p.active.length?'线路畅通':r.relay && r.streak?'中继保留 '+(30-r.outage)+' 秒':'断电 · 请补能';
  draw(r.watching && !!p.active.length,r.streak,true);
}
function selectTile(i){
  const r=game.room;
  if(r.tiles[i]==='locked')return;
  if(swapping)Room.build(r,'swap',i);
  swapping=false;
  r.selected=i;
  updateRoom();
}
for(const [i,name] of slots.entries()){
  const button=document.createElement('button');
  button.innerHTML='<small>'+name+'</small><svg aria-hidden="true" viewBox="0 0 32 30"></svg><span></span><em></em><progress max="10" aria-hidden="true"></progress>';
  button.onclick=()=>selectTile(i);
  $('grid').append(button);
}
const orderButtons=new Map();
for(const [i,job] of Room.jobs.entries()){
  if(!job.goal)continue;
  const button=document.createElement('button');
  button.innerHTML='<b>'+job.name+'</b><small>'+job.source+'</small><span></span>';
  button.onclick=()=>{
    const r=game.room;
    if(r.run || r.choice===i || !Room.available(r,i) || Room.delivered(r,i))return;
    swapping=false;
    r.choice=i;
    r.result=null;
    updateRoom();
  };
  orderButtons.set(i,button);
  $('orders').append(button);
}
for(const kind of ['cpu','pump','empty']){
  $(kind).onclick=()=>{
    swapping=false;
    Room.build(game.room,kind);
    beep();
    updateRoom();
  };
}
for(const kind of ['boost','cell']){
  $(kind).onclick=()=>{
    if(Room.equip(game.room,kind)){
      beep(520);
      updateRoom();
    }
  };
}
$('expand').onclick=()=>{
  if(Room.expand(game)){
    beep(720);
    updateRoom();
  }
};
$('support').onclick=()=>{
  if(Room.support(game,game.room.selected)){
    beep(730);
    updateRoom();
    feedback($('grid').children[game.room.selected],'+10 秒');
  }
};
$('fast').onclick=()=>{
  const r=game.room;
  if(!r.run || !Room.jobs[r.choice].goal)return;
  r.run.fast=!r.run.fast;
  updateRoom();
};
$('nextJob').onclick=()=>{
  const r=game.room;
  if(r.run && r.run.gross>=Room.jobs[r.choice].goal){
    Room.finish(r);
    resumeRoom();
    updateRoom();
  }else if(!r.run){
    const i=r.done.indexOf(false);
    orderButtons.get(i)?.click();
  }
};
$('swap').onclick=()=>{swapping=!swapping;updateRoom()};
$('supply').onclick=()=>{
  Room.refuel(game,game.room.selected);
  updateRoom();
};
$('emergency').onclick=()=>{
  if(!Room.stopped(game.room) || game.points>=Room.price || Room.plan(game).active.length)return;
  game.points+=5;
  updateRoom();
};
function toggleWatch(){
  const r=game.room;
  if(r.run)return;
  if(r.watching){
    Archive.recall(game);
    Room.stop(r);
  }else{
    Room.watch(r);
  }
  swapping=false;
  resumeRoom();
  updateRoom();
}
$('watch').onclick=toggleWatch;
$('launch').onclick=()=>{
  const r=game.room;
  if(r.choice===Room.WATCH)return;
  if(r.run)Room.finish(r,true);
  else{
    swapping=false;
    Room.start(r);
  }
  beep();
  resumeRoom();
  updateRoom();
};
for(const event of ['pointerdown','keydown']){
  document.addEventListener(event,()=>{
    if(game.inRoom && game.room.watching)game.room.quiet=0;
  });
}
function showTiles(r,linked,powered,plan){
  const selected=r.selected, run=r.run, kind=r.tiles[selected];
  r.tiles.forEach((type,i)=>{
    const tile=$('grid').children[i];
    const fuel=(run||r).fuel[i];
    const scope=type==='pump'?linked.filter((on,j)=>on && Room.adjacent(i,j)).length:0;
    const busy=run?'':r.index===i?'索引':game.archive?.task?.machines.includes(i)?'外派':'';
    tile.classList.toggle('busy',!!busy);
    const detail=type==='pump'?'覆盖 '+scope+' 台':type==='locked'?'完成两单':type==='empty'?'可建造':
      !powered[i]?'断电':(linked[i]?'自动 ':'')+fuel+' s';
    if(tile.dataset.type!==type){
      tile.dataset.type=type;
      tile.querySelector('svg').innerHTML=icons[type];
    }
    tile.disabled=type==='locked';
    tile.classList.toggle('linked',linked[i]);
    tile.classList.toggle('live',!Room.stopped(r) && powered[i]);
    const leads=type==='pump'?r.tiles.flatMap((t,j)=>t==='cpu' && Room.adjacent(i,j)?[j-i]:[]):[];
    for(const [d,side] of [[-2,'up'],[2,'down'],[-1,'left'],[1,'right']]){
      const lead=tile.querySelector('.wire.'+side);
      if(leads.includes(d) && !lead){
        const wire=document.createElement('i');
        wire.className='wire '+side;
        tile.append(wire);
      }else if(!leads.includes(d))lead?.remove();
    }
    tile.classList.toggle('dry',type==='cpu' && !fuel && !powered[i]);
    tile.setAttribute('aria-pressed',String(selected===i));
    tile.querySelector('span').textContent=(busy||kinds[type])+' · '+detail;
    tile.querySelector('em').textContent=Room.modules[r.upgrades[i]]||'';
    const bar=tile.querySelector('progress');
    bar.max=Math.max(fuel,Room.tank(r,i));
    bar.hidden=type!=='cpu';
    bar.value=fuel;
  });
  $('gridSize').textContent=r.tiles.includes('locked')?'05 / 06':'06 / 06';
  $('tools').hidden=!Room.stopped(r) || selected===r.index;
  const supplyAvailable=Room.supplyAvailable(r);
  $('pump').hidden=!supplyAvailable;
  $('tools').classList.toggle('initial',!supplyAvailable);
  $('swap').textContent=swapping?'取消':'交换';
  for(const k of ['cpu','pump','empty'])$(k).disabled=kind===k || swapping;
  $('inspection').textContent=slots[selected]+'　'+kinds[kind]+'　'+(kind==='cpu'?
    (linked[selected]?'自动补给':'单箱供电')+' · '+(powered[selected] && (run || (selected!==r.index && !game.archive?.task?.machines.includes(selected)))?Room.speed(r,selected):0)+' 点/秒':kind==='pump'?'上下左右相邻供电': '可安装设备');
  $('modules').hidden=!Room.stopped(r) || !Room.unlocked(r) || kind!=='cpu'||swapping;
  if(!$('modules').hidden){
    const free=Room.free(r), installed=r.upgrades[selected];
    const full=!free&&!installed;
    $('moduleLabel').textContent=full?'已装在 '+r.upgrades.flatMap((m,i)=>m?[slots[i]]:[]).join('、')+'，点选可卸下':'可用模块位 '+free+' / '+r.slots;
    $('expand').hidden=r.slots>=3;
    $('expand').textContent='增加模块位 −'+format(Room.slotCost(r));
    $('expand').disabled=game.points<Room.slotCost(r);
    for(const k of ['boost','cell']){
      const on=installed===k;
      const button=$(k);
      button.disabled=full;
      button.setAttribute('aria-pressed',String(on));
      button.textContent=(on?'卸下':'')+Room.modules[k]+(k==='cell'?' · 30 秒':' · 40 点/秒');
    }
  }
  $('support').hidden=!run || !Room.jobs[r.choice].goal || r.choice===0 || kind!=='cpu' || run.support!=null;
  if(!$('support').hidden){
    const extra=Room.forecast(game,selected);
    const gain=extra.gross-plan.gross;
    $('support').disabled=!gain;
    $('support').textContent=game.lifeRemaining<Room.supportWear?'主机耐久不足，停机后可维修':
      gain?'备用电 +10 秒 · 多产 '+gain+' 点 · −20 耐久':'这台机器无需备用电';
  }
  $('supply').hidden=!!run || kind!=='cpu' || swapping;
  const cost=Room.refillCost(r,selected);
  const pay=Math.min(cost,Math.floor(game.points/Room.price)*Room.price);
  $('supply').disabled=!pay;
  $('supply').textContent=!cost?'储能已满':pay?'手动补能 +'+pay/Room.price+' 秒　−'+pay+' 点':'补能需要 5 点 / 秒';
  $('emergency').hidden=!Room.stopped(r) || game.points>=Room.price || powered.some(Boolean) || !r.tiles.includes('cpu');
  $('tip').textContent=run?(r.choice===0?'委托方提供满电，按总产量交付。':'委托方承担能源费用。主机耐久 '+game.lifeRemaining+'，每单可用一次备用电。'):
    swapping?'选择第二格，连同电量和模块一起交换。':
    selected===r.index?'正在为相册保留。撤走前请前往七号柜。':
    r.watching?'停机会中断线路'+(game.archive?.task?'并召回外派机器':'')+'。'+(game.archive?.task || r.index!=null?'灰色机器已分配任务。':'停机后才能改造。'):
    !supplyAvailable?'停机时可免费改造和交换。每台处理器满电可运行 10 秒。':
    kind==='pump'?'绿格代表自动补给。补给站每秒为每台相邻机器支付 5 点。':
    Room.unlocked(r) && kind==='cpu'?'超频另付 10 点/秒。储能可充至 30 秒。卸下后仅保留 10 秒。':
    '停机时可免费改造和交换。补给站为上下左右的处理器供电。';
}
function roomGoal(r,job,plan){
  if(r.run && plan && plan.gross<job.goal && game.lifeRemaining>=Room.supportWear && r.run.support==null){
    const i=r.tiles.findIndex((t,i)=>t==='cpu' && Room.forecast(game,i).gross>=job.goal);
    if(i>=0)return '本单还有一次备用电可用，额外供电有机会达到目标。';
  }
  if(plan && (!Room.unlocked(r) || r.run))return job.source+'　'+job.request;
  if(!Room.unlocked(r))return r.done[0]?'沿海气象站发来了长单。交付后开放第六格。':'第四小学正在等待课表。';
  const a=game.archive;
  if(a?.task){
    const left=Archive.remaining(game);
    return Archive.tasks[a.task.id].label+' · '+a.task.machines.map(i=>slots[i]).join('、')+' 已外派 · '+(left?'预计剩余 '+left+' 秒':'暂停，请补能');
  }
  if(a?.outcome)return Archive.choices[a.outcome].status+(r.index!=null?' · '+slots[r.index]+' 为索引供电。':'。');
  return '外部信号已接入。值守期间可以派出处理器探索。';
}
function showWatch(r,p,count){
  const paused=!!r.run, running=r.watching && !paused;
  $('watch').disabled=paused || !count;
  $('watch').textContent=paused?'委托执行中':running?'停止值守':'启动值守';
  $('watchState').textContent=paused && r.watching?'已暂停':!running?'已停机':p.active.length?'运行中':'断电';
  $('duty').classList.toggle('on',running && p.active.length>0);
  const progress=r.awakened?(r.best>=300?'长途通信已接通':'长途通信 '+r.streak+' / 300 秒'):'无人操作 '+r.quiet+' / 60 秒';
  $('watchInfo').textContent=paused?(r.watching?'委托结束后自动恢复值守。':'委托结束后可启动值守。'):
    !count?'没有可运行的处理器。':
    !p.active.length?'请补能。点数不足时可停机手动计算。':
    running?(Room.supplyAvailable(r)?'持续生产 · '+progress:'持续生产，储能耗尽时需手动补能。'):'持续赚取工作点，没有结束时间。';
}
function explainGap(r,gross){
  const info=Room.shortfall(r,gross);
  if(!info)return '';
  if(!info.rate)return '当前没有处理器，无法生产。';
  if(info.rate<info.required){
    return '产速不足。满负荷每秒 '+info.rate+' 点，达标平均每秒需 '+info.required+' 点。'+
      (info.interrupted?'另有处理器中途断电。':'');
  }
  return '供电时长不足。全程供电可产 '+format(info.maximum)+' 点，但有处理器中途断电。';
}
function showOrders(r,job,plan,count){
  const run=r.run, result=r.result, done=Room.delivered(r,r.choice);
  const next=r.done.indexOf(false);
  $('orderCount').textContent='已交付 '+r.done.filter(Boolean).length+' / 2'+(Room.unlocked(r)?(r.relay?'　·　中继已通电':'　·　中继可选'):'');
  for(const [i,button] of orderButtons){
    const complete=Room.delivered(r,i), picked=i===r.choice;
    button.hidden=i===3 && !Room.unlocked(r);
    const locked=!Room.available(r,i);
    button.disabled=locked || !!run || complete;
    button.classList.toggle('locked',locked);
    button.setAttribute('aria-pressed',String(picked));
    button.classList.toggle('complete',complete);
    const order=Room.jobs[i];
    button.querySelector('span').textContent=locked?'交付急单后开放':complete?'✓ 已交付':picked && run?'执行中':
      order.seconds+' 秒 · '+format(order.goal)+' 点';
  }
  const failed=result && !done && !result.cancelled;
  const actual=run || (result && !result.cancelled?result:null);
  const value=actual?.gross??plan?.gross??0;
  const gross=failed?value:plan?.gross??value;
  const gap=job.goal-gross;
  $('dispatch').hidden=done && !result;
  $('request').textContent='达标条件　'+job.seconds+' 秒内至少产出 '+format(job.goal)+' 点'+
    (r.choice===3 && !run && !done?'　·　断电后线路保留 30 秒':'');
  $('taskName').textContent=run?'已产出':actual?'实际产量':'预计产量';
  $('total').textContent=format(value)+' / '+format(job.goal)+' 点';
  $('completion').max=job.goal;
  $('completion').value=value;
  $('dispatch').classList.toggle('met',gap<=0);
  $('forecast').textContent=(run?'预计产量 '+format(gross)+' 点　':'')+
    (done?'✓ 已达标':gap>0?(failed?'未达标':'预计不足')+' · 还差 '+format(gap)+' 点':
    run && value>=job.goal?'✓ 已达标，可立即交付':'✓ 预计可达标');
  $('reason').textContent=gap>0?explainGap(r,gross):'';
  $('account').textContent=actual?'用时 '+actual.elapsed+' 秒 / '+job.seconds+' 秒'+(run?' · 到时自动结算':''):
    '按满电开工估算。能源由委托方承担，产量全部交付。';
  $('result').textContent=failed?'':result?.message||'';
  $('fast').hidden=!run;
  $('fast').setAttribute('aria-pressed',String(!!run?.fast));
  $('fast').textContent=run?.fast?'恢复原速':'快进 ×2';
  $('launch').disabled=!count;
  $('launch').hidden=done;
  $('launch').textContent=run?'取消'+job.name:!count?'无可用处理器':
    (failed?'重试':'启动')+job.name+(r.watching?' · 暂停值守':'');
  $('launch').classList.toggle('secondary',!!run || gap>0);
  $('nextJob').hidden=run?run.gross<job.goal:!done || next<0;
  $('nextJob').textContent=run?'现在交付':next>=0?'查看'+Room.jobs[next].name+'　→':'';
}
function updateRoom(){
  const r=game.room, run=r.run;
  // Older saves used a job selection for watch mode. Keep its running state.
  if(r.choice===Room.WATCH || (Room.delivered(r,r.choice) && !r.result)){
    const next=r.done.indexOf(false);
    r.choice=next<0?3:next;
  }
  const job=Room.jobs[r.choice], linked=Room.coverage(r.tiles);
  const count=r.tiles.filter(t=>t==='cpu').length;
  const p=Room.plan(game), plan=Room.forecast(game);
  const powered=r.tiles.map((t,i)=>run?!!run.fuel[i]||linked[i]:p.active.includes(i));
  $('mobilePlan').hidden=!plan || !!r.result;
  if(plan)$('mobilePlan').textContent=job.name+'预计 '+format(plan.gross)+' / '+format(job.goal)+' 点　↓';
  guide('room',roomGoal(r,job,plan));
  showTiles(r,linked,powered,plan);
  $('back').disabled=!Room.stopped(r);
  $('balance').textContent=format(game.points)+' 工作点';
  $('rateLabel').textContent=run?'委托产速':r.watching?'值守产速':'启动产速';
  $('rate').textContent=(run?powered.reduce((v,on,i)=>v+(on?Room.speed(r,i):0),0):p.gross)+' 点/秒';
  $('netLabel').textContent=run?'委托收益':r.watching?'当前净产':'预计净产';
  $('net').textContent=(run?0:p.net)+' 点/秒';
  $('supplyMetric').hidden=!Room.supplyAvailable(r);
  $('covered').textContent=linked.filter(Boolean).length+' / '+count+' 台';
  lineStatus(r);
  showWatch(r,p,count);
  showOrders(r,job,plan,count);
  $('journal').hidden=!r.awakened;
  $('explore').hidden=!Room.unlocked(r);
  $('explore').disabled=!!run;
  $('explore').textContent=game.archive?.outcome?Archive.choices[game.archive.outcome].status+' · 地表　→':game.archive?.task?'查看任务 / 召回　→':'探索外界　→';
  saveGame();
}
