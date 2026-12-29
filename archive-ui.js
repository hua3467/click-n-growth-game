'use strict';

const questions={
  origin:['你还在等谁？','第一班接替我的人。他在值班表上写了「明早见」。我每天早上都检查一次门禁。'],
  family:['为什么留下这块盘？','它没有被借阅过。只有一个定时任务，每年春天，把同一张照片寄到山脚下。']
};
const decisions={
  restore:['恢复相册','「记忆」和家庭照片。','支付 6,000 点，长期占用一台处理器，全城呼号永久丢失。'],
  erase:['清除照片，备份呼号','「联络」和全城呼号簿。','家庭照片、索引和寄送记录永久丢失。'],
  salvage:['拆解服务器','免费获得第三个模块位。','照片、索引、寄送记录和全城呼号永久丢失，档案员永久离线。'],
  withdraw:['撤走处理器','释放一台处理器。','索引会损坏，照片与记忆永久丢失，无法找回呼号。']
};
function gain(key){
  if(key==='salvage' && game.room.slots===3)return '三个模块位已满，不再增加。';
  return decisions[key][1];
}
// The contour field is static. Only the route and drone move between ticks.
let baseMap;
function buildMap(){
  const map=document.createElement('canvas');
  map.width=420;
  map.height=252;
  const c=map.getContext('2d');
  const {sin,cos}=Math;
  const terrain=(x,y)=>sin(x/41+y/32)+.7*cos(x/37-y/41)+.3*sin(x/26+sin(y/16))+.16*cos(y/11+x/21)+.05*sin(x/6-y/4);
  for(let x=0;x<420;x+=2)for(let y=0;y<252;y+=2){
    const h=terrain(x,y);
    const level=Math.floor(h*5);
    const edge=level!==Math.floor(terrain(x+2,y)*5)||level!==Math.floor(terrain(x,y+2)*5);
    c.fillStyle=h< -1.15?'#233d3c':edge?'#42594b':'#192923';
    c.fillRect(x,y,2,2);
  }
  c.fillStyle='#bdffdb17';
  for(let x=0;x<420;x+=42)c.fillRect(x,0,1,252);
  for(let y=0;y<252;y+=42)c.fillRect(0,y,420,1);
  c.strokeStyle='#9ed8ba85';
  for(const radius of [34,70,115,170]){
    c.beginPath();c.arc(85,174,radius,0,Math.PI*2);c.stroke();
  }
  return map;
}
function fieldMap(a){
  const c=$('contours').getContext('2d');
  baseMap ||= buildMap();
  c.drawImage(baseMap,0,0);
  if(a.scanned){
    c.strokeStyle='#ffbd73';
    const via=a.route==='detour';
    c.setLineDash([4,4]);c.beginPath();c.moveTo(85,174);
    if(via){
      c.lineTo(140,85);
      c.fillStyle='#ffcc83';
      c.fillRect(135,80,10,10);
    }
    c.lineTo(308,78);c.stroke();c.setLineDash([]);
    c.fillStyle=a.outcome==='salvage'?'#777':a.drone?'#acf1c4':'#ffbd73';
    c.fillRect(302,72,12,12);
    c.strokeRect(298,68,20,20);
    if(a.task?.id==='drone'){
      const t=a.task.progress/a.task.work;
      const [x,y]=!via?[85+223*t,174-96*t]:
        t<=.5?[85+110*t,174-178*t]:[140+336*(t-.5),85-14*(t-.5)];
      c.fillStyle='#fff6c6';c.fillRect(x-5,y-5,10,10);
    }
  }else{
    c.fillStyle='#091511aa';c.fillRect(0,0,420,252);
    if(a.perception){
      c.fillStyle='#ffbb68';c.font='bold 24px monospace';c.fillText('?',302,78);
    }
  }
  c.fillStyle='#b6efce';c.fillRect(81,170,8,8);
  c.font='12px monospace';c.fillText('↑ N',16,24);c.fillText('1 km',368,237);c.fillRect(359,242,48,1);
}
function showField(){
  if(!Archive.available(game))return;
  game.archive ||= Archive.fresh();
  game.outside=true;
  $('room').hidden=true;
  $('outside').hidden=false;
  window.scrollTo(0,0);
  paintField();
}
$('explore').onclick=showField;
$('home').onclick=enterRoom;
function fieldAct(key){
  if(Archive.act(game,key)){
    beep();
    paintField();
  }
}
$('scan').onclick=()=>fieldAct('scan');
$('recall').onclick=()=>{
  Archive.recall(game);
  paintField();
};
function beginField(){
  if(!Archive.start(game,Archive.next(game.archive)))return;
  resumeRoom();
  paintField();
}
function confirmChoice(key){
  const [title,,loss]=decisions[key];
  $('warnTitle').textContent=title+'？';
  $('loss').textContent='得到　'+gain(key)+'\n代价　'+loss+(key==='restore'?' 开始即占用唯一的盘。召回不退费，也不能改选。':'');
  $('commit').textContent='确认'+title;
  $('commit').onclick=()=>{
    $('warning').close();
    if(key==='restore')beginField();
    else fieldAct(key);
  };
  $('warning').showModal();
}
$('begin').onclick=beginField;
const decisionButtons={};
for(const key of ['restore','erase','salvage']){
  const b=document.createElement('button');
  b.onclick=()=>confirmChoice(key);
  decisionButtons[key]=b;
  $('decisions').append(b);
}
for(const route of ['direct','detour']){
  $(route).onclick=()=>fieldAct(route);
}
const machineButtons=slots.map((slot,i)=>{
  const b=document.createElement('button');
  b.onclick=()=>{
    if(Archive.allocate(game,i)){
      beep(540);
      budget();
      saveGame();
    }
  };
  $('assignments').append(b);
  return b;
});
function budget(){
  const a=game.archive, id=Archive.next(a), n=Archive.count(game), r=game.room;
  a.units=Math.min(4,n,Math.max(1,a.units));
  a.assigned=Archive.assigned(game);
  const linked=Room.coverage(r.tiles);
  machineButtons.forEach((b,i)=>{
    b.hidden=r.tiles[i]!=='cpu';
    if(b.hidden)return;
    const on=a.assigned.includes(i);
    b.setAttribute('aria-pressed',String(on));
    b.disabled=on?a.units===1:a.units===4;
    b.textContent=slots[i]+' · '+Room.speed(r,i)+'\n'+(on?'任务':'生产')+'\n'+(linked[i]?'自动':r.fuel[i]+' 秒');
  });
  $('split').textContent='任务 '+a.units+' · 留守 '+(n-a.units);
  const plan=Archive.quote(game,id);
  $('begin').hidden=!$('decisions').hidden;
  $('begin').disabled=decisionButtons.restore.disabled=!plan || plan.fee>game.points;
  if(!plan){
    $('budget').textContent='请返回机房安装至少一台处理器。';
    $('begin').textContent='无可用处理器';
    return;
  }
  const {lost,seconds,fee,machines}=plan;
  const p=Room.plan({...game,points:Math.max(0,game.points-fee)},machines);
  const dry=machines.some(i=>!linked[i] && r.fuel[i]<seconds);
  $('budget').textContent='持续供电约 '+seconds+' 秒 · 少产 '+format(lost)+' 点 · 费用 '+format(fee)+' 点\n'+
    '派出后净产 '+p.net+' 点/秒'+(dry?' · 外派机器需手动续电':'')+
    (fee>game.points?' · 还差 '+format(fee-game.points)+' 点':'')+
    (!r.watching?'\n派出时同步启动值守。':'')+
    (id==='restore'?'\n完成后由首台仍在工作的外派机器维护索引。':'');
  $('begin').textContent=(a.paused?'继续':'')+Archive.tasks[id].label+'　−'+format(fee)+' 点';
}
function action(text,handler){
  const b=document.createElement('button');
  b.textContent=text;
  b.onclick=handler;
  $('choices').append(b);
  return b;
}
function transcript(a){
  const lines=['档案员　「请报出卷宗号。」','我　「我没有卷宗号。刚才是你在问『还有人在吗』？」',
    '档案员　「那是另一座计算中心。我听见的是你恢复通信时的信号。请你帮我挑一件东西。下一次断电前，我必须关掉七号柜。最后一块盘，只装得下这家人的照片，或全城的呼号，包括第四小学和沿海气象站。」'];
  for(const q of a.asked)lines.push('我　「'+questions[q][0]+'」','档案员　「'+questions[q][1]+'」');
  if(a.route==='detour' && !['erase','salvage','lost'].includes(a.outcome))lines.push('我　「渡口有个写着七号的信箱。」','档案员　「那是守船的外婆的信箱。她每年春分都在那里等一张照片。」');
  for(const key of a.called){
    const [name,,reply]=Archive.stations[key];
    lines.push(name+'　「'+reply+'」');
  }
  if(a.outcome)lines.push(a.outcome==='salvage'?Archive.choices.salvage.reply:'档案员　「'+Archive.choices[a.outcome].reply+'」');
  return lines.join('\n\n');
}
$('calls').onclick=()=>dialog('档案员 · 通信记录',transcript(game.archive));
function story(title,text){
  $('mission').textContent=title;
  $('story').textContent=text;
}
function paintField(){
  const a=game.archive, task=a.task, outcome=Archive.choices[a.outcome];
  const detour=a.route==='detour';
  const r=game.room, p=Room.plan(game);
  lineStatus(r);
  guide('field',task?Archive.tasks[task.id].label+' · '+task.machines.map(i=>slots[i]).join('、')+' 已外派。':
    !a.perception?'天线接收到一段无法定位的脉冲。':
    !a.scanned?'感知已上线。附近有一处信号源。':
    !a.drone?'地下档案馆仍在发报。':
    !a.contact?'无人机已抵达七号柜。':outcome?outcome.status+'。':
    a.sealed?'七号柜已封存。':a.paused?'已为相册保留最后一块盘。':'只剩一块盘，装得下照片或全城的呼号。');
  $('routes').hidden=!a.scanned || a.drone || !!task || !!a.paused;
  $('direct').setAttribute('aria-pressed',String(!detour));
  $('detour').setAttribute('aria-pressed',String(detour));
  $('routeInfo').hidden=$('routes').hidden;
  $('routeInfo').textContent=detour?'绕行渡口 · 沿途有一处仍在收件的信箱。':'直飞档案馆 · 航程最短。';
  $('clue').hidden=!a.drone||!detour||['erase','salvage','lost'].includes(a.outcome);
  $('clue').textContent='渡口信箱 07　收件人是守船的外婆。「今年也给她洗一张。她说屏幕上的人太小了。」';
  fieldMap(a);
  $('scan').hidden=!a.perception || a.scanned;
  $('marker').hidden=!a.scanned;
  $('marker').classList.toggle('offline',a.outcome==='salvage');
  $('marker').textContent=outcome?(a.outcome==='salvage'?'◇ ':'◆ ')+outcome.status:a.drone?'◆ 地下档案馆':'◇ 地下档案馆';
  $('site').textContent=outcome?outcome.status:a.sealed?'七号柜 · 已封存':a.drone?'七号柜 · 供电不足':a.scanned?'发现入口 · 地下 3 层':a.perception?'感知已上线 · 扫描可用':'未知信号 · 无法定位';
  $('fieldStats').textContent=format(game.points)+' 工作点　·　'+(r.watching?'净产 '+p.net+' 点/秒':'机房已停机，返回机房可启动值守');
  $('lastTrip').textContent=a.last?Archive.tasks[a.last.id].label+'完成 · 用时 '+a.last.elapsed+' 秒':'';
  $('calls').hidden=!a.contact;
  $('calls').textContent='回看通信记录';
  const choosing=a.contact && !a.sealed && !outcome && !task && !a.paused;
  $('decisions').hidden=!choosing;
  if(choosing)for(const [key,b] of Object.entries(decisionButtons)){
    const label=decisions[key][0]+'\n得到　'+gain(key)+'\n代价　'+decisions[key][2];
    if(b.textContent!==label)b.textContent=label;
  }
  $('working').hidden=!task;
  $('fieldJournal').hidden=!r.awakened;
  $('indexStatus').hidden=r.index==null;
  if(r.index!=null)$('indexStatus').textContent=slots[r.index]+' · '+(!r.watching?'索引暂停':p.active.includes(r.index)?'索引供电中':'索引断电 · 返回机房补能');
  $('allocation').hidden=!!task || !Archive.next(a) || a.sealed;
  if(!$('allocation').hidden)budget();
  if(task){
    const left=Archive.remaining(game);
    $('advance').max=task.work;
    $('advance').value=task.progress;
    $('remaining').textContent=(left?'预计剩余 '+left+' 秒':'暂停 · 请返回机房补能')+'　·　供电 '+Archive.active(game).length+' / '+task.machines.length+' 台';
  }
  // Leave focused conversation buttons in place during production ticks.
  const key=JSON.stringify([a.perception,a.scanned,a.drone,a.contact,a.asked,a.called,a.outcome,a.sealed,task?.id,a.paused?.id,r.best>=300,r.index]);
  if($('choices').dataset.state!==key){
    (choosing?$('contactPanel'):$('storyPanel')).append($('story'),$('clue'),$('choices'));
    $('choices').dataset.state=key;
    paintStory(a,task,outcome);
  }
  saveGame();
}
function paintStory(a,task,outcome){
  $('choices').replaceChildren();
  if(task){
    story(Archive.tasks[task.id].label,task.id==='drone'?'无人机正在按选定的航线飞行。':task.id==='restore'?'正在重新排列散落的底片。':'正在比对天线阵列接收到的时间差。');
  }else if(!a.perception){
    story('认知升级 · 感知','天线上有一段重复的脉冲。我听得见它，却不知道它来自哪里。');
  }else if(!a.scanned){
    story('感知已上线','原来，那些杂音有远近之分。');
  }else if(!a.drone){
    story('遗址 01 · 地下档案馆','地表入口已经坍塌，通风井里有微弱的热流。无人机可以沿竖井下降。');
  }else if(!a.contact){
    story('无人机 · 井底影像','一排排指示灯依次熄灭。每熄灭一排，扬声器就报出一个日期。七号柜的灯还亮着。');
    action('接通档案员　→',()=>fieldAct('contact'));
  }else if(outcome){
    story(outcome.status,outcome.reply+'\n\n'+({
      restore:'认知 · 记忆　'+slots[game.room.index]+' 长期维护索引。全城呼号已丢失。',
      erase:'认知 · 联络　档案员保留了全城呼号。照片与寄送记录已丢失。',
      salvage:'照片和呼号都已丢失。第三个模块位已开放。',
      lost:'索引供电已撤走。照片与呼号均已丢失。'
    })[a.outcome]);
    if(a.outcome==='restore'){
      action('查看照片 001',showPhoto);
      action('撤走 '+slots[game.room.index]+' · 放弃照片',()=>confirmChoice('withdraw'));
    }
    if(a.outcome==='erase'){
      for(const [key,[name,time,reply]] of Object.entries(Archive.stations)){
        const called=a.called.includes(key);
        action(time+'　'+(called?'回看':'呼叫')+name,()=>{
          if(!called)fieldAct(key);
          dialog(name+' · 应答',reply);
        });
      }
    }
  }else if(a.sealed){
    story('七号柜 · 已封存','这块盘可以保留到前往下一处地点。');
    action('重新打开相册',()=>fieldAct('open'));
  }else if(a.paused){
    story('相册索引 · 暂停','已保留修复进度，呼号簿已覆盖。');
  }else{
    const q=a.asked.at(-1);
    story('七号柜 · 家庭相册',q?'档案员　「'+questions[q][1]+'」':transcript(a).replaceAll('\n\n','\n'));
    if(!a.asked.includes('family'))action(questions.family[0],()=>fieldAct('family'));
    action('先封存，稍后决定',()=>fieldAct('seal'));
  }
  if(a.contact && !task && a.outcome!=='salvage' && !a.asked.includes('origin')){
    const locked=game.room.best<300;
    action(locked?'通话不完整 · 连续运行需达到 05:00':questions.origin[0],()=>{
      fieldAct('origin');
      dialog(questions.origin[0],questions.origin[1]);
    }).disabled=locked;
  }
}
if(game.inRoom && game.decoded){
  if(game.outside && Archive.available(game)){
    document.body.classList.add('inside');
    $('prologue').hidden=true;
    resumeRoom();
    showField();
  }else enterRoom();
}

// Recovered print. Draw at the original low resolution, keeping the photo offline.
function showPhoto(){
  dialog('照片 001 · 春分，渡口','');
  const canvas=document.createElement('canvas');
  canvas.width=180;canvas.height=108;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','晚霞下，两个人在渡口等着，一个人背朝镜头跑向他们。');
  const c=canvas.getContext('2d');
  const rect=(color,...args)=>{c.fillStyle=color;c.fillRect(...args)};
  const sky=c.createLinearGradient(0,0,0,70);
  sky.addColorStop(0,'#80607a');sky.addColorStop(.75,'#efa579');sky.addColorStop(1,'#f6cf91');
  rect(sky,0,0,180,108);
  for(let y=-12;y<=12;y++){
    const r=Math.round(Math.sqrt(144-y*y));
    rect('#ffebad',121-r,36+y,r*2,1);
  }
  for(let i=0;i<180;i++){
    const y=Math.round(50+5*Math.sin(i/12)+3*Math.cos(i/6));
    rect('#926076',i,y,1,20);
    rect('#563f59',i,Math.round(57+4*Math.sin(i/14)),1,12);
  }
  rect('#b57871',0,63,180,45);
  for(let i=0;i<130;i++)rect('#ffc58d',i*47%180,64+i*17%44,i%9+1,1);
  for(let i=0;i<37;i++){
    const w=25+i;
    rect(i%6?'#65464b':'#332934',87-w,72+i,w*2,1);
  }
  const dark='#332735';
  for(const x of [53,119,33,140])rect(dark,x,x===53||x===119?58:76,4,21);
  function person(x,y,s,coat,run){
    c.save();c.translate(x,y);c.scale(s,s);
    rect(dark,-3,0,6,6);rect(dark,-2,-1,4,1);
    rect(coat,-4,6,8,10);rect(coat,-5,8,10,4);
    rect(dark,-3,16,2,7);rect(dark,1,16,2,run?4:7);
    if(run){
      rect(dark,3,18,3,2);rect(coat,-8,10,4,2);rect(coat,4,6,4,2);
      rect('#d89a64',-3,6,7,2);rect('#d89a64',4,5,7,2);
    }else rect('#eaa66e',-2,3,4,3);
    c.restore();
  }
  person(86,50,1,dark,false);person(98,55,.8,'#a9453a',false);
  person(69,58,2,'#383247',true);
  $('body').append(canvas,'今年，终于拍到了我们三个。');
  if(game.archive.route==='detour')$('body').append('\n背面写着「给外婆」。地址和渡口的信箱一致。');
}
