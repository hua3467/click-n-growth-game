'use strict';
const trial = new URLSearchParams(location.search).get('trial')==='1';
const chapters = {
  start:['01　听见回信','启动主机，观察系统日志。每运行一秒消耗一秒能源，暂停会中断通信。'],
  room:['02　放开双手',`值守持续赚取工作点，没有交付目标。处理器每秒产出 20 点。点选机器可以手动补能。

委托从满电开始，限时内达到要求即可交付。委托方支付能源费用并收走全部产量。值守和线路计时暂时停止，结束后自动恢复。

停机才能免费改造、交换或换装模块，线路会中断。完成两单后开放第六格、探索和一个模块位。超频每秒多产 20 点，另付 10 点。储能可充至 30 秒。`],
  field:['03　七号柜',`选中 1 至 4 台机器，合计算力相当于 1、1.7、2.2、2.5 台。超频机算力翻倍。派出后仍需能源和超频费，其余机器继续值守。

开始时扣除固定费用。召回保留进度，费用不退，继续时不再扣费。可随时返回机房补能。只有实际供电的机器推进任务。`]
};
function guide(chapter,message){
  const title=document.getElementById('chapter'), goal=document.getElementById('goal');
  title.textContent=chapters[chapter][0];
  if(goal.textContent!==message)goal.textContent=message;
  document.getElementById('explain').onclick=()=>{
    const [name,help]=chapters[chapter];
    const extra=chapter==='room' && Room.supplyAvailable(game.room)?
      '\n\n补给站为上下左右相邻的处理器供电。值守时每台每秒花 5 点。长单和中继委托期间可用一次备用电，消耗 20 主机耐久，供电 10 秒。':'';
    dialog(name,help+extra);
  };
}
function feedback(target,message){
  const node=document.createElement('span');
  node.className='reward';
  node.textContent=message;
  node.setAttribute('aria-hidden','true');
  const rect=target.getBoundingClientRect();
  node.style.top=rect.top+'px';
  node.style.left=rect.left+rect.width/2+'px';
  document.body.append(node);
  setTimeout(()=>node.remove(),850);
}
document.getElementById('leaveTrial').hidden=!trial;
