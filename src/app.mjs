import { PLACES, SAVE_KEY } from './data.mjs';
import { battleSpec, calendar, deserialize, diary, halt, nearBattle, nearPlace, newCampaign, perform, reserveArena, serialize, settleBattle, startTravel, stepCampaign } from './campaign.mjs';
import { BattleView } from './battle-view.mjs';
import { MapView } from './map-view.mjs';
import { WarSound } from './sound.mjs';
import { icon, panelHTML, resourcesHTML, sidebarHTML } from './ui.mjs';

const $ = id => document.getElementById(id);
const dialog=$('panel'), content=$('panel-content'), sidebar=$('sidebar'), resources=$('resources');
const toast=$('map-toast'), speedButtons=[...document.querySelectorAll('[data-speed]')];
const navButtons=[...document.querySelectorAll('.nav-tab')];
const navKey={KeyM:'campaign',KeyP:'company',KeyI:'inventory',KeyJ:'journal',KeyR:'realm'};
let state;
try { state=deserialize(localStorage.getItem(SAVE_KEY)); }
catch { state=newCampaign(); }
let showing=null, report=null, timer=0, speedBeforePause=1, dirty=true, lastSave=0;
let lastSidebar='', lastHeader='', lastClock='', lastStatus='';
const sound=new WarSound();
sound.enabled=state.settings.sound;
const map=new MapView($('map-view'),$('map-world'),world=>march(world));
const battle=new BattleView($('battle'),sound,battleEnded,confirmRetreat);

function save() {
  if(!dirty)return;
  try {
    localStorage.setItem(SAVE_KEY,serialize(state));
    $('save-status').innerHTML='<i></i> Campaign saved';
  } catch { $('save-status').textContent='Session only · storage unavailable'; }
  dirty=false;lastSave=performance.now();
}
function noteChange(saveNow=true) {
  dirty=true;
  if(saveNow)save();
}
function notify(text) {
  if(!text)return;
  clearTimeout(timer);
  toast.textContent=text;toast.classList.add('show');
  timer=setTimeout(()=>{toast.classList.remove('show');toast.textContent='';},2800);
}

function renderHUD(full=true) {
  const header=resourcesHTML(state);
  if(header!==lastHeader){resources.innerHTML=header;lastHeader=header;}
  const date=calendar(state.hours), clock=`${date.season.toUpperCase()} · ${date.time.toUpperCase()}`;
  if(`${date.date}:${clock}`!==lastClock) {
    $('date').textContent=date.date;$('daytime').textContent=clock;lastClock=`${date.date}:${clock}`;
    const light=date.time==='Night'?'night':date.time==='Dusk'?'dusk':'day';
    $('map-view').dataset.light=light;
  }
  const descriptor=state.speed===0?'CAMPAIGN PAUSED':state.journey?`MARCHING · ${state.journey.label.toUpperCase()}`:'TIME ADVANCING';
  if(lastStatus!==descriptor){$('march-status').textContent=descriptor;lastStatus=descriptor;}
  speedButtons.forEach(btn=>{
    const active=Number(btn.dataset.speed)===state.speed;
    btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));
  });
  if(full){
    const side=sidebarHTML(state);
    if(side!==lastSidebar) {
      const focused=sidebar.contains(document.activeElement)?document.activeElement.dataset:null;
      sidebar.innerHTML=side;lastSidebar=side;
      if(focused) [...sidebar.querySelectorAll('button')].find(el=>el.dataset.action===focused.action&&el.dataset.panel===focused.panel&&el.dataset.id===focused.id)?.focus({preventScroll:true});
    }
  }
}

function highlightNavigation() {
  const tab=navButtons.some(b=>b.dataset.panel===showing?.name)?showing.name:'campaign';
  for(const b of navButtons) {
    const current=b.dataset.panel===tab;
    b.classList.toggle('active',current);
    if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
}

function closePanel() {
  showing=null;
  if(dialog.open)dialog.close();
  highlightNavigation();
}

function renderPanel(message='', focusKey=null) {
  const html=showing?.name==='retreat' ? retreatHTML() : panelHTML(state,showing?.name,showing?.id,report);
  if(!html)return false;
  const scroll=dialog.scrollTop;
  content.innerHTML=html;
  if(message)$('panel-message').textContent=message;
  if(!dialog.open){dialog.showModal();dialog.scrollTop=0;}
  else {
    if(focusKey) {
      const candidates=[...content.querySelectorAll('button:not(:disabled)')];
      const found=candidates.find(b=>b.dataset.action===focusKey.action&&b.dataset.id===focusKey.id&&b.dataset.arg===focusKey.arg);
      (found??content.querySelector('.panel-close'))?.focus({preventScroll:true});
    }
    dialog.scrollTop=scroll;
  }
  highlightNavigation();
  return true;
}

function openPanel(name,id=null) {
  if(name==='campaign') { closePanel(); return; }
  if(battle.active&&name!=='retreat')return;
  const previous=showing;
  showing={name,id};
  if(!renderPanel()){showing=previous;return;}
  dialog.scrollTop=0;
  content.querySelector('.panel-close')?.focus({preventScroll:true});
}

dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  showing=null;highlightNavigation();
  if(battle.active){battle.setPaused(false);battle.canvas.focus({preventScroll:true});}
});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const rect=dialog.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closePanel();
});

function setSpeed(n) {
  if(n===0&&state.speed>0)speedBeforePause=state.speed;
  state.speed=n;
  if(n>0)speedBeforePause=n;
  renderHUD(false);
  if(!n) save();
}

function march(point,id=null) {
  const label=PLACES[id]?.name??state.parties.find(p=>p.id===id)?.name??'Waypoint';
  const result=startTravel(state,point,label,id);
  if(!result.ok){notify(result.message);return;}
  state.selection=id;closePanel();noteChange(false);
  notify(result.message);renderHUD();map.render(state);
}

function choosePin(id) {
  if(id==='player') {
    state.selection=null;renderHUD();map.render(state);openPanel('company');return;
  }
  if(Object.hasOwn(PLACES,id)) {
    state.selection=id;renderHUD();map.render(state);
    if(nearPlace(state,id)){state.location=id;openPanel('settlement',id);return;}
    march(PLACES[id],id);return;
  }
  const p=state.parties.find(p=>p.id===id&&!p.respawn);
  if(!p)return;
  state.selection=id;renderHUD();map.render(state);
  if(p.kind==='raider')openPanel('encounter',id);
  else notify(`${p.name} · ${p.strength} retainers`);
}

function startBattle(kind,id) {
  const spec=kind==='arena'?reserveArena(state,id):battleSpec(state,kind,id);
  if(!spec){notify('This encounter is not available. Check the distance and company readiness.');return;}
  halt(state);closePanel();renderHUD();noteChange();
  sound.resume();
  battle.start(spec,state.settings.reducedMotion);
}
function battleEnded(spec,result) {
  closePanel();
  report={ ...settleBattle(state,spec,result),name:spec.name,kind:spec.kind };
  noteChange();renderHUD();map.render(state);
  openPanel('outcome');
}
function retreatHTML(){
  return `<header class="panel-head"><span class="eyebrow"><i></i> FIELD ORDERS</span><h2 id="panel-title">Leave the battlefield?</h2><p>Retreat ends this battle. Company casualties and wounds already sustained will carry over.</p><button type="button" class="icon-btn panel-close" data-action="close" aria-label="Resume battle">${icon('close')}</button></header><div class="panel-body"><div class="row-actions"><button class="primary" data-action="close">Resume battle</button><button class="danger" data-action="retreat-confirm">Order retreat</button></div></div>`;
}
function confirmRetreat() {
  if(dialog.open)return;
  battle.setPaused(true);
  openPanel('retreat');
}

function rest() {
  halt(state);state.camp=true;
  const toDawn=(30-(state.hours%24))%24 || 24;
  const oldDay=Math.floor(state.hours/24);
  const result=stepCampaign(state,toDawn);
  if(Math.floor(state.hours/24)===oldDay&&state.food>0){state.health=Math.min(100,state.health+8);state.morale=Math.min(100,state.morale+2);}
  state.camp=false;
  diary(state,'Camped until dawn.');
  noteChange();renderHUD();map.render(state);closePanel();
  notify(result?.message??'Dawn breaks. The company is ready to march.');
}

function action(button) {
  const { action:cmd,id,arg }=button.dataset;
  if(cmd==='close'){closePanel();return;}
  if(cmd==='retreat-confirm'){closePanel();battle.retreat();return;}
  if(battle.active)return;
  if(cmd==='march'&&Object.hasOwn(PLACES,id)){march(PLACES[id],id);return;}
  if(cmd==='approach'){
    const p=state.parties.find(p=>p.id===id&&!p.respawn);
    if(p){if(nearBattle(state,p))openPanel('encounter',id);else march(p,id);}
    return;
  }
  if(['raid','siege','practice','arena'].includes(cmd)){startBattle(cmd,id);return;}
  if(['settlement','siege-preview','camp','notes','settings','confirm-reset'].includes(cmd)){openPanel(cmd,id);return;}
  if(cmd==='open-inventory'){openPanel('inventory');return;}
  if(cmd==='deselect'){state.selection=null;renderHUD();map.render(state);return;}
  if(cmd==='halt'){halt(state);noteChange();renderHUD();map.render(state);notify('The company has halted.');return;}
  if(cmd==='rest'){rest();return;}
  if(cmd==='sound'||cmd==='motion'){
    const key=cmd==='sound'?'sound':'reducedMotion';
    state.settings[key]=!state.settings[key];
    if(key==='sound'){sound.setEnabled(state.settings.sound);sound.play('click');}
    noteChange();renderPanel('Preference saved.',button.dataset);return;
  }
  if(cmd==='reset'){
    state=newCampaign();speedBeforePause=1;report=null;
    sound.setEnabled(state.settings.sound);closePanel();noteChange();renderHUD();map.render(state);map.center(state.position,true);
    notify('A new campaign begins.');return;
  }
  const result=perform(state,cmd,id,arg);
  if(result.ok){sound.play(['buy-food','sell-food','buy-gear','ransom','claim-job','claim-banner'].includes(cmd)?'coin':'click');noteChange();renderHUD();map.render(state);}
  if(dialog.open)renderPanel(result.message,button.dataset);
  else notify(result.message);
}

document.addEventListener('click',e=>{
  const target=e.target.closest('button, a.brand');
  if(!target||target.disabled)return;
  sound.resume();
  if(target.matches('.brand')){e.preventDefault();if(!battle.active){closePanel();map.center(state.position,true);}return;}
  const d=target.dataset;
  if(d.action){action(target);return;}
  if(battle.active)return;
  if(d.panel){openPanel(d.panel);return;}
  if(d.marker){choosePin(d.marker);return;}
  if(d.speed!==undefined){setSpeed(Number(d.speed));return;}
  if(d.map==='center')map.center(state.position);
  if(d.map==='in')map.zoomAt(map.zoom*1.28);
  if(d.map==='out')map.zoomAt(map.zoom/1.28);
});

document.addEventListener('keydown',e=>{
  if(battle.active||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(e.target.matches('input,textarea,select,[contenteditable]'))return;
  if(navKey[e.code]&&!dialog.open){e.preventDefault();openPanel(navKey[e.code]);}
  else if(e.code==='KeyM'&&dialog.open){e.preventDefault();closePanel();}
  else if(e.code==='Space'&&!dialog.open&&!e.target.closest('button')){e.preventDefault();setSpeed(state.speed?0:speedBeforePause);}
  else if(!dialog.open&&e.code.startsWith('Arrow')){
    const x=e.code==='ArrowLeft'?36:e.code==='ArrowRight'?-36:0;
    const y=e.code==='ArrowUp'?36:e.code==='ArrowDown'?-36:0;
    if(map.zoom>1||map.size.worldW>map.size.w){e.preventDefault();map.pan(x,y);}
  }
});

function applyEvent(event) {
  if(!event)return;
  noteChange();notify(event.message);
  if(event.type==='arrival'&&Object.hasOwn(PLACES,event.id))openPanel('settlement',event.id);
  if(event.type==='contact')openPanel('encounter',event.id);
  renderHUD();
}

let prev=performance.now(), hudTime=0;
function frame(now) {
  const dt=Math.min(.12,Math.max(0,(now-prev)/1000));prev=now;
  if(state.speed&&!dialog.open&&!battle.active&&!document.hidden) {
    const result=stepCampaign(state,dt*state.speed*1.5);
    noteChange(false);
    map.render(state);applyEvent(result);
    if(now-hudTime>230){renderHUD();hudTime=now;}
    if(now-lastSave>1650)save();
  }
  requestAnimationFrame(frame);
}
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
dialog.setAttribute('aria-labelledby','panel-title');
renderHUD();map.render(state);save();
requestAnimationFrame(frame);