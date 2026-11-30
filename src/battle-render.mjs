import { cameraMatrix, cross3, color3, dot3, MeshBatch, unit3 } from './geometry.mjs';
import { BRIDGE, clampValue, fieldHeight, keepWall, KEEP, mixValue, riverCenter, walkHeight } from './battle-world.mjs';
import { addArrows, BattleModels, shadowGeometry } from './battle-models.mjs';
import { buildScenery } from './battle-scenery.mjs';

const shared = `
float hash21(vec2 p) {
  p = fract(p * vec2(.1031,.1277));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}
float n2(vec2 p) {
  vec2 f=fract(p), i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
`;
const landscapeVS = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aMaterial;
uniform mat4 uView;
uniform float uTime;
varying vec3 vPosition, vNormal, vColor;
varying float vMaterial;
void main(){
  vec3 pos=aPosition;
  if (aMaterial>2.5 && aMaterial<3.5) pos.x += sin(aPosition.x*.39+aPosition.z*.29+uTime*2.1)*.13*aColor.r;
  vPosition=pos; vColor=aColor; vNormal=aNormal; vMaterial=aMaterial;
  gl_Position=uView*vec4(pos,1.);
}
`;
const precision = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const landscapeFS = precision + `
${shared}
varying vec3 vPosition, vNormal, vColor;
varying float vMaterial;
uniform vec3 uEye,uLight,uSun,uFog;
uniform float uTime,uAmbient;
void main(){
  vec3 eyeDir=uEye-vPosition;
  float dist=length(eyeDir);
  vec3 view=normalize(eyeDir);
  vec3 normal=normalize(vNormal);
  float fog=1.-exp(-dist*(.0022+dist*.000023));
  if (vMaterial>3.5 && vMaterial<4.5) {
    gl_FragColor = vec4(vec3(.08,.07,.045), vColor.r*(1.-fog)); return;
  }
  vec2 p=vPosition.xz;
  vec3 base=vColor;
  float d1=n2(p*1.85+vec2(vPosition.y*4.1));
  float d2=hash21(p*24.+vPosition.y*1.27);
  if(vMaterial>.5 && vMaterial<1.5){
    float tuft=n2(p*7.6)*.6+n2(p*.24)*.4;
    float detail=d1*.26+(tuft-.5)*.42+(d2-.5)*.13;
    base=base*(.87+detail);
  } else if(vMaterial>4.5 && vMaterial<5.5){
    float n=n2(p*1.9+vec2(vPosition.y*2.7,vPosition.y*.27));
    base *= .77+n*.29+(d2-.5)*.1;
  } else {
    base *= .96+(d2-.5)*.12;
  }
  float sun=max(dot(normal,uLight),0.);
  float upGlow=.08 * max(normal.y,0.);
  vec3 light=vec3(uAmbient+upGlow)+uSun*(sun*.59);
  vec3 col = base * light;
  if(vMaterial>1.5 && vMaterial<2.5){
    float spec=pow(max(dot(normal,normalize(uLight+view)),0.),17.);
    col += spec*uSun*.42;
    col += pow(max(0.,1.-abs(dot(normal,view))),2.2)*uFog*.16;
  }
  if(vMaterial>5.5){
    vec2 rip=vec2(sin(p.y*4.1+uTime*1.4+p.x*.63),cos(p.x*2.1+uTime*.96+p.y*.88));
    vec3 ripple=normalize(vec3(rip.x*.087,1.,rip.y*.098));
    float gloss=pow(max(0.,dot(ripple,normalize(view+uLight))),92.);
    float reflectSky=pow(1.-max(0.,dot(ripple,view)),3.);
    col=mix(base*.64,uFog,reflectSky*.77)+gloss*uSun*.8;
    col+=(n2(p*vec2(3.,7.)+vec2(.8*uTime,.9*uTime))-.5)*.065;
  }
  gl_FragColor=vec4(mix(col,uFog,fog),1.);
}
`;
const skyVS = `
attribute vec2 aCorner;
varying vec2 vCorner;
void main(){ vCorner=aCorner; gl_Position=vec4(aCorner,1.,1.); }
`;
const skyFS = precision + `
${shared}
varying vec2 vCorner;
uniform vec3 uRight,uUp,uForward,uLight,uSun,uFog,uSky;
uniform vec2 uScreen;
uniform float uTime;
void main(){
  vec3 ray=normalize(uForward+vCorner.x*uScreen.x*uRight+vCorner.y*uScreen.y*uUp);
  float height=max(ray.y,0.);
  vec3 col=mix(uFog,uSky,pow(clamp(height*1.65,0.,1.),.53));
  float sun=max(0.,dot(ray,uLight));
  col += pow(sun,16.)*uSun*.23;
  col += smoothstep(.99907,.99932,sun)*uSun*1.05;
  if(height>.012){
    vec2 p=ray.xz/(height+.26)*3.9+vec2(uTime*.009,.78);
    float clouds=n2(p*1.6)*.51+n2(p*3.9)*.27+n2(p*9.5)*.14+n2(p*17.)*.08;
    float edge=smoothstep(.47,.69,clouds)*smoothstep(.02,.17,height);
    vec3 lit=mix(uFog*.89,uFog*.83+uSun*.19,pow(sun,3.));
    col=mix(col,lit,edge*.83);
  }
  col*=1.-dot(vCorner,vCorner)*.042;
  col += (hash21(gl_FragCoord.xy*.73)-.5)*.012;
  gl_FragColor=vec4(col,1.);
}
`;

function makeProgram(gl, vertexSource, fragmentSource) {
  const compile = (source, type) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      const reason=gl.getShaderInfoLog(shader); gl.deleteShader(shader); throw new Error(reason);
    }
    return shader;
  };
  const vs=compile(vertexSource,gl.VERTEX_SHADER), fs=compile(fragmentSource,gl.FRAGMENT_SHADER);
  const program=gl.createProgram();
  gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function battleLighting(hour) {
  const sunrise = hour < 11;
  const theta = sunrise ? -.74 : 1.84;
  const alt=clampValue(Math.sin(((hour-5)/15)*Math.PI)*.66+.04,.07,.72);
  const dusk=clampValue(alt/Math.PI*5,0,1);
  const moon=hour<5||hour>21;
  return {
    light:unit3([Math.sin(theta),alt,Math.cos(theta)]),
    sun:moon ? [.38,.48,.72] : [1,.72+.22*dusk,.39+.33*dusk],
    fog:moon ? [.29,.35,.42] : [.69+.01*dusk,.55+.10*dusk,.42+.19*dusk],
    sky:moon ? [.07,.12,.21] : [.26+.09*dusk,.39+.12*dusk,.48+.17*dusk],
    ambient:moon ? .41 : .48 + dusk*.045,
  };
}

export class BattleCamera {
  constructor(){ this.pitch=-.155; this.eye=null; this.tangent=Math.tan(56*Math.PI/360); }
  update(sim, dt, pitch, lowMotion) {
    const p=sim.player;
    this.pitch=clampValue(this.pitch+pitch,-.65,.27);
    const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw), h=walkHeight(p.x,p.z,sim.spec.kind);
    let length=p.mounted?7.7:6.85;
    if(sim.spec.kind==='siege') for(let i=.6;i<length;i+=.45) {
      if(keepWall(p.x-sin*i+cos*.83,p.z-cos*i-sin*.83,.18)) { length=Math.max(.75,i-.48); break; }
    }
    const x=p.x-sin*length+cos*.83,z=p.z-cos*length-sin*.83;
    const y=Math.max(walkHeight(x,z,sim.spec.kind)+2,p.mounted?h+4.28:h+3.18) + (lowMotion?0:Math.sin(p.phase)*Math.min(p.speedNow,10)*.008);
    const target=[x,y,z];
    if(!this.eye || lowMotion || Math.hypot(this.eye[0]-x,this.eye[2]-z)>10) this.eye=target;
    else for(let i=0;i<3;i++)this.eye[i]=mixValue(this.eye[i],target[i],1-Math.exp(-Math.max(.001,dt)*19));
    this.forward=unit3([sin*Math.cos(this.pitch),Math.sin(this.pitch),cos*Math.cos(this.pitch)]);
    this.right=[cos,0,-sin];
    this.up=cross3(this.forward,this.right);
    return this;
  }
}

export class WebGLBattleRenderer {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=canvas.getContext('webgl',{ alpha:false, antialias:false, depth:true, powerPreference:'high-performance' });
    if(!gl) throw new Error('WebGL unavailable');
    this.gl=gl;
    this.scene=makeProgram(gl,landscapeVS,landscapeFS);
    this.sky=makeProgram(gl,skyVS,skyFS);
    const attrs = ['aPosition','aNormal','aColor','aMaterial'];
    this.attrs=attrs.map(k=>gl.getAttribLocation(this.scene,k));
    this.skyAttr=gl.getAttribLocation(this.sky,'aCorner');
    const loc=(p,items)=>Object.fromEntries(items.map(k=>[k,gl.getUniformLocation(p,k)]));
    this.sceneU=loc(this.scene,['uView','uEye','uLight','uSun','uFog','uTime','uAmbient']);
    this.skyU=loc(this.sky,['uRight','uUp','uForward','uLight','uSun','uFog','uSky','uScreen','uTime']);
    this.static=gl.createBuffer(); this.water=gl.createBuffer(); this.dynamic=gl.createBuffer(); this.shadows=gl.createBuffer(); this.quad=gl.createBuffer();
    this.batch=new MeshBatch(80000); this.models=new BattleModels(this.batch);
    this.upload(this.quad,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    gl.clearDepth(1); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
  }

  upload(buffer, data, usage) {
    const gl=this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,data,usage);
  }

  init(spec, lowDetail) {
    this.lighting=battleLighting(spec.hour);
    this.lowDetail=lowDetail;
    const { solid, water }=buildScenery(spec.kind,spec.season,lowDetail);
    this.upload(this.static,solid,this.gl.STATIC_DRAW); this.staticCount=solid.length/10;
    this.upload(this.water,water,this.gl.STATIC_DRAW); this.waterCount=water.length/10;
  }

  drawMesh(buffer,count) {
    if(!count) return;
    const gl=this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    this.attrs.forEach((id,k) => { gl.enableVertexAttribArray(id); gl.vertexAttribPointer(id,k===3?1:3,gl.FLOAT,false,40,k*12); });
    gl.drawArrays(gl.TRIANGLES,0,count);
  }

  render(sim,camera,lowMotion) {
    const gl=this.gl;
    if(gl.isContextLost()) return;
    const w=Math.max(1,this.canvas.clientWidth), h=Math.max(1,this.canvas.clientHeight);
    const dpr=Math.min(window.devicePixelRatio || 1,this.lowDetail?1.05:1.45,Math.sqrt(1900000/(w*h)));
    const px=Math.round(w*dpr), py=Math.round(h*dpr), aspect=w/h;
    if(this.canvas.width!==px || this.canvas.height!==py){ this.canvas.width=px; this.canvas.height=py; }
    gl.viewport(0,0,px,py);
    const { light,sun,fog,sky,ambient }=this.lighting;
    const tick=lowMotion?0:sim.time;
    gl.clearColor(fog[0],fog[1],fog[2],1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.sky);
    const k=this.skyU;
    gl.uniform3fv(k.uRight,camera.right); gl.uniform3fv(k.uUp,camera.up); gl.uniform3fv(k.uForward,camera.forward);
    gl.uniform3fv(k.uLight,light); gl.uniform3fv(k.uSun,sun); gl.uniform3fv(k.uFog,fog); gl.uniform3fv(k.uSky,sky);
    gl.uniform2f(k.uScreen,camera.tangent*aspect,camera.tangent); gl.uniform1f(k.uTime,tick);
    for (const slot of this.attrs) gl.disableVertexAttribArray(slot);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.quad); gl.enableVertexAttribArray(this.skyAttr);
    gl.vertexAttribPointer(this.skyAttr,2,gl.FLOAT,false,0,0); gl.drawArrays(gl.TRIANGLES,0,6);
    gl.disableVertexAttribArray(this.skyAttr);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.useProgram(this.scene);
    const u=this.sceneU;
    gl.uniformMatrix4fv(u.uView,false,cameraMatrix(camera,aspect));
    gl.uniform3fv(u.uEye,camera.eye); gl.uniform3fv(u.uLight,light); gl.uniform3fv(u.uSun,sun); gl.uniform3fv(u.uFog,fog);
    gl.uniform1f(u.uTime,tick); gl.uniform1f(u.uAmbient,ambient);
    this.drawMesh(this.static,this.staticCount); this.drawMesh(this.water,this.waterCount);
    const visible=[];
    this.batch.reset();
    for(const a of sim.actors) {
      if(a.fled) continue;
      const dx=a.x-camera.eye[0], dz=a.z-camera.eye[2];
      const depth=dx*camera.forward[0]+dz*camera.forward[2];
      if(!a.player && (depth < -4 || Math.abs(dx*camera.right[0]+dz*camera.right[2]) > depth*aspect*camera.tangent+5.5)) continue;
      visible.push(a);
      const d=Math.hypot(dx,dz)*(this.lowDetail?1.49:1);
      this.models.draw(a,walkHeight(a.x,a.z,sim.spec.kind),sim.spec.kind,d);
    }
    const shadow=shadowGeometry(visible,sim.spec.kind);
    gl.enable(gl.BLEND); gl.depthMask(false);
    this.upload(this.shadows,shadow,gl.DYNAMIC_DRAW); this.drawMesh(this.shadows,shadow.length/10);
    gl.depthMask(true); gl.disable(gl.BLEND);
    addArrows(this.batch,sim.arrows);
    this.upload(this.dynamic,this.batch.buffer(),gl.DYNAMIC_DRAW); this.drawMesh(this.dynamic,this.batch.length/10);
  }
}

/** Canvas fallback retains the same camera, terrain and mechanical simulation. */
export class CanvasBattleRenderer {
  constructor(canvas) { this.canvas=canvas; this.ctx=canvas.getContext('2d'); }
  init(spec) { this.lighting=battleLighting(spec.hour); }
  render(sim,camera) {
    const c=this.ctx;
    if(!c) return;
    const w=this.canvas.clientWidth || 1,h=this.canvas.clientHeight || 1;
    if(this.canvas.width!==w||this.canvas.height!==h) { this.canvas.width=w; this.canvas.height=h; }
    const { fog,sky }=this.lighting;
    const css=k=>`rgb(${k.map(v=>Math.round(v*255)).join(' ')})`;
    const horizon=h*.5-camera.pitch*h*.54/camera.tangent;
    const grad=c.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,css(sky)); grad.addColorStop(clampValue(horizon/h,.1,.9),css(fog)); grad.addColorStop(1,'#6b6842');
    c.fillStyle=grad; c.fillRect(0,0,w,h);
    const focal=h/(2*camera.tangent);
    const project=(x,y,z)=>{
      const p=[x-camera.eye[0],y-camera.eye[1],z-camera.eye[2]],depth=dot3(p,camera.forward);
      if(depth<.3)return null;
      return { x:w*.5+dot3(p,camera.right)*focal/depth, y:h*.5-dot3(p,camera.up)*focal/depth, depth, scale:focal/depth };
    };
    // Painter-sort terrain cells, walls and soldiers in one draw list.
    const drawList=[];
    const point=(x,z)=>[x,fieldHeight(x,z,sim.spec.kind),z];
    const poly=(world,color)=>{
      const p=world.map(v=>project(...v));
      if(p.some(v=>!v))return;
      drawList.push({d:p.reduce((m,v)=>m+v.depth,0)/p.length,paint(){
        c.fillStyle=color;c.beginPath();c.moveTo(p[0].x,p[0].y);
        for(let i=1;i<p.length;i++)c.lineTo(p[i].x,p[i].y);
        c.closePath();c.fill();
      }});
    };
    for(let z=-138;z<140;z+=8)for(let x=-138;x<140;x+=8){
      const shade= Math.sin(x*.195+z*.204)*.11+Math.sin(z*.204-x*.102)*.043+1;
      const dist=Math.hypot(x-camera.eye[0],z-camera.eye[2]);
      const murk=1-Math.exp(-dist*.0055);
      const water=sim.spec.kind==='raid'&&Math.abs(x-riverCenter(z))<4.7;
      const palette=(water?[.32,.43,.38]:[.39,.40,.235]).map((k,i)=>mixValue(k*shade,fog[i],murk));
      poly([point(x,z),point(x,z+8),point(x+8,z+8),point(x+8,z)],css(palette));
    }
    if(sim.spec.kind==='raid') {
      const {x,z,span,width,deck}=BRIDGE;
      poly([[x-span,deck,z-width],[x-span,deck,z+width],[x+span,deck,z+width],[x+span,deck,z-width]],'#7c6749');
    }
    if(sim.spec.kind==='siege') {
      const { front,back,half,gate,height }=KEEP;
      for(const [x,z,u,v] of [[-half,front,-gate,front],[gate,front,half,front],[-half,front,-half,back],[half,front,half,back],[-half,back,half,back]]){
        const span=Math.ceil(Math.hypot(u-x,v-z)/3);
        for(let i=0;i<span;i++){
          const A=mixValue(x,u,i/span), B=mixValue(z,v,i/span), C=mixValue(x,u,(i+1)/span), D=mixValue(z,v,(i+1)/span);
          const high=height+(i%2?.75:0);
          poly([[A,1.1,B],[A,1.1+high,B],[C,1.1+high,D],[C,1.1,D]],i%3===0?'#8e8067':'#7f735d');
        }
      }
    }
    for(const a of sim.actors){
      if(a.fled) continue;
      const y=walkHeight(a.x,a.z,sim.spec.kind), p=project(a.x,y,a.z);
      if(!p) continue;
      const fill=a.player?'#c4ae6e':a.side>0?'#a69b6f':'#a56b51';
      drawList.push({d:p.depth,paint(){
        const px=p.x, py=p.y, s=p.scale;
        c.fillStyle='#27281e89';c.beginPath();c.ellipse(px,py,s*.52,s*.14,0,0,Math.PI*2);c.fill();
        if(a.hp<=0){c.fillStyle=fill;c.fillRect(px-s*.49,py-s*.22,s*.98,s*.20);return;}
        const horse=a.mounted?1.04:0, swing=Math.sin(a.phase)*Math.min(1,a.speedNow/4);
        if(horse){c.fillStyle='#483327';c.fillRect(px-s*.53,py-s*1.31,s*1.04,s*.69);c.fillRect(px+s*.24,py-s*1.97,s*.32,s*.86);}
        c.fillStyle='#302c22';
        const base=py-horse*s;
        for(let n=-1;n<2;n+=2)c.fillRect(px+n*s*.18+s*.12*swing*n-s*.10,base-s*.75,s*.20,s*.71);
        c.fillStyle=fill;c.fillRect(px-s*.28,base-s*1.40,s*.56,s*.75);
        c.fillStyle='#adad9f';c.beginPath();c.ellipse(px,base-s*1.62,s*.19,s*.22,0,0,7);c.fill();
        c.fillStyle='#6a563a';c.fillRect(px-s*.49,base-s*1.23,s*.28,s*.50);
        c.strokeStyle='#dad4b5'; c.lineWidth=Math.max(1,s*.037);
        c.beginPath();c.moveTo(px+s*.36,base-s*1.11);
        c.lineTo(px+s*(a.attack?.25:.5),base-s*(a.attack?2.06:1.47));c.stroke();
      }});
    }
    drawList.sort((a,b)=>b.d-a.d);
    for(const job of drawList)job.paint();
    c.fillStyle='#1a1814bc';c.fillRect(w-132,h-22,132,22);c.fillStyle='#dac9a7';c.font='10px system-ui';c.fillText('COMPATIBILITY MODE',w-124,h-8);
  }
}