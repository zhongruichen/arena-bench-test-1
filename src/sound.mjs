const AudioClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;

/** Synthesized Foley and wind. No external media, and no autoplay. */
export class WarSound {
  constructor() { this.enabled = true; this.context = null; this.wind = null; }
  resume() {
    if (!this.enabled || !AudioClass) return;
    try {
      if (!this.context) {
        this.context = new AudioClass();
        this.master = this.context.createGain();
        this.master.gain.value = .38;
        this.master.connect(this.context.destination);
        this.noise = this.context.createBuffer(1, Math.ceil(this.context.sampleRate * 3.2), this.context.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch { /* A blocked audio device does not block play. */ }
  }
  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.stopWind();
    if (enabled) this.resume();
  }
  play(effect) {
    const c=this.context;
    if (!this.enabled || !c || c.state !== 'running') return;
    const t=c.currentTime;
    const blip = (freq,end,dur,vol,wave='sine',offset=0) => {
      const a=c.createOscillator(), e=c.createGain();
      a.type=wave; a.frequency.setValueAtTime(freq,t+offset); a.frequency.exponentialRampToValueAtTime(end,t+offset+dur);
      e.gain.setValueAtTime(Math.max(.0001,vol),t+offset);e.gain.exponentialRampToValueAtTime(.0001,t+offset+dur);
      a.connect(e);e.connect(this.master);a.start(t+offset);a.stop(t+offset+dur+.01);
    };
    const noise=(freq,to,dur,vol,mode='bandpass',q=.75)=>{
      const source=c.createBufferSource(), filter=c.createBiquadFilter(), env=c.createGain();
      source.buffer=this.noise;filter.type=mode;filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(to,t+dur);filter.Q.value=q;
      env.gain.setValueAtTime(vol,t);env.gain.exponentialRampToValueAtTime(.001,t+dur);
      source.connect(filter);filter.connect(env);env.connect(this.master);source.start(t,Math.random()*2);source.stop(t+dur+.02);
    };
    switch(effect) {
      case 'swing': noise(1750,360,.20,.23); break;
      case 'hit': noise(900,185,.18,.28); blip(152,63,.10,.24,'triangle'); break;
      case 'hurt': noise(570,180,.28,.29); blip(92,38,.24,.32,'triangle'); break;
      case 'block': noise(2890,990,.16,.26,'highpass'); blip(1119,735,.22,.08,'triangle'); blip(712,581,.11,.11); break;
      case 'arrow': noise(2910,2100,.105,.09); break;
      case 'steps': noise(295,125,.15,.165,'lowpass'); blip(92,56,.086,.095); break;
      case 'hoof': noise(518,170,.105,.21); blip(119,62,.077,.20,'triangle'); break;
      case 'horn': blip(226,208,.96,.10,'triangle'); blip(333,321,.65,.056,'triangle',.25); break;
      case 'win': for(let i=0;i<4;i++) blip([195,247,293,392][i],[195,247,293,392][i],.65,.096,'triangle',i*.16); break;
      case 'coin': blip(1240,930,.13,.047,'triangle'); blip(910,750,.14,.07,'triangle',.048); break;
      case 'click': blip(483,260,.11,.065,'triangle'); break;
    }
  }
  startWind() {
    const c=this.context;
    if (!this.enabled || !c || this.wind) return;
    const src=c.createBufferSource(), low=c.createBiquadFilter(), env=c.createGain(), osc=c.createOscillator(), depth=c.createGain();
    src.buffer=this.noise;src.loop=true;low.type='lowpass';low.frequency.value=319;low.Q.value=.67;
    env.gain.value=.096;osc.frequency.value=.21;depth.gain.value=.035;
    osc.connect(depth);depth.connect(env.gain);
    src.connect(low);low.connect(env);env.connect(this.master);src.start();osc.start();
    this.wind={ src, osc };
  }
  stopWind() {
    if(this.wind){ this.wind.src.stop(); this.wind.osc.stop(); this.wind=null; }
  }
}
