// Podgląd 3D kompletu: studio z miękkim światłem z góry, tkanina z połyskiem i fakturą siatki, cienie od fałd.
import * as THREE from './vendor/three.module.min.js';
import { buildShirt, buildShorts, buildSocks, DEG, clamp, SLEEVE_TEX_LEN, COLLAR_NU } from './kitgeo.js';
import { KitPainter, makeCanvas, knitTile, ribTile, loadFonts } from './kitpaint.js';
import { mix, BLACK } from './kitdata.js';

const FOV = 26;
const PRESETS = {
  full: { ty: -17, h: 186, w: 108 },
  shirt: { ty: 33, h: 84, w: 100 },
  shorts: { ty: -20, h: 54, w: 60 },
  socks: { ty: -71, h: 58, w: 52 },
};
// układ wąski (telefon): pasek przycisków pod podglądem, więc bez zapasu na dole
const PRESETS_COMPACT = { full: { ty: -10.5, h: 176, w: 100 } };
// widok na strefę: obrót stroju (rad) i kadr
export const ZONE_VIEW = {
  chest: { yaw: 0, preset: 'shirt' }, sleeveL: { yaw: -1.05, preset: 'shirt' }, leaguePatch: { yaw: 1.2, preset: 'shirt' },
  back: { yaw: Math.PI, preset: 'shirt' }, nape: { yaw: Math.PI, preset: 'shirt' }, shorts: { yaw: 0.38, preset: 'shorts' }, shortsBack: { yaw: Math.PI - 0.38, preset: 'shorts' },
  socks: { yaw: 0.2, preset: 'socks' }, name: { yaw: Math.PI, preset: 'shirt' }, number: { yaw: Math.PI, preset: 'shirt' },
};
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class KitViewer {
  static async create(host, opts) { await loadFonts(); return new KitViewer(host, opts); }

  /** embedded (gra): palec w pionie przewija stronę, kółko myszy nie przybliża, pętla rysowania staje po usunięciu widoku z ekranu. */
  constructor(host, { onZone, onHover, onRotate, onDetach, onLost, reducedMotion = false, embedded = false } = {}) {
    this.embedded = embedded; this.onDetach = onDetach; this.onLost = onLost;
    this.host = host; this.onZone = onZone; this.onHover = onHover; this.onRotate = onRotate;
    const R = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.NeutralToneMapping;
    R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(R.domElement);
    R.domElement.setAttribute('aria-hidden', 'true');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 10, 3000);
    this.kitGroup = new THREE.Group();
    this.scene.add(this.kitGroup);
    this.setupEnvironment(); this.setupLights(); this.setupFloor();
    this.q = Math.min(screen.width, screen.height) < 700 ? 0.75 : 1;
    this.compactMq = matchMedia('(max-width: 900px)');
    this.painter = new KitPainter(this.q);
    this.setupTextures(); this.setupMaterials();
    this.meshes = { torso: null, sleeves: [], collar: null, shorts: [], socks: [] };
    for (const g of buildShorts()) this.addMesh('shorts', g, this.mat.shorts);
    for (const g of buildSocks()) this.addMesh('socks', g, this.mat.socks);
    this.preset = 'full';
    this.cur = { yaw: reducedMotion ? -0.32 : -1.25, pitch: 5 * DEG, dist: 520, ty: this.presetFor('full').ty };
    this.goal = { ...this.cur, yaw: -0.32 };
    this.spin = false; this.dirty = true; this.last = performance.now();
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this.bindPointer();
    this.sizeObserver = new ResizeObserver(() => this.resize()); this.sizeObserver.observe(host);
    this.resize();
    if (reducedMotion) this.cur.dist = this.goal.dist;
    this.tick = this.tick.bind(this);
    this.lost = (e) => { e.preventDefault(); this.onLost?.(); };
    if (embedded) R.domElement.addEventListener('webglcontextlost', this.lost);
    this.running = true;
    requestAnimationFrame(this.tick);
  }

  /** Wznawia pętlę po ponownym wstawieniu widoku; rysuje od razu, żeby nie było pustej klatki. */
  resume() {
    if (this.disposed) return;
    this.resize(); this.applyView(); this.renderer.render(this.scene, this.camera); this.dirty = true;
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this.tick); }
  }
  /** Zwalnia pamięć karty graficznej (tekstury, siatki, kontekst). */
  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.running = false; this.sizeObserver.disconnect();
    const R = this.renderer; R.domElement.removeEventListener('webglcontextlost', this.lost);
    this.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } });
    for (const s of this.shirtCache?.values() ?? []) for (const g of [s.torso, s.collar, ...s.sleeves]) g.dispose();
    for (const t of [...Object.values(this.tex), ...Object.values(this.detail).map((d) => d.tex), this.scene.environment]) t?.dispose();
    R.dispose(); R.forceContextLoss(); R.domElement.remove();
  }

  // ---------------------------------------------------------------- scena
  setupEnvironment() {
    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.MeshBasicMaterial({ color: 0x121a14, side: THREE.BackSide })));
    const panel = (w, h, pos, intensity, color = 0xffffff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
    };
    panel(520, 320, [0, 540, 90], 3.4); // softbox nad strojem
    panel(170, 540, [-540, 120, 280], 1.5, 0xfff3e2); // pas z lewej z przodu
    panel(170, 540, [540, 160, -320], 2.3, 0xdbe6ff); // kontra z prawej z tyłu
    panel(440, 260, [60, 20, 580], 0.65); // wypełnienie z przodu
    panel(1000, 1000, [0, -560, 0], 0.07, 0x3a6a48); // odbicie od murawy
    this.scene.environment = pm.fromScene(s, 0.03).texture;
    pm.dispose();
  }
  setupLights() {
    this.scene.add(new THREE.HemisphereLight(0xeef3ff, 0x1d2c22, 0.55));
    const key = new THREE.DirectionalLight(0xfff3e4, 2.5);
    key.position.set(-90, 215, 165); key.target.position.set(0, -10, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -100, right: 100, top: 115, bottom: -115, near: 40, far: 650 });
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.5; key.shadow.radius = 3;
    this.scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xd9e5ff, 1.55); rim.position.set(170, 150, -210); this.scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, 0.42); fill.position.set(180, 20, 210); this.scene.add(fill);
  }
  setupFloor() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.ShadowMaterial({ opacity: 0.26 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -95.4; floor.receiveShadow = true;
    this.scene.add(floor);
    const c = makeCanvas(256, 256), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(78, 58), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, -95.3, 6);
    this.scene.add(blob);
  }

  setupTextures() {
    const P = this.painter.size, ctx = (w, h) => makeCanvas(w, h).getContext('2d');
    const half = ([w, h]) => [Math.round(w / 2), Math.round(h / 2)];
    this.cvSets = {};
    for (const len of ['short', 'long']) this.cvSets[len] = { sleeves: ctx(...P.sleeves[len]), sleevesM: ctx(...half(P.sleeves[len])) };
    this.cv = {
      torso: ctx(...P.torso), torsoM: ctx(...half(P.torso)), shorts: ctx(...P.shorts), shortsM: ctx(...half(P.shorts)),
      socks: ctx(...P.socks), socksM: ctx(...half(P.socks)), collar: ctx(...P.collar), collarM: ctx(8, 128),
    };
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c.canvas); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.tex = {};
    for (const k of Object.keys(this.cv)) this.tex[k] = tex(this.cv[k], !k.endsWith('M'));
    for (const len of ['short', 'long']) { this.tex['sleeves_' + len] = tex(this.cvSets[len].sleeves, true); this.tex['sleevesM_' + len] = tex(this.cvSets[len].sleevesM, false); }
    // kadry szczegółu wokół herbów: koszulka i spodenki (prostokąt UV w uniformie, poza nim zwykła tekstura)
    this.cvD = { torso: ctx(...P.detail.torso), shorts: ctx(...P.detail.shorts) };
    this.detail = {};
    for (const k of Object.keys(this.cvD)) this.detail[k] = { tex: tex(this.cvD[k], true), rect: { value: new THREE.Vector4(-9, -9, 1, 1) } };
    // ściągacz kołnierza osobno: równo 16 px na prążek, a prążków tyle, ile kolumn siatki (192), więc wszystkie są takie same z bliska
    const knit = knitTile(256), rib = ribTile(128, 12), ribCollar = ribTile(128, 8, 0);
    this.normalTile = (src, rx, ry) => { const t = new THREE.CanvasTexture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso; return t; };
    this.tiles = { knit, rib, ribCollar };
  }

  setupMaterials() {
    const T = this.tex, N = this.normalTile, K = this.tiles;
    const make = (map, mask, normal, ns, extra = {}, detail = null) => {
      const m = new THREE.MeshPhysicalMaterial({
        map, roughnessMap: mask, roughness: 1, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(ns, ns),
        sheen: 0.6, sheenRoughness: 0.48, sheenColor: new THREE.Color(0.3, 0.3, 0.3), specularIntensity: 0.55,
        vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.62, ...extra,
      });
      m.userData.inside = { value: new THREE.Color(0x222222) };
      // ten sam kod onBeforeCompile dla wszystkich części: bez osobnego klucza three.js użyłby jednego programu
      m.customProgramCacheKey = () => (detail ? 'kit-detail' : 'kit');
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uInside = m.userData.inside;
        let frag = sh.fragmentShader;
        if (detail) {
          // kadr szczegółu: gęstsza tekstura w prostokącie UV, brzeg (6% kadru) płynnie przechodzi w zwykłą
          sh.uniforms.uDetail = { value: detail.tex }; sh.uniforms.uDetailRect = detail.rect;
          frag = 'uniform sampler2D uDetail;\nuniform vec4 uDetailRect;\n' + frag.replace('#include <map_fragment>', [
            '#include <map_fragment>',
            '{ vec2 dUv = (vMapUv - uDetailRect.xy) * uDetailRect.zw; vec2 de = min(dUv, 1.0 - dUv);',
            '  float dw = smoothstep(0.0, 0.06, min(de.x, de.y));',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uDetail, clamp(dUv, 0.0, 1.0)).rgb, dw); }',
          ].join('\n'));
        }
        sh.fragmentShader = 'uniform vec3 uInside;\n' + frag
          .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = uInside * vColor;')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef USE_ROUGHNESSMAP\n{ float pm = texture2D(roughnessMap, vRoughnessMapUv).r; normal = normalize(mix(normal, nonPerturbedNormal, pm)); }\n#endif');
      };
      return m;
    };
    this.mat = {
      torso: make(T.torso, T.torsoM, N(K.knit, 100 / 2.4, 77.5 / 2.4), 0.5, {}, this.detail.torso),
      sleeves: make(T.sleeves_short, T.sleevesM_short, N(K.knit, 100 / 2.4, SLEEVE_TEX_LEN(false) / 2.4), 0.5),
      collar: make(T.collar, T.collarM, N(K.ribCollar, COLLAR_NU / 8, 1), 0.7), // ok. 3,7 prążka na cm
      shorts: make(T.shorts, T.shortsM, N(K.knit, 128 / 2.4, 45 / 2.4), 0.32, {}, this.detail.shorts),
      socks: make(T.socks, T.socksM, N(K.rib, 72 / 3.2, 64 / 3.2), 0.6, { sheen: 0.35 }),
    };
  }

  addMesh(slot, geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true; m.userData.part = slot;
    this.kitGroup.add(m);
    if (Array.isArray(this.meshes[slot])) this.meshes[slot].push(m); else this.meshes[slot] = m;
    return m;
  }
  clearShirt() {
    // geometrie zostają w pamięci podręcznej kroju (najwyżej 6), więc bez dispose
    for (const m of [this.meshes.torso, this.meshes.collar, ...this.meshes.sleeves]) if (m) this.kitGroup.remove(m);
    this.meshes.torso = this.meshes.collar = null; this.meshes.sleeves = [];
  }

  // ---------------------------------------------------------------- komplet
  setKit(kit) {
    const cutKey = kit.cut.collar + '/' + kit.cut.sleeve;
    if (cutKey !== this.cutKey) {
      this.clearShirt();
      // budowa siatki koszulki trwa 0,2 do 0,4 s; krój liczony raz, potem z pamięci (QA, Dec 26, 2026)
      this.shirtCache ??= new Map();
      let s = this.shirtCache.get(cutKey);
      if (!s) { s = buildShirt(kit.cut); this.shirtCache.set(cutKey, s); }
      this.addMesh('torso', s.torso, this.mat.torso);
      s.sleeves.forEach((g) => this.addMesh('sleeves', g, this.mat.sleeves));
      this.addMesh('collar', s.collar, this.mat.collar);
      this.geo = { shape: s.shape, sleeveCurves: s.sleeveCurves };
      this.cutKey = cutKey;
      const len = kit.cut.sleeve;
      this.mat.sleeves.map = this.tex['sleeves_' + len]; this.mat.sleeves.roughnessMap = this.tex['sleevesM_' + len];
      this.mat.sleeves.normalMap.repeat.set(100 / 2.4, SLEEVE_TEX_LEN(len === 'long') / 2.4);
      this.mat.sleeves.needsUpdate = true;
    }
    const set = this.cvSets[kit.cut.sleeve];
    this.painter.paint(kit, this.geo, { ...this.cv, sleeves: set.sleeves, sleevesM: set.sleevesM });
    for (const k of Object.keys(this.tex)) this.tex[k].needsUpdate = true;
    for (const part of Object.keys(this.detail)) {
      const r = this.painter.paintDetail(part, this.cvD[part]), d = this.detail[part];
      if (r) d.rect.value.set(...r); else d.rect.value.set(-9, -9, 1, 1); // bez herbu: kadr poza teksturą
      d.tex.needsUpdate = true;
    }
    const ins = (c) => new THREE.Color(mix(c, BLACK, 0.58));
    this.mat.torso.userData.inside.value.copy(ins(kit.shirt.c1));
    this.mat.sleeves.userData.inside.value.copy(ins(kit.shirt.c1));
    this.mat.collar.userData.inside.value.copy(ins(kit.shirt.trim));
    this.mat.shorts.userData.inside.value.copy(ins(kit.shorts.color));
    this.mat.socks.userData.inside.value.copy(ins(kit.socks.color));
    this.kit = kit;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- kamera
  presetFor(p) { return (this.compactMq.matches && PRESETS_COMPACT[p]) || PRESETS[p]; }
  fitDist(p) {
    const P = this.presetFor(p), t = Math.tan((FOV * DEG) / 2), w = P.w + (this.kit?.cut.sleeve === 'long' && p !== 'socks' && p !== 'shorts' ? 14 : 0);
    return Math.max(P.h / 2 / t, w / 2 / (t * this.camera.aspect)) * 1.04;
  }
  setPreset(p, yaw) {
    this.preset = p; this.goal.ty = this.presetFor(p).ty; this.goal.dist = this.fitDist(p);
    if (yaw !== undefined) this.goal.yaw = this.cur.yaw + wrapPi(yaw - this.cur.yaw);
    this.goal.pitch = 5 * DEG;
  }
  setYaw(yaw) { this.goal.yaw = this.cur.yaw + wrapPi(yaw - this.cur.yaw); }
  focusZone(id) { const v = ZONE_VIEW[id]; if (v) this.setPreset(v.preset, v.yaw); }
  setSpin(on) { this.spin = on; }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const d = this.fitDist(this.preset);
    if (Math.abs(this.goal.dist - d) > 1 && !this.userZoomed) { this.goal.dist = d; this.goal.ty = this.presetFor(this.preset).ty; }
    if (this.cur.dist === 520) this.cur.dist = d * 1.08;
    this.dirty = true;
  }

  applyView() {
    const v = this.cur;
    this.kitGroup.rotation.y = v.yaw;
    this.camera.position.set(0, v.ty + Math.sin(v.pitch) * v.dist, Math.cos(v.pitch) * v.dist);
    this.camera.lookAt(0, v.ty, 0);
  }

  tick(t) {
    if (this.disposed) return;
    if (this.embedded && !this.host.isConnected) { this.running = false; this.onDetach?.(); return; }
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    if (this.spin && !this.drag) this.goal.yaw += dt * 0.45;
    if (this.inertia && !this.drag) { this.goal.yaw += this.inertia * dt; this.inertia *= Math.exp(-dt * 4); if (Math.abs(this.inertia) < 0.01) this.inertia = 0; }
    let moving = false;
    for (const k of ['yaw', 'pitch', 'dist', 'ty']) {
      const d = this.goal[k] - this.cur[k];
      if (Math.abs(d) > (k === 'dist' || k === 'ty' ? 0.02 : 0.0004)) { this.cur[k] += d * (1 - Math.exp(-dt * 6.5)); moving = true; } else this.cur[k] = this.goal[k];
    }
    if (moving || this.dirty) {
      this.applyView();
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
    requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- wskaźnik: obrót, przybliżenie, strefy
  pick(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.applyView(); this.kitGroup.updateMatrixWorld();
    this.ray.setFromCamera(this.ptr, this.camera);
    const list = [this.meshes.torso, ...this.meshes.sleeves, ...this.meshes.shorts, ...this.meshes.socks].filter(Boolean);
    const hit = this.ray.intersectObjects(list, false)[0];
    if (!hit || !hit.uv) return null;
    const part = hit.object.userData.part;
    const cvs = part === 'sleeves' ? this.cvSets[this.kit.cut.sleeve].sleeves : this.cv[part];
    const x = hit.uv.x * cvs.canvas.width, y = (1 - hit.uv.y) * cvs.canvas.height;
    const z = (this.painter.zoneRects[part] ?? []).find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
    return z ? z.id : null;
  }
  bindPointer() {
    const el = this.renderer.domElement, pts = new Map();
    let start = null, moved = 0, pinch0 = 0, dist0 = 0, hoverQueued = false, lastHover = null;
    el.style.touchAction = this.embedded ? 'pan-y' : 'none';
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { start = [e.clientX, e.clientY]; moved = 0; this.drag = true; this.inertia = 0; this.lastDX = 0; this.rotNotified = false; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); dist0 = this.goal.dist; }
    });
    el.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) {
        if (hoverQueued) return; hoverQueued = true;
        requestAnimationFrame(() => {
          hoverQueued = false;
          const id = this.kit ? this.pick(e.clientX, e.clientY) : null;
          el.style.cursor = id ? 'pointer' : 'grab';
          if (id !== lastHover) { lastHover = id; this.onHover?.(id, e.clientX, e.clientY); }
          else if (id) this.onHover?.(id, e.clientX, e.clientY);
        });
        return;
      }
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch0 > 0) { this.goal.dist = clamp((dist0 * pinch0) / d, this.fitDist('full') * 0.3, this.fitDist('full') * 1.3); this.userZoomed = true; }
        moved += 10; return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved >= 6 && !this.rotNotified) { this.rotNotified = true; this.spin = false; this.onRotate?.(); }
      this.goal.yaw += dx * 0.0085; this.cur.yaw = this.goal.yaw; this.lastDX = dx * 0.0085 * 60;
      this.goal.pitch = clamp(this.goal.pitch + dy * 0.003, -0.12, 0.5); this.cur.pitch = this.goal.pitch;
      this.dirty = true;
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) return;
      this.drag = false;
      if (moved < 6 && start && e.type === 'pointerup') { const id = this.pick(e.clientX, e.clientY); if (id) this.onZone?.(id); }
      else this.inertia = clamp(this.lastDX, -6, 6);
      start = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => { if (lastHover) { lastHover = null; this.onHover?.(null); } });
    if (!this.embedded) el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = this.fitDist('full');
      this.goal.dist = clamp(this.goal.dist * Math.exp(e.deltaY * 0.0012), f * 0.3, f * 1.3); this.userZoomed = true;
    }, { passive: false });
  }
}
