{
  const countdown = window.reportCountdown;
  const layer = document.querySelector('#blast');
  const brush = layer.getContext('2d');
  const meter = document.querySelector('.heat i');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let blast = null;
  const motes = Array.from({length:260},()=>({
    angle:Math.random()*2*Math.PI, speed:.25+Math.random(), offset:Math.random()
  }));
  const stops = [[0,1],[10,.96],[60,.87],[600,.74],[3600,.60],[21600,.45],[86400,.25],[172800,.08]];
  function pressure(seconds){
    if(countdown.preview) return Math.max(0,1-seconds/15);
    for(let i=1;i<stops.length;i++){
      const [end,b]=stops[i], [begin,a]=stops[i-1];
      if(seconds<=end) return a+(b-a)*(seconds-begin)/(end-begin);
    }
    return .08;
  }
  function resize(){
    layer.width=innerWidth;
    layer.height=innerHeight;
  }
  resize();
  addEventListener('resize',resize);
  addEventListener('report:blaststart',event=>{blast=event.detail;});
  addEventListener('report:blastend',event=>{
    if(blast?.deadline===event.detail.deadline) blast=null;
  });
  let last=0;
  function draw(){
    const now=countdown.now(), deadline=countdown.deadline;
    if(blast && now>=blast.endsAt) blast=null;
    const exploding=Boolean(blast);
    const secondsLeft=Math.max(0,(deadline-now)/1000);
    const power=exploding?1:now<deadline?pressure(secondsLeft):0;
    meter.style.setProperty('--charge',exploding || now>=deadline?'0%':power*100+'%');
    const w=layer.width,h=layer.height,r=Math.hypot(w,h)/2;
    if(reduced.matches){
      brush.clearRect(0,0,w,h);
      layer.style.zIndex=0;
      if(exploding || now<deadline) requestAnimationFrame(draw);
      return;
    }
    if(now-last<(secondsLeft<60?16:50)){
      if(exploding || now<deadline) requestAnimationFrame(draw);
      return;
    }
    last=now;
    brush.clearRect(0,0,w,h);
    layer.style.zIndex=exploding?3:0;
    if(exploding){
      const t=Math.max(0,(now-blast.startedAt)/1000);
      const pulse=.5+.5*Math.cos(t*Math.PI*2*(t>-10?1:.5));
      brush.save();
      brush.translate(w/2,h/2);
      brush.globalCompositeOperation='lighter';
      const glow=brush.createRadialGradient(0,0,0,0,0,r*(.07+2*t));
      brush.globalAlpha=Math.exp(-1.65*t);
      glow.addColorStop(0,'#fffedf');
      glow.addColorStop(.35,'#ffb429');
      glow.addColorStop(.68,'#ff3000');
      glow.addColorStop(1,'transparent');
      brush.strokeStyle='#ffd486';
      brush.lineWidth=10;
      brush.beginPath();
      brush.arc(0,0,r*t*1.85,0,2*Math.PI);
      brush.stroke();
      brush.fillStyle=glow;
      brush.fillRect(-w/2,-h/2,w,h);
      for(let i=0;i<motes.length;i++){
        const {angle,speed}=motes[i];
        const dist=r*speed*(1-Math.exp(-2*t))*1.55;
        const length=45*Math.exp(-2*t);
        const x=Math.cos(angle), y=Math.sin(angle);
        const fall=h*t*t*.24;
        brush.globalAlpha=Math.exp(-2*t);
        brush.strokeStyle=i%3?'#ff5716':'#ffdb80';
        brush.lineWidth=1+speed;
        brush.beginPath();
        brush.moveTo(x*dist,y*dist+fall);
        brush.lineTo(x*(dist+length),y*(dist+length)+fall);
        brush.stroke();
      }
      brush.restore();
    }else if(now<deadline){
      const elapsed=-secondsLeft;
      const pulse=.5+.5*Math.cos(elapsed*Math.PI*2*(elapsed>-10?1:.5));
      brush.save();
      brush.translate(w/2,h/2);
      brush.globalCompositeOperation='lighter';
      const glow=brush.createRadialGradient(0,0,0,0,0,r);
      brush.globalAlpha=power*(.45+.28*pulse);
      glow.addColorStop(0,'#ff4a00');
      glow.addColorStop(.48,'transparent');
      glow.addColorStop(1,'#ed1700');
      brush.fillStyle=glow;
      brush.fillRect(-w/2,-h/2,w,h);
      for(let i=0;i<motes.length*power;i++){
        const {angle,speed,offset}=motes[i];
        const cycle=(offset+now/1000*.12*speed)%1;
        const dist=r*(1-cycle), length=1+power**4*32;
        const x=Math.cos(angle), y=Math.sin(angle);
        brush.globalAlpha=Math.sin(cycle*Math.PI)*power;
        brush.strokeStyle=i%3?'#ff5716':'#ffdb80';
        brush.lineWidth=1+speed;
        brush.beginPath();
        brush.moveTo(x*dist,y*dist);
        brush.lineTo(x*(dist+length),y*(dist+length));
        brush.stroke();
      }
      brush.restore();
    }
    if(exploding || now<deadline) requestAnimationFrame(draw);
  }
  draw();
}
