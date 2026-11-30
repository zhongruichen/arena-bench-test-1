import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { SAVE_KEY } from '../src/data.mjs';
import { makeStandalone } from '../tools/standalone.mjs';

const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const portable=makeStandalone();
const code=portable.match(/<script>([\s\S]+)<\/script>/)[1];
const app=new vm.Script(code,{filename:'CrownAndClay.html'});
const dataAttr=name=>name.slice(5).replace(/-([a-z])/g,(_,char)=>char.toUpperCase());

// The fixture covers DOM event wiring and app transitions without pretending to
// validate browser layout or WebGL. tests/browser-smoke.mjs covers those in Chromium.
class Emitter {
  listeners={};
  addEventListener(type,call){(this.listeners[type]??=[]).push(call);}
  emit(type,event){for(const f of this.listeners[type]??[])f(event);}
}
class NodeElement extends Emitter {
  constructor(tag,doc){
    super();this.tag=tag;this.doc=doc;this.attrs={};this.dataset={};this.style={setProperty:(k,v)=>this.style[k]=v};
    this.children=[];this.parent=null;this.hidden=false;this.open=false;this.disabled=false;this.scrollTop=0;
    this.html='';this.value='';this.text='';this.captured=new Set();
    this.classList={ list:()=>this.className.split(/ +/).filter(Boolean),
      contains:x=>this.className.split(/ +/).includes(x),
      add:x=>{if(!this.classList.contains(x))this.className=`${this.className} ${x}`.trim();},
      remove:x=>this.className=this.classList.list().filter(c=>c!==x).join(' '),
      toggle:(x,on)=>{(on??!this.classList.contains(x))?this.classList.add(x):this.classList.remove(x);} };
    this.className='';
  }
  get className(){return this.attrs.class??'';} set className(value){this.attrs.class=value;}
  get innerHTML(){return this.html;} set innerHTML(value){this.html=value;this.children=[];this.text=''; parse(this,value);}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');} set textContent(value){this.text=String(value);this.children=[];this.html='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k.startsWith('data-'))this.dataset[dataAttr(k)]=String(v); if(['disabled','hidden','open','value'].includes(k))this[k]=k==='value'?v:true;}
  getAttribute(k){return this.attrs[k]??null;}
  removeAttribute(k){delete this.attrs[k];}
  append(el){el.parent=this;this.children.push(el);}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(el=>el!==this);this.parent=null;}}
  replaceWith(el){const p=this.parent,i=p.children.indexOf(this);p.children[i]=el;el.parent=p;this.parent=null;}
  contains(el){while(el){if(el===this)return true;el=el.parent;}return false;}
  cloneNode(){const other=new NodeElement(this.tag,this.doc);for(const[k,v]of Object.entries(this.attrs))other.setAttribute(k,v);return other;}
  matches(query){return query.split(',').some(raw=>this.matchesOne(raw.trim()));}
  matchesOne(query){
    if(query.includes(' ')) {const i=query.lastIndexOf(' ');return this.matches(query.slice(i+1))&&!!this.parent?.closest(query.slice(0,i));}
    if(query.endsWith(':not(:disabled)'))return !this.disabled&&this.matches(query.replace(':not(:disabled)',''));
    const id=query.match(/#([\w-]+)/)?.[1], cls=query.match(/\.([\w-]+)/)?.[1], tag=query.match(/^[\w-]+/)?.[0];
    const attr=query.match(/\[([\w-]+)(?:="([\w-]+)")?\]/);
    if(id&&this.attrs.id!==id)return false;
    if(cls&&!this.classList.contains(cls))return false;
    if(tag&&this.tag!==tag)return false;
    if(attr){const v=this.getAttribute(attr[1]);if(v===null||(attr[2]!==undefined&&v!==attr[2]))return false;}
    return !!(id||cls||tag||attr);
  }
  closest(query){for(let el=this;el;el=el.parent)if(el.matches(query))return el;return null;}
  querySelectorAll(query){const found=[];function traverse(e){for(const k of e.children){if(k.matches(query))found.push(k);traverse(k);}}traverse(this);return found;}
  querySelector(q){return this.querySelectorAll(q)[0]??null;}
  focus(){this.doc.activeElement=this;}
  showModal(){this.open=true;}
  close(){if(this.open){this.open=false;this.emit('close',{target:this});}}
  get clientWidth(){return this.doc.mobile?390:1060;} get clientHeight(){return this.doc.mobile?510:680;}
  getBoundingClientRect(){return {left:0,top:0,right:this.clientWidth,bottom:this.clientHeight};}
  hasPointerCapture(id){return this.captured.has(id);}
  setPointerCapture(id){this.captured.add(id);}
  getContext(type){ return type==='2d'?new Proxy({}, { get:(obj,key)=>key in obj?obj[key]:key==='createLinearGradient'?()=>({addColorStop(){}}):()=>{} }):null; }
}
const voidTags=new Set(['meta','link','img','br','input','hr']);
function parse(root,html) {
  const stack=[root];
  for(const fragment of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)??[]) {
    if(fragment.startsWith('</')){
      const name=fragment.slice(2,-1).toLowerCase();
      for(let i=stack.length-1;i>0;i--)if(stack[i].tag===name){stack.length=i;break;}
      continue;
    }
    const match=fragment.match(/^<([A-Za-z][\w-]*)([\s\S]*?)>$/);
    if(match){
      const tag=match[1].toLowerCase(),el=new NodeElement(tag,root.doc);
      for(const a of match[2].matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/]+)))?/g))el.setAttribute(a[1],a[2]??a[3]??a[4]??'');
      stack.at(-1).append(el);
      if(!voidTags.has(tag)&&!fragment.endsWith('/>'))stack.push(el);
    } else if(!fragment.startsWith('<'))stack.at(-1).text+=fragment;
  }
}
function fixture(mobile=false,storage=new Map()){
  const doc=new NodeElement('document',null);doc.doc=doc;doc.mobile=mobile;doc.pointerLockElement=null;
  doc.createElement=t=>new NodeElement(t,doc);doc.getElementById=id=>doc.querySelector(`#${id}`);doc.exitPointerLock=()=>{};
  parse(doc,index);doc.activeElement=doc.querySelector('body');
  const win=new Emitter();win.devicePixelRatio=mobile?2:1;win.matchMedia=query=>({matches:mobile&&query.includes('coarse')});
  let now=10,frameQueue=[];
  const requestAnimationFrame=f=>frameQueue.push(f);
  const ctx=vm.createContext({ document:doc,window:win,navigator:{hardwareConcurrency:6},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,val)=>storage.set(key,val)},
    requestAnimationFrame, performance:{now:()=>now}, setTimeout:()=>1,clearTimeout:()=>{},console,
    HTMLSelectElement:class{}, HTMLButtonElement:class{}, ResizeObserver:class{ observe(){} } });
  app.runInContext(ctx);
  const click=target=>{
    assert(target&&!target.disabled,'attempt to click a missing or disabled button');
    const event={target,detail:1,button:0,preventDefault(){},stopImmediatePropagation(){this.stopped=true;}};
    for(let at=target;at&&!event.stopped;at=at.parent)at.emit('click',event);
  };
  const frames=n=>{for(let i=0;i<n;i++){const q=frameQueue;frameQueue=[];now+=1000/60;for(const f of q)f(now);}};
  const read=()=>JSON.parse(storage.get(SAVE_KEY));
  return { doc,storage,read,click,frames };
}
const button=(doc,attribute,value)=>doc.querySelectorAll('button').find(e=>e.dataset[attribute]===value&&!e.disabled);

test('standalone has no runtime asset requests or residual ESM imports',()=>{
  assert.match(portable,/data:image\/jpeg;base64,/);
  assert.match(portable,/url\('data:image\/svg\+xml;base64,/);
  assert.doesNotMatch(portable,/(?:src|href)="(?:src|assets)\//);
  assert.doesNotMatch(code,/^\s*(import|export) /m);
});

test('startup → march → purchase → recruitment → reload is wired through the interface',()=>{
  const { doc,storage,read,click,frames }=fixture();
  assert.match(doc.getElementById('resources').innerHTML,/1,240/);
  assert.match(doc.getElementById('sidebar').innerHTML,/Engage Raiders/);
  click(button(doc,'marker','ashford'));
  assert.match(doc.getElementById('march-status').textContent,/MARCHING/);
  frames(510);
  assert.equal(doc.getElementById('panel-title')?.textContent,'Ashford');assert.equal(read().location,'ashford');
  click(button(doc,'action','buy-food'));assert.equal(read().food,41);
  click(button(doc,'action','recruit'));assert.equal(read().troops.militia,13);
  click(button(doc,'action','close'));
  click(button(doc,'panel','company'));assert.equal(doc.getElementById('panel-title').textContent,'The Iron Company');
  const fresh=fixture(false,storage);
  assert.equal(fresh.read().troops.militia,13);assert.equal(fresh.read().speed,0);
  assert.match(fresh.doc.getElementById('sidebar').innerHTML,/AT SETTLEMENT/);
});

test('mobile layout input opens the encounter, accepts orders and persists withdrawal',()=>{
  const { doc,click,frames,read }=fixture(true);
  click(button(doc,'marker','raiders'));
  assert.equal(doc.getElementById('panel-title').textContent,'Ryven Raiders');
  click(button(doc,'action','raid'));
  assert.equal(doc.getElementById('battle').hidden,false);
  click(button(doc,'battle','charge'));frames(25);
  assert.equal(button(doc,'battle','charge').getAttribute('aria-pressed'),'true');
  click(button(doc,'battle','retreat'));
  assert.equal(doc.getElementById('panel-title').textContent,'Leave the battlefield?');
  click(button(doc,'action','retreat-confirm'));
  assert.equal(doc.getElementById('battle').hidden,true);
  assert.equal(doc.getElementById('panel-title').textContent,'Withdrawal');
  assert.equal(read().gold,1168);
});

test('touch pinch changes zoom without launching a march or selecting a marker',()=>{
  const { doc,click,read }=fixture(true);
  const view=doc.getElementById('map-view'), world=doc.getElementById('map-world');
  const pointer=(pointerId,x)=>({target:view,pointerId,clientX:x,clientY:205,button:0});
  const before=world.style.transform;
  view.emit('pointerdown',pointer(1,110));view.emit('pointerdown',pointer(2,240));
  view.emit('pointermove',pointer(2,300));
  assert.notEqual(world.style.transform,before);
  assert.match(world.style.transform,/scale\(1\.46/);
  view.emit('pointerup',pointer(1,110));view.emit('pointerup',pointer(2,300));
  click(button(doc,'marker','raiders'));
  assert.equal(doc.getElementById('panel').open,false);
  assert.equal(read().journey,null);
  view.emit('pointerdown',pointer(3,275));view.emit('pointerup',pointer(3,275));
  click(button(doc,'marker','raiders'));
  assert.equal(doc.getElementById('panel').open,true);
});

test('development host serves required media types and rejects unrelated paths',{timeout:4500},async t=>{
  const child=spawn(process.execPath,['tools/serve.mjs','--port','0'],{stdio:['ignore','pipe','pipe']});
  t.after(()=>child.kill());
  const line=await Promise.race([once(child.stdout,'data').then(([x])=>x.toString()),once(child,'exit').then(()=>{throw new Error('host exited');})]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert(url);
  for(const [path,type] of [['/','text/html'],['/src/app.mjs','text/javascript'],['/src/style.css','text/css'],['/assets/marchlands.jpg','image/jpeg']]) {
    const response=await fetch(url+path,{method:'HEAD'});
    assert.equal(response.status,200);assert(response.headers.get('content-type').startsWith(type));
  }
  assert.equal((await fetch(url+'/.git/config')).status,404);
});
