// Draw the relay once at a fixed pixel resolution. Only the beacon and trace change.
function station() {
  const canvas = document.getElementById('landscape');
  const c = canvas.getContext('2d');
  let seed = 31415;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function box(x,y,w,h,color) {
    c.fillStyle=color;
    c.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function line(x,y,a,b,color,w=1){
    const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)));
    for(let i=0;i<=n;i++) box(x+(a-x)*i/n,y+(b-y)*i/n,w,w,color);
  }
  function poly(points,color){
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath(); c.fillStyle=color; c.fill();
  }
  const sky=c.createLinearGradient(0,0,0,110);
  ['#222237','#584055','#b86150','#ffab5f','#ffda84'].forEach((s,i)=>sky.addColorStop(i/4,s));
  box(0,0,600,140,sky);
  for(let i=0;i<155;i++)box(rand()*600,rand()*50,1,1,'#ffe6b988');
  for(let i=0;i<70;i++){
    let y=rand()*80,x=rand()*600;
    for(let j=0;j<9;j++)box(x+rand()*40,y+rand()*4,Math.floor(rand()*36),1,'#ffb18420');
  }
  for(let y=-28;y<=28;y++){
    const r=Math.round(Math.sqrt(784-y*y));
    if(y<7||y%5!==0)box(345-r,60+y,2*r+1,1,'#ffe8a1');
  }
  const ink='#11141c';
  ['#a75c52','#794451','#4a3244','#2a2334'].forEach((color,i)=>{
    let jitter=0;
    for(let x=0;x<600;x++){
      jitter=jitter*.94+rand()*2.5-1.25;
      const y=79+i*10+10*Math.sin(x/33+i*4)+4*Math.cos(x/9+i)+jitter;
      box(x,y,1,90,color);
      if(i===2&&rand()<.12)box(x,y-rand()*11,3,17,color);
    }
  });
  for(let x=0;x<600;x++){
    const y=116+8*Math.sin(x/42)+4*Math.cos(x/15)-rand()*4;
    box(x,y,1,50,ink);
    if(rand()<.08)box(x,y-4,1,6,ink);
  }
  function mast(x,y,h) {
    const width=h/12;
    for(const d of [-1,1]){
      line(x,y,x+d*width,y+h,ink,2);
      for(let i=2;i<9;i++)line(x+d*i*width/9,y+i*h/9,x-d*(i+1)*width/9,y+(i+1)*h/9,ink);
    }
    line(x,y-8,x,y+12,ink);
    for(let i=0;i<3;i++)box(x-5,y+6+i*6,12,2,ink);
    box(x,y-8,2,2,'#ff7757');
  }
  mast(490,20,95);mast(522,63,58);mast(248,73,51);
  for(let x=490;x<600;x++){
    let u=(x-490)/110;
    box(x,50+u*2+92*u*(1-u),1,1,ink);
    box(x,59+u*2+106*u*(1-u),1,1,ink);
  }
  // Parabolic dish, focal truss and pivot.
  poly([[410,99],[425,62],[436,65],[449,100]],ink);
  for(let t=-38;t<=38;t++){
    const x=411+t*.84,y=53-t*.54;
    const depth=(1-t*t/1444)*22;
    line(x,y,x+depth*.54,y+depth*.84,ink,2);
  }
  line(379,74,443,32,'#ffd48b');
  for(const x of [382,407,438])line(x,53-(x-411)*.64,398,33,ink);
  box(395,31,7,4,ink);
  line(400,75,423,73,'#68505a');
  line(440,48,423,73,'#68505a');
  for(let i=0;i<21;i++){
    const x=360+Math.floor(rand()*170),y=112-rand()*18;
    box(x,y,26,32,ink);box(x-2,y,29,2,'#282432');
    for(let j=0;j<6;j++)if(rand()<.5)box(x+4*j,y+4,2,2,'#ffa44d');
  }
  box(392,95,67,32,ink);box(390,94,72,2,'#433341');
  for(let i=0;i<12;i++)box(398+i*5,100,3,4,rand()<.6?'#fcb15e':'#393239');
  for(let x=0;x<600;x++)box(x,128+Math.sin(x/20)*5-rand()*2,1,27,'#0b0e14');
  const graph=document.getElementById('scope').getContext('2d');
  return (active,second,connected)=>{
    box(489,11,3,3,active?'#fff5b0':'#ff7055');
    graph.clearRect(0,0,700,88);
    graph.fillStyle=connected?'#aad3bb':'#ffbb68';
    for(let x=0;x<700;x+=5){
      const amp=active?(second>=11?34:15):3;
      const h=Math.floor(1+amp*Math.abs(Math.sin(x*.025+second)*Math.sin(x*.93+second)));
      graph.fillRect(x,44-h,2,2*h);
    }
  };
}
