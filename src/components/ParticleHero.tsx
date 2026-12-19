import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';

const MODEL_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261115_071021_742152ba-5554-4270-9dc5-286bcff36a1a.glb';
const TOTAL = 66000;
const CANDIDATES = 330000;
const SCALE = 2.8;
const YOFF = -0.68;
const W = 0.215;
const CLEAR = 0.028;

interface ParticleHeroProps {
  visible: boolean;
  onEnter: () => void;
}

export function ParticleHero({ visible, onEnter }: ParticleHeroProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGSVGElement | null>(null);
  const counterRef = useRef<HTMLSpanElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const loaderRef = useRef<HTMLDivElement | null>(null);
  const visibleRef = useRef(visible);
  const [phase, setPhase] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    const counter = counterRef.current;
    const label = labelRef.current;
    const loaderEl = loaderRef.current;
    if (!stage || !ring || !counter || !label || !loaderEl) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let rafId = 0;

    // SVG ring: 96 dots on radius 92, clockwise from 12 o'clock
    const NS = 'http://www.w3.org/2000/svg';
    ring.innerHTML = '';
    const ringDots: SVGCircleElement[] = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2 - Math.PI / 2;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', (92 * Math.cos(a)).toFixed(2));
      c.setAttribute('cy', (92 * Math.sin(a)).toFixed(2));
      c.setAttribute('r', '1.6');
      ring.appendChild(c);
      ringDots.push(c);
    }

    const setProgress = (p: number) => {
      const clamped = Math.max(0, Math.min(1, p));
      const n = Math.round(clamped * 100);
      counter.textContent = String(n).padStart(3, '0');
      loaderEl.setAttribute('aria-valuenow', String(n));
      for (let i = 0; i < 96; i++) {
        if (i / 96 < clamped) ringDots[i].setAttribute('data-on', '');
        else ringDots[i].removeAttribute('data-on');
      }
    };
    setProgress(0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    } catch {
      counter.textContent = 'WebGL';
      counter.style.fontSize = '18px';
      label.textContent = 'Click below to enter';
      setPhase('ready');
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 1);
    stage.innerHTML = '';
    stage.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const target = new THREE.Vector3(0, -0.15, 0);

    const bustUniforms = {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uSize: { value: 26 * dpr },
      uGlint: { value: -9 },
      uShine: { value: 99 },
      uHead: { value: new THREE.Vector2(0, 0) },
      uLight: { value: new THREE.Vector3(-1.4, 1.2, 1.6) },
      uRingCenter: { value: new THREE.Vector3(0, -0.15, 0) },
      uRingRadius: { value: 0.5 },
      uInk: { value: new THREE.Color('#c0c0c5') },
      uBlue: { value: new THREE.Color('#9a9aa6') },
      uCream: { value: new THREE.Color('#f2f2f5') },
    };

    const bustVert = /* glsl */ `
uniform float uTime,uAssemble,uSize,uGlint,uShine,uRingRadius;
uniform vec2 uHead; uniform vec3 uLight,uRingCenter;
attribute vec3 aNorm; attribute float aRand,aPart; attribute vec2 aShade;
varying float vBright,vAlpha,vShine,vGlint,vLens;
void main(){
  vec3 home0=position; vec3 n=aNorm;
  float head=smoothstep(-1.3,-0.6,home0.y);
  float ay=uHead.x*(0.25+0.75*head); float ax=uHead.y*head;
  vec3 p=home0-vec3(0.,-1.,0.); vec3 nn=n;
  float ca=cos(ay),sa=sin(ay);
  p=vec3(ca*p.x+sa*p.z,p.y,-sa*p.x+ca*p.z);
  nn=vec3(ca*nn.x+sa*nn.z,nn.y,-sa*nn.x+ca*nn.z);
  float cb=cos(ax),sb=sin(ax);
  p=vec3(p.x,cb*p.y-sb*p.z,sb*p.y+cb*p.z);
  nn=vec3(nn.x,cb*nn.y-sb*nn.z,sb*nn.y+cb*nn.z);
  p+=vec3(0.,-1.,0.);
  vec3 home=p;
  p+=nn*sin(uTime*1.4+aRand*60.)*0.006;
  float r2=fract(sin(aRand*91.7)*43758.5453);
  float t=clamp((uAssemble-aRand*0.45)/0.55,0.,1.);
  float e=t<0.5?4.*t*t*t:1.-pow(-2.*t+2.,3.)/2.;
  float ang=aRand*6.28318530718;
  float rr=uRingRadius*(1.+(r2-0.5)*0.06);
  vec3 start=vec3(uRingCenter.x+cos(ang)*rr,uRingCenter.y+sin(ang)*rr,uRingCenter.z);
  vec3 pos=mix(start,home,e)+vec3(sin(aRand*40.+uTime*0.3),cos(aRand*31.),0.9+r2*1.4)*sin(e*3.14159265)*0.45;
  vec3 toL=uLight-pos;
  float lit=max(dot(nn,normalize(toL)),0.)/(1.+dot(toL,toL)*0.32);
  float key=max(dot(nn,normalize(vec3(-0.5,0.6,0.7))),0.);
  vec4 mv=modelViewMatrix*vec4(pos,1.);
  float facing=normalize(normalMatrix*nn).z;
  float rim=pow(1.-abs(facing),3.);
  float b=0.3+key*0.22+lit*1.5+rim*0.14;
  b*=mix(0.55,1.,smoothstep(-0.3,0.25,facing));
  b*=1.+aShade.x*(aShade.x>0.?0.7:0.5);
  b+=aShade.y*(0.26+key*0.3);
  if(aPart>0.5) b*=0.9;
  if(aPart>1.5) b*=0.78;
  if(aPart>2.5) b*=0.7;
  b*=0.7+r2*0.5;
  float g=0.0;
  if(aPart>0.5) g=smoothstep(0.09,0.,abs(home0.x*2.8-uGlint));
  b+=g*1.2;
  float band=home.y-home0.x*0.5-uShine;
  float shine=exp(-band*band*4.);
  b+=shine*1.3;
  vBright=b; vAlpha=mix(0.75,1.,e); vShine=shine; vGlint=g; vLens=aPart>2.5?1.:0.;
  gl_PointSize=uSize*(0.45+r2*r2*1.3)*(1.+shine*0.6)/max(0.001,-mv.z);
  gl_Position=projectionMatrix*mv;
}`;

    const bustFrag = /* glsl */ `
uniform vec3 uInk,uBlue,uCream;
varying float vBright,vAlpha,vShine,vGlint,vLens;
void main(){
  vec2 pc=gl_PointCoord-0.5; float r=length(pc)*2.;
  if(r>1.) discard;
  float a=exp(-16.*r*r)*vAlpha;
  vec3 ink=uInk;
  ink=mix(ink,uCream,vShine*0.6);
  ink=mix(ink,uBlue,vLens*0.6);
  ink=mix(ink,uBlue,vGlint*0.7);
  gl_FragColor=vec4(ink*vBright*a,1.);
}`;

    const lightUniforms = { uOn: { value: 0 }, uDpr: { value: dpr } };
    const lightVert = /* glsl */ `
uniform float uOn,uDpr;
varying float vOn;
void main(){
  vOn=uOn;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_PointSize=240.*uDpr*uOn/max(0.001,-mv.z);
  gl_Position=projectionMatrix*mv;
}`;
    const lightFrag = /* glsl */ `
uniform float uOn; varying float vOn;
void main(){
  vec2 pc=gl_PointCoord-0.5; float r=length(pc)*2.;
  if(r>1.) discard;
  float core=smoothstep(0.14,0.08,r);
  float glow=exp(-4.*r)*0.45+exp(-12.*r)*0.7;
  float a=(core+glow)*vOn;
  gl_FragColor=vec4(vec3(1.)*a,1.);
}`;

    const dustUniforms = { uTime: { value: 0 }, uOn: { value: 0 }, uDpr: { value: dpr }, uInk: bustUniforms.uInk };
    const dustVert = /* glsl */ `
uniform float uTime,uDpr; attribute float aRand;
varying float vB;
void main(){
  vec3 p=position;
  float speed=0.03+aRand*0.05;
  p.y=-6.+mod(p.y+6.+uTime*speed,12.);
  p.x+=sin(uTime*0.2+aRand*40.)*0.15;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_PointSize=22.*uDpr*(0.5+aRand)/max(0.001,-mv.z);
  vB=(0.1+aRand*0.18);
  gl_Position=projectionMatrix*mv;
}`;
    const dustFrag = /* glsl */ `
uniform float uOn; varying float vB;
void main(){
  vec2 pc=gl_PointCoord-0.5; float r=length(pc)*2.;
  if(r>1.) discard;
  float a=exp(-16.*r*r)*vB*uOn;
  gl_FragColor=vec4(vec3(0.753,0.753,0.773)*a,1.);
}`;

    let lightSpr: THREE.Points | null = null;
    let started = false;
    const clock = new THREE.Clock();

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      const dist = Math.max(2.35 / Math.tan(Math.PI / 12), 1.7 / (Math.tan(Math.PI / 12) * camera.aspect));
      camera.position.set(0, -0.15, dist);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const px = (2 * dist * Math.tan(Math.PI / 12)) / h;
      bustUniforms.uRingRadius.value = 92 * px;
    };
    window.addEventListener('resize', resize);

    const makePoints = (
      geo: THREE.BufferGeometry,
      vert: string,
      frag: string,
      uniforms: Record<string, THREE.IUniform>
    ) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, m);
      pts.frustumCulled = false;
      return pts;
    };

    const lightPos = new THREE.Vector3(-1.4, 1.2, 1.6);
    const lightTarget = new THREE.Vector3(-1.4, 1.2, 1.6);
    const headCur = new THREE.Vector2(0, 0);
    const headTarget = new THREE.Vector2(0, 0);
    let lightOn = 0;
    let dustOn = 0;
    let pointerActive = false;
    let pointerIsTouch = false;
    let lastTouch = 0;
    let glintNext = 4.6;
    let glintStart = -1;
    let glintMin = -0.6;
    let glintMax = 0.6;
    let readySet = false;

    const ease = (cur: number, tgt: number, dt: number, rate: number) => cur + (tgt - cur) * (1 - Math.exp(-dt * rate));

    const pointerRay = (clientX: number, clientY: number) => {
      const ndc = new THREE.Vector3((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1, 0.5);
      ndc.unproject(camera);
      const dir = ndc.sub(camera.position).normalize();
      const t = (2.6 - camera.position.z) / dir.z;
      return camera.position.clone().add(dir.multiplyScalar(t));
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!visibleRef.current) return;
      pointerActive = true;
      pointerIsTouch = e.pointerType === 'touch';
      if (pointerIsTouch) lastTouch = performance.now();
      lightTarget.copy(pointerRay(e.clientX, e.clientY));
      headTarget.set(0.5 * lightTarget.x, 0.18 * lightTarget.y);
    };
    const onPointerLeave = () => {
      pointerActive = false;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerMove);
    window.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointercancel', onPointerLeave);

    const frame = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(frame);
      if (!started || !visibleRef.current || document.hidden) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const assemble = reduced ? 1 : Math.min(1, t / 2.6);
      bustUniforms.uAssemble.value = assemble;
      if (!reduced) bustUniforms.uTime.value = t;

      if (!readySet && assemble > 0.55) {
        readySet = true;
        setPhase('ready');
      }

      const nowMs = performance.now();
      let active = pointerActive;
      if (pointerIsTouch && nowMs - lastTouch > 1500) active = false;

      if (active) {
        if (reduced) {
          lightPos.copy(lightTarget);
          headCur.set(headTarget.x, -headTarget.y);
        } else {
          lightPos.lerp(lightTarget, 1 - Math.exp(-dt * 5));
          headCur.lerp(new THREE.Vector2(headTarget.x, -headTarget.y), 1 - Math.exp(-dt * 3));
        }
      } else {
        const tx = 1.9 * Math.sin(0.45 * t);
        const ty = 0.5 + 0.8 * Math.cos(0.33 * t);
        lightTarget.set(tx, ty, 2.6);
        if (reduced) {
          lightPos.copy(lightTarget);
          headCur.set(0, 0);
        } else {
          lightPos.lerp(lightTarget, 1 - Math.exp(-dt * 5));
          headCur.lerp(new THREE.Vector2(0.35 * Math.sin(0.45 * t), -0.12 * Math.cos(0.33 * t)), 1 - Math.exp(-dt * 1.5));
        }
      }

      if (reduced) {
        lightOn = 1;
        dustOn = 1;
      } else {
        lightOn = ease(lightOn, Math.min(1, 1.6 * assemble), dt, 4);
        dustOn = ease(dustOn, 1, dt, 0.8);
      }

      lightUniforms.uOn.value = lightOn;
      dustUniforms.uOn.value = dustOn;
      bustUniforms.uLight.value.copy(lightPos);
      bustUniforms.uHead.value.copy(headCur);
      if (lightSpr) lightSpr.position.copy(lightPos);
      dustUniforms.uTime.value = t;

      if (!reduced && t >= 2.34 && t <= 4.54) {
        const s = (t - 2.34) / 2.2;
        bustUniforms.uShine.value = 2.8 - (1 - (1 - s) * (1 - s)) * 7.4;
      } else {
        bustUniforms.uShine.value = 99;
      }

      if (!reduced) {
        if (glintStart < 0 && t >= glintNext) glintStart = t;
        if (glintStart >= 0) {
          const g = (t - glintStart) / 0.9;
          if (g <= 1) bustUniforms.uGlint.value = glintMin + (glintMax - glintMin) * g;
          else {
            bustUniforms.uGlint.value = -9;
            glintStart = -1;
            glintNext += 4.2;
          }
        }
      }

      renderer.render(scene, camera);
    };

    const loadModel = async () => {
      const res = await fetch(MODEL_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const len = Number(res.headers.get('Content-Length')) || 0;
      if (!res.body) {
        const buf = await res.arrayBuffer();
        setProgress(1);
        return await new Promise<any>((ok, err) => new GLTFLoader().parse(buf, '', ok, err));
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        bytes += value.length;
        setProgress(len ? bytes / len : Math.min(0.95, bytes / 1.5e6));
      }
      setProgress(1);
      const buf = new Uint8Array(bytes);
      let off = 0;
      for (const c of chunks) {
        buf.set(c, off);
        off += c.length;
      }
      return await new Promise<any>((ok, err) => new GLTFLoader().parse(buf.buffer, '', ok, err));
    };

    const buildDots = (gltf: { scene: THREE.Object3D }) => {
      let mesh: THREE.Mesh | null = null;
      gltf.scene.traverse((o) => {
        if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
      });
      if (!mesh) throw new Error('No mesh found');
      const targetMesh = mesh as THREE.Mesh;
      gltf.scene.updateMatrixWorld(true);
      const geo = targetMesh.geometry.clone();
      geo.applyMatrix4(targetMesh.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const sampler = new MeshSurfaceSampler(new THREE.Mesh(geo)).build();

      const cpos = new Float32Array(CANDIDATES * 3);
      const cnorm = new Float32Array(CANDIDATES * 3);
      const tp = new THREE.Vector3();
      const tn = new THREE.Vector3();
      for (let i = 0; i < CANDIDATES; i++) {
        sampler.sample(tp, tn);
        cpos[i * 3] = tp.x;
        cpos[i * 3 + 1] = tp.y;
        cpos[i * 3 + 2] = tp.z;
        cnorm[i * 3] = tn.x;
        cnorm[i * 3 + 1] = tn.y;
        cnorm[i * 3 + 2] = tn.z;
      }

      // Leaf candidates
      const isLeaf = new Uint8Array(CANDIDATES);
      const leafIdx: number[] = [];
      for (let i = 0; i < CANDIDATES; i++) {
        const x = cpos[i * 3];
        const y = cpos[i * 3 + 1];
        const z = cpos[i * 3 + 2];
        if (x > 0.13 && y > 0.6 && (x - 0.02) * (x - 0.02) + (z + 0.06) * (z + 0.06) > 0.035) {
          isLeaf[i] = 1;
          leafIdx.push(i);
        }
      }
      const leafKeptN = Math.floor(leafIdx.length * 0.6);

      // Voxel cap
      const CELL = 0.022;
      const vox = new Map<number, number>();
      const vkey = (x: number, y: number, z: number) => {
        const ix = Math.floor((x + 10) / CELL);
        const iy = Math.floor((y + 10) / CELL);
        const iz = Math.floor((z + 10) / CELL);
        return (ix * 1024 + iy) * 1024 + iz;
      };
      for (let i = 0; i < CANDIDATES; i++) {
        const k = vkey(cpos[i * 3], cpos[i * 3 + 1], cpos[i * 3 + 2]);
        vox.set(k, (vox.get(k) || 0) + 1);
      }
      const counts = Array.from(vox.values());
      const maxC = Math.max(...counts);
      const bustNeeded = TOTAL - 3110 - leafKeptN;
      const needTotal = 1.8 * bustNeeded;
      let cap = 1;
      let lo = 1;
      let hi = maxC;
      const totalAt = (c: number) => {
        let s = 0;
        for (const c2 of counts) s += Math.min(c2, c);
        return s;
      };
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (totalAt(mid) >= needTotal) {
          cap = mid;
          hi = mid - 1;
        } else lo = mid + 1;
      }

      const vox2 = new Map<number, number>();
      const pool: number[] = [];
      for (let i = 0; i < CANDIDATES && pool.length < bustNeeded + CANDIDATES; i++) {
        if (isLeaf[i]) continue;
        const k = vkey(cpos[i * 3], cpos[i * 3 + 1], cpos[i * 3 + 2]);
        const c = vox2.get(k) || 0;
        if (c < cap) {
          vox2.set(k, c + 1);
          pool.push(i);
        }
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      const bustIdx = pool.slice(0, bustNeeded);
      const leafKept = leafIdx.slice(0, leafKeptN);

      // Visor height map
      const HX0 = -0.32;
      const HY0 = 0.2;
      const HC = 0.01;
      const HNX = 64;
      const HNY = 25;
      const hmap = new Float32Array(HNX * HNY).fill(-Infinity);
      for (let i = 0; i < CANDIDATES; i++) {
        const x = cpos[i * 3];
        const y = cpos[i * 3 + 1];
        const z = cpos[i * 3 + 2];
        if (cnorm[i * 3 + 2] < 0.2) continue;
        if (x < HX0 || x >= HX0 + HNX * HC || y < HY0 || y >= HY0 + HNY * HC) continue;
        const cx = ((x - HX0) / HC) | 0;
        const cy = ((y - HY0) / HC) | 0;
        const idx = cy * HNX + cx;
        if (z > hmap[idx]) hmap[idx] = z;
      }
      const faceAt = (x: number, y: number) => {
        const cx = Math.round((x - HX0) / HC);
        const cy = Math.round((y - HY0) / HC);
        let m = -Infinity;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const gx = cx + dx;
            const gy = cy + dy;
            if (gx < 0 || gy < 0 || gx >= HNX || gy >= HNY) continue;
            const v = hmap[gy * HNX + gx];
            if (v > m) m = v;
          }
        }
        return m;
      };
      const topY = (x: number) => 0.378 - 0.022 * (x / W) * (x / W);
      const lowY = (x: number) => 0.282 + 0.032 * Math.exp(-((x / 0.034) ** 2)) + 0.026 * (x / W) ** 4;
      let front = -Infinity;
      for (let x = -0.06; x <= 0.0601; x += 0.01) {
        for (let y = 0.3; y <= 0.3601; y += 0.01) {
          const f = faceAt(x, y);
          if (f > front) front = f;
        }
      }
      if (!Number.isFinite(front)) front = 0.42;
      front += CLEAR;
      let wrap = Infinity;
      for (let x = -W; x <= W + 1e-9; x += 0.01) {
        if (Math.abs(x) < 0.05) continue;
        let need = -Infinity;
        const y0 = lowY(x);
        const y1 = topY(x);
        for (let y = y0; y <= y1 + 1e-9; y += 0.005) {
          const f = faceAt(x, y);
          if (f > need) need = f;
        }
        if (!Number.isFinite(need)) continue;
        const wv = (front - need - 0.7 * CLEAR) / (x * x);
        if (wv < wrap && wv > 0) wrap = wv;
      }
      if (!Number.isFinite(wrap) || wrap <= 0) wrap = 2.4;
      const vnorm = (x: number) => {
        const l = Math.hypot(2 * wrap * x, 1);
        return [(2 * wrap * x) / l, 0, 1 / l] as const;
      };

      const dots: Array<[number, number, number, number, number, number, number]> = [];
      const jit = (a: number) => (Math.random() - 0.5) * a;
      for (let i = 0; i < 950; i++) {
        const x = -W + Math.random() * 2 * W;
        const y = topY(x) - Math.random() * Math.random() * 0.016;
        const z = front - wrap * x * x + 0.004;
        const n = vnorm(x);
        dots.push([x + jit(0.004), y + jit(0.004), z + jit(0.002), n[0], n[1], n[2], 2]);
      }
      for (let i = 0; i < 380; i++) {
        const x = -W + Math.random() * 2 * W;
        const y = lowY(x) + jit(0.004);
        const z = front - wrap * x * x + 0.002 + jit(0.002);
        const n = vnorm(x);
        dots.push([x + jit(0.004), y, z, n[0], n[1], n[2], 2]);
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 70; i++) {
          const x = s * W + jit(0.002);
          const y = lowY(s * W) + Math.random() * (topY(s * W) - lowY(s * W));
          const z = front - wrap * W * W + jit(0.004);
          const n = vnorm(s * W);
          dots.push([x, y, z, n[0], n[1], n[2], 2]);
        }
      }
      for (let i = 0; i < 1500; i++) {
        const x = -W + Math.random() * 2 * W;
        const y = lowY(x) + Math.random() * (topY(x) - lowY(x));
        const z = front - wrap * x * x + jit(0.004);
        const n = vnorm(x);
        dots.push([x + jit(0.003), y + jit(0.003), z, n[0], n[1], n[2], 3]);
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 70; i++) {
          const t = Math.random();
          const x = s * (W + 0.03 * t);
          const y = topY(s * W) - 0.008 + jit(0.003);
          const z = front - wrap * W * W - 0.15 * t;
          const n = vnorm(s * W);
          dots.push([x, y, z, n[0], n[1], n[2], 2]);
        }
      }

      for (const i of leafKept) {
        dots.push([cpos[i * 3], cpos[i * 3 + 1], cpos[i * 3 + 2], cnorm[i * 3], cnorm[i * 3 + 1], cnorm[i * 3 + 2], 1]);
      }
      for (const i of bustIdx) {
        dots.push([cpos[i * 3], cpos[i * 3 + 1], cpos[i * 3 + 2], cnorm[i * 3], cnorm[i * 3 + 1], cnorm[i * 3 + 2], 0]);
      }
      const count = Math.min(dots.length, TOTAL);

      // Ridge & thin shading
      const half = CANDIDATES >> 1;
      const R = 0.03;
      const INV = 1 / R;
      const grid = new Map<number, number[]>();
      const gkey = (x: number, y: number, z: number) =>
        (Math.floor(x * INV) * 4096 + Math.floor(y * INV)) * 4096 + Math.floor(z * INV);
      for (let i = 0; i < half; i++) {
        const k = gkey(cpos[i * 3], cpos[i * 3 + 1], cpos[i * 3 + 2]);
        let a = grid.get(k);
        if (!a) {
          a = [];
          grid.set(k, a);
        }
        a.push(i);
      }
      const ridges = new Float32Array(count);
      const thins = new Float32Array(count);
      const cts = new Float32Array(count);
      for (let d = 0; d < count; d++) {
        const dot = dots[d];
        const bx = Math.floor(dot[0] * INV);
        const by = Math.floor(dot[1] * INV);
        const bz = Math.floor(dot[2] * INV);
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const a = grid.get(((bx + dx) * 4096 + (by + dy)) * 4096 + (bz + dz));
              if (!a) continue;
              for (const i of a) {
                const ox = cpos[i * 3] - dot[0];
                const oy = cpos[i * 3 + 1] - dot[1];
                const oz = cpos[i * 3 + 2] - dot[2];
                if (ox * ox + oy * oy + oz * oz > R * R) continue;
                sx += ox;
                sy += oy;
                sz += oz;
                n++;
              }
            }
          }
        }
        if (n > 0) {
          ridges[d] = -((sx / n) * dot[3] + (sy / n) * dot[4] + (sz / n) * dot[5]) / R;
          cts[d] = n;
        }
      }
      const absR = Float32Array.from(ridges, Math.abs).sort();
      const p90 = absR[Math.floor(count * 0.9)] || 1;
      const sortedC = Float32Array.from(cts).sort();
      const medC = sortedC[Math.floor(count / 2)] || 1;
      for (let d = 0; d < count; d++) {
        ridges[d] = Math.max(-1, Math.min(1, ridges[d] / (p90 || 1)));
        thins[d] = Math.max(0, Math.min(1, 1 - cts[d] / (0.55 * medC)));
      }

      const pos = new Float32Array(count * 3);
      const norm = new Float32Array(count * 3);
      const rand = new Float32Array(count);
      const part = new Float32Array(count);
      const shade = new Float32Array(count * 2);
      let minX = Infinity;
      let maxX = -Infinity;
      for (let d = 0; d < count; d++) {
        const dot = dots[d];
        const wx = dot[0] * SCALE;
        const wy = dot[1] * SCALE + YOFF;
        const wz = dot[2] * SCALE;
        pos[d * 3] = wx;
        pos[d * 3 + 1] = wy;
        pos[d * 3 + 2] = wz;
        norm[d * 3] = dot[3];
        norm[d * 3 + 1] = dot[4];
        norm[d * 3 + 2] = dot[5];
        rand[d] = Math.random();
        part[d] = dot[6];
        shade[d * 2] = ridges[d];
        shade[d * 2 + 1] = thins[d];
        if (dot[6] > 0.5) {
          if (wx < minX) minX = wx;
          if (wx > maxX) maxX = wx;
        }
      }
      if (Number.isFinite(minX) && Number.isFinite(maxX)) {
        glintMin = minX - 0.15;
        glintMax = maxX + 0.15;
      }
      return { pos, norm, rand, part, shade, count };
    };

    const buildScene = (data: ReturnType<typeof buildDots>) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
      geo.setAttribute('aNorm', new THREE.BufferAttribute(data.norm, 3));
      geo.setAttribute('aRand', new THREE.BufferAttribute(data.rand, 1));
      geo.setAttribute('aPart', new THREE.BufferAttribute(data.part, 1));
      geo.setAttribute('aShade', new THREE.BufferAttribute(data.shade, 2));
      scene.add(makePoints(geo, bustVert, bustFrag, bustUniforms));

      const lgeo = new THREE.BufferGeometry();
      lgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
      lightSpr = makePoints(lgeo, lightVert, lightFrag, lightUniforms);
      scene.add(lightSpr);

      const N = 900;
      const dpos = new Float32Array(N * 3);
      const drand = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        dpos[i * 3] = -9 + Math.random() * 18;
        dpos[i * 3 + 1] = -6 + Math.random() * 12;
        dpos[i * 3 + 2] = -6 + Math.random() * 8;
        drand[i] = Math.random();
      }
      const dgeo = new THREE.BufferGeometry();
      dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
      dgeo.setAttribute('aRand', new THREE.BufferAttribute(drand, 1));
      scene.add(makePoints(dgeo, dustVert, dustFrag, dustUniforms));
    };

    rafId = requestAnimationFrame(frame);

    (async () => {
      try {
        const gltf = await loadModel();
        if (disposed) return;
        const data = buildDots(gltf);
        if (disposed) return;
        buildScene(data);
        resize();
        if (reduced) {
          bustUniforms.uAssemble.value = 1;
          lightOn = 1;
          dustOn = 1;
          lightUniforms.uOn.value = 1;
          dustUniforms.uOn.value = 1;
          setPhase('ready');
          readySet = true;
          started = true;
          clock.getDelta();
          renderer.render(scene, camera);
        } else {
          setProgress(1);
          setTimeout(() => {
            if (disposed) return;
            started = true;
            clock.start();
          }, 380);
        }
      } catch (err) {
        if (disposed) return;
        counter.textContent = 'Ready';
        counter.style.fontSize = '18px';
        label.textContent = 'Model unavailable offline';
        setPhase('ready');
        console.warn('3D model load notice:', err);
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointercancel', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
    };
  }, []);

  return (
    <main className={`br-hero-page${visible ? '' : ' is-closed'}`} data-phase={phase} aria-hidden={!visible}>
      <div className="stage" ref={stageRef} data-testid="particle-stage" aria-hidden="true" />
      <div
        className="loader"
        ref={loaderRef}
        role="progressbar"
        aria-label="Loading the dots"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
      >
        <svg ref={ringRef} viewBox="-110 -110 220 220" width="220" height="220" aria-hidden="true" />
        <span className="counter" ref={counterRef}>
          000
        </span>
        <span className="label" ref={labelRef}>
          66,000 dots
        </span>
      </div>
      <span className="logo">Noa.</span>
      <h1 className="name">“From a scattered brief, something ordered grows.”</h1>
      <p className="tagline">BriefReady turns vague requests into clear briefs.</p>
      <button type="button" className="cta" onClick={onEnter}>
        Open BriefReady &rarr;
      </button>
    </main>
  );
}
