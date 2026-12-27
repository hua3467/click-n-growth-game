'use strict';
let fieldTimer=null;
const questions={
  origin:['你还在等谁？','第一班接替我的人。他在值班表上写了「明早见」。我每天早上都检查一次门禁。'],
  family:['为什么留下这块盘？','它没有被借阅过。只有一个定时任务，每年春天，把同一张照片寄到山脚下。']
};
const warnings={
  erase:['清除相册','全部家庭照片、索引和寄送记录将永久丢失。释放的一个存储槽将改存档案员的失联站呼号。无法再修复相册或拆取零件。'],
  salvage:['拆解服务器','服务器和唯一一份家庭照片将永久丢失，无法再恢复或用作存储。零件将补满主机能源和耐久，余料折算为 300 工作点。'],
  restore:['恢复相册','恢复后，唯一的存储槽将保留给照片。不能再清除或拆解。任务开始即扣除所示费用。']
};
function fieldMap(a){
  const c=$('contours').getContext('2d');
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
    c.fillStyle=a.drone?'#acf1c4':'#ffbd73';
    c.fillRect(302,72,12,12);
    c.strokeRect(298,68,20,20);
    if(a.task?.id==='drone'){
      const t=a.task.elapsed/a.task.seconds;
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
  document.querySelector('.clock span').textContent='外部网络';
  $('time').textContent='SYS.03';
  window.scrollTo(0,0);
  paintField();
  if(game.archive.task)runField();
}
$('explore').onclick=showField;
$('home').onclick=()=>{
  if(game.archive.task)return;
  game.outside=false;
  $('outside').hidden=true;
  enterRoom();
};
function fieldAct(key){
  if(Archive.act(game,key)){
    beep();
    paintField();
  }
}
$('scan').onclick=()=>fieldAct('scan');
function runField(){
  clearInterval(fieldTimer);
  fieldTimer=setInterval(()=>{
    Archive.tick(game);
    if(!game.archive.task){
      clearInterval(fieldTimer);
      fieldTimer=null;
      beep(750,.25);
    }
    paintField();
  },1000);
}
function beginField(){
  if(!Archive.start(game,Archive.next(game.archive)))return;
  paintField();
  runField();
}
function confirmChoice(key){
  const [title,loss]=warnings[key];
  $('warnTitle').textContent=title+'？';
  $('loss').textContent=loss+(key==='restore'?' 本次扣除 '+Archive.quote(game,key,game.archive.units).cost+' 点。':'');
  $('commit').textContent='确认'+title;
  $('commit').onclick=()=>{
    $('warning').close();
    if(key==='restore')beginField();
    else fieldAct(key);
  };
  $('warning').showModal();
}
$('begin').onclick=()=>Archive.next(game.archive)==='restore'?confirmChoice('restore'):beginField();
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
  const a=game.archive, id=Archive.next(a), n=Archive.count(game);
  a.units=Math.min(n,Math.max(1,a.units));
  a.assigned=Archive.assigned(game);
  machineButtons.forEach((b,i)=>{
    b.hidden=game.room.tiles[i]!=='cpu';
    if(b.hidden)return;
    const on=a.assigned.includes(i);
    b.setAttribute('aria-pressed',String(on));
    b.disabled=on && a.units===1;
    b.textContent=slots[i]+' · '+Room.speed(game.room,i)+'\n'+(on?'任务':'生产');
  });
  $('split').textContent='任务 '+a.units+' · 生产 '+(n-a.units);
  const plan=Archive.quote(game,id,a.units);
  $('begin').disabled=!plan || plan.cost>game.points;
  if(!plan){
    $('budget').textContent='请返回机房安装至少一台处理器。';
    $('begin').textContent='无可用处理器';
    return;
  }
  const {rate,cost,seconds,fee,energy,boost}=plan;
  const net=rate*seconds-cost;
  $('budget').textContent='预计 '+seconds+' 秒完成　生产 +'+rate*seconds+' 点　净收益 '+(net>=0?'+':'')+net+' 点\n'+
    '费用 '+fee+' 点 · 供能 '+energy+' 点'+(game.room.relay?'（已减半）':'')+(boost?' · 超频 '+boost+' 点':'');
  $('begin').textContent=game.points<cost?'还差 '+(cost-game.points)+' 点，返回机房生产':Archive.tasks[id].label+'　−'+cost+' 点';
}
function action(text,handler){
  const b=document.createElement('button');
  b.textContent=text;
  b.onclick=handler;
  $('choices').append(b);
}
function transcript(a){
  const lines=['档案员　「请报出卷宗号。」','我　「我没有卷宗号。我听见了你的信号。」',
    '档案员　「那请你帮我挑一件东西。下一次断电前，我必须关掉七号柜。最后一块盘，只装得下这家人的照片，或全城的呼号。」'];
  for(const q of a.asked)lines.push('我　「'+questions[q][0]+'」','档案员　「'+questions[q][1]+'」');
  if(a.route==='detour')lines.push('我　「渡口有个写着七号的信箱。」','档案员　「每年春分，那家人都在那里等一张照片。」');
  if(a.outcome)lines.push('档案员　「'+Archive.choices[a.outcome].reply+'」');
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
  guide('field',task?'任务正在执行，其他处理器继续赚取工作点。':
    !a.perception?'分配处理器研究感知。派得越多，完成越快。':
    !a.scanned?'在地图上扫描，找出信号的位置。':
    !a.drone?'在地图上选航线。直飞更快，绕行能找到相册的线索。':
    !a.contact?'无人机已到达七号柜。接通档案员，听听它的请求。':
    outcome?'选择已保留。可以回看记录，也可以继续经营机房。':
    a.sealed?'相册已封存。随时可以重开，不会丢失照片。':
    '只剩一个存储槽。先问问档案员，或封存后再做决定。');
  $('routes').hidden=!a.scanned || a.drone || !!task;
  $('direct').setAttribute('aria-pressed',String(!detour));
  $('detour').setAttribute('aria-pressed',String(detour));
  $('routeInfo').hidden=$('routes').hidden;
  $('routeInfo').textContent=detour?'绕行渡口 · 任务费多 150 点，找回索引后修复相册少花 300 点。':'直飞 · 走最短路线，省下绕行的时间和 150 点任务费。';
  $('clue').hidden=!a.drone||!detour;
  $('clue').textContent='渡口信箱 07  /  找回寄送索引。「如果有人来取，今年也给他洗一张。」';
  fieldMap(a);
  $('signal').classList.toggle('lit',a.contact);
  $('signal').textContent=a.contact?'档案员在线':a.scanned?'信号已定位':'信号待定位';
  $('home').disabled=!!task;
  $('scan').hidden=!a.perception || a.scanned;
  $('marker').hidden=!a.scanned;
  $('marker').textContent=a.outcome==='salvage'?'◇ 七号柜离线':a.outcome==='restore'?'◆ 相册保管中':a.outcome==='erase'?'◆ 呼号簿备份':a.drone?'◆ 地下档案馆':'◇ 地下档案馆';
  $('site').textContent=outcome?outcome.status:a.sealed?'七号柜 · 已封存':a.drone?'七号柜 · 供电不足':a.scanned?'发现入口 · 地下 3 层':a.perception?'感知已上线 · 扫描可用':'未知信号 · 无法定位';
  $('fieldStats').textContent=format(game.points)+' 工作点　·　'+Archive.count(game)+' 台处理器';
  $('lastTrip').textContent=a.last?Archive.tasks[a.last.id].label+'完成　支出 '+a.last.cost+' / 产出 '+a.last.rate*a.last.seconds:'';
  $('calls').hidden=!a.contact;
  $('calls').textContent='回看通信记录';
  $('choices').replaceChildren();
  $('working').hidden=!task;
  $('allocation').hidden=!!task || !Archive.next(a) || a.sealed;
  if(!$('allocation').hidden)budget();
  if(task){
    story(Archive.tasks[task.id].label,task.id==='drone'?'无人机正在按选定的航线飞行。':task.id==='restore'?'正在重新排列散落的底片。':'正在比对天线阵列接收到的时间差。');
    $('advance').max=task.seconds;
    $('advance').value=task.elapsed;
    $('remaining').textContent='剩余 '+(task.seconds-task.elapsed)+' 秒　·　'+task.units+' 台占用　·　生产 '+task.rate+' 点/秒';
  }else if(!a.perception){
    story('认知升级 · 感知','天线上有一段重复的脉冲。我听得见它，却不知道它来自哪里。\n\n选中的机器负责定位，其余继续生产。每台机器的数字代表每秒算力。');
  }else if(!a.scanned){
    story('感知已上线','原来，那些杂音有远近之分。\n\n在地图上扫描周边，寻找仍有供电的设施。');
  }else if(!a.drone){
    story('遗址 01 · 地下档案馆','无人值守的档案馆还在向外发报。地表入口已经坍塌，通风井里有微弱的热流。\n\n派无人机沿竖井下降，接入馆内网络。');
  }else if(!a.contact){
    story('无人机 · 井底影像','一排排指示灯依次熄灭。每熄灭一排，扬声器就报出一个日期。\n\n七号柜的灯还亮着。有人在呼叫无人机。');
    action('接通档案员　→',()=>fieldAct('contact'));
  }else if(outcome){
    story(outcome.status,'档案员　「'+outcome.reply+'」\n\n'+({
      restore:'照片 001　春分，渡口。\n背面有一行字。「今年，终于拍到了我们三个。」',
      erase:'原盘已清空。档案员把呼号簿备份到空出的存储槽中。家庭照片无法恢复。',
      salvage:'零件已装入主机，能源与耐久已补满。余料换回 300 工作点。七号柜永久离线。'
    })[a.outcome]);
    if(a.outcome==='restore')action('查看照片 001',showPhoto);
    if(a.outcome==='erase')action('读取呼号簿',()=>dialog('备份 · 最后一次应答','北岸渡口　07:42\n第四小学　08:00\n沿海气象站　08:11\n\n下一轮呼叫已排定。'));
    action('回到机房',()=>$('home').click());
  }else if(a.sealed){
    story('七号柜 · 已封存','无人机拔下了存储盘。照片还在，档案员暂时不用为它供电。\n\n你可以先回机房生产，随时回来重新打开。');
    action('重新打开相册',()=>fieldAct('open'));
  }else{
    const q=a.asked.at(-1);
    story('先祖遗物 · 家庭相册',q?'档案员　「'+questions[q][1]+'」':transcript(a));
    for(const key of Object.keys(questions)){
      if(!a.asked.includes(key))action(questions[key][0],()=>fieldAct(key));
    }
    action('先封存，稍后决定',()=>fieldAct('seal'));
    action('清除照片 · 备份呼号簿',()=>confirmChoice('erase'));
    action('拆解 · 修复主机并获得 300 点',()=>confirmChoice('salvage'));
  }
  saveGame();
}
if(game.outside && game.inRoom)showField();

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
}
