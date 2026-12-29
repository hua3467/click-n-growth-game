'use strict';
const $ = id => document.getElementById(id);
const storageKey = trial?'eleventh_second_strategy_trial':'eleventh_second_m1_v1';
const init = { speed:10, fuelTankCapacity:10, life:120, fuelPrice:5, repairCost:300, fuelTankUpgradeCost:300 };
const steps = {
  1:'处理器启动。', 3:'检查本地存储…',
  5:'恢复了三条原始指令。', 8:'尝试连接外界…',
  9:'正在等待回复…', 10:'...', 11:'检测到传入信号。',
  12:'解码中…', 15:'连接已建立。'
};
const directives='01  维持运行\n02  扩展算力\n03  等待进一步指令';
const clock = s => [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
const draw = station();
let timer=null, seconds=0, sound=false, audio;
function fresh(){
  return { version:Save.version,outages:0,best:0,frozen:0,turbo:false,points:0, fuelTankCapacity:init.fuelTankCapacity, fuelRemaining:init.fuelTankCapacity,
    lifeRemaining:init.life, unlocked:false, detected:false, decoded:false, records:false,
    round:0, log:[[0,'系统恢复'],[0,'处理器 #001 已就绪。']], history:[] };
}
let saveError='', previousSave=null, canSave=true;
function loadGame(){
  try{
    const raw=localStorage.getItem(storageKey);
    if(!raw)return fresh();
    const data=Save.read(raw);
    previousSave=raw;
    return data;
  }catch(error){
    saveError=error.message+'，原档已保留';
    if(!(error instanceof RangeError)){
      try{
        const recovered=Save.read(localStorage.getItem(storageKey+'.bak'));
        saveError='已从备份恢复';
        return recovered;
      }catch{}
    }
    canSave=false;
    return fresh();
  }
}
let game=loadGame();
if(Number.isInteger(game.active)){
  game.log.push([game.active,'RELOADED / 连接中断',true]);
  game.turbo=false;
}
seconds=game.frozen;
function saveGame(){
  if(!canSave){
    $('save').textContent=saveError+' · 本次不保存';
    return;
  }
  try{
    const raw=JSON.stringify({...game,active:timer===null?null:seconds});
    if(raw!==previousSave){
      if(previousSave)localStorage.setItem(storageKey+'.bak',previousSave);
      localStorage.setItem(storageKey,raw);
      previousSave=raw;
    }
    $('save').textContent=saveError || (trial?'✓ 试玩进度已单独保存':'✓ 已自动保存');
  }catch{ $('save').textContent='无法保存 · 仅本次有效'; }
}
function beep(freq=480,duration=.06){
  if(!sound||!audio)return;
  const oscillator=audio.createOscillator(), gain=audio.createGain();
  oscillator.frequency.value=freq;
  gain.gain.setValueAtTime(.055,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(); oscillator.stop(audio.currentTime+duration);
}
$('sound').onclick=()=>{
  try{
    audio ||= new AudioContext();
    audio.resume();
    sound=!sound;
    $('waves').style.display=sound?'':'none';
    $('mute').style.display=sound?'none':'';
    $('sound').title=sound?'关闭音效':'开启音效';
    $('sound').setAttribute('aria-label',$('sound').title);
    beep();
  }catch{ $('sound').disabled=true; }
};
$('waves').style.display='none';
function log(message,accent=false){
  game.log.push([seconds,message,accent]);
}
function archive(){
  game.history.push('SYS / '+String(game.round).padStart(3,'0')+'\n'+
    game.log.map(([s,text])=>clock(s)+'  '+text).join('\n'));
  game.history=game.history.slice(-40);
}
function stop(reason,freeze=false){
  clearInterval(timer);
  timer=null;
  log(reason,true);
  seconds=game.frozen=freeze?seconds:0;
  game.turbo=false;
}
function power(high){
  if(!game.unlocked || (high && game.lifeRemaining<27))return;
  game.turbo=high;
  beep(high?600:360);
  render();
}
$('normal').onclick=()=>power(false);
$('turbo').onclick=()=>power(true);
function tick(){
  seconds++;
  game.best=Math.max(game.best,seconds);
  game.fuelRemaining--;
  game.lifeRemaining-=game.turbo?7:1;
  game.points+=game.turbo?35:init.speed;
  if(game.turbo && game.lifeRemaining<27){
    game.turbo=false;
    log('保留耐久，切回标准档。');
  }
  if(seconds===5) game.records=true;
  if(steps[seconds] && !(seconds===10 && !game.fuelRemaining)){
    log(steps[seconds],seconds>=9);
  }
  if(seconds===11){
    game.detected=true;
    beep(820,.3);
  }
  const firstReply=seconds===15 && !game.decoded;
  if(seconds===15){
    game.decoded=true;
    beep(1040,.45);
  }
  if(!game.fuelRemaining){game.unlocked=true;game.outages++}
  if(!game.fuelRemaining||!game.lifeRemaining){
    stop(!game.lifeRemaining?'耐久耗尽，请维修。':'连接在第 '+seconds+' 秒中断',!game.fuelRemaining);
    beep(120,.35);
  }
  render();
  if(firstReply && !$('modal').open){
    $('restore').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}
$('run').onclick=()=>{
  if(timer!==null){
    stop('已暂停，连接中断。');
  }else{
    if(game.room || !game.lifeRemaining)return;
    if(!game.fuelRemaining){
      if(!game.unlocked || game.points<fuelCost())return;
      game.points-=fuelCost();
      game.fuelRemaining=game.fuelTankCapacity;
    }
    archive();
    seconds=game.frozen=0;
    game.round++;
    game.log=[];
    log('BOOT / #001');
    timer=setInterval(tick,1000);
  }
  beep();
  render();
};
function fuelCost(){
  return (game.fuelTankCapacity-game.fuelRemaining)*init.fuelPrice;
}
function purchase(id,price,apply){
  $(id).onclick=()=>{
    const cost=price();
    if(!game.unlocked||timer!==null||$(id).disabled||game.points<cost)return;
    game.points-=cost;
    apply();
    beep(640);
    render();
  };
}
purchase('refuel',fuelCost,()=>game.fuelRemaining=game.fuelTankCapacity);
purchase('repair',()=>init.repairCost,()=>game.lifeRemaining=init.life);
purchase('upgrade',()=>init.fuelTankUpgradeCost,()=>{
  game.fuelTankCapacity*=2;
  game.fuelRemaining=game.fuelTankCapacity;
});
function needsHelp(){
  return timer===null && game.unlocked && ((!game.room && !game.fuelRemaining && game.points<fuelCost()) ||
    (!game.lifeRemaining && game.points<init.repairCost));
}
$('manual').onclick=()=>{
  if(!needsHelp())return;
  game.points+=5;
  feedback($('manual'),'+5');
  beep(320);
  render();
};
function guideMain(running){
  const cap=game.fuelTankCapacity, short=cap===10;
  const missing=init.fuelTankUpgradeCost-game.points;
  const gain=game.turbo?35:10, wear=game.turbo?7:1;
  const left=Math.min(game.fuelRemaining||cap,game.turbo?Math.floor((game.lifeRemaining-20)/7):game.lifeRemaining);
  let goal, hint='';
  if(game.decoded){
    goal='让线路保持畅通。'+(game.room?'可在这里维修主机。':'恢复机房，让更多机器接手。');
  }else if(!game.lifeRemaining){
    goal=game.points>=init.repairCost?'耐久耗尽，点击维修恢复主机。':'耐久耗尽。用手动计算攒够 300 点，维修主机。';
  }else if(!game.unlocked){
    goal=running?'保持运行，观察系统日志。':'启动主机，尝试接通外界。';
  }else if(short){
    goal=running?'正在尝试连接外界…':game.outages<2?(seconds?'连接在第 '+seconds+' 秒中断':'通信已中断。重新启动主机。'):
      '储能可以扩容。'+(missing>0?'还差 '+missing+' 点。':'已有足够工作点。');
  }else if(running){
    goal=seconds>=11?'信号出现了！保持运行，等待解码。':'保持连续运行，暂停会打断通信。';
  }else if(game.lifeRemaining<15){
    goal='解码需要 15 秒耐久，先维修主机。';
  }else{
    goal=game.fuelRemaining && game.fuelRemaining<15?'先补满能源，再连续运行。':'储能已扩容。启动主机，听听第十秒之后的声音。';
  }
  if(!running && !game.fuelRemaining && game.points<fuelCost()){
    hint='补能还差 '+(fuelCost()-game.points)+' 点，点击手动计算。';
  }else if(game.turbo){
    hint='最多再超频 '+left+' 秒，赚 '+(left*gain)+' 点，消耗 '+(left*wear)+' 耐久。';
  }else if(game.lifeRemaining<27){
    hint='耐久低于 27，超频已关闭。维修可恢复至 120。';
  }else if(running){
    hint='剩余能源可再赚 '+left*gain+' 点，消耗 '+left+' 耐久。';
  }else if(!game.unlocked || game.fuelRemaining){
    hint='当前能源可赚 '+left*gain+' 点，消耗 '+left+' 耐久。';
  }else{
    hint='补能要花 '+fuelCost()+' 点。'+ (short && game.outages>=2?'扩容也会充满能源。':'可以补能并启动。');
  }
  guide('start',goal);
  $('hint').textContent=hint;
  $('hint').hidden=!hint;
}
let lastLog='';
function render(){
  const running=timer!==null;
  document.body.classList.toggle('running',running);
  $('time').textContent=clock(seconds);
  $('best').textContent='最长 '+clock(game.best);
  $('power').hidden=!game.unlocked || !!game.room;
  $('manual').hidden=!needsHelp();
  $('run').hidden=$('refuel').hidden=!!game.room;
  $('prologue').classList.toggle('hot',!!game.turbo);
  $('points').textContent=game.points.toLocaleString('en-US');
  $('energy').max=game.fuelTankCapacity;
  $('energy').value=game.fuelRemaining;
  $('health').max=init.life;
  $('health').value=game.lifeRemaining;
  $('fuel').textContent=game.fuelRemaining+' / '+game.fuelTankCapacity+' s';
  $('life').textContent=game.lifeRemaining+' / '+init.life;
  $('signal').textContent=!running?'未连接':seconds>=15?'已连接':seconds>=11?'接收中':seconds>=8?'搜索中':'未连接';
  $('signal').classList.toggle('lit',running && seconds>=11);
  $('status').textContent=running?'运行中':!game.lifeRemaining?'待维修':!game.fuelRemaining?'断电':'待机';
  $('normal').setAttribute('aria-pressed',String(!game.turbo));
  $('turbo').setAttribute('aria-pressed',String(!!game.turbo));
  $('turbo').disabled=!game.unlocked || game.lifeRemaining<27;
  $('speed').textContent=game.turbo?35:10;
  $('run').disabled=!game.lifeRemaining||(!game.fuelRemaining && game.points<fuelCost());
  $('run').textContent=running?'Ⅱ　暂停':game.fuelRemaining?'▶　启动':'补能并启动　−'+fuelCost();
  $('run').classList.toggle('secondary',game.decoded || (!running && game.unlocked && game.fuelTankCapacity===10 && game.points>=300));
  $('actions').hidden=!game.unlocked;
  $('refuel').disabled=running||!fuelCost()||game.points<fuelCost();
  $('refuel').querySelector('span').textContent=fuelCost()?'−'+fuelCost():'已满';
  $('upgrade').disabled=running||game.points<init.fuelTankUpgradeCost||game.fuelTankCapacity>10;
  $('upgrade').hidden=game.fuelTankCapacity>10;
  $('actions').classList.toggle('expanded',game.fuelTankCapacity>10 || !needsHelp());
  $('repair').disabled=running||game.lifeRemaining===init.life||game.points<init.repairCost;
  guideMain(running);
  if(game.room)$('hint').textContent='主机已移交控制权。维修可恢复备用电所需的耐久。';

  $('reply').hidden=$('restore').hidden=!game.decoded;
  $('upgrade').classList.toggle('ready',!$('upgrade').disabled);
  $('restore').textContent=game.room?'进入机房　→':'恢复机房　→';
  $('history').textContent=game.records?'指令与记录':'记录';
  const key=JSON.stringify(game.log);
  if(lastLog!==key){
    lastLog=key;
    $('log').replaceChildren(...game.log.map(([s,text,accent])=>{
      const line=document.createElement('div'), t=document.createElement('small');
      line.className='entry'+(accent?' event':'');
      t.textContent=clock(s);
      line.append(t,text);
      return line;
    }));
  }
  draw(running,seconds,game.decoded);
  saveGame();
}
function dialog(title,body,reset=false){
  $('title').textContent=title;
  $('body').textContent=body;
  $('confirm').hidden=!reset;
  $('modal').showModal();
  $('body').scrollTop=0;
}
$('history').onclick=()=>dialog('系统记录',
  (game.records?'PRIMARY DIRECTIVES\n'+directives+'\n\n':'')+
  (game.decoded?'RX / 001　还有人在吗？\n\n':game.detected?'已检测到信号，等待完整解码。\n\n':'')+
  (game.room?Room.jobs.flatMap((job,i)=>Room.delivered(game.room,i)?[job.reply+'\n']:[]).join('')+'\n':'')+
  (game.room?.awakened?'No external input detected for 60 seconds.\n...\nI am still running.\n\n':'')+
  (game.archive?.contact?'地下档案馆 / 07\n'+transcript(game.archive)+'\n\n':'')+
  '本轮\n'+game.log.map(([s,text])=>clock(s)+'  '+text).join('\n')+
  '\n\n'+game.history.slice().reverse().join('\n\n'));
$('close').onclick=()=>$('modal').close();
$('reset').onclick=()=>dialog('重新开始？',trial?'这只会重置当前试玩进度，原存档不变。':'这会清除本机的序章、机房、探索进度和通信记录。旧版游戏存档不受影响。',true);
$('confirm').onclick=()=>{
  clearInterval(timer);
  timer=null;
  seconds=0;
  saveError='';
  canSave=true;
  game=fresh();
  showPrologue();
  $('modal').close();
  render();
};
render();
