// 128 BPM, 64 bars. Render stereo float PCM to stdout.
const sr=44100,beat=60/128,N=sr*120,m=new Float32Array(N*2)
const s=x=>Math.sin(x*2*Math.PI),hz=n=>440*2**((n-69)/12)
let seed=34
function noise(){seed=seed*16807%2147483647;return seed/1073741824-1}
function add(b,d,a,p,fn){
 const start=Math.round(b*beat*sr)
 for(let i=0;i<d*sr;i++){
  const t=i/sr,j=(start+i)%N*2,v=a*fn(t)*Math.min(1,t*800,(d-t)*80)
  m[j]+=v*(1-p);m[j+1]+=v*(1+p)
 }
}
function drum(b,f,a,p){
 add(b,1.4,a,p,t=>Math.exp(-5.4*t)*(s(f*t+1.8*(1-Math.exp(-28*t)))+.44*s(1.52*f*t)+.25*s(2.14*f*t))+noise()*.56*Math.exp(-48*t))
}
function brass(b,n,d,a,p){
 const f=hz(n)
 add(b,d,a,p,t=>Math.min(1,t*32,(d-t)*6)*Math.exp(-t*.7)*(s(f*t)+.68*s(f*t*2.004)+.46*s(f*t*3)+.3*s(f*t*3.99)+.19*s(f*t*5.02)))
}
for(let i=0;i<64;i++){
 const b=i*4,r=[38,38,39,38,34,34,33,33,38,41,39,38,35,34,33,37][i%16],rise=i%16,peak=i>=32&&i<60
 drum(b,49,.88,0); drum(b+1.5,79,.52,-.35); drum(b+2,58,.64,.15)
 drum(b+2.75,94,.36,.4)
 if(i%2||peak)drum(b+3.5,65,.52,-.18)
 if(i%4===3)for(let k=0;k<6;k++)drum(b+3+k/6,132-k*12,.18+k*.048,.5-k*.17)
 brass(b,r-12,1.89,.29,0)
 if(i%4===0||rise>10){
  for(let n of [r,r+7,r+12])brass(b,n,.78,.17,-.16)
  brass(b+1.5,r+12,.34,.2,.26)
 }
 for(let k=0;k<16;k++){
  const at=b+k/4,accent=k%8===0||k%8===3||k%8===6
  const f=hz(r+[0,12,0,7,0,12,13,7,0,12,0,7,15,12,7,1][k]+(k%2?12:0))
  add(at,.245,accent?.23:.102,k%2?.48:-.38,t=>Math.min(1,t*100)*Math.exp(-15*t)*(s(f*t)+.62*s(2.005*f*t)+.44*s(3*f*t)+.27*s(4.02*f*t)+.18*s(6*f*t)+noise()*.1))
  if(k%2||peak)add(at,.09,.082,.4,t=>noise()*Math.exp(-44*t))
  if(peak&&accent)brass(at,r+24,.16,.085,-.24)
 }
 if(i>=8){
  const n=[74,75,74,69,70,73,69,73,74,77,75,74,80,79,76,73][rise]
  for(let offset of [0,.09,peak?7:12]){
   const f=hz(n+offset)
   add(b,2.2,.056,offset?.36:-.44,t=>Math.sin(Math.PI*t/2.2)*(s(f*t+.07*s(5*t))+.42*s(2*f*t)+.25*s(3*f*t)))
  }
 }
 if(i%8===7)add(b,1.875,.105,0,t=>t*t*.28*(noise()+.4*s(310*t+104*t*t)))
 if(i%4===0)add(b,3,.095,-.32,t=>Math.exp(-1.7*t)*(s(1174*t)+.4*s(1810*t)+noise()*.6))
}
for(let j=0;j<m.length;j++){
 let v=m[j]
 for(const delay of [3419,6721,10061,15023,20887,31231])v+=.069*m[(j-2*delay+m.length)%m.length]
 m[j]=.82*Math.tanh(v*1.14)
}
process.stdout.write(Buffer.from(m.buffer))
