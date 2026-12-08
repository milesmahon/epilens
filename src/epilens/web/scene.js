import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// The glass brain scene
// Base64 to bytes
export const bytes = (s) => {
  const bin = atob(s),
    out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const typed = (s, T) => new T(bytes(s).buffer);

// The slice plane, stored as (normal, constant). It cuts away the side its normal points to
const clip = { value: new THREE.Vector4() };
const clipGLSL = `uniform vec4 clip;
  bool clipped(vec3 w) { return dot(clip.xyz, clip.xyz) > 0.0 && dot(clip.xyz, w) + clip.w > 0.0; }`;
const glassVert = `
  varying vec3 vN; varying vec3 vV; varying vec3 vW;
  void main() {
    vW = position;   // meshes aren't transformed, so model space is world space (MNI mm)
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }`;
// Deep structures are coloured glass. The slider blends them from see-through to solid
const glassFrag = `
  uniform vec3 color; uniform float base; uniform float rim; uniform float opacity; uniform float solid;
  varying vec3 vN; varying vec3 vV; varying vec3 vW;
  ${clipGLSL}
  void main() {
    if (clipped(vW)) discard;
    float facing = abs(dot(normalize(vN), normalize(vV))), f = pow(1.0 - facing, 2.5);
    vec4 glassC = vec4(color * (1.0 - 0.2 * f), (base + rim * f) * opacity);
    vec4 solidC = vec4(color * (0.3 + 0.75 * facing) + 0.1 * pow(facing, 20.0), 1.0);
    gl_FragColor = mix(glassC, solidC, solid);
  }`;
const glass = (color, base, rim) =>
  new THREE.ShaderMaterial({
    vertexShader: glassVert,
    fragmentShader: glassFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      color: { value: new THREE.Color(color) },
      base: { value: base },
      rim: { value: rim },
      opacity: { value: 1 },
      solid: { value: 0 },
      clip,
    },
  });

// Entry spots are painted onto the surface itself
export const MAX_ENTRIES = 64;
const cortexVert = `
  attribute float sulc;
  varying vec3 vN; varying vec3 vV; varying float vS; varying vec3 vW;
  void main() {
    vW = position;   // the mesh isn't transformed, so model space is world space (MNI mm)
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz); vS = clamp(sulc / 10.0, 0.0, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }`;
const cortexFrag = `
  uniform vec3 color; uniform float base; uniform float rim; uniform float opacity; uniform float solid;
  uniform vec3 entryAt[${MAX_ENTRIES}]; uniform vec3 entryDir[${MAX_ENTRIES}]; uniform int nEntries;
  uniform float entryR; uniform vec3 entryColor;
  varying vec3 vN; varying vec3 vV; varying float vS; varying vec3 vW;
  ${clipGLSL}
  float entrySpot() {
    float s = 0.0;
    for (int i = 0; i < ${MAX_ENTRIES}; i++) {
      if (i >= nEntries) break;
      vec3 d = vW - entryAt[i];
      float t = dot(d, entryDir[i]), r = length(d - t * entryDir[i]);
      if (abs(t) < 3.0) s = max(s, 1.0 - smoothstep(entryR - 0.35, entryR + 0.35, r));
    }
    return s;
  }
  void main() {
    if (clipped(vW)) discard;
    vec3 n = normalize(vN), v = normalize(vV);
    float facing = abs(dot(n, v)), f = pow(1.0 - facing, 2.0);
    vec3 glassAl = mix(vec3(0.46, 0.56, 0.63), color * 0.55, vS);
    vec3 glassC = glassAl * (0.42 + 0.58 * facing) * (1.0 - 0.22 * f);
    float glassA = (base + rim * f + 0.14 * vS) * opacity;
    vec3 albedo = mix(vec3(0.86, 0.84, 0.82), vec3(0.42, 0.40, 0.40), vS);
    vec3 solidC = albedo * (0.28 + 0.72 * facing) + 0.08 * pow(facing, 24.0);
    vec4 c = vec4(mix(glassC, solidC, solid), mix(glassA, 1.0, solid));
    float spot = entrySpot();
    vec4 red = vec4(entryColor * mix(1.0, 0.45 + 0.55 * facing, solid), mix(0.9, 1.0, solid));
    gl_FragColor = mix(c, red, spot);
  }`;
// depth-only prepass on cortex so the glass outline only draws outermost layer (reduces "bubbly" overdraw appearance)
const depthFrag = `
  varying vec3 vW;
  ${clipGLSL}
  void main() {
    if (clipped(vW)) discard;
    gl_FragColor = vec4(0.0);
  }`;
const cortexDepthMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: cortexVert,
    fragmentShader: depthFrag,
    transparent: true, // stays in transparent pass after deep structures (renderOrder 2)
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    uniforms: { clip },
  });
const CORTEX_INK = 0x243b47;
const cortexMaterial = (color) =>
  new THREE.ShaderMaterial({
    vertexShader: cortexVert,
    fragmentShader: cortexFrag,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    uniforms: {
      color: { value: new THREE.Color(color) },
      base: { value: 0.14 },
      rim: { value: 0.44 },
      opacity: { value: 1 },
      solid: { value: 0 },
      clip,
      entryAt: {
        value: Array.from({ length: MAX_ENTRIES }, () => new THREE.Vector3()),
      },
      entryDir: {
        value: Array.from(
          { length: MAX_ENTRIES },
          () => new THREE.Vector3(1, 0, 0),
        ),
      },
      nEntries: { value: 0 },
      entryR: { value: 2.2 },
      entryColor: { value: new THREE.Color(0xe5383b) },
    },
  });

export const TARGET = new THREE.Vector3(0, -18, 8);
const VIEWS = {
  L: [-1, 0, 0],
  R: [1, 0, 0],
  A: [0, 1, 0],
  P: [0, -1, 0],
  S: [0, 0, 1],
  I: [0, 0, -1],
};

export function initScene(stage, anatomy) {
  // transparent
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setClearColor(0x000000, 0);
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 3000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  TARGET.set(...anatomy.center); // the middle of this brain
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c6cc, 0.8));
  const headLight = new THREE.DirectionalLight(0xffffff, 1.5);
  camera.add(headLight);
  scene.add(camera);

  function setView(k) {
    const d =
      k === "oblique"
        ? new THREE.Vector3(0.75, 0.45, 0.5).normalize()
        : new THREE.Vector3(...VIEWS[k]);
    camera.up.set(0, 0, 1);
    if (k === "S" || k === "I") camera.up.set(0, 1, 0);
    camera.position.copy(TARGET).addScaledVector(d, 430);
    controls.target.copy(TARGET);
    controls.update();
  }
  setView("oblique");

  const hull = [],
    hullDepth = [],
    deep = [];
  for (const m of anatomy.meshes) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(typed(m.v, Float32Array), 3),
    );
    g.setIndex(
      new THREE.BufferAttribute(
        m.f32 ? typed(m.f, Uint32Array) : typed(m.f, Uint16Array),
        1,
      ),
    );
    g.computeVertexNormals();
    const isHull = m.kind === "hull";
    if (isHull) {
      g.setAttribute(
        "sulc",
        new THREE.BufferAttribute(
          m.s
            ? Float32Array.from(bytes(m.s))
            : new Float32Array(g.attributes.position.count),
          1,
        ),
      );
      const depthMesh = new THREE.Mesh(g, cortexDepthMaterial());
      depthMesh.renderOrder = 3;
      hullDepth.push(depthMesh);
      scene.add(depthMesh);
    }
    const mesh = new THREE.Mesh(
      g,
      isHull ? cortexMaterial(CORTEX_INK) : glass(m.color, 0.3, 0.5),
    );
    mesh.renderOrder = isHull ? 4 : 2;
    mesh.userData = { name: m.name };
    (isHull ? hull : deep).push(mesh);
    scene.add(mesh);
  }
  let hasClip = false;
  const syncHullSide = () => {
    const side = hasClip ? THREE.DoubleSide : THREE.FrontSide;
    hull.forEach((m) => {
      m.material.side = side;
    });
    hullDepth.forEach((m) => {
      m.material.side = side;
    });
  };
  const setGlass = (meshes, v, { depthPass } = {}) =>
    meshes.forEach((m, i) => {
      const u = m.material.uniforms,
        solid = Math.max(0, Math.min(1, (v - 0.5) / 0.5));
      u.opacity.value = Math.min(v, 0.5) * 2;
      u.solid.value = solid;
      m.material.depthWrite = solid >= 1;
      m.visible = v > 0;
      if (depthPass) depthPass[i].visible = v > 0 && solid < 1;
    });
  const setHull = (v) => setGlass(hull, v, { depthPass: hullDepth });
  const setDeep = (v) => setGlass(deep, v);
  // spots is a list of { at: [x, y, z], dir: unit vector along the track }. cortexFrag paints them
  const setEntries = (spots) =>
    hull.forEach((m) => {
      const u = m.material.uniforms,
        n = Math.min(spots.length, MAX_ENTRIES);
      for (let i = 0; i < n; i++) {
        u.entryAt.value[i].set(...spots[i].at);
        u.entryDir.value[i].set(...spots[i].dir);
      }
      u.nEntries.value = n;
    });
  setHull(0.5);
  // plane is a THREE.Plane, or null for no cut
  const setClip = (plane) => {
    hasClip = !!plane;
    syncHullSide();
    if (plane) clip.value.set(...plane.normal.toArray(), plane.constant);
    else clip.value.set(0, 0, 0, 0);
  };

  const views = document.getElementById("views");
  for (const k of Object.keys(VIEWS)) {
    const b = document.createElement("button");
    b.textContent = k;
    b.dataset.view = k;
    b.title = `View from the ${{ L: "left", R: "right", A: "front", P: "back", S: "top", I: "bottom" }[k]}`;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      setView(k);
      for (const x of views.children)
        x.setAttribute("aria-pressed", String(x === b));
    });
    views.append(b);
  }
  controls.addEventListener("start", () => {
    for (const x of views.children) x.setAttribute("aria-pressed", "false");
  });

  const hullIn = document.getElementById("hull"),
    deepIn = document.getElementById("deep");
  hullIn.addEventListener("input", () => setHull(+hullIn.value));
  deepIn.addEventListener("input", () => setDeep(+deepIn.value));

  // Orientation letters at the edges of the view, as on scans
  const LETTER = [
    ["R", "L"],
    ["A", "P"],
    ["S", "I"],
  ];
  const edges = Object.fromEntries(
    ["left", "right", "top", "bottom"].map((k) => {
      const el = document.createElement("div");
      el.className = `orient ${k}`;
      stage.append(el);
      return [k, el];
    }),
  );
  const letter = (v) => {
    // the letter for the axis that v points along the most
    const a = [0, 1, 2].reduce(
      (m, i) =>
        Math.abs(v.getComponent(i)) > Math.abs(v.getComponent(m)) ? i : m,
      0,
    );
    return LETTER[a][v.getComponent(a) > 0 ? 0 : 1];
  };
  function orient() {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const set = (k, v) => {
      const t = letter(v);
      if (edges[k].textContent !== t) edges[k].textContent = t;
    };
    set("right", right);
    set("left", right.clone().negate());
    set("top", up);
    set("bottom", up.clone().negate());
  }

  const callbacks = [orient];
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  function frame() {
    controls.update();
    for (const cb of callbacks) cb();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Convert a world point to CSS pixels in the stage. Returns null when the point is behind the camera
  const toScreen = (p) => {
    const v = new THREE.Vector3(...p).project(camera);
    if (v.z > 1) return null;
    return [
      ((v.x + 1) / 2) * stage.clientWidth,
      ((1 - v.y) / 2) * stage.clientHeight,
    ];
  };
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  ray.params.Line.threshold = 1.5; // mm, so the thin track lines can be picked
  const rayAt = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(
      ((ev.clientX - r.left) / r.width) * 2 - 1,
      (-(ev.clientY - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    return ray;
  };
  return {
    THREE,
    scene,
    camera,
    renderer,
    controls,
    hull,
    setView,
    setHull,
    setDeep,
    setEntries,
    setClip,
    onFrame: (cb) => callbacks.push(cb),
    toScreen,
    rayAt,
  };
}
