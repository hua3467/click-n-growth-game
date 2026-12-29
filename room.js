'use strict';
const Room = (() => {
  const jobs = [
    {name:'急单', source:'第四小学', seconds:10, goal:1000, request:'八点前算完全校课表，铃才会响。', reply:'08:00　第四小学的铃响了。操场上的扬声器又响了一遍。'},
    {name:'长单', source:'沿海气象站', seconds:30, goal:1800, request:'海平面预报需要连续算完。', reply:'沿海气象站恢复每日播报。「明日，潮水还会越过旧站台。」'},
    {name:'值守'}, // Reserved ID for older saves. New watches run independently.
    {name:'中继供电', source:'山顶中继站', seconds:30, goal:3600, request:'接力维持线路。全部断电后可在 30 秒内恢复。', reply:'山顶中继站已通电。断电后，线路保留 30 秒。'}
  ];
  const WATCH=2, capacity=10, rate=20, price=5, boostCost=10, supportWear=20;
  const modules={boost:'超频',cell:'储能'};
  function create(){
    return {tiles:['cpu','cpu','cpu','cpu','empty','locked'], done:[false,false],
      selected:4, choice:0, run:null, result:null, awakened:false, relay:false,
      upgrades:Array(6).fill(null), slots:0, bonus:false, index:null,
      fuel:Array(6).fill(capacity), watching:false, streak:0, best:0, quiet:0, outage:0};
  }
  const unlocked=r=>r.done.every(Boolean);
  const supplyAvailable=r=>r.done.some(Boolean) || !!r.legacySupply;
  const available=(r,i)=>i===0 || (i===1 && supplyAvailable(r)) || (i===3 && unlocked(r));
  const delivered=(r,i)=>i===3?r.relay:!!r.done[i];
  const adjacent=(a,b)=>Math.abs(a-b)===2 || (Math.floor(a/2)===Math.floor(b/2) && a!==b);
  const coverage=tiles=>tiles.map((t,i)=>t==='cpu' && tiles.some((s,j)=>s==='pump' && adjacent(i,j)));
  const tank=(r,i)=>r.upgrades[i]==='cell'?capacity*3:capacity;
  const speed=(r,i)=>r.upgrades[i]==='boost'?rate*2:rate;
  const free=r=>r.slots-r.upgrades.filter(Boolean).length;
  const slotCost=r=>r.slots===1 || r.bonus ? 600 : 4000;
  const stopped=r=>!r.run && !r.watching;
  function expand(game){
    const r=game.room;
    if(!stopped(r) || !unlocked(r) || r.slots>=3 || game.points<slotCost(r))return false;
    game.points-=slotCost(r);
    r.slots++;
    return true;
  }
  function equip(r,kind){
    const i=r.selected;
    if(!stopped(r) || !unlocked(r) || r.tiles[i]!=='cpu' || !Object.hasOwn(modules,kind))return false;
    if(!r.upgrades[i] && !free(r))return false;
    r.upgrades[i]=r.upgrades[i]===kind?null:kind;
    r.fuel[i]=Math.min(r.fuel[i],tank(r,i));
    r.result=null;
    return true;
  }
  function build(r,kind,from){
    const i=r.selected;
    if(!stopped(r) || r.tiles[i]==='locked' || r.index===i)return false;
    if(kind==='pump' && !supplyAvailable(r))return false;
    if(kind==='swap'){
      if(!r.tiles[from] || r.tiles[from]==='locked' || r.index===from)return false;
      for(const list of [r.tiles,r.upgrades,r.fuel])[list[i],list[from]]=[list[from],list[i]];
    }else if(['cpu','pump','empty'].includes(kind)){
      if(kind!=='cpu'){
        r.upgrades[i]=null;
        r.fuel[i]=Math.min(r.fuel[i],capacity);
      }
      r.tiles[i]=kind;
    }else return false;
    r.result=null;
    return true;
  }
  function watch(r){
    if(r.run || r.watching || !r.tiles.includes('cpu'))return false;
    r.watching=true;
    r.quiet=0;
    return true;
  }
  function start(r){
    if(r.run || !r.tiles.includes('cpu') || delivered(r,r.choice) || !available(r,r.choice))return false;
    r.result=null;
    r.run={elapsed:0,gross:0,fuel:r.tiles.map((t,i)=>t==='cpu'?tank(r,i):0)};
    return true;
  }
  function stop(r){
    r.watching=false;
    r.streak=r.quiet=r.outage=0;
  }
  const refillCost=(r,i)=>(tank(r,i)-r.fuel[i])*price;
  function refuel(game,i){
    const r=game.room, cost=Math.min(refillCost(r,i),Math.floor(game.points/price)*price);
    if(r.run || r.tiles[i]!=='cpu' || cost<=0)return false;
    game.points-=cost;
    r.fuel[i]+=cost/price;
    return true;
  }
  function support(game,i){
    const r=game.room, run=r.run;
    if(!run || run.support!=null || r.tiles[i]!=='cpu' || !(game.lifeRemaining>=supportWear))return false;
    if(coverage(r.tiles)[i] || run.fuel[i]>=jobs[r.choice].seconds-run.elapsed)return false;
    game.lifeRemaining-=supportWear;
    run.support=i;
    run.fuel[i]+=capacity;
    return true;
  }
  function finish(r,cancelled=false){
    const run=r.run, job=jobs[r.choice];
    if(!run)return;
    let message='委托已取消。原有电量已恢复。';
    if(!cancelled){
      if(run.gross>=job.goal){
        message=job.reply;
        if(r.choice===3)r.relay=true;
        else{
          r.done[r.choice]=true;
          if(r.choice===0 && !r.done[1] && !r.legacySupply)message+=' 长单和补给站已开放。';
          if(unlocked(r)){
            r.tiles[5]='empty';
            r.slots=1;
            message+=' B3、模块和外部信号已开放。';
          }
        }
      }else message='交付还差 '+(job.goal-run.gross)+' 点。停机调整布局后可重试。';
    }
    r.result={gross:run.gross,elapsed:run.elapsed,cancelled,message};
    r.run=null;
  }
  function orderTick(r){
    const run=r.run, linked=coverage(r.tiles);
    run.fuel.forEach((fuel,i)=>{
      if(!fuel && !linked[i])return;
      run.fuel[i]=(fuel || tank(r,i))-1;
      run.gross+=speed(r,i);
    });
    if(++run.elapsed>=jobs[r.choice].seconds)finish(r);
  }
  function forecast(game,packAt){
    const r=game.room;
    if(!available(r,r.choice) || delivered(r,r.choice))return null;
    const room={...r,tiles:[...r.tiles],done:[...r.done],result:null,
      run:r.run?{...r.run,fuel:[...r.run.fuel]}:null};
    if(!room.run)start(room);
    if(packAt!=null)support({room,lifeRemaining:game.lifeRemaining},packAt);
    while(room.run)orderTick(room);
    return {gross:room.result?.gross||0};
  }
  // Compare delivered work with the same machines running for the full deadline.
  // This accounts for paid support and partially completed runs without guessing a layout.
  function shortfall(r,gross){
    const job=jobs[r.choice];
    if(gross>=job.goal)return null;
    const rate=r.tiles.reduce((sum,t,i)=>sum+(t==='cpu'?speed(r,i):0),0);
    const maximum=rate*job.seconds;
    return {rate,required:Math.ceil(job.goal/job.seconds),maximum,interrupted:gross<maximum};
  }
  // A linked CPU buys one second at a time, keeping its stored charge in reserve.
  // The same plan drives the dashboard and the next production tick.
  function plan(game,assigned=game.archive?.task?.machines||[]){
    const r=game.room, linked=coverage(r.tiles);
    let budget=game.points, gross=0, spent=0;
    const active=[], drain=[];
    r.tiles.forEach((type,i)=>{
      if(type!=='cpu')return;
      const busy=assigned.includes(i) || r.index===i;
      const extra=r.upgrades[i]==='boost'?boostCost:0;
      const available=budget-(busy?extra:0);
      const auto=linked[i] && available>=price;
      if(available<0 || (!auto && !r.fuel[i]))return;
      active.push(i);
      if(!auto)drain.push(i);
      const cost=extra+(auto?price:0);
      budget-=busy?cost:auto?price:0;
      spent+=cost;
      if(!busy)gross+=speed(r,i);
    });
    return {active,drain,gross,spent,net:gross-spent};
  }
  function tick(game){
    const r=game.room;
    if(r.run){orderTick(r);return []}
    if(!r.watching)return [];
    const p=plan(game);
    game.points+=p.net;
    for(const i of p.drain)r.fuel[i]--;
    if(p.active.length){
      r.outage=0;
      r.best=Math.max(r.best,++r.streak);
      if(++r.quiet>=60)r.awakened=true;
    }else{
      r.quiet=0;
      if(!r.relay || ++r.outage>30)r.streak=0;
    }
    return p.active;
  }
  return {create,jobs,WATCH,capacity,rate,price,adjacent,coverage,build,watch,start,stop,finish,tick,
    refuel,refillCost,tank,speed,modules,equip,expand,slotCost,boostCost,supportWear,free,support,shortfall,
    forecast,plan,unlocked,supplyAvailable,available,delivered,stopped};
})();
if(typeof module!=='undefined')module.exports=Room;
