// =========================================================
// Workflash Automation – 3D automation scenes (one per page)
// Source file. The website loads the bundled, minified copy: js/scene3d.js
// Rebuild after editing (needs Node.js):
//   cd tools/scene3d && npm install && npm run build
// three.js itself is not bundled: it loads from jsDelivr (see the import below).
//
// Usage in HTML:  <div class="scene3d" data-scene="engine"> … </div>
// Scenes: engine, network, gears, globe, screens, levels, bars, rings, code, docs, helix, portal
// Each scene pauses when it is off-screen or the tab is hidden, and draws a
// single still frame for visitors who prefer reduced motion.
// =========================================================
// three.js comes from jsDelivr (pinned version, one minified ES module), so this file stays small.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/+esm';

const C = {
  cyan: 0x1bc8f5, blue: 0x0b5cff, indigo: 0x2a3bd6, violet: 0x8b6cff,
  green: 0x16c98d, white: 0xffffff, steel: 0x1c2f78, deep: 0x0b1a55, py: 0xffd43b,
};
const ADD = THREE.AdditiveBlending;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => innerWidth <= 900;
const asset = (p) => new URL('../' + p, import.meta.url).href;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- shared building blocks ----------
let glowTexture;
const glowTex = () => {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.16, 'rgba(255,255,255,.85)');
  r.addColorStop(0.42, 'rgba(255,255,255,.2)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
};

const glow = (color, size, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: ADD, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
};

const lineMat = (color, opacity = 0.6) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: ADD, depthWrite: false });

const edges = (geo, color = C.cyan, opacity = 0.7, angle = 20) => new THREE.LineSegments(new THREE.EdgesGeometry(geo, angle), lineMat(color, opacity));

const metal = (color = C.steel, emissive = C.deep, ei = 0.6, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, metalness: 0.75, roughness: 0.32, emissive, emissiveIntensity: ei }, extra));

const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

// a small HUD-style text tag that always faces the camera
const label = (text, { size = 0.26, color = '#CFF4FF', bg = 'rgba(6,16,58,.82)', border = 'rgba(27,200,245,.6)', dot = true } = {}) => {
  const font = '600 42px "JetBrains Mono", ui-monospace, Consolas, monospace';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const pad = dot ? 62 : 30;
  const w = Math.ceil(g.measureText(text).width) + pad + 28;
  c.width = w;
  c.height = 76;
  g.font = font;
  g.fillStyle = bg;
  g.strokeStyle = border;
  g.lineWidth = 3;
  roundRect(g, 2, 2, w - 4, 72, 16);
  g.fill();
  g.stroke();
  if (dot) {
    g.fillStyle = '#16C98D';
    g.beginPath();
    g.arc(32, 38, 8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, pad, 40);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.set((size * w) / 76, size, 1);
  return s;
};

const stars = (n, r, color = 0x7fb8ff, size = 0.06) => {
  n = small() ? Math.round(n * 0.5) : n;
  const p = new Float32Array(n * 3);
  const v = V();
  for (let i = 0; i < n; i++) {
    v.randomDirection().multiplyScalar(r * (0.35 + Math.random() * 0.65));
    p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glowTex(), transparent: true, opacity: 0.75, blending: ADD, depthWrite: false }));
};

const curveLine = (curve, color = C.blue, opacity = 0.4, n = 64) =>
  new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(n)), lineMat(color, opacity));

// glowing data packets that travel along curves
const dotGeo = new THREE.SphereGeometry(1, 12, 8);
const packets = (parent, curves, { per = 2, color = C.cyan, size = 0.3, speed = 0.3 } = {}) => {
  const list = [];
  curves.forEach((cv, i) => {
    for (let k = 0; k < per; k++) {
      const p = new THREE.Group();
      const s = glow(color, size);
      const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      d.scale.setScalar(size * 0.13);
      p.add(s, d);
      parent.add(p);
      list.push({ p, s, d, cv, o: k / per + i * 0.173, sp: speed * rand(0.8, 1.2) });
    }
  });
  return (t) => list.forEach((q) => {
    const u = (t * q.sp + q.o) % 1;
    q.p.position.copy(q.cv.getPointAt(u));
    const f = Math.sin(u * Math.PI);
    q.s.material.opacity = f;
    q.d.material.opacity = f;
  });
};

// gear outline with teeth, centre hole and lightening holes
const gearShape = (teeth, r, tooth = 0.17) => {
  const s = new THREE.Shape();
  const ri = r - tooth;
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [[ri, a], [r, a + step * 0.2], [r, a + step * 0.46], [ri, a + step * 0.66]];
    pts.forEach(([rr, aa], k) => {
      const x = Math.cos(aa) * rr, y = Math.sin(aa) * rr;
      if (i === 0 && k === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
    s.absarc(0, 0, ri, a + step * 0.66, a + step, false);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.2, 0, Math.PI * 2, true);
  s.holes.push(hole);
  if (r > 0.75) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const h = new THREE.Path();
      h.absarc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.15, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
  }
  return s;
};
const GEAR_K = 0.085; // radius per tooth, so meshing gears have equal teeth
const gear = (teeth, { depth = 0.26, color = C.steel, edge = C.cyan, ei = 0.55 } = {}) => {
  const r = teeth * GEAR_K;
  const geo = new THREE.ExtrudeGeometry(gearShape(teeth, r), { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2, curveSegments: 10 });
  geo.center();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, metal(color, C.deep, ei)), edges(geo, edge, 0.5, 30));
  g.userData.r = r;
  g.userData.teeth = teeth;
  return g;
};
// place gear b so it meshes with gear a at the given angle
const mesh2 = (a, b, angle) => {
  const d = a.userData.r + b.userData.r - 0.17;
  b.position.set(a.position.x + Math.cos(angle) * d, a.position.y + Math.sin(angle) * d, a.position.z);
};

// ---------- stage: renderer, camera, lights, loop ----------
class Stage {
  constructor(host) {
    this.host = host;
    const canvas = document.createElement('canvas');
    canvas.className = 'scene3d-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.scene.add(new THREE.AmbientLight(0x5a78d8, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 6, 8);
    const cy = new THREE.PointLight(C.cyan, 9, 30, 1);
    cy.position.set(-5, 3, 5);
    const bl = new THREE.PointLight(C.blue, 12, 30, 1);
    bl.position.set(5, -3, 4);
    const vi = new THREE.PointLight(C.violet, 6, 30, 1);
    vi.position.set(0, 5, -5);
    this.scene.add(key, cy, bl, vi);
    this.R = 3;
    this.y0 = 0;
    this.sx = 0;
    this.kick = 0;
    this.px = 0; this.py = 0; this.rx = 0; this.ry = 0; this.yaw = 0;
    this.visible = false;

    addEventListener('pointermove', (e) => {
      this.px = (e.clientX / innerWidth) * 2 - 1;
      this.py = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    // mouse users can drag the scene around, and click it for a pulse
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      drag = { x: e.clientX, yaw: this.yaw, moved: false };
      canvas.setPointerCapture(e.pointerId);
      host.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 3) drag.moved = true;
      this.yaw = drag.yaw + dx * 0.008;
    });
    const end = () => {
      if (drag && !drag.moved) this.kick = 1;
      drag = null;
      host.classList.remove('grabbing');
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('click', (e) => { if (e.pointerType && e.pointerType !== 'mouse') this.kick = 1; });

    new ResizeObserver(() => this.resize()).observe(host);
  }

  fit(R, y0 = 0, sx = 0) {
    this.R = R;
    this.y0 = y0;
    this.sx = sx;
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 2));
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    const t = Math.tan((cam.fov * Math.PI) / 360);
    const dist = (this.R * (small() ? 0.92 : 1.08)) / (t * Math.min(1, cam.aspect));
    cam.position.set(0, 0, dist);
    cam.lookAt(0, 0, 0);
    cam.far = dist + 40;
    cam.updateProjectionMatrix();
    this.root.position.y = -this.y0;
    this.root.position.x = cam.aspect > 1 ? this.R * this.sx : 0;
    this.scene.fog = new THREE.Fog(0x050c2a, dist - 1, dist + this.R * 2.6);
    if (REDUCED && this.update) this.frame(2.4, 0);
  }

  frame(t, dt) {
    this.ry += (this.px * 0.32 + this.yaw - this.ry) * 0.05;
    this.rx += (this.py * 0.16 - this.rx) * 0.05;
    this.root.rotation.set(this.rx, this.ry, 0);
    this.kick *= 0.93;
    this.root.scale.setScalar(1 + this.kick * 0.05);
    this.update(t, dt);
    this.renderer.render(this.scene, this.camera);
  }

  start(update) {
    this.update = update;
    const fpsEl = this.host.querySelector('[data-fps]');
    if (REDUCED) {
      this.ry = this.rx = 0;
      this.frame(2.4, 0);
      if (fpsEl) fpsEl.textContent = 'still frame';
      return;
    }
    const t0 = performance.now();
    let last = 0, frames = 0, fpsT = 0, raf = 0;
    const tick = () => {
      raf = 0;
      if (!this.visible || document.hidden) return;
      const t = (performance.now() - t0) / 1000;
      const dt = Math.min(0.05, t - last);
      last = t;
      this.frame(t, dt);
      frames++;
      if (fpsEl && t - fpsT > 1) {
        const f = Math.round(frames / (t - fpsT));
        fpsEl.textContent = f >= 30 ? f + ' fps · WebGL' : 'WebGL · adaptive';
        frames = 0;
        fpsT = t;
      }
      raf = requestAnimationFrame(tick);
    };
    const go = () => { if (!raf && this.visible && !document.hidden) raf = requestAnimationFrame(tick); };
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; go(); }, { rootMargin: '80px' }).observe(this.host);
    document.addEventListener('visibilitychange', go);
  }
}

// ---------- the scenes ----------
const SCENES = {
  // Home: the automation engine. Apps feed data into an AI core, wrapped in orbiting rings and gears.
  engine(st) {
    st.fit(4.25);
    const g = new THREE.Group();
    st.root.add(g);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 2), metal(0x0b2a8a, C.blue, 1.15, { metalness: 0.45, roughness: 0.22, flatShading: true }));
    const shell = edges(new THREE.IcosahedronGeometry(1.22, 1), C.cyan, 0.85, 1);
    const shell2 = edges(new THREE.DodecahedronGeometry(1.62, 0), C.violet, 0.4, 1);
    const halo = glow(C.cyan, 5.2, 0.5);
    const halo2 = glow(C.blue, 9, 0.32);
    g.add(halo2, core, shell, shell2, halo);

    const rings = [[2.2, 1.2, 0.25, C.cyan], [2.65, -0.55, 0.9, C.blue], [3.05, 0.35, -0.65, C.violet]].map(([r, rx, rz, col], i) => {
      const ring = new THREE.Group();
      ring.rotation.set(rx, 0, rz);
      ring.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 6, 220), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, blending: ADD, depthWrite: false })));
      const pk = [];
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Group();
        const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        d.scale.setScalar(0.05);
        p.add(glow(col === C.violet ? C.violet : C.cyan, 0.48), d);
        ring.add(p);
        pk.push(p);
      }
      g.add(ring);
      return { ring, pk, r, sp: 0.38 + i * 0.12, dir: i % 2 ? -1 : 1 };
    });

    const gA = gear(22, { depth: 0.22 });
    gA.position.set(2.5, -1.45, -3.2);
    const gB = gear(12, { depth: 0.22, color: 0x233a8f });
    mesh2(gA, gB, 2.2);
    g.add(gA, gB);

    const apps = ['CRM', 'WhatsApp', 'AI Agent', 'Sheets', 'Tally / ERP', 'Leads'];
    const sat = new THREE.Group();
    g.add(sat);
    const curves = [];
    const boxGeo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    const nodes = apps.map((name, i) => {
      const a = (i / apps.length) * Math.PI * 2 + 0.35;
      const pos = V(Math.cos(a) * 3.5, (i % 2 ? 0.75 : -0.75) + Math.sin(a) * 0.35, Math.sin(a) * 2.1);
      const node = new THREE.Group();
      node.position.copy(pos);
      const box = new THREE.Mesh(boxGeo, metal(0x0d1d5c, 0x0a2a9a, 0.8));
      const ed = edges(boxGeo, C.cyan, 0.95);
      const lb = label(name);
      lb.position.y = 0.5;
      node.add(glow(C.cyan, 1.1, 0.45), box, ed, lb);
      sat.add(node);
      const cv = new THREE.QuadraticBezierCurve3(pos.clone(), pos.clone().multiplyScalar(0.45).add(V(0, 1, 0)), V());
      sat.add(curveLine(cv, C.blue, 0.38));
      curves.push(cv);
      return { box, ed, s: rand(0.4, 0.9) };
    });
    const flow = packets(sat, curves, { per: 2, size: 0.3, speed: 0.34 });
    const field = stars(800, 15);
    st.scene.add(field);

    return (t, dt) => {
      core.rotation.set(t * 0.12, t * 0.25, 0);
      core.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04 + st.kick * 0.3);
      halo.material.opacity = 0.42 + Math.sin(t * 2.2) * 0.1 + st.kick * 0.5;
      shell.rotation.set(0, -t * 0.18, t * 0.08);
      shell2.rotation.set(t * 0.1, t * 0.06, 0);
      rings.forEach(({ ring, pk, r, sp, dir }) => {
        ring.rotation.y += dt * 0.06 * dir;
        pk.forEach((p, k) => {
          const a = t * sp * dir + k * 2.094;
          p.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        });
      });
      gA.rotation.z = t * 0.16;
      gB.rotation.z = -t * 0.16 * (22 / 12) + 0.13;
      sat.rotation.y = t * 0.07;
      nodes.forEach((n) => { n.box.rotation.set(t * n.s, t * n.s * 0.7, 0); n.ed.rotation.copy(n.box.rotation); });
      flow(t);
      field.rotation.y = t * 0.012;
    };
  },

  // Services: a live workflow graph. Leads → engines → systems → owner.
  network(st) {
    st.fit(4.15, 0, 0.14);
    const g = new THREE.Group();
    st.root.add(g);
    const layers = [['IndiaMART', 'Meta Ads', 'Website'], ['n8n', 'Python', 'AI Agent', 'Rules'], ['CRM', 'WhatsApp', 'Sheets', 'Tally'], ['Dashboard', 'Owner']];
    const X = [-3.3, -1.1, 1.1, 3.3];
    const cols = [C.cyan, C.blue, C.violet, C.green];
    const octa = new THREE.OctahedronGeometry(0.19, 0);
    const nodes = [];
    layers.forEach((names, li) => names.forEach((n, k) => {
      const pos = V(X[li], (k - (names.length - 1) / 2) * 1.12, rand(-0.8, 0.8));
      const node = new THREE.Group();
      node.position.copy(pos);
      const m = new THREE.Mesh(octa, metal(cols[li], cols[li], 0.85, { flatShading: true, metalness: 0.3 }));
      const lb = label(n, { size: 0.23 });
      lb.position.y = 0.42;
      node.add(glow(cols[li], 0.95, 0.6), m, lb);
      g.add(node);
      nodes.push({ m, li, pos, s: rand(0.8, 1.6) });
    }));
    const curves = [];
    for (let li = 0; li < 3; li++) {
      const A = nodes.filter((n) => n.li === li), B = nodes.filter((n) => n.li === li + 1);
      A.forEach((a, i) => {
        new Set([B[i % B.length], B[(i + 1) % B.length]]).forEach((b) => {
          const cv = new THREE.CubicBezierCurve3(a.pos, V(a.pos.x + 1, a.pos.y, a.pos.z), V(b.pos.x - 1, b.pos.y, b.pos.z), b.pos);
          g.add(curveLine(cv, C.blue, 0.42));
          curves.push(cv);
        });
      });
    }
    const flow = packets(g, curves, { per: 1, size: 0.28, speed: 0.42 });
    const grid = new THREE.GridHelper(16, 32, C.blue, 0x18307a);
    grid.position.y = -2.7;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    st.root.add(grid);
    const field = stars(500, 14);
    st.scene.add(field);
    return (t) => {
      g.rotation.y = Math.sin(t * 0.22) * 0.38;
      nodes.forEach((n, i) => { n.m.rotation.set(0, t * n.s + i, 0); });
      flow(t);
      field.rotation.y = t * 0.01;
    };
  },

  // Automation page: a gear train drives a conveyor. Boxes go in manual, come out automated.
  gears(st) {
    st.fit(4.15, 0.1, 0.04);
    const g = new THREE.Group();
    g.rotation.set(0.12, -0.32, 0);
    st.root.add(g);
    const g1 = gear(20);
    g1.position.set(-0.9, 1.05, -0.4);
    const g2 = gear(11, { color: 0x233a8f });
    mesh2(g1, g2, -0.35);
    const g3 = gear(14, { color: 0x1a2f80 });
    mesh2(g1, g3, 2.6);
    g.add(g1, g2, g3);

    const beltY = -1.75;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.14, 1.3), metal(0x0c1a4d, 0x050f33, 0.6, { roughness: 0.5 }));
    belt.position.y = beltY;
    g.add(belt, edges(belt.geometry, C.blue, 0.45).translateY(beltY));
    [-4.2, 4.2].forEach((x) => {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 20), metal(0x2a3f99, C.deep, 0.4));
      roll.rotation.x = Math.PI / 2;
      roll.position.set(x, beltY, 0);
      g.add(roll);
    });
    const dashGeo = new THREE.BoxGeometry(0.28, 0.01, 1.1);
    const dashes = Array.from({ length: 18 }, () => {
      const d = new THREE.Mesh(dashGeo, new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.35, blending: ADD, depthWrite: false }));
      d.position.y = beltY + 0.08;
      g.add(d);
      return d;
    });
    // scanner arch where the automation happens
    const arch = new THREE.Group();
    arch.position.set(0.4, beltY + 0.45, 0);
    arch.rotation.y = Math.PI / 2;
    const archRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 12, 64, Math.PI), metal(C.cyan, C.cyan, 0.9, { metalness: 0.2 }));
    const scanGlow = glow(C.cyan, 2.6, 0.5);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.95), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.12, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
    sheet.position.y = 0.45;
    arch.add(archRing, scanGlow, sheet);
    g.add(arch);
    const lbIn = label('manual input', { size: 0.22, dot: false, color: '#9FB0DD' });
    lbIn.position.set(-3, beltY + 1.05, 0);
    const lbOut = label('automated ✓', { size: 0.22 });
    lbOut.position.set(3.1, beltY + 1.05, 0);
    g.add(lbIn, lbOut);

    const boxGeo = new THREE.BoxGeometry(0.44, 0.44, 0.44);
    const cold = metal(0x2a3355, 0x0a0f22, 0.2, { metalness: 0.5, roughness: 0.6 });
    const hot = metal(0x0b3aa8, C.cyan, 0.95, { metalness: 0.3, roughness: 0.25 });
    const boxes = Array.from({ length: 7 }, (_, i) => {
      const b = new THREE.Group();
      const m = new THREE.Mesh(boxGeo, cold);
      const e = edges(boxGeo, 0x6f80b3, 0.6);
      const gl = glow(C.cyan, 1, 0);
      b.add(gl, m, e);
      g.add(b);
      return { b, m, e, gl, o: i / 7 };
    });
    const field = stars(450, 13);
    st.scene.add(field);
    const L = 8;
    return (t) => {
      g1.rotation.z = t * 0.3;
      g2.rotation.z = -t * 0.3 * (20 / 11) + 0.2;
      g3.rotation.z = -t * 0.3 * (20 / 14) + 0.1;
      const v = 0.07;
      dashes.forEach((d, i) => { d.position.x = (((t * v + i / dashes.length) % 1) * L) - L / 2; });
      let near = 0;
      boxes.forEach((q) => {
        const x = (((t * v + q.o) % 1) * L) - L / 2;
        q.b.position.set(x, beltY + 0.3, 0);
        q.b.rotation.y = x * 0.25;
        const done = x > 0.4;
        q.m.material = done ? hot : cold;
        q.e.material.color.setHex(done ? C.cyan : 0x6f80b3);
        q.gl.material.opacity = done ? 0.55 : 0;
        near = Math.max(near, 1 - Math.min(1, Math.abs(x - 0.4) / 0.7));
      });
      scanGlow.material.opacity = 0.35 + near * 0.6 + st.kick * 0.4;
      sheet.material.opacity = 0.08 + near * 0.22;
      field.rotation.y = t * 0.01;
    };
  },

  // Industries: a connected globe with one hub per industry.
  globe(st) {
    st.fit(3.25);
    const g = new THREE.Group();
    g.rotation.z = 0.28;
    st.root.add(g);
    const R = 2.05;
    const n = small() ? 1100 : 1900;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      p.set([Math.cos(a) * r * R, y * R, Math.sin(a) * r * R], i * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const dots = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x69b4ff, size: 0.05, map: glowTex(), transparent: true, opacity: 0.9, blending: ADD, depthWrite: false }));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), metal(0x06123f, 0x04103a, 0.6, { metalness: 0.3, roughness: 0.7 }));
    g.add(ball, dots, glow(C.blue, 7.5, 0.28));
    [-0.6, -0.2, 0.2, 0.6].forEach((y) => {
      const rr = Math.sqrt(1 - y * y) * R * 1.004;
      const c = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.004, 4, 120), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.25, blending: ADD, depthWrite: false }));
      c.rotation.x = Math.PI / 2;
      c.position.y = y * R;
      g.add(c);
    });
    const hubs = [['Manufacturing', 22, 10], ['Trading', 8, 55], ['Real Estate', 35, 100], ['Education', -12, 150], ['Clinics', 50, 200], ['Retail & D2C', -30, 250], ['Services', 12, 305]];
    const pos = hubs.map(([name, lat, lon]) => {
      const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
      const v = V(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)).multiplyScalar(R);
      const hub = new THREE.Group();
      hub.position.copy(v);
      const lb = label(name, { size: 0.22 });
      lb.position.copy(v.clone().normalize().multiplyScalar(0.42));
      hub.add(glow(C.cyan, 0.9, 0.95), lb);
      const spike = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), v.clone().normalize().multiplyScalar(0.3)]), lineMat(C.cyan, 0.9));
      hub.add(spike);
      g.add(hub);
      return v;
    });
    const curves = [];
    pos.forEach((a, i) => [1, 3].forEach((k) => {
      const b = pos[(i + k) % pos.length];
      const mid = a.clone().add(b).normalize().multiplyScalar(R * 1.5);
      const cv = new THREE.QuadraticBezierCurve3(a, mid, b);
      g.add(curveLine(cv, C.cyan, 0.35));
      curves.push(cv);
    }));
    const flow = packets(g, curves, { per: 1, size: 0.26, speed: 0.3 });
    const orbit = new THREE.Group();
    orbit.rotation.set(1.2, 0, 0.4);
    orbit.add(new THREE.Mesh(new THREE.TorusGeometry(3, 0.008, 4, 200), new THREE.MeshBasicMaterial({ color: C.violet, transparent: true, opacity: 0.45, blending: ADD, depthWrite: false })));
    const sat = glow(C.violet, 0.5);
    orbit.add(sat);
    st.root.add(orbit);
    const field = stars(600, 15);
    st.scene.add(field);
    return (t) => {
      g.rotation.y = t * 0.12;
      flow(t);
      sat.position.set(Math.cos(t * 0.5) * 3, Math.sin(t * 0.5) * 3, 0);
      field.rotation.y = -t * 0.01;
    };
  },

  // Projects: the real dashboards, floating as live screens.
  screens(st) {
    st.fit(3.3);
    const g = new THREE.Group();
    st.root.add(g);
    const shots = [['sales-crm', 'Sales CRM'], ['delegation-system', 'Delegation'], ['smart-inventory', 'Inventory'], ['attendance-system', 'Attendance']];
    const W = 3.05, H = (W * 427) / 1100;
    const place = [[-1.05, 1.15, 0.2, 0.32], [1.2, 0.45, -0.7, -0.3], [-1.25, -0.55, -1.0, 0.28], [0.95, -1.3, 0.45, -0.22]];
    const ph = document.createElement('canvas');
    ph.width = 220; ph.height = 86;
    const pg = ph.getContext('2d');
    pg.fillStyle = '#0a1440';
    pg.fillRect(0, 0, 220, 86);
    pg.strokeStyle = 'rgba(27,200,245,.25)';
    for (let x = 0; x < 220; x += 20) { pg.beginPath(); pg.moveTo(x, 0); pg.lineTo(x, 86); pg.stroke(); }
    const loader = new THREE.TextureLoader();
    const planeGeo = new THREE.PlaneGeometry(W, H);
    const backGeo = new THREE.PlaneGeometry(W + 0.12, H + 0.12);
    const panels = shots.map(([file, name], i) => {
      const [x, y, z, ry] = place[i];
      const p = new THREE.Group();
      p.position.set(x, y, z);
      p.rotation.set(-0.04, ry, 0);
      p.userData.y = y;
      const tex = new THREE.CanvasTexture(ph);
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      loader.load(asset(`assets/projects/${file}.webp`), (tx) => {
        tx.colorSpace = THREE.SRGBColorSpace;
        tx.anisotropy = 4;
        mat.map = tx;
        mat.needsUpdate = true;
      });
      const back = new THREE.Mesh(backGeo, new THREE.MeshBasicMaterial({ color: 0x0a1a5a }));
      back.position.z = -0.012;
      const screen = new THREE.Mesh(planeGeo, mat);
      const frame = edges(backGeo, C.cyan, 0.85);
      frame.position.z = -0.006;
      const lb = label(name + ' · live', { size: 0.2 });
      lb.position.set(-W / 2 + 0.75, H / 2 + 0.2, 0.05);
      const gl = glow(C.blue, 4.2, 0.3);
      gl.position.z = -0.3;
      p.add(gl, back, screen, frame, lb);
      g.add(p);
      return p;
    });
    const field = stars(600, 14);
    st.scene.add(field);
    return (t) => {
      g.rotation.y = Math.sin(t * 0.28) * 0.26;
      panels.forEach((p, i) => { p.position.y = p.userData.y + Math.sin(t * 0.9 + i * 1.7) * 0.08; });
      field.rotation.y = t * 0.012;
    };
  },

  // Pricing: five rising platforms, Level 1 to Level 5, with an orb climbing them.
  levels(st) {
    st.fit(4.2, 0.15, -0.03);
    const g = new THREE.Group();
    g.rotation.set(0.18, -0.25, 0);
    st.root.add(g);
    const names = ['Digital Basics', 'Connected', 'Data-Driven', 'AI-Powered', 'Autonomous'];
    const hex = new THREE.CylinderGeometry(0.78, 0.86, 0.22, 6);
    const pillarGeo = new THREE.CylinderGeometry(0.62, 0.62, 1, 6, 1, true);
    const col = new THREE.Color();
    const pads = names.map((n, i) => {
      col.setHex(C.cyan).lerp(new THREE.Color(C.violet), i / 4);
      const p = new THREE.Group();
      const y = -1.7 + i * 0.85;
      p.position.set(-3 + i * 1.5, y, i % 2 ? -0.5 : 0.35);
      const m = new THREE.Mesh(hex, metal(0x0d1d5c, col.getHex(), 0.45));
      const e = edges(hex, col.getHex(), 0.9);
      const h = y + 2.9;
      const pillar = new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({ color: col.getHex(), transparent: true, opacity: 0.08, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
      pillar.scale.y = h;
      pillar.position.y = -h / 2 - 0.11;
      const lb = label(`L${i + 1} · ${n}`, { size: 0.22 });
      lb.position.y = 0.55;
      p.add(pillar, m, e, glow(col.getHex(), 1.6, 0.35), lb);
      g.add(p);
      return { p, m, e };
    });
    const orb = new THREE.Group();
    const od = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    od.scale.setScalar(0.09);
    orb.add(glow(C.cyan, 0.9), od);
    g.add(orb);
    const grid = new THREE.GridHelper(16, 32, C.blue, 0x18307a);
    grid.position.y = -2.9;
    grid.material.transparent = true;
    grid.material.opacity = 0.22;
    g.add(grid);
    const field = stars(500, 14);
    st.scene.add(field);
    const a = V(), b = V();
    return (t) => {
      pads.forEach(({ m, e }, i) => { m.rotation.y = t * 0.2 + i; e.rotation.y = m.rotation.y; });
      const s = t * 0.75;
      const i = Math.floor(s) % 5, u = s % 1;
      if (i < 4) {
        a.copy(pads[i].p.position).setY(pads[i].p.position.y + 0.25);
        b.copy(pads[i + 1].p.position).setY(pads[i + 1].p.position.y + 0.25);
        orb.position.lerpVectors(a, b, u);
        orb.position.y += Math.sin(u * Math.PI) * 0.9;
        orb.scale.setScalar(1);
      } else {
        orb.position.copy(pads[4].p.position).setY(pads[4].p.position.y + 0.25 + u * 0.6);
        orb.scale.setScalar(1 - u);
      }
      field.rotation.y = t * 0.01;
    };
  },

  // ROI: a 3D savings chart whose bars keep growing.
  bars(st) {
    st.fit(3.75, -0.1);
    const g = new THREE.Group();
    g.rotation.set(0.42, -0.62, 0);
    st.root.add(g);
    const geo = new THREE.BoxGeometry(0.42, 1, 0.42);
    geo.translate(0, 0.5, 0);
    const cols = 7, rows = 4;
    const col = new THREE.Color();
    const bars = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        col.setHex(C.blue).lerp(new THREE.Color(C.cyan), i / (cols - 1));
        const m = new THREE.Mesh(geo, metal(col.getHex(), col.getHex(), 0.35 + j * 0.05, { metalness: 0.4, roughness: 0.3 }));
        m.position.set((i - (cols - 1) / 2) * 0.62, -1.6, (j - (rows - 1) / 2) * 0.62);
        const e = edges(geo, C.cyan, 0.35);
        e.position.copy(m.position);
        g.add(m, e);
        bars.push({ m, e, i, j });
      }
    }
    const grid = new THREE.GridHelper(7, 14, C.blue, 0x18307a);
    grid.position.y = -1.6;
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    g.add(grid);
    const pts = Array.from({ length: cols }, () => V());
    const lineGeo = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().setY(0.01 * Math.random()))).getPoints(60));
    const trend = new THREE.Line(lineGeo, lineMat(C.green, 0.95));
    g.add(trend);
    const head = glow(C.green, 0.8);
    g.add(head);
    const tag = label('₹ saved / year ↑', { size: 0.26 });
    tag.position.set(0.2, 1.75, 0.8);
    g.add(tag);
    const field = stars(450, 13);
    st.scene.add(field);
    const curve = new THREE.CatmullRomCurve3(pts);
    return (t) => {
      bars.forEach(({ m, e, i, j }) => {
        const h = 0.35 + i * 0.36 + Math.sin(t * 1.3 + i * 0.7 + j * 0.9) * 0.22 + j * 0.06;
        m.scale.y = h;
        e.scale.y = h;
        if (j === rows - 1) pts[i].set(m.position.x, m.position.y + h + 0.45, m.position.z + 0.5);
      });
      const arr = lineGeo.attributes.position;
      curve.points = pts;
      for (let k = 0; k < arr.count; k++) {
        const p = curve.getPoint(k / (arr.count - 1));
        arr.setXYZ(k, p.x, p.y, p.z);
      }
      arr.needsUpdate = true;
      head.position.copy(curve.getPoint((t * 0.25) % 1));
      field.rotation.y = t * 0.01;
    };
  },

  // Readiness score: a gyroscope around a live score gauge.
  rings(st) {
    st.fit(2.95);
    const g = new THREE.Group();
    st.root.add(g);
    const gy = [[2.45, C.blue], [2.05, C.cyan], [1.68, C.violet]].map(([r, c]) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 10, 160), metal(c, c, 0.7, { metalness: 0.5 }));
      g.add(m);
      return m;
    });
    const seg = 48;
    const segGeo = new THREE.BoxGeometry(0.07, 0.24, 0.05);
    const on = new THREE.MeshBasicMaterial({ color: C.cyan, toneMapped: false });
    const off = new THREE.MeshBasicMaterial({ color: 0x1a2a6b });
    const ticks = Array.from({ length: seg }, (_, i) => {
      const a = Math.PI / 2 - (i / seg) * Math.PI * 2;
      const m = new THREE.Mesh(segGeo, off);
      m.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
      m.rotation.z = a - Math.PI / 2;
      g.add(m);
      return m;
    });
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 160;
    const cg = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const score = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    score.scale.set(1.5, 0.94, 1);
    g.add(glow(C.blue, 4, 0.35), score);
    let shown = -1;
    const draw = (v) => {
      cg.clearRect(0, 0, 256, 160);
      cg.textAlign = 'center';
      cg.fillStyle = '#ffffff';
      cg.font = '700 84px Sora, Inter, sans-serif';
      cg.fillText(String(v), 128, 92);
      cg.fillStyle = '#7FE3FF';
      cg.font = '600 22px "JetBrains Mono", monospace';
      cg.fillText('READINESS / 100', 128, 132);
      tex.needsUpdate = true;
    };
    const field = stars(500, 13);
    st.scene.add(field);
    return (t) => {
      gy[0].rotation.set(t * 0.35, t * 0.2, 0);
      gy[1].rotation.set(0, t * 0.45, t * 0.15);
      gy[2].rotation.set(t * 0.5, 0, t * 0.3);
      const cyc = t % 6;
      const p = cyc < 3 ? 0.82 * (1 - Math.pow(1 - cyc / 3, 3)) : cyc < 5.4 ? 0.82 : 0.82 * (1 - (cyc - 5.4) / 0.6);
      const lit = Math.round(p * seg);
      ticks.forEach((m, i) => { m.material = i < lit ? on : off; });
      const v = Math.round(p * 100);
      if (v !== shown) { shown = v; draw(v); }
      field.rotation.y = t * 0.01;
    };
  },

  // Python lab: a data cube that processes in waves.
  code(st) {
    st.fit(3.55, 0, 0.04);
    const g = new THREE.Group();
    g.rotation.x = 0.45;
    st.root.add(g);
    const N = 6, gap = 0.42, half = ((N - 1) * gap) / 2;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), metal(0xffffff, 0x000000, 0, { metalness: 0.35, roughness: 0.3 }), N * N * N);
    const cells = [];
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
      const p = V(x * gap - half, y * gap - half, z * gap - half);
      cells.push({ p, d: p.length() });
    }
    g.add(inst, edges(new THREE.BoxGeometry(2.75, 2.75, 2.75), C.cyan, 0.5), glow(C.blue, 6, 0.3));
    const tokens = ['import pandas as pd', 'df.groupby("source")', 'model.fit(X, y)', '>>> done in 0.8s', 'leads.to_excel()'];
    const tk = tokens.map((s, i) => {
      const lb = label(s, { size: 0.21, dot: i === 3, color: i === 3 ? '#9AF5CF' : '#CFF4FF' });
      g.add(lb);
      return lb;
    });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(), c = new THREE.Color();
    const cDark = new THREE.Color(0x13245e), cBlue = new THREE.Color(C.blue), cCyan = new THREE.Color(C.cyan), cPy = new THREE.Color(C.py);
    const field = stars(450, 13);
    st.scene.add(field);
    return (t) => {
      g.rotation.y = t * 0.22;
      cells.forEach((cl, i) => {
        const w = Math.sin(t * 2.1 - cl.d * 1.9) * 0.5 + 0.5;
        sc.setScalar(0.55 + w * 0.55);
        m4.compose(cl.p, q, sc);
        inst.setMatrixAt(i, m4);
        c.copy(cDark).lerp(w > 0.85 ? cPy : w > 0.5 ? cCyan : cBlue, w);
        inst.setColorAt(i, c);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      tk.forEach((lb, i) => {
        const a = t * 0.3 + (i / tk.length) * Math.PI * 2;
        lb.position.set(Math.cos(a) * 2.45, Math.sin(a * 1.3 + i) * 1.1, Math.sin(a) * 2.45);
      });
      field.rotation.y = t * 0.01;
    };
  },

  // Free checklist: the guide itself, ticking itself off.
  docs(st) {
    st.fit(2.75);
    const g = new THREE.Group();
    g.rotation.set(0.05, -0.38, 0.06);
    st.root.add(g);
    const tasks = ['Lead capture & assignment', 'Payment reminders', 'Daily MIS on WhatsApp', 'Attendance & leave', 'Invoice generation', 'Stock alerts', 'Follow-up sequences'];
    const W = 512, H = 700;
    const make = (ticked, dim) => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const x = c.getContext('2d');
      const grd = x.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, dim ? '#0c1a52' : '#11226a');
      grd.addColorStop(1, '#070f38');
      x.fillStyle = grd;
      roundRect(x, 0, 0, W, H, 28);
      x.fill();
      x.strokeStyle = 'rgba(27,200,245,.7)';
      x.lineWidth = 4;
      x.stroke();
      x.fillStyle = '#1BC8F5';
      x.font = '600 22px "JetBrains Mono", monospace';
      x.fillText('WORKFLASH · FREE GUIDE', 40, 62);
      x.fillStyle = '#ffffff';
      x.font = '700 40px Sora, Inter, sans-serif';
      x.fillText('SME Automation', 40, 120);
      x.fillText('Checklist', 40, 166);
      tasks.forEach((tx, i) => {
        const y = 230 + i * 62;
        x.strokeStyle = 'rgba(160,190,255,.55)';
        x.lineWidth = 3;
        roundRect(x, 40, y - 22, 34, 34, 8);
        x.stroke();
        if (i < ticked) {
          x.fillStyle = '#16C98D';
          roundRect(x, 40, y - 22, 34, 34, 8);
          x.fill();
          x.strokeStyle = '#ffffff';
          x.lineWidth = 5;
          x.beginPath(); x.moveTo(48, y - 5); x.lineTo(55, y + 3); x.lineTo(67, y - 12); x.stroke();
        }
        x.fillStyle = i < ticked ? '#CFF4FF' : '#8FA3D6';
        x.font = '500 26px Inter, sans-serif';
        x.fillText(tx, 92, y + 4);
      });
      x.fillStyle = '#6F80B3';
      x.font = '500 20px "JetBrains Mono", monospace';
      x.fillText('28 tasks · 7 departments', 40, H - 40);
      return c;
    };
    const geo = new THREE.PlaneGeometry(2.1, 2.1 * (H / W));
    const sheets = [[-0.55, 0.25, -0.7, 0.16, 7], [0.42, -0.12, -0.35, -0.1, 7], [0, 0, 0, 0, 0]].map(([x, y, z, rz, tick], i) => {
      const tex = new THREE.CanvasTexture(make(tick, i < 2));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, opacity: i < 2 ? 0.55 : 1 }));
      m.position.set(x, y, z);
      m.rotation.z = rz;
      g.add(m);
      return { m, tex };
    });
    g.add(glow(C.blue, 6, 0.3).translateZ(-0.9));
    const sparks = Array.from({ length: 6 }, (_, i) => {
      const s = glow(i % 2 ? C.green : C.cyan, 0.45);
      g.add(s);
      return s;
    });
    const front = sheets[2];
    let shown = -1;
    const field = stars(450, 13);
    st.scene.add(field);
    return (t) => {
      const n = Math.floor((t * 1.1) % (tasks.length + 3));
      const k = Math.min(n, tasks.length);
      if (k !== shown) {
        shown = k;
        front.tex.image = make(k, false);
        front.tex.needsUpdate = true;
      }
      g.position.y = Math.sin(t * 0.8) * 0.08;
      sparks.forEach((s, i) => {
        const a = t * 0.5 + (i / 6) * Math.PI * 2;
        s.position.set(Math.cos(a) * 1.9, Math.sin(a * 1.4) * 1.7, Math.sin(a) * 0.9 + 0.3);
      });
      field.rotation.y = t * 0.01;
    };
  },

  // About: the Workflash DNA. Problem (2019) → founded (2021) → today.
  helix(st) {
    st.fit(3.9, 0, 0.05);
    const outer = new THREE.Group();
    outer.rotation.z = -0.55;
    st.root.add(outer);
    const g = new THREE.Group();
    outer.add(g);
    const N = 46, H = 6.4;
    const ball = new THREE.SphereGeometry(0.075, 12, 8);
    const mA = metal(C.cyan, C.cyan, 0.9, { metalness: 0.2 }), mB = metal(C.blue, C.blue, 0.9, { metalness: 0.2 });
    const rung = [];
    for (let i = 0; i < N; i++) {
      const y = (i / (N - 1) - 0.5) * H, a = i * 0.36;
      const pa = V(Math.cos(a) * 0.95, y, Math.sin(a) * 0.95), pb = V(Math.cos(a + Math.PI) * 0.95, y, Math.sin(a + Math.PI) * 0.95);
      const A = new THREE.Mesh(ball, mA), B = new THREE.Mesh(ball, mB);
      A.position.copy(pa);
      B.position.copy(pb);
      g.add(A, B);
      if (i % 2 === 0) rung.push(pa, pb);
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rung), lineMat(C.violet, 0.45)));
    const marks = [['2019 · the problem', 7], ['2021 · Workflash founded', 23], ['Today · autonomous', 40]];
    const tags = marks.map(([text, i]) => {
      const lb = label(text, { size: 0.24 });
      outer.add(lb);
      return { lb, y: (i / (N - 1) - 0.5) * H };
    });
    const runner = glow(C.cyan, 0.8);
    g.add(runner, glow(C.blue, 7, 0.22));
    const field = stars(600, 14);
    st.scene.add(field);
    return (t) => {
      g.rotation.y = t * 0.4;
      tags.forEach(({ lb, y }) => lb.position.set(1.55, y, 0.3));
      const u = (t * 0.12) % 1, y = (u - 0.5) * H, a = (u * (N - 1)) * 0.36;
      runner.position.set(Math.cos(a) * 0.95, y, Math.sin(a) * 0.95);
      field.rotation.y = t * 0.01;
    };
  },

  // Contact: a portal that pulls your message in.
  portal(st) {
    st.fit(2.95);
    const g = new THREE.Group();
    g.rotation.y = -0.38;
    st.root.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.08, 16, 120), metal(C.cyan, C.cyan, 0.85, { metalness: 0.35 }));
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.014, 6, 160), new THREE.MeshBasicMaterial({ color: C.violet, transparent: true, opacity: 0.7, blending: ADD, depthWrite: false }));
    const n = small() ? 600 : 1100;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * 1.75, a = Math.random() * Math.PI * 2 + r * 2.2;
      p.set([Math.cos(a) * r, Math.sin(a) * r, rand(-0.08, 0.08)], i * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const swirl = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x7fd8ff, size: 0.05, map: glowTex(), transparent: true, opacity: 0.85, blending: ADD, depthWrite: false }));
    g.add(glow(C.blue, 6, 0.4), ring, ring2, swirl, glow(C.cyan, 1.6, 0.9));
    const envGeo = new THREE.BoxGeometry(0.42, 0.28, 0.02);
    const envs = Array.from({ length: 6 }, (_, i) => {
      const e = new THREE.Group();
      e.add(new THREE.Mesh(envGeo, metal(0x0d1d5c, C.blue, 0.6)), edges(envGeo, C.cyan, 0.95), glow(C.cyan, 0.7, 0.6));
      const a = (i / 6) * Math.PI * 2;
      const start = V(Math.cos(a) * 4.6, Math.sin(a) * 2.6, rand(1.2, 2.6));
      const cv = new THREE.QuadraticBezierCurve3(start, V(Math.cos(a + 1) * 2.4, Math.sin(a + 1) * 1.6, 1.4), V(0, 0, 0));
      g.add(e);
      return { e, cv, o: i / 6 };
    });
    const field = stars(600, 14);
    st.scene.add(field);
    return (t) => {
      swirl.rotation.z = -t * 0.6;
      ring.rotation.z = t * 0.2;
      ring2.rotation.set(Math.sin(t * 0.4) * 0.3, Math.cos(t * 0.3) * 0.3, t * 0.1);
      envs.forEach(({ e, cv, o }) => {
        const u = (t * 0.16 + o) % 1;
        e.position.copy(cv.getPoint(u));
        e.lookAt(cv.getPoint(Math.min(1, u + 0.02)));
        e.scale.setScalar(Math.max(0.05, 1 - Math.pow(u, 3)));
      });
      field.rotation.y = t * 0.01;
    };
  },
};

// ---------- boot ----------
const boot = async () => {
  const hosts = [...document.querySelectorAll('[data-scene]')];
  if (!hosts.length) return;
  try { await Promise.race([document.fonts && document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* fonts are optional */ }
  hosts.forEach((host) => {
    const make = SCENES[host.dataset.scene];
    if (!make || host.dataset.ready) return;
    host.dataset.ready = '1';
    let st;
    try { st = new Stage(host); } catch (e) { host.classList.add('no-webgl'); return; }
    try {
      st.start(make(st));
      requestAnimationFrame(() => host.classList.add('is-live'));
    } catch (e) {
      host.classList.add('no-webgl');
      if (window.console) console.warn('3D scene failed', e);
    }
  });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
