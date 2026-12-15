const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const scripts = ['timer.js', 'blast.js'].map(file => fs.readFileSync(path.join(root, file), 'utf8'));

function element(selector) {
  const listeners = {};
  const attrs = {};
  const children = Array.from({length:7}, () => ({classList:{toggle(){}}}));
  return {
    selector, listeners, attrs, children,
    style:{setProperty(name,value){this[name]=value;}},
    dataset:{}, hidden:false, paused:true, currentTime:0, volume:1, playbackRate:1,
    setAttribute(name,value){attrs[name]=String(value); if(name==='aria-pressed') this.ariaPressed=String(value);},
    getAttribute(name){return attrs[name];},
    addEventListener(name,listener){(listeners[name] ||= []).push(listener);},
    querySelector(name){return {textContent:'',setAttribute(){}};},
    querySelectorAll(){return children;},
    getContext(){return drawingContext;},
    play(){this.paused=false;this.onplay?.();return Promise.resolve();},
    pause(){this.paused=true;this.onpause?.();},
    closest(){return this;}
  };
}

const drawingContext = {
  clearRect(){}, fillRect(){}, save(){}, restore(){}, translate(){}, beginPath(){}, arc(){}, stroke(){}, fill(){}, moveTo(){}, lineTo(){},
  createRadialGradient(){return {addColorStop(){}};}
};

function createApp({query, preview=false, reducedMotion=false}) {
  let elapsed = 0, nextFrame = 0, nextTimeout = 0;
  const frames = new Map(), timeouts = new Map(), events = {window:{},document:{}};
  const audioContexts = [];
  class FakeAudioContext {
    constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=4;this.destination={};this.gains=[];this.sources=[];this.oscillators=[];audioContexts.push(this);}
    createGain(){const gain={gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};this.gains.push(gain);return gain;}
    createOscillator(){const oscillator={frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(node){return node;},start(){},stop(...args){(this.stopArgs ||= []).push(args);}};this.oscillators.push(oscillator);return oscillator;}
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)};}
    createBufferSource(){const source={connect(){},start(){this.started=true;},stop(){this.stopCalls=(this.stopCalls||0)+1;}};this.sources.push(source);return source;}
    resume(){this.state='running';return Promise.resolve();}
    suspend(){this.state='suspended';return Promise.resolve();}
  }
  const ids = ['#timer','.month-picker','.target time','.target b','.target','h1','.status','.warning b','.order','.clock time','audio','#music','input','footer canvas','#effects','#sound','#full','#blast','.heat i'];
  const elements = Object.fromEntries(ids.map(id => [id,element(id)]));
  elements['#timer'].querySelectorAll = () => Array.from({length:12},() => ({dataset:{},style:{},children:Array.from({length:7},() => ({classList:{toggle(){}}}))}));
  elements['#music'].querySelector = () => ({textContent:''});
  elements['#music'].setAttribute = function(name,value){this.attrs[name]=String(value);};
  elements['#music'].ariaPressed = 'false';
  elements['#effects'].ariaPressed = 'false';
  elements['#effects'].textContent = 'SE OFF';
  elements['#full'].hidden = true;
  elements['input'].value = '38';
  elements['footer canvas'].width = 320;
  elements['footer canvas'].height = 66;
  elements['#blast'].width = 0;
  elements['#blast'].height = 0;
  const months = ['auto','6','7','8','9','10','11','12'].map(month => ({dataset:{month},hidden:false,attrs:{},setAttribute(name,value){this.attrs[name]=String(value);}}));
  elements['.month-picker'].querySelectorAll = selector => selector === 'button[data-month]' ? months.slice(1) : months;
  const body = {style:{setProperty(name,value){this[name]=value;}},dataset:{}};
  const document = {
    hidden:false, title:'', body, documentElement:{}, fullscreenEnabled:false, fullscreenElement:null,
    querySelector(selector){if(!elements[selector]) throw new Error(`Unexpected selector ${selector}`);return elements[selector];},
    addEventListener(name,listener){(events.document[name] ||= []).push(listener);},
    dispatchEvent(event){for(const listener of events.document[event.type] || []) listener(event);}
  };
  const window = {
    addEventListener(name,listener){(events.window[name] ||= []).push(listener);},
    dispatchEvent(event){for(const listener of events.window[event.type] || []) listener(event);}
  };
  class CustomEvent {constructor(type,options={}){this.type=type;this.detail=options.detail;}}
  const context = vm.createContext({
    window, document, location:{search:query,hash:preview?'#preview':''},
    URLSearchParams, Date, Intl, Math, CustomEvent, AudioContext:FakeAudioContext,
    performance:{now:()=>elapsed},
    matchMedia:()=>({matches:reducedMotion}),
    innerWidth:1280,innerHeight:800,
    addEventListener:window.addEventListener.bind(window),
    requestAnimationFrame(callback){const id=++nextFrame;frames.set(id,callback);return id;},
    cancelAnimationFrame(id){frames.delete(id);},
    setTimeout(callback,delay){const id=++nextTimeout;timeouts.set(id,{callback,due:elapsed+delay});return id;}
  });
  for (const script of scripts) vm.runInContext(script, context);
  const blastEvents = [];
  window.addEventListener('report:blaststart',event=>blastEvents.push({type:'start',detail:event.detail}));
  window.addEventListener('report:blastend',event=>blastEvents.push({type:'end',detail:event.detail}));
  function frame(){
    const callbacks=[...frames.values()];frames.clear();
    for(const callback of callbacks) callback(elapsed);
  }
  function advance(duration){
    const end=elapsed+duration;
    while(elapsed<end){
      elapsed=Math.min(end,elapsed+16);
      let due=[...timeouts.entries()].filter(([,timer])=>timer.due<=elapsed);
      while(due.length){
        for(const [id,timer] of due){timeouts.delete(id);timer.callback();}
        due=[...timeouts.entries()].filter(([,timer])=>timer.due<=elapsed);
      }
      frame();
    }
  }
  function visibility(hidden){
    document.hidden=hidden;
    document.dispatchEvent({type:'visibilitychange'});
  }
  function chooseMonth(month){
    const button=months.find(item=>item.dataset.month===month);
    const click=(elements['.month-picker'].listeners.click || [])[0];
    click({target:{closest:()=>button}});
  }
  return {advance,visibility,chooseMonth,events:blastEvents,elements,months,window,document,audioContexts};
}

async function main(){
const production = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00'});
const due = Date.parse('2026-06-16T00:00:00+09:00');
assert.equal(production.window.reportCountdown.deadline,due);
assert.equal(production.elements['.status'].textContent,'TEST CLOCK ×1');
production.advance(800);
assert.equal(production.events.filter(event=>event.type==='start').length,1);
assert.equal(production.elements['.warning b'].textContent,'TIME UP');
assert.equal(production.elements['#timer'].attrs['aria-label'],'000:00:00:00:000');
assert.equal(production.window.reportCountdown.deadline,due);
assert.equal(production.elements['#blast'].style.zIndex,3);
production.chooseMonth('7');
assert.equal(production.window.reportCountdown.deadline,due);
assert.equal(production.elements['.warning b'].textContent,'TIME UP');
production.advance(3000);
assert.equal(production.events.filter(event=>event.type==='end').length,1);
assert.equal(production.events.filter(event=>event.type==='start').length,1);
assert.equal(production.elements['.target time'].textContent,'2026.07.15');
assert.equal(production.audioContexts.length,0);
production.advance(5000);
assert.equal(production.events.filter(event=>event.type==='start').length,1);

const resumed = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00'});
resumed.visibility(true);
resumed.advance(1500);
assert.equal(resumed.events.filter(event=>event.type==='start').length,0);
resumed.visibility(false);
resumed.advance(1000);
assert.equal(resumed.events.filter(event=>event.type==='start').length,0);

const preview = createApp({query:'?testNow=2026-06-15T23%3A59%3A50%2B09%3A00',preview:true});
preview.advance(15100);
assert.equal(preview.events.filter(event=>event.type==='start').length,1);
assert.equal(preview.elements['.warning b'].textContent,'TIME UP');
preview.advance(4000);
assert.equal(preview.events.filter(event=>event.type==='end').length,1);
assert.equal(preview.events.filter(event=>event.type==='start').length,1);

const reduced = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00',reducedMotion:true});
reduced.advance(800);
assert.equal(reduced.events.filter(event=>event.type==='start').length,1);
assert.equal(reduced.elements['#blast'].style.zIndex,0);

const mutedEffects = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00'});
mutedEffects.elements.input.value='0';
mutedEffects.elements.input.oninput();
mutedEffects.elements['#effects'].onclick();
await Promise.resolve();
assert.equal(mutedEffects.audioContexts[0].gains[0].gain.value,0);
mutedEffects.advance(800);
assert.equal(mutedEffects.audioContexts[0].sources.filter(source=>source.started).length,1);
assert.equal(mutedEffects.audioContexts[0].gains[0].gain.value,0);

const interruptedEffects = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00'});
interruptedEffects.elements['#effects'].onclick();
await Promise.resolve();
interruptedEffects.advance(800);
const context=interruptedEffects.audioContexts[0];
assert.equal(context.sources.filter(source=>source.started).length,1);
interruptedEffects.elements['#effects'].onclick();
assert.equal(context.gains[0].gain.value,0);
assert(context.sources.every(source=>source.stopCalls===1));
assert(context.oscillators.every(oscillator=>oscillator.stopArgs.some(args=>args.length===0)));

const hiddenEffects = createApp({query:'?testNow=2026-06-15T23%3A59%3A59.500%2B09%3A00'});
hiddenEffects.elements['#effects'].onclick();
await Promise.resolve();
hiddenEffects.advance(800);
assert.equal(hiddenEffects.events.filter(event=>event.type==='start').length,1);
const hiddenContext=hiddenEffects.audioContexts[0];
hiddenEffects.visibility(true);
assert(hiddenContext.sources.every(source=>source.stopCalls===1));
hiddenEffects.advance(3500);
hiddenEffects.visibility(false);
hiddenEffects.advance(1000);
assert.equal(hiddenEffects.events.filter(event=>event.type==='start').length,1);
assert.equal(hiddenContext.sources.length,1);

console.log('deadline flow: production, month change, background resume, preview, reduced motion, and SE settings passed');
}

main().catch(error=>{console.error(error);process.exitCode=1;});
