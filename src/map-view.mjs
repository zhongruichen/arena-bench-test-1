import { BADGES, FACTIONS, MAP, PLACES, ROADS } from './data.mjs';
import { ownerOf, visibleParties } from './campaign.mjs';
import { icon } from './ui.mjs';

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const markerPalette = { player: { color: '#e7c382', banner: '#503b22' } };

/** Pan/zoom belongs to presentation; every input resolves back to one fixed atlas space. */
export class MapView {
  constructor(view, world, onWaypoint) {
    this.view = view; this.world = world; this.onWaypoint = onWaypoint;
    this.markers = world.querySelector('#map-markers');
    this.route = world.querySelector('#travel-route');
    this.pins = new Map(); this.pointers = new Map();
    this.size = { w: 0, h: 0, worldW: 1000, worldH: 720 };
    this.x = 0; this.y = 0; this.zoom = 1; this.dragged = false; this.suppressClickUntil = 0;
    this.world.querySelector('#roads').innerHTML = ROADS.map(road => `<path d="M${road.map(v => v.join(' ')).join('L')}"/>`).join('');
    const resize = () => this.resize();
    if (globalThis.ResizeObserver) new ResizeObserver(resize).observe(view);
    else window.addEventListener('resize',resize);
    this.resize();
    view.addEventListener('pointerdown',e=>this.down(e));
    view.addEventListener('pointermove',e=>this.move(e));
    for (const type of ['pointerup','pointercancel','lostpointercapture']) view.addEventListener(type,e=>this.up(e));
    view.addEventListener('pointerleave',e=>{ if(!view.hasPointerCapture(e.pointerId))this.up(e); });
    view.addEventListener('wheel', e => {
      if (e.target.closest('.map-tools,.time-dock')) return;
      e.preventDefault();
      const p = this.local(e);
      const delta = e.deltaMode === 1 ? e.deltaY * 15 : e.deltaMode === 2 ? e.deltaY * 250 : e.deltaY;
      this.zoomAt(this.zoom*Math.exp(-clamp(delta,-260,260)*.0019),p.x,p.y);
    }, { passive: false });
    // Capture-phase handling prevents a pin click from leaking out after releasing a drag.
    view.addEventListener('click', e => {
      if (e.target.closest('.map-tools,.time-dock')) return;
      if (e.detail && performance.now()<this.suppressClickUntil) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.target.closest('button') || !e.detail) return;
      const p=this.local(e);
      this.onWaypoint(this.toWorld(p.x,p.y));
    }, { capture:true });
  }

  resize() {
    const w = this.view.clientWidth || 1, h = this.view.clientHeight || 1;
    if (w===this.size.w && h===this.size.h) return;
    const center = this.toWorld(this.size.w/2,this.size.h/2);
    const hadSize = this.size.w>1;
    const worldW=Math.max(w,Math.min(515,w+110)), worldH=Math.max(h,worldW*.61);
    this.size={w,h,worldW,worldH};
    this.world.style.width=`${worldW}px`;
    this.world.style.height=`${worldH}px`;
    this.x=hadSize?w/2-center.x/MAP.width*worldW*this.zoom:(w-worldW)*.52;
    this.y=hadSize?h/2-center.y/MAP.height*worldH*this.zoom:(h-worldH)*.38;
    this.transform();
  }

  transform() {
    const { w,h,worldW,worldH }=this.size;
    const pan = (v,a,b) => b<=a ? (a-b)*.5 : clamp(v,a-b,0);
    this.x=pan(this.x,w,worldW*this.zoom);
    this.y=pan(this.y,h,worldH*this.zoom);
    this.world.style.transform=`translate3d(${this.x.toFixed(2)}px,${this.y.toFixed(2)}px,0) scale(${this.zoom})`;
    this.world.style.setProperty('--marker-scale', String(1/this.zoom));
  }

  local(e) { const r=this.view.getBoundingClientRect(); return { x:e.clientX-r.left,y:e.clientY-r.top }; }
  toWorld(x,y) { return { x:(x-this.x)/(this.size.worldW*this.zoom)*MAP.width, y:(y-this.y)/(this.size.worldH*this.zoom)*MAP.height }; }
  zoomAt(next,x=this.size.w/2,y=this.size.h/2) {
    const z=clamp(next,1,3.2), ratio=z/this.zoom;
    this.x=x-(x-this.x)*ratio;
    this.y=y-(y-this.y)*ratio;
    this.zoom=z; this.transform();
  }
  center(p, reset = false) {
    if(reset) this.zoom=1;
    this.x=this.size.w/2-p.x/MAP.width*this.size.worldW*this.zoom;
    this.y=this.size.h/2-p.y/MAP.height*this.size.worldH*this.zoom;
    this.transform();
  }
  pan(dx,dy) { this.x+=dx;this.y+=dy;this.transform(); }

  down(e) {
    if (e.button!==0 || e.target.closest('.map-tools,.time-dock')) return;
    if (!this.pointers.size) { this.dragged=false; this.suppressClickUntil=0; }
    const p=this.local(e);
    this.pointers.set(e.pointerId,{ ...p, ox:p.x, oy:p.y });
  }
  move(e) {
    const prev=this.pointers.get(e.pointerId);
    if (!prev) return;
    const p=this.local(e); p.ox=prev.ox; p.oy=prev.oy;
    const companion=[...this.pointers].find(([id])=>id!==e.pointerId)?.[1];
    if (companion) {
      const a=Math.hypot(prev.x-companion.x,prev.y-companion.y), b=Math.hypot(p.x-companion.x,p.y-companion.y);
      this.zoomAt(this.zoom*b/Math.max(1,a),(prev.x+companion.x)/2,(prev.y+companion.y)/2);
      this.x+=(p.x-prev.x)*.5; this.y+=(p.y-prev.y)*.5; this.transform();
      this.dragged=true;
    } else if (this.dragged || Math.hypot(p.x-p.ox,p.y-p.oy)>5) {
      this.x+=p.x-prev.x; this.y+=p.y-prev.y; this.transform(); this.dragged=true;
    }
    if (this.dragged) {
      this.view.classList.add('dragging');
      if (!this.view.hasPointerCapture(e.pointerId)) this.view.setPointerCapture(e.pointerId);
    }
    this.pointers.set(e.pointerId,p);
  }
  up(e) {
    if(!this.pointers.delete(e.pointerId)) return;
    if(this.dragged) this.suppressClickUntil=performance.now()+350;
    if(!this.pointers.size){ this.dragged=false;this.view.classList.remove('dragging'); }
  }

  render(s) {
    const records = [
      ...Object.entries(PLACES).map(([id, p])=>({ ...p,id,faction:ownerOf(s,id) })),
      ...visibleParties(s),
      { id:'player', name:'Iron Company', kind:'player', faction:'player', ...s.position },
    ];
    const ids=new Set(records.map(p=>p.id));
    for(const [id,el] of this.pins) if(!ids.has(id)) { el.remove(); this.pins.delete(id); }
    for(const p of records) {
      let el=this.pins.get(p.id);
      if(!el) {
        const badge=BADGES[p.kind];
        el=document.createElement('button');
        el.type='button';el.className='marker';el.dataset.kind=p.kind;el.dataset.marker=p.id;
        el.innerHTML=`<span class="pin"><svg class="badge-bg" viewBox="0 0 34 34" aria-hidden="true"><path d="${badge.path}"/><path d="${badge.path}" transform="translate(2.04 2.04) scale(.88)" fill="none" opacity=".50" stroke-width=".55"/></svg>${icon(badge.icon)}</span><span class="marker-name">${p.name}</span>${p.kind==='raider'?'<span class="marker-detail"></span>':''}`;
        this.markers.append(el);this.pins.set(p.id,el);
      }
      const palette=FACTIONS[p.faction]??markerPalette[p.faction]??FACTIONS.free;
      if(el.dataset.palette!==p.faction) {
        el.dataset.palette=p.faction;
        el.style.setProperty('--sigil',palette.color);el.style.setProperty('--banner',palette.banner);
      }
      el.style.left=`${(p.x/MAP.width*100).toFixed(3)}%`;
      el.style.top=`${(p.y/MAP.height*100).toFixed(3)}%`;
      el.classList.toggle('selected',s.selection===p.id);
      if(p.kind==='raider') {
        const detail=`${p.strength} outlaws`;
        if(el.dataset.detail!==detail){el.dataset.detail=detail;el.querySelector('.marker-detail').textContent=detail;el.setAttribute('aria-label',`${p.name}, ${detail}`);}
      }
    }
    const route=s.journey?.route;
    const d=route?.length?`M${s.position.x.toFixed(1)} ${s.position.y.toFixed(1)}${route.map(p=>`L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')}`:'';
    if(this.route.getAttribute('d')!==d)this.route.setAttribute('d',d);
  }
}
