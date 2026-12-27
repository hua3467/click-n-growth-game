'use strict';
let roomTimer=null, swapping=false;
const slots=['A1','B1','A2','B2','A3','B3'];
const kinds={cpu:'处理器',pump:'补给站',empty:'空地',locked:'封闭'};
const format=n=>n.toLocaleString('en-US');
const duration=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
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
  const r=game.room;
  r.upgrades ||= r.tiles.map(()=>null);
  r.slots ||= 1;
  game.inRoom=true;
  document.body.classList.add('inside');
  $('prologue').hidden=true;
  $('room').hidden=false;
  if(game.room.run) resumeRoom();
  updateRoom();
  window.scrollTo(0,0);
}
$('restore').onclick=enterRoom;
$('mobilePlan').onclick=()=>$('dispatch').scrollIntoView({block:'center'});
$('back').onclick=()=>{if(!game.room.run){showPrologue();render()}};
function resumeRoom(){
  clearInterval(roomTimer);
  roomTimer=setInterval(()=>{
    const awake=game.room.awakened;
    const fast=game.room.run?.fast;
    Room.tick(game);
    if(fast && game.room.run)Room.tick(game);
    if(!game.room.run){
      clearInterval(roomTimer);
      roomTimer=null;
      beep(660,.25);
    }
    if(!awake && game.room.awakened){
      beep(900,.45);
      updateRoom();
      $('journal').scrollIntoView({block:'nearest'});
      return;
    }
    updateRoom();
  },1000);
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
for(const [i,job] of Room.jobs.entries()){
  const button=document.createElement('button');
  button.innerHTML='<b>'+job.name+'</b><span>'+(job.goal?job.seconds+' 秒 · '+format(job.goal)+' 点':'最长 120 秒')+'</span><small></small>';
  button.onclick=()=>{
    const r=game.room;
    if(r.run||r.choice===i)return;
    swapping=false;
    r.choice=i;
    r.result=null;
    updateRoom();
  };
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
  if(r.run){
    const goal=Room.jobs[r.choice].goal;
    if(!goal || r.run.gross<goal)return;
    clearInterval(roomTimer);
    roomTimer=null;
    Room.finish(r);
    updateRoom();
  }else{
    const i=r.done.indexOf(false);
    if(i>=0)$('orders').children[i].click();
  }
};
$('swap').onclick=()=>{swapping=!swapping;updateRoom()};
$('supply').onclick=()=>{
  const r=game.room;
  if(r.choice===2 && r.run)Room.refuel(game,r.selected);
  updateRoom();
};
$('launch').onclick=()=>{
  const r=game.room;
  if(r.run){
    clearInterval(roomTimer);
    roomTimer=null;
    Room.finish(r,true);
  }else{
    swapping=false;
    Room.start(r);
    if(r.run)resumeRoom();
  }
  beep();
  updateRoom();
};
for(const event of ['pointerdown','keydown']){
  document.addEventListener(event,()=>{
    if(game.inRoom && game.room.run)game.room.run.quiet=0;
  });
}
function showTiles(r,linked,powered,plan){
  const selected=r.selected, run=r.run, kind=r.tiles[selected];
  r.tiles.forEach((type,i)=>{
    const tile=$('grid').children[i];
    const fuel=run?run.fuel[i]:Room.tank(r,i);
    const scope=type==='pump'?linked.filter((on,j)=>on && Room.adjacent(i,j)).length:0;
    const detail=type==='pump'?'覆盖 '+scope+' 台':type==='locked'?'完成两单':type==='empty'?'可建造':
      (run ? (fuel ? fuel+' s' : powered[i]?'补给中':'断电') : linked[i]?'自动':fuel+' 秒');
    if(tile.dataset.type!==type){
      tile.dataset.type=type;
      tile.querySelector('svg').innerHTML=icons[type];
    }
    tile.disabled=type==='locked';
    tile.classList.toggle('linked',linked[i]);
    tile.classList.toggle('live',!!run && powered[i]);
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
    tile.querySelector('span').textContent=kinds[type]+' · '+detail;
    tile.querySelector('em').textContent=Room.modules[r.upgrades[i]]||'';
    const bar=tile.querySelector('progress');
    bar.max=Math.max(fuel,Room.tank(r,i));
    bar.hidden=type!=='cpu';
    bar.value=fuel;
  });
  $('gridSize').textContent=r.tiles.includes('locked')?'05 / 06':'06 / 06';
  $('tools').hidden=!!run;
  $('swap').textContent=swapping?'取消':'交换';
  for(const k of ['cpu','pump','empty'])$(k).disabled=kind===k || swapping;
  $('inspection').textContent=slots[selected]+'　'+kinds[kind]+'　'+(kind==='cpu'?
    (linked[selected]?'自动补给':'单箱供电')+' · '+(powered[selected]?Room.speed(r,selected):0)+' 点/秒':kind==='pump'?'上下左右相邻供电': '可安装设备');
  $('modules').hidden=!!run || kind!=='cpu'||swapping;
  if(!$('modules').hidden){
    const free=Room.free(r), installed=r.upgrades[selected];
    const full=!free&&!installed;
    $('moduleLabel').textContent=full?'已装在 '+r.upgrades.flatMap((m,i)=>m?[slots[i]]:[]).join('、')+'，点选可卸下':'可用模块位 '+free+' / '+r.slots;
    $('expand').hidden=r.slots>=2 || !r.done.some(Boolean);
    $('expand').disabled=game.points<Room.slotCost;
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
    const gain=extra.gross-plan.gross, saved=extra.net-plan.net;
    const low=game.lifeRemaining<Room.supportWear;
    $('support').disabled=low || (!gain&&!saved);
    $('support').textContent=low?'主机耐久不足，结束后可回主机维修':
      gain||saved?'供电给 '+slots[selected]+' · '+(gain?'多产 '+gain:'节省 '+saved)+' 点':'这台机器无需备用电';
  }
  $('supply').hidden=!run || r.choice!==2 || kind!=='cpu';
  if(!$('supply').hidden){
    const cost=(Room.tank(r,selected)-run.fuel[selected])*Room.price;
    $('supply').disabled=!cost||cost>game.points;
    $('supply').textContent=cost?'手动补能 −'+cost+' 点':'能源已满';
  }
  const needed=run ? linked.reduce((sum,on,i)=>sum+(on&&!run.fuel[i]?Room.tank(r,i)*Room.price:0),0) : 0;
  $('tip').textContent=needed>game.points?'补给暂停，全部补满还差 '+(needed-game.points)+' 点。':
    swapping?'选择第二格，连同模块一起交换。':
    run?(r.choice===2?'值守时可选中机器补能。操作会重置静候时间。':
      run.support!=null?'备用电已分给 '+slots[run.support]+'。主机剩余耐久 '+game.lifeRemaining+'。':
      r.choice===0?'急单用一箱电就够。可以快进或等待自动交付。':'点选处理器，花 '+Room.supportWear+' 主机耐久供电 10 秒，每单限一次。剩余耐久 '+game.lifeRemaining+'。'):
    kind==='pump'?'绿格代表自动补给。点「交换」可换位置，覆盖更多机器。':
    kind==='cpu'?'模块可免费换装。超频另扣 10 点/秒，储能让一箱电用 30 秒。':
    '在空地装处理器增加产量，或装补给站为上下左右的机器续电。';
}
function roomGoal(r,job,plan){
  const left=r.done.indexOf(false);
  if(r.run){
    if(!job.goal)return '让机房连续生产 60 秒，期间不用操作。';
    if(r.run.gross>=job.goal)return '已达标！可以提前交付，也可继续赚工作点。';
    if(r.choice===0 || game.lifeRemaining<Room.supportWear){
      return plan.gross>=job.goal?'预计可完成，生产达标后可以提前交付。':'当前配置产量不足。可停止订单，再调整布局。';
    }
    if(r.run.support!=null)return plan.gross>=job.goal?'备用电已分配，预计可以交付。':'备用电已用完，预计产量不足。可以停机调整布局。';
    return plan.gross>=job.goal?'当前布局可自动达标。可调度备用电提高收益。':'预计产量不足。点选处理器，给它分配备用电。';
  }
  if(!r.tiles.includes('cpu'))return '选中一块地，安装处理器才能开工。';
  if(r.choice===3){
    if(r.relay)return '中继站已通电，地表任务供能费减半。';
    if(r.slots<2)return '可选挑战。选一台处理器，购买第二个模块位，提高持续产量。';
    return '可选挑战。向中继站供电，让地表任务的供能费减半。';
  }
  if(!job.goal)return '可选目标。让至少一台处理器自动续电，连续运行 60 秒。';
  if(left<0)return r.relay?'中继站已通电。可以探索外界，也可以继续经营机房。':'外部信号已接入。现在可以探索，也可先为中继站供电。';
  if(r.done[r.choice])return '已完成这张委托。选择'+Room.jobs[left].name+'，解锁外部信号。';
  if(plan.gross>=job.goal)return '预计能交付！启动'+job.name+'，两单完成后可以探索外界。';
  return r.choice===0?'急单只有 10 秒。多装一台处理器，或给现有机器装超频。':
    '长单要撑过首箱的 10 秒。用补给站覆盖多台机器，或装储能模块。';
}
function updateRoom(){
  const r=game.room, run=r.run, job=Room.jobs[r.choice], stats=run||r.result;
  const linked=Room.coverage(r.tiles), covered=linked.filter(Boolean).length;
  const count=r.tiles.filter(t=>t==='cpu').length;
  let budget=game.points;
  const powered=r.tiles.map((kind,i)=>{
    if(kind!=='cpu')return false;
    if(!run || run.fuel[i])return true;
    const cost=Room.price*Room.tank(r,i);
    if(!linked[i] || budget<cost)return false;
    budget-=cost;
    return true;
  });
  const active=powered.reduce((sum,on,i)=>sum+(on?Room.speed(r,i):0),0);
  const plan=Room.forecast(game);
  $('mobilePlan').hidden=!job.goal || !!r.result;
  $('mobilePlan').classList.toggle('met',plan.gross>=job.goal);
  if(job.goal)$('mobilePlan').textContent=job.name+'预计 '+format(plan.gross)+' / '+format(job.goal)+'　净赚 '+format(plan.net)+'　↓';
  guide('room',roomGoal(r,job,plan));
  showTiles(r,linked,powered,plan);
  $('back').disabled=!!run;
  $('balance').textContent=format(game.points)+' 工作点';
  $('rateLabel').textContent=run?'当前产速':'启动产速';
  $('rate').textContent=active+' 点/秒';
  $('netLabel').textContent=stats?'本轮净收益':'预计净收益';
  $('net').textContent=format(stats?stats.gross-stats.spent:plan.net)+' 点';
  $('covered').textContent=covered+' / '+count+' 台';
  document.querySelector('.clock span').textContent=run?job.name+' · 剩余':'地下机房';
  $('time').textContent=run?duration(job.seconds-run.elapsed):'SYS.02';
  $('signal').classList.toggle('lit',!!run);
  $('signal').textContent=run?'生产中':'调度待命';
  draw(!!run,run?.elapsed||0,true);
  for(const [i,button] of Array.from($('orders').children).entries()){
    button.hidden=(i===3&&!r.done.every(Boolean))||(!!run && r.choice!==i);
    button.disabled=!!run;
    button.setAttribute('aria-pressed',String(i===r.choice));
    button.querySelector('small').textContent=i===2?(r.awakened?'✓ 已唤醒':'可选'):i===3?(r.relay?'✓ 已通电':'可选'):r.done[i]?'✓ 已交付':'待交付';
  }
  $('taskName').textContent=job.goal?(stats?'本轮产量':'预计产量'):'无人操作';
  const value=job.goal?(stats?.gross??plan.gross):stats?.quiet;
  const target=job.goal||60;
  $('total').textContent=format(value||0)+' / '+format(target)+(job.goal?' 点':' 秒');
  $('completion').max=target;
  $('completion').value=value||0;
  const gap=job.goal-plan.gross;
  $('forecast').hidden=!job.goal || !!r.result;
  $('forecast').classList.toggle('met',gap<=0);
  $('forecast').textContent=(run?'预计 '+format(plan.gross)+' 点 · ':'')+(gap>0?'自动运行还差 '+format(gap)+' 点':'✓ 当前方案可达标');
  $('account').textContent=stats?'总产出 '+format(stats.gross)+'　总支出 '+format(stats.spent)+'　用时 '+stats.elapsed+' 秒':
    job.goal?'按总产量交付。净收益已扣除补给和超频费用。':'选有相邻补给站的布局，自动续电后就能放手。';
  $('result').textContent=r.result?.message||'';
  $('fast').hidden=!run||!job.goal;
  $('fast').setAttribute('aria-pressed',String(!!run?.fast));
  $('fast').textContent=run?.fast?'恢复原速':'快进 ×2';
  $('launch').disabled=!count;
  $('room').classList.toggle('producing',!!run);
  const shortfall=!!job.goal && gap>0;
  $('launch').textContent=run?'停止'+job.name:!count?'请先安装处理器':
    shortfall?'试运行'+job.name+' · 保留收益':'▶　启动'+job.name;
  $('launch').classList.toggle('secondary',!!run || shortfall || !!r.done[r.choice]);
  $('cpu').classList.toggle('suggested',!run && !swapping && r.tiles[r.selected]==='empty' &&
    (!count || (shortfall && r.choice===0)));
  const next=r.done.indexOf(false);
  $('nextJob').hidden=run?(!job.goal||run.gross<job.goal):(next<0||!r.done[r.choice]);
  $('nextJob').textContent=run?'现在交付':next>=0?'准备'+Room.jobs[next].name+'　→':'';
  $('journal').hidden=!r.awakened;
  $('explore').hidden=!r.done.every(Boolean);
  $('explore').disabled=!!run;
  $('explore').textContent=game.archive?.outcome?Archive.choices[game.archive.outcome].status+' · 重访档案馆　→':game.archive?'继续探索　→':'检测到外部信号 · 探索外界　→';
  saveGame();
}
if(game.inRoom && game.decoded){
  if(game.room?.run)game.room.run.quiet=0;
  enterRoom();
}
