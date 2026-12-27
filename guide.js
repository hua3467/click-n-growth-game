'use strict';
const trial = new URLSearchParams(location.search).get('trial')==='1';
const chapters = {
  start:['01　听见回信','启动后每秒获得工作点，同时消耗 1 秒能源。\n\n标准档更耐用。开机前或运行中都能切到超频，换取更多工作点。耐久接近 20 时会自动切回标准档。省下的主机耐久还可以支援机房。\n\n断电后可手动计算。补能能恢复现有电量，扩容能延长单次运行时间并充满电。暂停或断电会让通信重新计时。'],
  room:['02　放开双手','先选一张委托，再点地块安装设备。改造和交换免费，预估产量会跟着变。\n\n每台处理器满电运行 10 秒。补给站为上下左右的处理器自动买电，每秒能源 5 点。\n\n点处理器安装模块，再点一次可卸下。超频每秒多产 20 点，另扣 10 点。储能让一箱电用 30 秒。交付一单后可花 600 点增加一个模块位。\n\n订单按总产量交付，净收益才是你留下的点数。长单和中继运行时，花 20 主机耐久可给一台机器追加 10 秒备用电。\n\n完成急单和长单即可探索。中继供电和自主值守都可选。'],
  field:['03　主动作出选择','研究感知后，扫描地图、选择航线、派出无人机。\n\n点选处理器切换任务和生产，至少留一台执行任务。超频机算力翻倍，每秒多花 10 点。储能机自带能源，免供能费。\n\n开始时一次支付费用。余额不足时可回机房接单。决定遗物去向前可以先问档案员，也可以封存，以后再决定。']
};
function guide(chapter,message){
  const title=document.getElementById('chapter'), goal=document.getElementById('goal');
  title.textContent=chapters[chapter][0];
  if(goal.textContent!==message)goal.textContent=message;
  document.getElementById('explain').onclick=()=>dialog(...chapters[chapter]);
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
