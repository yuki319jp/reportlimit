const query = new URLSearchParams(location.search);
const requestedTestTime = Date.parse(query.get('testNow') || '');
const testTime = Number.isFinite(requestedTestTime) ? requestedTestTime : null;
const requestedTestRate = Number(query.get('testRate'));
const clockRate = testTime === null ? 1 : Math.min(3600, Math.max(.1, Number.isFinite(requestedTestRate) && requestedTestRate > 0 ? requestedTestRate : 1));
const clockStartedAt = performance.now();
function now(){
  return testTime === null ? Date.now() : testTime+(performance.now()-clockStartedAt)*clockRate;
}
const preview = location.hash === "#preview";
const previewDeadline = preview ? now()+15000 : null;
const tokyoCalendar = new Intl.DateTimeFormat('en-US',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
});
function tokyoMidnight(year, month, day) {
  return Date.parse(`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}T00:00:00+09:00`);
}
function tokyoParts(now) {
  return Object.fromEntries(tokyoCalendar.formatToParts(now).map(({type,value}) => [type,value]));
}
// The school year starts in April; monthly deadlines run from June through December.
function nextTarget(now) {
  const parts = tokyoParts(now);
  const year = Number(parts.year);
  const start = tokyoMidnight(year,4,1);
  if (now < start) return {at:start,year,month:4,day:1,kind:'start'};
  for (let month=6;month<=12;month++) {
    const at = tokyoMidnight(year,month,16);
    if (now < at) return {at,year,month,day:15,kind:'deadline'};
  }
  return {at:tokyoMidnight(year+1,4,1),year:year+1,month:4,day:1,kind:'start'};
}
let selectedMonth = null;
function targetForMonth(month, now) {
  const parts = tokyoParts(now);
  const year = Number(parts.year), currentMonth = Number(parts.month);
  const currentDue = tokyoMidnight(year,currentMonth,16);
  const targetYear = month < currentMonth || (month === currentMonth && now >= currentDue) ? year+1 : year;
  return {at:tokyoMidnight(targetYear,month,16),year:targetYear,month,day:15,kind:'deadline'};
}
function targetForSelection(now) {
  return selectedMonth === null ? nextTarget(now) : targetForMonth(selectedMonth,now);
}
let target = preview ? null : targetForSelection(now());
let deadline = preview ? previewDeadline : target.at;
const BLAST_DURATION = 3200;
let activeBlast = null;
let lastBlastedDeadline = null;
let phase, previous;
window.reportCountdown = Object.freeze({
  now,
  get deadline(){return deadline;},
  get preview(){return preview;}
});
function remaining(now) {
  const total = Math.max(0, deadline - now);
  const days = Math.floor(total / 86400000);
  const parts = [
    days,
    Math.floor(total / 3600000) % 24,
    Math.floor(total / 60000) % 60,
    Math.floor(total / 1000) % 60,
    Math.floor(total) % 1000
  ];
  return {
    value: parts.map((value, index) => String(value).padStart(index === 0 || index === 4 ? 3 : 2, '0')).join(':'),
    label: parts.map((value, index) => String(value).padStart(index === 0 || index === 4 ? 3 : 2, '0')).join(':')
  };
}

const select = s => document.querySelector(s);
const monthPicker = select('.month-picker');
let monthChoiceKey;
function renderTarget(next) {
  const year = String(next.year), month = String(next.month).padStart(2,'0'), day = String(next.day).padStart(2,'0');
  const time = select('.target time');
  time.dateTime = `${year}-${month}-${day}`;
  time.textContent = `${year}.${month}.${day}`;
  select('.target b').textContent = next.kind === 'start' ? 'PERIOD START' : 'DEADLINE';
  const heading = next.kind === 'start' ? 'レポート期間開始まで' : 'レポート締め切りまで';
  select('h1').textContent = heading;
  document.title = `${heading} | MAGI SYSTEM`;
}
function syncMonthChoices(now) {
  const parts = tokyoParts(now);
  const year = Number(parts.year), currentMonth = Number(parts.month);
  const firstMonth = Math.max(6,currentMonth);
  const key = `${year}-${firstMonth}`;
  if (key === monthChoiceKey) return;
  monthChoiceKey = key;
  let resetSelection = false;
  monthPicker.querySelectorAll('button[data-month]').forEach(button => {
    const month = Number(button.dataset.month);
    button.hidden = month < firstMonth;
    if (button.hidden && month === selectedMonth) resetSelection = true;
  });
  if (resetSelection) {
    selectedMonth = null;
    monthPicker.querySelectorAll('button').forEach(button =>
      button.setAttribute('aria-pressed',String(button.dataset.month === 'auto')));
    if (!activeBlast) {
      target = nextTarget(now);
      deadline = target.at;
      renderTarget(target);
      phase = undefined;
      previous = undefined;
    }
  }
}
function advanceTarget(now){
  if (preview) return;
  target = targetForSelection(now);
  deadline = target.at;
  renderTarget(target);
  phase = undefined;
  previous = undefined;
}
function startBlast(now){
  if (lastBlastedDeadline === deadline) return;
  lastBlastedDeadline = deadline;
  activeBlast = {deadline,startedAt:now,endsAt:now+BLAST_DURATION};
  phase = undefined;
  previous = undefined;
  audio.pause();
  window.dispatchEvent(new CustomEvent('report:blaststart',{detail:{...activeBlast}}));
  signal(true);
  impactSound();
}
function finishBlast(now){
  const completed = activeBlast;
  activeBlast = null;
  if (!preview) advanceTarget(now);
  else {
    phase = undefined;
    previous = undefined;
  }
  window.dispatchEvent(new CustomEvent('report:blastend',{detail:{...completed}}));
}
function refreshTarget(now, allowBlast = !document.hidden){
  if (activeBlast) {
    if (now >= activeBlast.endsAt) finishBlast(now);
    return;
  }
  if (now < deadline) return;
  if (preview) {
    if (lastBlastedDeadline === deadline) return;
    if (allowBlast && !document.hidden) startBlast(now);
    else {
      lastBlastedDeadline = deadline;
      phase = undefined;
      previous = undefined;
    }
    return;
  }
  if (target.kind === 'deadline' && allowBlast && !document.hidden) {
    if (lastBlastedDeadline !== deadline) startBlast(now);
    return;
  }
  advanceTarget(now);
}
if (target) renderTarget(target);
const display = select('#timer');
const segments = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
const horizontal = 'M4 2L12 0H68L76 2L62 16H18Z';
const vertical = 'M2 4L16 18V66L8 74L0 66V12Z';
function digit(x) {
  return `<g transform="translate(${x})">
    <path d="${horizontal}"/>
    <path d="${vertical}" transform="translate(80) scale(-1 1)"/>
    <path d="${vertical}" transform="translate(80 152) scale(-1 -1)"/>
    <path d="${horizontal}" transform="translate(0 152) scale(1 -1)"/>
    <path d="${vertical}" transform="translate(0 152) scale(1 -1)"/>
    <path d="${vertical}"/>
    <path d="M10 76L18 68H62L70 76L62 84H18Z"/>
  </g>`;
}
display.innerHTML = '<svg aria-hidden="true" viewBox="0 0 1184 152" preserveAspectRatio="none"><g>' +
  [[0,88,176],[298,386],[508,596],[718,806],[928,1016,1104]].map(unit => unit.map(digit).join('')).join('') +
  [268,478,688,898].map(x => `<path class="lit" transform="translate(${x})" d="M0 42h18v19H0ZM0 91h18v19H0Z"/>`).join('') + '</g></svg>';
const digits = display.querySelectorAll('g > g');
const clock = new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
let lastSecond;
function update() {
  const current = now();
  const blastBefore = activeBlast;
  refreshTarget(current);
  const second = Math.floor(current/1000);
  if(second !== lastSecond){
    lastSecond = second;
    syncMonthChoices(current);
    select('.clock time').textContent = clock.format(current);
  }
  const {value, label} = remaining(current);
  display.setAttribute('aria-label',label);
  const numbers = value.replaceAll(':','');
  digits.forEach((group,i) => {
    const number = numbers[i];
    if(group.dataset.number === number) return;
    group.dataset.number = number;
    Array.from(group.children).forEach((path,j) =>
      path.classList.toggle('lit',number !== '' && segments[number].includes('abcdefg'[j])));
  });
  if (blastBefore !== activeBlast) renderUrgency(current);
}
let countdownFrame;
function tick(){
  update();
  countdownFrame = requestAnimationFrame(tick);
}
tick();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(countdownFrame);
    stopTransientEffects();
  }
  else {
    refreshTarget(now(),false);
    tick();
    urgency();
  }
});

const audio = select('audio'), music = select('#music'), volume = select('input');
let master;
volume.oninput = () => {
  audio.volume = volume.value/100;
  if (master) master.gain.value = audio.volume;
  volume.style.setProperty('--level',volume.value+'%');
};
volume.oninput();
const canvas = select('footer canvas'), ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let frame;
function waveform(){
  ctx.clearRect(0,0,320,66);
  ctx.fillStyle = audio.paused ? '#cf481b' : '#57ffd6';
  const t = reduced.matches ? 0 : audio.currentTime;
  for(let i=0;i<64;i++){
    const height = audio.paused ? 4 : 4+54*audio.volume*Math.abs(Math.sin(i*1.9+t*5)+Math.cos(i*.29-t*8))*Math.exp(-(t%.6));
    ctx.fillRect(i*5,33-height/2,3,height);
  }
  if(!audio.paused && !reduced.matches) frame=requestAnimationFrame(waveform);
}
function syncMusic(){
  const on = !audio.paused;
  music.setAttribute('aria-pressed',on);
  music.querySelector('span').textContent = on?'ON':'OFF';
  select('#sound').setAttribute('d',on?'M15 8Q19 12 15 16M18 5Q25 12 18 19':'M16 9L22 15M16 15L22 9');
  cancelAnimationFrame(frame);
  waveform();
}
audio.onplay = audio.onpause = syncMusic;
syncMusic();
music.onclick = () => audio.paused ? audio.play().catch(syncMusic) : audio.pause();
const full = select('#full');
full.hidden = !document.fullscreenEnabled;
if(full.hidden) full.style.display='none';
full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
document.onfullscreenchange = () => {
  full.title = document.fullscreenElement?'全画面を終了':'全画面表示';
  full.setAttribute('aria-label',full.title);
};

// Remaining seconds, warning, instruction, accent, playback rate, pulse period.
const phases = [
  [0, 'TIME UP', '提出期限を過ぎました', '#b2afb4', 1, 0],
  [60, 'FINAL COUNT', '解答を送信し、提出状況を確認せよ', '#fff0dc', 1.31, 1],
  [600, 'EMERGENCY', '未提出を残すな　提出を急げ', '#ff3036', 1.25, 1.2],
  [3600, 'CRITICAL', '全科目を見直せ　再提出も忘れるな', '#ff3622', 1.19, 1.5],
  [21600, 'URGENT', '残りのレポートを１件ずつ提出せよ', '#ff4815', 1.13, 2],
  [86400, 'ALERT', '映像学習と確認テストを進めろ', '#ff6a16', 1.07, 2.8],
  [7*86400, 'PREPARE', '締め切りに向けて少しずつ準備しましょう', '#ffc15a', 1, 7],
  [30*86400, 'PLANNING', '締め切りを確認し、計画を立てましょう', '#9bcdb5', 1, 10],
  [Infinity, 'SCHEDULED', '次の締め切りは先です　予定を確認しましょう', '#57ffd6', 1, 12]
];
const effects = select('#effects');
let context;
const soundSources = new Set();
function stopTransientEffects(){
  for(const source of soundSources) source.stop();
  soundSources.clear();
}
monthPicker.addEventListener('click', event => {
  const button = event.target.closest('button[data-month]');
  if (!button || preview) return;
  refreshTarget(now());
  selectedMonth = button.dataset.month === 'auto' ? null : Number(button.dataset.month);
  monthPicker.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed',String(item === button)));
  if (activeBlast) {
    update();
    return;
  }
  target = targetForSelection(now());
  deadline = target.at;
  phase = undefined;
  previous = undefined;
  renderTarget(target);
  update();
  urgency();
});
function tone(f, end, delay, duration, level, type='sine'){
  if(!context || context.state !== 'running' || effects.ariaPressed !== 'true' || document.hidden) return;
  const start=context.currentTime+delay;
  const osc=context.createOscillator(), env=context.createGain();
  osc.type=type;
  osc.frequency.setValueAtTime(f,start);
  osc.frequency.exponentialRampToValueAtTime(end,start+duration);
  env.gain.setValueAtTime(0,start);
  env.gain.linearRampToValueAtTime(level,start+.006);
  env.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(env).connect(master);
  osc.start(start);
  osc.stop(start+duration);
  osc.onended=()=>soundSources.delete(osc);
  soundSources.add(osc);
}
function signal(ended=false){
  if(ended){
    tone(440,55,0,2,.49,'triangle');
    tone(220,110,.24,2.1,.36);
  }else{
    tone(640,920,0,.17,.31,'triangle');
    tone(960,1280,.15,.32,.29,'triangle');
    tone(180,48,0,.55,.45);
  }
}
function setEffects(on){
  effects.ariaPressed=String(on);
  effects.textContent=on?'SE ON':'SE OFF';
  if(!on){
    if(master) master.gain.value=0;
    stopTransientEffects();
    context?.suspend();
    return;
  }
  if(!context){
    context=new AudioContext();
    master=context.createGain();
    master.connect(context.destination);
  }
  master.gain.value=audio.volume;
  context.resume().then(()=>activeBlast ? impactSound() : signal(now()>=deadline));
}
effects.onclick=()=>setEffects(effects.ariaPressed!=='true');
function renderUrgency(now){
  const left=activeBlast ? 0 : Math.max(0,Math.ceil((deadline-now)/1000));
  if(previous===left) return;
  const next=phases.find(([limit])=>left<=limit);
  if(phase!==next){
    phase=next;
    const [,label,message,color,rate,period]=phase;
    document.body.style.setProperty('--accent',color);
    document.body.style.setProperty('--period',period+'s');
    document.body.dataset.phase=label;
    select('.warning b').textContent=label;
    select('.order').textContent=message;
    const heading=left?(target?.kind==='start'?'レポート期間開始まで':'レポート締め切りまで'):'レポート締め切り終了';
    select('h1').textContent=heading;
    document.title=`${heading} | MAGI SYSTEM`;
    audio.playbackRate=rate;
    if(!left) audio.pause();
    if(previous!==undefined && left<=86400) signal(!left);
  }else if(left>0){
    if(left<=10 || (left<60 && left%5===0) || (left<600 && left%60===0) || (left<=86400 && left%3600===0)){
      const pitch=left<=10?1000:740;
      tone(pitch,pitch,0,.23,.32,'triangle');
      tone(150,46,0,.28,.42);
    }else if(left<=3600 && left%15===0){
      tone(110,40,0,.21,.25);
    }
  }
  previous=left;
}
function urgency(){
  const current=now();
  refreshTarget(current);
  renderUrgency(current);
}
function scheduleUrgency(){
  urgency();
  setTimeout(scheduleUrgency,Math.max(16,(1005-now()%1000)/clockRate));
}
function impactSound(){
  if(!context || effects.ariaPressed!=='true' || document.hidden) return;
  const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
  const data=buffer.getChannelData(0);
  let low=0;
  for(let i=0;i<data.length;i++){
    const t=i/context.sampleRate, noise=Math.random()*2-1;
    low+=.055*(noise-low);
    data[i]=(low*2.3+noise*.45*Math.exp(-9*t))*Math.exp(-1.95*t);
  }
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.connect(master);
  source.start();
  source.onended=()=>soundSources.delete(source);
  soundSources.add(source);
  tone(125,28,0,1.8,.55);
}
if(preview){
  select('.target').textContent='演出プレビュー ／ 15秒';
  monthPicker.hidden=true;
  select('.status').textContent='DEMO';
  document.title='演出プレビュー';
}else if(testTime !== null){
  select('.status').textContent=`TEST CLOCK ×${clockRate}`;
}
scheduleUrgency();
document.addEventListener('visibilitychange',urgency);
if(now()<deadline) audio.play().catch(syncMusic);
