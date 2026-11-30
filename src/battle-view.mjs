import { BattleSimulation, DIRECTIONS, ORDERS } from './battle-sim.mjs';
import { BattleCamera, CanvasBattleRenderer, WebGLBattleRenderer } from './battle-render.mjs';
import { angleDelta, clampValue, distanceSq, heading } from './battle-world.mjs';
import { icon } from './ui.mjs';

const controls = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyF','KeyH','ShiftLeft','ShiftRight','Space','Digit1','Digit2','Digit3','ArrowLeft','ArrowRight','ArrowDown','ArrowUp']);
const directionName = { up: 'High', left: 'Left', right: 'Right', down: 'Thrust' };
const glyphs = { up: '↑', left: '←', right: '→', down: '↓' };
const tickStep = 1/60;
const fn = globalThis.requestAnimationFrame?.bind(globalThis);

export class BattleView {
  constructor(section, sound, onEnd, onRequestRetreat) {
    this.section=section; this.sound=sound; this.onEnd=onEnd; this.onRequestRetreat=onRequestRetreat;
    this.canvas=section.querySelector('canvas');
    this.forces=section.querySelector('#battle-forces'); this.playerHUD=section.querySelector('#battle-player');
    this.feed=section.querySelector('#battle-feedback'); this.title=section.querySelector('#battle-title');
    this.reticle=section.querySelector('#battle-reticle');
    this.select=section.querySelector('#battle-direction');
    this.sim=null; this.keys=new Set(); this.taps=new Map();
    this.look={ turn:0,pitch:0,mx:0,my:0 }; this.pointer=null; this.hover=null;
    this.direction='right';this.attackPending=false;this.guardMouse=false;
    section.addEventListener('pointerdown',e=>this.pointerDown(e));
    section.addEventListener('pointermove',e=>this.pointerMove(e));
    for(const type of ['pointerup','pointercancel','lostpointercapture']) section.addEventListener(type,e=>this.pointerUp(e));
    section.addEventListener('contextmenu',e=>{ if(e.target===this.canvas)e.preventDefault(); });
    section.addEventListener('click',e=>{
      const a=e.target.closest('[data-battle]')?.dataset.battle;
      if(!a || !this.sim)return;
      if(ORDERS.includes(a)) { this.sim.command(a); this.updateCommands(); }
      else if(a==='mount') { this.sim.mount(); this.updateCommands(); }
      else if(a==='attack') this.attackPending=true;
      else if(a==='retreat') this.onRequestRetreat();
    });
    this.select.addEventListener('change',()=>this.choose(this.select.value));
    document.addEventListener('keydown',e=>this.key(e));
    document.addEventListener('keyup',e=>this.keys.delete(e.code));
    document.addEventListener('visibilitychange',()=>{
      this.clearInputs();
      if(document.hidden)this.sound.stopWind();
      else if(this.sim)this.sound.startWind();
    });
    window.addEventListener('blur',()=>this.clearInputs());
  }

  get active() { return !!this.sim; }
  clearInputs() { this.keys.clear(); this.taps.clear(); this.pointer=null; this.hover=null; this.guardMouse=false; this.attackPending=false; this.look={turn:0,pitch:0,mx:0,my:0}; }
  setPaused(paused) {
    this.paused=paused;
    this.clearInputs();
    if(paused && document.pointerLockElement===this.canvas) document.exitPointerLock();
    this.lastTime=null;
  }

  replaceCanvas() {
    const replacement=this.canvas.cloneNode(false);
    this.canvas.replaceWith(replacement);this.canvas=replacement;
  }

  loadRenderer(spec) {
    if(!this.renderer) {
      try {
        this.renderer=new WebGLBattleRenderer(this.canvas);
        this.canvas.addEventListener('webglcontextlost',e=>{
          e.preventDefault();
          this.replaceCanvas();
          this.renderer=new CanvasBattleRenderer(this.canvas);
          if(this.sim)this.renderer.init(this.sim.spec);
        },{once:true});
      } catch {
        this.replaceCanvas();
        this.renderer=new CanvasBattleRenderer(this.canvas);
      }
    }
    this.lowDetail=window.matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency||4)<=3;
    this.renderer.init(spec,this.lowDetail);
  }

  start(spec, lowMotion) {
    if(this.sim)return;
    this.sim=new BattleSimulation(spec); this.camera=new BattleCamera();
    this.lowMotion=lowMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.paused=false; this.clearInputs(); this.choose('right'); this.lastTime=null;this.leftover=0;
    this.lastHUD=''; this.lastFeed=0;this.nextSteps=.25;this.hudAfter=0;
    this.title.textContent=spec.name;
    this.feed.textContent=spec.kind==='practice'?'Choose a strike direction and close the distance.':'The line awaits your orders.';
    this.lastFeed=3.1;
    this.section.hidden=false;
    for (const el of document.querySelectorAll('.topbar,.navigation,.game-layout,.statusbar')) el.inert=true;
    this.loadRenderer(spec);
    this.sound.startWind(); this.sound.play('horn');
    this.canvas.focus({preventScroll:true});
    this.updateHUD();this.updateCommands();
    fn(t=>this.frame(t));
  }

  end(result) {
    if(!this.sim)return;
    const spec=this.sim.spec;
    this.sim=null; this.clearInputs(); this.sound.stopWind();
    if(result.outcome==='victory')this.sound.play('win');
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.section.hidden=true;
    for(const el of document.querySelectorAll('.topbar,.navigation,.game-layout,.statusbar'))el.inert=false;
    this.onEnd(spec,result);
  }

  retreat() {
    if(this.sim) this.end(this.sim.finish('retreat'));
  }

  choose(dir) {
    if(!DIRECTIONS.includes(dir))return;
    this.direction=dir;
    if(this.select.value!==dir)this.select.value=dir;
  }
  directionalDelta(dx,dy) {
    this.look.mx=clampValue(this.look.mx*.64+dx,-35,35);
    this.look.my=clampValue(this.look.my*.64+dy,-35,35);
    if(Math.hypot(this.look.mx,this.look.my)<7)return;
    this.choose(Math.abs(this.look.mx)>Math.abs(this.look.my)?(this.look.mx<0?'left':'right'):(this.look.my<0?'up':'down'));
  }
  key(e) {
    if(!this.sim||this.paused)return;
    if(e.code==='Escape' && !document.pointerLockElement) {
      e.preventDefault();if(!e.repeat)this.onRequestRetreat();return;
    }
    if(!controls.has(e.code) || e.metaKey || e.ctrlKey || e.target instanceof HTMLSelectElement) return;
    if((e.target instanceof HTMLButtonElement) && e.code==='Space')return;
    if(e.code.startsWith('Arrow')) { this.choose(e.code.slice(5).toLowerCase());e.preventDefault();return; }
    e.preventDefault();
    this.keys.add(e.code);
    if(e.repeat)return;
    switch(e.code) {
      case 'Digit1': this.sim.command('hold');break;
      case 'Digit2': this.sim.command('follow');break;
      case 'Digit3': this.sim.command('charge');break;
      case 'KeyH': this.sim.mount();break;
      case 'KeyF': {
        if(!document.pointerLockElement) {
          try { this.canvas.requestPointerLock?.()?.catch(()=>{}); } catch { /* Drag and keyboard remain available. */ }
        } else document.exitPointerLock();
        break;
      }
      case 'Space': this.attackPending=true;break;
    }
    this.updateCommands();
  }

  pointerDown(e) {
    if(!this.sim || this.paused)return;
    const pad=e.target.closest('[data-move]');
    if(pad) {
      this.taps.set(e.pointerId,pad.dataset.move);
      pad.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    if(e.target!==this.canvas)return;
    e.preventDefault();
    if (e.button===2) { this.guardMouse=true; if(document.pointerLockElement!==this.canvas)this.canvas.setPointerCapture(e.pointerId); return; }
    if (e.button!==0 || this.pointer)return;
    this.pointer={ id:e.pointerId,x:e.clientX,y:e.clientY,travel:0,locked:document.pointerLockElement===this.canvas };
    if(!this.pointer.locked) this.canvas.setPointerCapture(e.pointerId);
    else this.attackPending=true;
  }
  pointerMove(e) {
    if(!this.sim || this.paused || e.target!==this.canvas)return;
    const locked=document.pointerLockElement===this.canvas;
    if(e.pointerType==='mouse')this.guardMouse=Boolean(e.buttons&2);
    const p=this.pointer?.id===e.pointerId?this.pointer:null;
    const baseline=p??this.hover??{x:e.clientX,y:e.clientY};
    const dx=locked?e.movementX:e.clientX-baseline.x;
    const dy=locked?e.movementY:e.clientY-baseline.y;
    this.hover={x:e.clientX,y:e.clientY};
    if(e.pointerType==='mouse')this.directionalDelta(dx,dy);
    if(p){ p.x=e.clientX;p.y=e.clientY;p.travel+=Math.hypot(dx,dy); }
    if(locked || (p && (p.travel>4 || e.pointerType==='touch'))) {
      this.look.turn+=dx*.0054; this.look.pitch-=dy*.0037;
    }
  }
  pointerUp(e) {
    if(this.taps.delete(e.pointerId))return;
    if(!this.sim)return;
    if(e.button===2 || e.type!=='pointerup')this.guardMouse=false;
    if(!this.pointer || this.pointer.id!==e.pointerId)return;
    if(!this.pointer.locked && this.pointer.travel<6 && e.type==='pointerup')this.attackPending=true;
    this.pointer=null;
  }

  currentInput() {
    const touch=new Set(this.taps.values());
    const is=(key,pad)=>this.keys.has(key)||touch.has(pad);
    const turn=clampValue(this.look.turn,-.6,.6)+(Number(this.keys.has('KeyE'))-Number(this.keys.has('KeyQ')))*tickStep*2.05;
    const input={
      forward:Number(is('KeyW','up'))-Number(is('KeyS','down')),
      strafe:Number(is('KeyD','right'))-Number(is('KeyA','left')),
      sprint:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),
      attack:this.attackPending, guard:this.guardMouse||touch.has('block'),
      turn,direction:this.direction,guardDirection:this.direction,aimPitch:this.camera.pitch,
    };
    this.look.turn=0;this.attackPending=false;
    return input;
  }

  frame(now) {
    if(!this.sim)return;
    if(this.lastTime===null)this.lastTime=now;
    const dt=clampValue((now-this.lastTime)/1000,0,.1);
    this.lastTime=now;
    if(this.paused || document.hidden){ fn(t=>this.frame(t));return; }
    this.leftover=Math.min(.1,this.leftover+dt);
    while(this.leftover>=tickStep) {
      const result=this.sim.tick(tickStep,this.currentInput());
      this.leftover-=tickStep;
      for(const e of this.sim.drainEvents()) {
        this.sound.play(e.type);
        if(e.text){ this.feed.textContent=e.text;this.lastFeed=this.sim.time+1.42; }
      }
      if(result){ this.end(result); return; }
    }
    if(this.sim.time>this.lastFeed&&this.feed.textContent)this.feed.textContent='';
    const p=this.sim.player;
    if(this.sim.time>this.nextSteps) {
      if(p.speedNow>1.8)this.sound.play(p.mounted?'hoof':'steps');
      this.nextSteps=this.sim.time+(p.mounted?.28:.39);
    }
    const pitch=clampValue(this.look.pitch,-.33,.33);this.look.pitch=0;
    this.camera.update(this.sim,dt,pitch,this.lowMotion);
    this.renderer.render(this.sim,this.camera,this.lowMotion);
    if(this.sim.time>=this.hudAfter){this.hudAfter=this.sim.time+.083;this.updateHUD();}
    fn(t=>this.frame(t));
  }

  updateCommands() {
    this.section.querySelectorAll('.battle-commands button').forEach(b=>{
      const action=b.dataset.battle;
      if(action==='mount') { b.textContent=this.sim.player.mounted?'H Dismount':'H Mount'; b.disabled=this.sim.spec.kind==='arena'; }
      else { b.classList.toggle('active',this.sim.order===action); b.setAttribute('aria-pressed',String(this.sim.order===action)); }
    });
  }
  updateHUD() {
    const { counts,player:p }=this.sim, health=Math.round(p.hp), stamina=Math.round(p.stamina);
    const ranged=p.weapon==='longbow';
    const incoming=!ranged&&this.sim.enemies.find(a=>a.hp>0&&!a.fled&&a.attack&&!a.attack.resolved&&a.target===p&&distanceSq(a,p)<16&&Math.abs(angleDelta(heading(p,a),p.yaw))<1.13);
    const attack=incoming?.attack.direction;
    const guard=attack==='left'?'right':attack==='right'?'left':attack;
    const next=[counts.ally,counts.enemy,health,stamina,this.direction,p.guard,guard,ranged,p.arrowsLeft,p.aim].join('|');
    if(next===this.lastHUD)return;
    this.reticle.classList.toggle('warning',!!guard);
    this.reticle.textContent=guard?glyphs[guard]:'';
    this.lastHUD=next;
    this.select.disabled=ranged;
    this.section.querySelector('[data-move="block"]').textContent=ranged?'Aim':'Guard';
    this.section.querySelector('[data-battle="attack"]').textContent=ranged?'Loose':'Strike';
    const stance=ranged?`${p.arrowsLeft} arrows${p.aim?' · steady':''}`:`${p.guard?'Guard':'Strike'} ${glyphs[this.direction]} ${directionName[this.direction]}`;
    this.forces.innerHTML=`<span><b>${counts.ally+1}</b> Company</span><span class="force-vs">VS</span><span><b>${counts.enemy}</b> Opponents</span>`;
    this.playerHUD.innerHTML=`<div><strong>${health}% Health</strong><span class="strike-indicator">${stance}</span></div><div class="progress" aria-hidden="true" style="--pct:${health}%"><i></i></div><div class="stamina"><small>${icon('sun')} ${stamina}% Stamina</small><div class="progress" aria-hidden="true" style="--pct:${stamina}%"><i></i></div></div>`;
  }
}
