// One tick is one productive second. Forecasts and live orders use the same simulation.
const Room = (() => {
  const jobs = [
    {name:'急单', seconds:10, goal:1000},
    {name:'长单', seconds:30, goal:1800},
    {name:'自主值守', seconds:120},
    {name:'中继供电', seconds:30, goal:3600}
  ];
  const capacity=10, rate=20, price=5, slotCost=600, boostCost=10, supportWear=20;
  const modules={boost:'超频',cell:'储能'};
  function create(){
    return {tiles:['cpu','cpu','cpu','cpu','empty','locked'], done:[false,false],
      selected:4, choice:0, run:null, result:null, awakened:false,
      upgrades:Array(6).fill(null),slots:1,relay:false};
  }
  function adjacent(a,b){
    return Math.abs(a-b)===2 || (Math.floor(a/2)===Math.floor(b/2) && a!==b);
  }
  function coverage(tiles){
    return tiles.map((kind,i)=>kind==='cpu' && tiles.some((other,j)=>other==='pump' && adjacent(i,j)));
  }
  function tank(room,i){
    return room.upgrades?.[i]==='cell'?capacity*3:capacity;
  }
  function speed(room,i){
    return room.upgrades?.[i]==='boost'?rate*2:rate;
  }
  function free(room){
    return (room.slots||1)-(room.upgrades||[]).filter(Boolean).length;
  }
  function expand(game){
    const r=game.room;
    if(r.run || r.slots===2 || !r.done.some(Boolean) || game.points<slotCost)return false;
    game.points-=slotCost;
    r.slots=2;
    return true;
  }
  function equip(r,kind){
    const i=r.selected;
    if(r.run || r.tiles[i]!=='cpu' || !Object.hasOwn(modules,kind))return false;
    r.upgrades ||= r.tiles.map(()=>null);
    if(!r.upgrades[i] && !free(r))return false;
    r.upgrades[i]=r.upgrades[i]===kind?null:kind;
    r.result=null;
    return true;
  }
  function build(room,kind,from){
    const i=room.selected, tiles=room.tiles;
    if(room.run || tiles[i]==='locked')return;
    const mods=room.upgrades ||= tiles.map(()=>null);
    if(kind==='swap'){
      if(!tiles[from] || tiles[from]==='locked')return;
      [tiles[i],tiles[from]]=[tiles[from],tiles[i]];
      [mods[i],mods[from]]=[mods[from],mods[i]];
    }else if(['cpu','pump','empty'].includes(kind)){
      if(kind!=='cpu')mods[i]=null;
      tiles[i]=kind;
    }
    room.result=null;
  }
  function start(room){
    if(room.run || !room.tiles.includes('cpu') || (room.choice===3&&!room.done.every(Boolean)))return;
    room.result=null;
    room.run={elapsed:0,gross:0,spent:0,quiet:0,boostSpent:0,
      fuel:room.tiles.map((t,i)=>t==='cpu'?tank(room,i):0)};
  }
  function refuel(game,i){
    const r=game.room, run=r.run;
    if(!run || r.tiles[i]!=='cpu')return false;
    const cost=(tank(r,i)-run.fuel[i])*price;
    if(cost<=0 || cost>game.points)return false;
    game.points-=cost;
    run.spent+=cost;
    run.fuel[i]=tank(r,i);
    return true;
  }
  // One portable pack per order. It adds a full ten seconds even before the first tank runs out.
  function support(game,i){
    const r=game.room, run=r.run;
    if(!(game.lifeRemaining>=supportWear))return false;
    if(!run || ![1,3].includes(r.choice) || run.support!=null || r.tiles[i]!=='cpu')return false;
    if(run.fuel[i]>=jobs[r.choice].seconds-run.elapsed)return false;
    game.lifeRemaining-=supportWear;
    run.support=i;
    run.fuel[i]+=capacity;
    return true;
  }
  function finish(room,cancelled=false){
    const run=room.run, job=jobs[room.choice];
    if(!run)return;
    let message=cancelled?'已停止，保留本轮收益。':'值守结束，设备已停机。';
    if(!cancelled && job.goal){
      if(run.gross>=job.goal){
        if(room.choice===3){
          room.relay=true;
          message='中继站已通电。地表任务的供能费用永久减半。';
        }else{
          const first=!room.done[room.choice];
          room.done[room.choice]=true;
          message=job.name+'交付成功。';
          if(first && room.done.every(Boolean)){
            room.tiles[5]='empty';
            message+='B3 已开放，可以探索外界。';
          }else if(first) message+='第二个模块位已可购买。';
        }
      }else message='交付还差 '+(job.goal-run.gross)+' 点。调整布局后可重试。';
    }
    room.result={...run,message};
    room.run=null;
  }
  function tick(game){
    const room=game.room, run=room.run;
    if(!run)return;
    const job=jobs[room.choice], linked=coverage(room.tiles);
    run.fuel.forEach((fuel,i)=>{if(!fuel && linked[i])refuel(game,i)});
    let produced=0;
    run.fuel.forEach((fuel,i)=>{
      if(!fuel)return;
      run.fuel[i]--;
      produced+=speed(room,i);
      if(room.upgrades?.[i]==='boost'){
        run.boostSpent=(run.boostSpent||0)+boostCost;
        run.spent+=boostCost;
        game.points-=boostCost;
      }
    });
    game.points+=produced;
    run.gross+=produced;
    run.elapsed++;
    run.quiet=produced?run.quiet+1:0;
    if(run.quiet>=60)room.awakened=true;
    if(run.elapsed===job.seconds)finish(room);
    else if(!job.goal && !run.fuel.some(Boolean) && !linked.some(Boolean))finish(room);
  }
  function forecast(game,packAt){
    // Copy all state that can change during the simulation, including reward flags.
    const r=game.room;
    const room={...r,tiles:[...r.tiles],done:[...r.done],
      run:r.run?{...r.run,fuel:[...r.run.fuel]}:null,result:null};
    const sim={room,points:game.points,lifeRemaining:game.lifeRemaining};
    if(!room.run)start(room);
    if(packAt!=null)support(sim,packAt);
    for(let t=0;room.run && t<jobs[r.choice].seconds;t++)tick(sim);
    const {gross=0,spent=0,elapsed=0}=room.result||{};
    return {gross,net:gross-spent,elapsed};
  }
  return {create,jobs,capacity,rate,price,adjacent,coverage,build,start,finish,tick,refuel,
    tank,speed,modules,equip,expand,slotCost,boostCost,supportWear,free,support,forecast};
})();
if(typeof module!=='undefined')module.exports=Room;
