import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildParrot } from './parrot.js';

function barkTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#8b6b4c'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 1500; i++) {
    const v = Math.random(); g.strokeStyle = v > 0.6 ? `rgba(196,164,124,${v * 0.35})` : `rgba(56,38,24,${0.1 + v * 0.4})`;
    g.lineWidth = 0.6 + Math.random() * 2.4; const x = Math.random() * 1024, y = Math.random() * 256, l = 20 + Math.random() * 120;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + (Math.random() - 0.5) * 9, x + l * 0.7, y + (Math.random() - 0.5) * 9, x + l, y); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// 초점이 나간 숲 배경: 아주 작은 그림을 크게 늘려 만든다
function forest() {
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64; const g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 64); bg.addColorStop(0, '#eef6d2'); bg.addColorStop(0.55, '#cfe39d'); bg.addColorStop(1, '#8fb95e'); g.fillStyle = bg; g.fillRect(0, 0, 96, 64);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) { const x = r() * 96, y = r() * 64, d = 3 + r() * 13; const c = ['255,255,240', '170,205,100', '226,238,160', '120,170,80', '250,240,170'][Math.floor(r() * 5)]; const q = g.createRadialGradient(x, y, 0, x, y, d); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(0.7, `rgba(${c},.3)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, 96, 64); }
  const big = document.createElement('canvas'); big.width = 1024; big.height = 683; const b = big.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(cv, 0, 0, 1024, 683);
  const t = new THREE.CanvasTexture(big); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Stage {
  constructor(el, { onPick }) {
    this.el = el; this.onPick = onPick; this.birds = new Map(); this.order = []; this.clock = new THREE.Clock(); this.sel = null;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.quality = mobile ? 0.6 : 1;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.domElement.style.background = '#000'; // 깃 가장자리의 반투명 값으로 페이지 바탕이 비치지 않게 한다
    el.appendChild(r.domElement);
    const s = (this.scene = new THREE.Scene()); s.background = forest();
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.45; pm.dispose();
    s.add(new THREE.HemisphereLight('#f4fbff', '#7f9a4a', 1.0));
    const key = new THREE.DirectionalLight('#fff1d6', 2.7); key.position.set(3.5, 7, 6); key.castShadow = true;
    key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025; key.shadow.radius = 5; s.add(key, key.target); this.key = key;
    const rim = new THREE.DirectionalLight('#dff6c8', 1.5); rim.position.set(-5, 4, -6); s.add(rim);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    const c = (this.ctl = new OrbitControls(this.cam, r.domElement));
    c.enablePan = false; c.enableDamping = true; c.minPolarAngle = 0.7; c.maxPolarAngle = 1.95; c.rotateSpeed = 0.8;
    this.bark = barkTexture(); this.flock = new THREE.Group(); s.add(this.flock);
    this.fitW = 4; this.fitH = 3;
    // 누르기(고르기)와 끌기(돌려보기)를 구분한다
    let down = null; const ray = new THREE.Raycaster();
    r.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
      const b = r.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.cam);
      for (const [id, p] of this.birds) if (!p.box) p.box = null;
      const hit = ray.intersectObjects([...this.birds.values()].map((p) => p.root), true)[0];
      if (!hit) return;
      for (const [id, p] of this.birds) { let o = hit.object; while (o && o !== p.root) o = o.parent; if (o) { this.onPick(id); return; } }
    });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  setBirds(list) {
    const keep = new Set(list.map((b) => b.id));
    for (const [id, p] of this.birds) if (!keep.has(id)) { this.flock.remove(p.root); p.dispose(); this.birds.delete(id); }
    for (const b of list) {
      const old = this.birds.get(b.id);
      if (old && old.key === b.key) continue;
      if (old) { this.flock.remove(old.root); old.dispose(); }
      const p = buildParrot(b.look, this.quality); p.key = b.key; this.birds.set(b.id, p); this.flock.add(p.root);
      if (this.ready) p.flutter();
    }
    this.order = list.map((b) => b.id); this.ready = true; this.layout();
  }

  layout() {
    const ps = this.order.map((id) => this.birds.get(id)); if (!ps.length) return;
    const w = ps.map((p) => 1.2 * p.look.scale * Math.max(1, p.look.form.fat)); const total = w.reduce((a, b) => a + b, 0);
    let x = -total / 2;
    ps.forEach((p, i) => { p.root.position.x = x + w[i] / 2; x += w[i]; const m = (i - (ps.length - 1) / 2) / Math.max(1, ps.length - 1); p.root.rotation.y = ps.length === 1 ? 0.55 : -m * 0.9 + (ps.length % 2 && Math.abs(m) < 0.01 ? 0.42 : 0); });
    this.fitW = total + 0.5; this.top = Math.max(...ps.map((p) => p.height * p.look.scale));
    this.bottom = -Math.min(1.5, Math.max(...ps.map((p) => Math.max(0.35, p.drop * p.look.scale))));
    if (this.perch) { this.scene.remove(this.perch); this.perch.geometry.dispose(); }
    // 발 두께에 맞춰 가지를 만든다. 발은 y=0 위에 놓인다.
    const L = total / 2 + 9, pts = [];
    for (let i = 0; i <= 40; i++) pts.push(new THREE.Vector3(-L + (2 * L * i) / 40, 0, 0));
    const path = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(path, 240, 1, 18), P = geo.attributes.position;
    const rad = (px) => { let r = 0, ws = 0; ps.forEach((p) => { const d = 1 / (0.05 + Math.pow(px - p.root.position.x, 2)); r += 0.13 * p.look.scale * d; ws += d; }); return r / ws; };
    for (let i = 0; i < P.count; i++) { const px = P.getX(i), r = rad(px), near = Math.min(...ps.map((p) => Math.abs(px - p.root.position.x))); const k = r * (1 + 0.05 * Math.sin(px * 5 + P.getY(i) * 2) * Math.min(1, near)); P.setXYZ(i, px, P.getY(i) * k - r, P.getZ(i) * k); }
    geo.computeVertexNormals(); this.bark.repeat.set(L / 2.2, 1);
    this.perch = new THREE.Mesh(geo, this.perchMat ??= new THREE.MeshStandardMaterial({ map: this.bark, bumpMap: this.bark, bumpScale: 3, roughness: 0.95 })); this.perch.receiveShadow = true; this.perch.castShadow = true; this.scene.add(this.perch);
    const k = this.key.shadow.camera, e = Math.max(3, total / 2 + 1.2); k.left = -e; k.right = e; k.top = 4.5; k.bottom = -3; k.near = 1; k.far = 20; k.updateProjectionMatrix();
    this.frameCamera();
  }

  // 화면 위아래에 겹치는 버튼을 피해 새들이 꽉 차 보이도록 거리를 잡는다
  frameCamera() {
    const { clientWidth: W, clientHeight: H } = this.el; if (!W || !H || !this.top) return;
    const padT = H * 0.13, padB = Math.min(H * 0.26, 190), usable = Math.max(120, H - padT - padB);
    const tan = Math.tan((this.cam.fov * Math.PI) / 360), h = this.top - this.bottom;
    const d = Math.max((h / 2 / tan) * (H / usable), this.fitW / 2 / (tan * (W / H))) + 0.6;
    const perPx = (2 * tan * d) / H, cy = (this.top + this.bottom) / 2 - ((padB - padT) / 2) * perPx;
    const dir = this.cam.position.clone().sub(this.ctl.target); if (dir.lengthSq() < 0.01) dir.set(0, 0.06, 1); dir.normalize();
    this.ctl.target.set(0, cy, 0); this.cam.position.copy(this.ctl.target).addScaledVector(dir, d);
    this.ctl.minDistance = d * 0.35; this.ctl.maxDistance = d * 1.5; this.ctl.update();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.el; if (!w || !h) return;
    this.renderer.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.frameCamera();
  }
  resetView() { this.cam.position.set(0, 0.06, 1).add(this.ctl.target); this.frameCamera(); }
  frame(step) {
    const dt = step ?? Math.min(0.05, this.clock.getDelta()); this.t = (this.t ?? 0) + dt;
    for (const [id, p] of this.birds) { p.talk = this.levels?.(id) ?? 0; p.listening = !!this.listening; p.update(dt, this.t); }
    this.ctl.update(); this.renderer.render(this.scene, this.cam);
  }
  dispose() { this.renderer.setAnimationLoop(null); this.ro.disconnect(); for (const p of this.birds.values()) p.dispose(); this.ctl.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
