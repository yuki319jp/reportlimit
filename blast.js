{
  const layer = document.querySelector('#blast');
  const brush = layer.getContext('2d');
  const meter = document.querySelector('.heat i');
  const start = Date.now();
  const motes = Array.from({length:260},()=>({
    angle:Math.random()*2*Math.PI, speed:.25+Math.random(), offset:Math.random()
  }));
  const stops = [[0,1],[10,.96],[60,.87],[600,.74],[3600,.60],[21600,.45],[86400,.25],[172800,.08]];
  function pressure(seconds){
    if(preview) return Math.max(0,1-seconds/15);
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
  let last=0;
  function draw(){
    const now=Date.now(), t=(now-deadline)/1000;
    const hit=t>=0;
    if(!hit || (start<deadline && t<3)) requestAnimationFrame(draw);
    if(now-last<(t < -60?50:16)) return;
    last=now;
    const w=layer.width,h=layer.height,r=Math.hypot(w,h)/2;
    const power=hit?1:pressure(-t);
    meter.style.setProperty('--charge',hit?'0%':power*100+'%');
    brush.clearRect(0,0,w,h);
    if(reduced.matches || (hit && (start>=deadline || t>=3))){
      layer.style.zIndex=0;
      return;
    }
    layer.style.zIndex=hit?3:0;
    const pulse=.5+.5*Math.cos(t*Math.PI*2*(t>-10?1:.5));
    brush.save();
    brush.translate(w/2,h/2);
    brush.globalCompositeOperation='lighter';
    const glow=brush.createRadialGradient(0,0,0,0,0,hit?r*(.07+2*t):r);
    if(hit){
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
    }else{
      brush.globalAlpha=power*(.45+.28*pulse);
      glow.addColorStop(0,'#ff4a00');
      glow.addColorStop(.48,'transparent');
      glow.addColorStop(1,'#ed1700');
    }
    brush.fillStyle=glow;
    brush.fillRect(-w/2,-h/2,w,h);
    for(let i=0;i<motes.length*power;i++){
      const {angle,speed,offset}=motes[i];
      const cycle=(offset+now/1000*.12*speed)%1;
      const dist=hit?r*speed*(1-Math.exp(-2*t))*1.55:r*(1-cycle);
      const length=hit?45*Math.exp(-2*t):1+power**4*32;
      const x=Math.cos(angle), y=Math.sin(angle);
      const fall=hit?h*t*t*.24:0;
      brush.globalAlpha=hit?Math.exp(-2*t):Math.sin(cycle*Math.PI)*power;
      brush.strokeStyle=i%3?'#ff5716':'#ffdb80';
      brush.lineWidth=1+speed;
      brush.beginPath();
      brush.moveTo(x*dist,y*dist+fall);
      brush.lineTo(x*(dist+length),y*(dist+length)+fall);
      brush.stroke();
    }
    brush.restore();
  }
  draw();
}
