import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AvatarId, CameraPreset, PetAnimation } from '../game/types';
import { AvatarRig, buildAvatarRig } from './avatars';
import { createProceduralTextures } from './textures';

export interface StudioSceneCallbacks {
  onTapZone: (zone: 'pet' | 'tickle' | 'jump') => void;
  getSpeechLevel: () => number;
}

export interface StudioSceneController {
  setAvatar: (id: AvatarId) => void;
  triggerAnimation: (anim: PetAnimation, durationSec?: number) => void;
  setSleeping: (sleeping: boolean) => void;
  setListening: (listening: boolean) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setTitleMode: (isTitle: boolean) => void;
  spawnBurst: (colorHex: number, count?: number) => void;
  dispose: () => void;
}

interface BurstParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const _vec3 = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _curLookTarget = new THREE.Vector3(0, 1.15, 0);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createStudioScene(
  container: HTMLElement,
  initialAvatar: AvatarId,
  callbacks: StudioSceneCallbacks
): StudioSceneController {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.setAttribute('data-testid', 'tom-canvas');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe5d8c2);
  scene.fog = new THREE.FogExp2(0xe5d8c2, 0.032);

  // Studio PBR environment reflection on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
  camera.position.set(0.35, 1.85, 5.25);

  const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

  // === THREE-POINT WARM/COOL LIGHTING RIG ===
  const hemi = new THREE.HemisphereLight(0xc9dff2, 0xb08b5c, 0.56);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffead0, 1.42);
  keyLight.position.set(3.4, 5.8, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 16;
  keyLight.shadow.camera.left = -4;
  keyLight.shadow.camera.right = 4;
  keyLight.shadow.camera.top = 4;
  keyLight.shadow.camera.bottom = -2;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xb2d1f2, 0.62);
  rimLight.position.set(-4.2, 3.6, -2.8);
  scene.add(rimLight);

  // === COZY SUNLIT STUDIO LIVING ROOM ===
  const floorGeo = new THREE.PlaneGeometry(22, 22);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.022,
    roughness: 0.62,
    metalness: 0.02,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Woven studio rug (offset >= 0.025 on Y to prevent Z-fighting)
  const rugGeo = new THREE.CylinderGeometry(1.75, 1.78, 0.032, 48);
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rugMap,
    bumpMap: textures.rugBump,
    bumpScale: 0.028,
    roughness: 0.96,
  });
  const rug = new THREE.Mesh(rugGeo, rugMat);
  rug.position.set(0, 0.016, 0.08);
  rug.receiveShadow = true;
  scene.add(rug);

  // Soft radial contact shadow under avatar
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 32),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.036, 0.08);
  scene.add(shadowDisc);

  // Curved back plaster studio wall
  const wallGeo = new THREE.CylinderGeometry(9.2, 9.2, 8.5, 48, 1, true, Math.PI * 0.45, Math.PI * 1.1);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4ede0,
    bumpMap: textures.plasterBump,
    bumpScale: 0.012,
    roughness: 0.94,
    side: THREE.BackSide,
  });
  const backWall = new THREE.Mesh(wallGeo, wallMat);
  backWall.position.set(0, 4.2, -1.2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Subtle wood baseboard arc
  const baseGeo = new THREE.CylinderGeometry(9.12, 9.12, 0.34, 48, 1, true, Math.PI * 0.45, Math.PI * 1.1);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xb8966e,
    roughness: 0.68,
    side: THREE.BackSide,
  });
  const baseboard = new THREE.Mesh(baseGeo, baseMat);
  baseboard.position.set(0, 0.17, -1.2);
  scene.add(baseboard);

  // Arched sunlit studio window backdrop on back-left
  const winGroup = new THREE.Group();
  winGroup.position.set(-2.65, 2.3, -4.6);
  winGroup.rotation.y = 0.28;
  const skyMat = new THREE.MeshBasicMaterial({ color: 0xcfe4f5 });
  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xdfd3be, roughness: 0.65 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.35), skyMat);
  winGroup.add(pane);
  const archTop = new THREE.Mesh(new THREE.CircleGeometry(0.875, 28, 0, Math.PI), skyMat);
  archTop.position.y = 1.175;
  winGroup.add(archTop);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.15, 0.08), winFrameMat);
  mullionV.position.set(0, 0.45, 0.02);
  winGroup.add(mullionV);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.08), winFrameMat);
  mullionH.position.set(0, 0.15, 0.02);
  winGroup.add(mullionH);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 0.26), winFrameMat);
  sill.position.set(0, -1.2, 0.08);
  winGroup.add(sill);
  scene.add(winGroup);

  // Potted indoor plant (composite 3-12 parts) on left side
  const plantGroup = new THREE.Group();
  plantGroup.position.set(-2.25, 0, -1.75);
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb96a48, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.96 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7d52, roughness: 0.56 });
  const potPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.38, 0.54),
    new THREE.Vector2(0.41, 0.62),
    new THREE.Vector2(0.35, 0.62),
    new THREE.Vector2(0.31, 0.54),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 20), potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  plantGroup.add(pot);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.34, 18), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.55;
  plantGroup.add(soil);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.52, 0),
        new THREE.Vector3(0.05, 1.05, -0.02),
        new THREE.Vector3(-0.04, 1.52, 0.04),
      ]),
      14,
      0.04,
      8,
      false
    ),
    stemMat
  );
  stem.castShadow = true;
  plantGroup.add(stem);
  const leafGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x38613a, roughness: 0.54 });
  const leafPlacements: Array<[number, number, number, number, number, boolean]> = [
    [0.26, 1.12, 0.14, 0.4, -0.5, false],
    [-0.24, 1.22, -0.1, -0.3, 0.6, true],
    [0.18, 1.48, -0.16, -0.4, -0.4, false],
    [-0.20, 1.62, 0.14, 0.35, 0.5, true],
    [0.02, 1.80, 0.02, 0.15, 0.1, false],
    [0.28, 0.94, -0.06, -0.2, -0.7, true],
    [-0.22, 0.98, 0.16, 0.3, 0.72, false],
    [0.10, 1.32, 0.24, 0.52, -0.2, true],
    [-0.10, 1.45, -0.22, -0.45, 0.25, false],
  ];
  for (const [lx, ly, lz, rx, rz, darker] of leafPlacements) {
    const leaf = new THREE.Mesh(leafGeo, darker ? leafDarkMat : leafMat);
    leaf.scale.set(0.92, 0.16, 1.45);
    leaf.position.set(lx, ly, lz);
    leaf.rotation.set(rx, lx * 2.5, rz);
    leaf.castShadow = true;
    plantGroup.add(leaf);
  }
  scene.add(plantGroup);

  // Cozy oak side stool & ceramic mug on right side
  const tableGroup = new THREE.Group();
  tableGroup.position.set(2.35, 0, -1.65);
  const oakMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.6 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.50, 0.08, 28), oakMat);
  top.position.y = 0.88;
  top.castShadow = true;
  top.receiveShadow = true;
  tableGroup.add(top);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.9, 10), oakMat);
    leg.position.set(Math.cos(a) * 0.28, 0.44, Math.sin(a) * 0.28);
    leg.rotation.z = Math.cos(a) * -0.14;
    leg.rotation.x = Math.sin(a) * 0.14;
    leg.castShadow = true;
    tableGroup.add(leg);
  }
  const book1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.06, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x456f6c, roughness: 0.82 })
  );
  book1.position.set(-0.08, 0.95, 0.02);
  book1.rotation.y = 0.25;
  book1.castShadow = true;
  tableGroup.add(book1);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.072, 0.15, 16),
    new THREE.MeshStandardMaterial({ color: 0xebe0ce, roughness: 0.28 })
  );
  mug.position.set(0.18, 0.995, 0.1);
  mug.castShadow = true;
  tableGroup.add(mug);
  scene.add(tableGroup);

  // Soft tufted rounded pouf cushion with piping seam behind-left
  const poufGroup = new THREE.Group();
  poufGroup.position.set(-1.62, 0, -1.05);
  const poufPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.42, 0.01),
    new THREE.Vector2(0.51, 0.10),
    new THREE.Vector2(0.52, 0.24),
    new THREE.Vector2(0.46, 0.34),
    new THREE.Vector2(0.28, 0.38),
    new THREE.Vector2(0.001, 0.35),
  ];
  const poufMesh = new THREE.Mesh(
    new THREE.LatheGeometry(poufPts, 28),
    new THREE.MeshStandardMaterial({ color: 0xb86442, roughness: 0.92 })
  );
  poufMesh.castShadow = true;
  poufMesh.receiveShadow = true;
  poufGroup.add(poufMesh);
  const poufPipe = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.018, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.85 })
  );
  poufPipe.rotation.x = Math.PI / 2;
  poufPipe.position.y = 0.34;
  poufGroup.add(poufPipe);
  const poufButton = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x8f4629, roughness: 0.78 })
  );
  poufButton.scale.set(1, 0.5, 1);
  poufButton.position.y = 0.35;
  poufGroup.add(poufButton);
  scene.add(poufGroup);

  // === POOLED PARTICLE BURST INSTANCED MESH (ZERO-GC) ===
  const MAX_PARTICLES = 40;
  const partGeo = new THREE.OctahedronGeometry(0.065, 1);
  const partMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0x443322,
    emissiveIntensity: 0.3,
  });
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partMesh.frustumCulled = false;
  scene.add(partMesh);

  const particles: BurstParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 1,
    scale: 0,
    color: new THREE.Color(0xf2b544),
  }));
  let partCursor = 0;

  // Hide all particles initially
  _mat4.makeScale(0, 0, 0);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    partMesh.setMatrixAt(i, _mat4);
  }
  partMesh.instanceMatrix.needsUpdate = true;

  function spawnBurst(colorHex: number, count = 14) {
    for (let i = 0; i < count; i++) {
      const p = particles[partCursor];
      partCursor = (partCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.75 + Math.random() * 0.45;
      p.scale = 0.8 + Math.random() * 0.8;
      p.color.setHex(colorHex);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 1.4;
      p.pos.set(0, 1.3 + Math.random() * 0.45, 0.28);
      p.vel.set(Math.cos(angle) * spd, 1.8 + Math.random() * 1.6, Math.sin(angle) * spd * 0.6 + 0.5);
    }
  }

  // === ACTIVE AVATAR ===
  let currentRig: AvatarRig = buildAvatarRig(initialAvatar, textures);
  currentRig.root.position.set(0, 0.032, 0.08);
  scene.add(currentRig.root);

  function setAvatar(id: AvatarId) {
    if (currentRig.id === id) return;
    scene.remove(currentRig.root);
    currentRig.dispose();
    currentRig = buildAvatarRig(id, textures);
    currentRig.root.position.set(0, 0.032, 0.08);
    scene.add(currentRig.root);
    spawnBurst(0xf0b24b, 16);
    triggerAnimation('happy', 1.1);
  }

  // === STATE & ANIMATION ===
  let activeAnim: PetAnimation = 'idle';
  let animTimer = 0;
  let animDuration = 0;
  let isSleeping = false;
  let isListening = false;
  let isTitleMode = true;
  let cameraPreset: CameraPreset = 'front';
  let pointerX = 0;
  let pointerY = 0;
  let blinkTimer = 2.6;
  let blinkProgress = 0;
  let squashTarget = 1;
  let squashCur = 1;
  let elapsed = 0;
  let lastTime = performance.now();

  function triggerAnimation(anim: PetAnimation, durationSec = 1.4) {
    activeAnim = anim;
    animTimer = 0;
    animDuration = durationSec;
    if (anim === 'jump' || anim === 'pet' || anim === 'happy') {
      squashCur = 0.84;
    }
  }

  function setSleeping(sleeping: boolean) {
    isSleeping = sleeping;
    if (sleeping) {
      activeAnim = 'sleep';
      animDuration = 0;
    } else if (activeAnim === 'sleep') {
      triggerAnimation('happy', 1.0);
    }
  }

  function setListening(listening: boolean) {
    isListening = listening;
  }

  function setCameraPreset(preset: CameraPreset) {
    cameraPreset = preset;
  }

  function setTitleMode(title: boolean) {
    isTitleMode = title;
  }

  // === RAYCASTING & POINTER GAZE ===
  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);
  const pointerNdc = new THREE.Vector2();

  const onPointerMove = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  const onPointerDown = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(currentRig.hitZones, false);
    if (hits.length > 0) {
      const zone = hits[0].object.userData?.hitZone as 'pet' | 'tickle' | 'jump' | undefined;
      if (zone) {
        callbacks.onTapZone(zone);
      }
    }
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);

  // ResizeObserver for seamless Android portrait/landscape + PC resize
  const handleResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    if (w < 10 || h < 10) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  handleResize();

  // Handle WebGL context loss safely
  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  // === RENDER LOOP (with software-WebGL afterDraw pacing) ===
  let frameId = 0;
  let disposed = false;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;

    const now = performance.now();
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    elapsed += dt;

    if (animDuration > 0 && activeAnim !== 'idle' && activeAnim !== 'sleep') {
      animTimer += dt;
      if (animTimer >= animDuration) {
        activeAnim = isSleeping ? 'sleep' : 'idle';
        animTimer = 0;
        animDuration = 0;
      }
    }

    const speechLevel = callbacks.getSpeechLevel();
    const isPortrait = camera.aspect < 0.85;

    // Camera framing per preset & aspect ratio (kept high enough so Tom stands cleanly above bottom dock)
    if (isTitleMode) {
      const swayX = Math.sin(elapsed * 0.35) * 0.25;
      _camTargetPos.set(isPortrait ? swayX * 0.5 : -0.58 + swayX, isPortrait ? 1.55 : 1.72, isPortrait ? 6.2 : 5.1);
      _camLookTarget.set(isPortrait ? 0 : -0.22, isPortrait ? 1.0 : 1.05, 0.05);
    } else if (cameraPreset === 'closeup') {
      _camTargetPos.set(pointerX * 0.14, 1.52 + pointerY * 0.08, isPortrait ? 4.4 : 3.4);
      _camLookTarget.set(0, isPortrait ? 0.92 : 1.15, 0.05);
    } else if (cameraPreset === 'studio') {
      _camTargetPos.set(1.65 + Math.sin(elapsed * 0.25) * 0.3, 2.2, isPortrait ? 8.6 : 6.4);
      _camLookTarget.set(0, isPortrait ? 0.2 : 0.72, -0.2);
    } else {
      _camTargetPos.set(pointerX * 0.24, isPortrait ? 1.55 : 1.62 + pointerY * 0.1, isPortrait ? 8.4 : 5.6);
      _camLookTarget.set(0, isPortrait ? -0.15 : 0.32, 0.08);
    }

    const camDamp = 1 - Math.exp(-6.5 * dt);
    if (elapsed < 0.08) {
      camera.position.copy(_camTargetPos);
      _curLookTarget.copy(_camLookTarget);
    } else {
      camera.position.lerp(_camTargetPos, camDamp);
      _curLookTarget.lerp(_camLookTarget, camDamp);
    }
    camera.lookAt(_curLookTarget);

    // Character idle breathing + spring squash
    squashTarget = 1;
    squashCur = THREE.MathUtils.damp(squashCur, squashTarget, 10, dt);

    const breathe = Math.sin(elapsed * (isSleeping ? 1.5 : 2.8)) * 0.025;
    let bodyY = 0.16;
    let bodyRotZ = 0;
    let bodyRotY = 0;
    let headRotX = 0;
    let headRotY = THREE.MathUtils.clamp(pointerX * 0.32, -0.36, 0.36);
    let headRotZ = Math.sin(elapsed * 1.1) * 0.03;
    let armRotL = 0.18 + breathe * 1.2;
    let armRotR = -0.18 - breathe * 1.2;
    let earWiggle = Math.sin(elapsed * 2.1) * 0.05;
    let tailWag = Math.sin(elapsed * 3.6) * 0.28;

    if (isListening) {
      headRotZ += 0.14;
      headRotX -= 0.08;
      earWiggle = Math.sin(elapsed * 9.0) * 0.12;
      tailWag = Math.sin(elapsed * 6.5) * 0.4;
    }

    if (speechLevel > 0.03 || activeAnim === 'talk') {
      const talkPulse = Math.max(speechLevel, activeAnim === 'talk' ? 0.35 + Math.abs(Math.sin(elapsed * 16)) * 0.4 : 0);
      headRotX -= talkPulse * 0.12;
      armRotL = 0.45 + Math.sin(elapsed * 11) * 0.28 * talkPulse;
      armRotR = -0.45 - Math.sin(elapsed * 11) * 0.28 * talkPulse;
      tailWag = Math.sin(elapsed * 10) * 0.48;
      earWiggle = Math.sin(elapsed * 12) * 0.1;
    } else if (activeAnim === 'pet') {
      headRotZ = Math.sin(elapsed * 9) * 0.18;
      headRotX = 0.14;
      tailWag = Math.sin(elapsed * 12) * 0.55;
      earWiggle = -0.14;
    } else if (activeAnim === 'laugh') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 14)) * 0.11;
      headRotX = -0.22 + Math.sin(elapsed * 18) * 0.09;
      armRotL = 0.9 + Math.sin(elapsed * 18) * 0.3;
      armRotR = -0.9 - Math.sin(elapsed * 18) * 0.3;
      bodyRotZ = Math.sin(elapsed * 12) * 0.07;
    } else if (activeAnim === 'dance') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 7.5)) * 0.18;
      bodyRotY = Math.sin(elapsed * 3.75) * 0.42;
      bodyRotZ = Math.sin(elapsed * 7.5) * 0.1;
      armRotL = 1.65 + Math.sin(elapsed * 7.5) * 0.65;
      armRotR = -1.65 + Math.sin(elapsed * 7.5) * 0.65;
      headRotZ = -bodyRotZ * 1.4;
      tailWag = Math.sin(elapsed * 12) * 0.58;
    } else if (activeAnim === 'jump') {
      const p = animDuration > 0 ? Math.min(1, animTimer / animDuration) : 0;
      const arc = Math.sin(p * Math.PI);
      bodyY = 0.16 + arc * 0.85;
      armRotL = 1.85 * arc + 0.18;
      armRotR = -1.85 * arc - 0.18;
      earWiggle = arc * 0.3;
    } else if (activeAnim === 'eat') {
      headRotX = 0.18 + Math.sin(elapsed * 14) * 0.12;
      armRotR = -1.1 + Math.sin(elapsed * 14) * 0.22;
      tailWag = Math.sin(elapsed * 11) * 0.52;
    } else if (activeAnim === 'sleep' || isSleeping) {
      headRotX = 0.26;
      headRotZ = 0.22;
      tailWag = Math.sin(elapsed * 1.0) * 0.08;
      earWiggle = -0.18;
    } else if (activeAnim === 'happy') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 9)) * 0.12;
      armRotL = 0.95;
      armRotR = -0.95;
      tailWag = Math.sin(elapsed * 13) * 0.6;
    }

    const r = currentRig;
    const invSq = 1 / Math.sqrt(Math.max(0.5, squashCur));
    r.bodyGroup.scale.set(invSq + breathe * 0.5, squashCur - breathe * 0.4, invSq + breathe * 0.5);
    r.bodyGroup.position.y = bodyY;
    r.bodyGroup.rotation.set(0, bodyRotY, bodyRotZ);

    r.headGroup.rotation.x = THREE.MathUtils.damp(r.headGroup.rotation.x, headRotX - pointerY * 0.14, 9, dt);
    r.headGroup.rotation.y = THREE.MathUtils.damp(r.headGroup.rotation.y, headRotY, 9, dt);
    r.headGroup.rotation.z = THREE.MathUtils.damp(r.headGroup.rotation.z, headRotZ, 9, dt);

    r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -armRotL, 10, dt);
    r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, -armRotR, 10, dt);

    r.leftEar.rotation.z = earWiggle;
    r.rightEar.rotation.z = -earWiggle;
    r.tailGroup.rotation.y = tailWag;
    r.collarAccent.rotation.z = Math.sin(elapsed * 4.5) * 0.08 + bodyRotZ * 1.5;

    // Blinking eyelids
    blinkTimer -= dt;
    if (blinkTimer <= 0 && !isSleeping) {
      blinkProgress = 1;
      blinkTimer = 2.4 + Math.random() * 2.8;
    }
    if (blinkProgress > 0) {
      blinkProgress = Math.max(0, blinkProgress - dt * 6.5);
    }
    const lidClosed = isSleeping ? 0.92 : activeAnim === 'pet' ? 0.72 : Math.sin(blinkProgress * Math.PI);
    if (r.id === 'bolt') {
      r.leftPupil.scale.y = THREE.MathUtils.clamp(1 - lidClosed * 0.85, 0.12, 1);
      r.rightPupil.scale.y = THREE.MathUtils.clamp(1 - lidClosed * 0.85, 0.12, 1);
    } else {
      const targetRot = -Math.PI * 0.55 + lidClosed * 1.48;
      r.leftEyelid.children[0].rotation.x = targetRot;
      r.rightEyelid.children[0].rotation.x = targetRot;
      r.leftPupil.position.x = -0.21 + pointerX * 0.025;
      r.rightPupil.position.x = 0.21 + pointerX * 0.025;
      r.leftPupil.position.y = 0.11 + pointerY * 0.02;
      r.rightPupil.position.y = 0.11 + pointerY * 0.02;
    }

    // Lip-sync mouth / visor waveform
    const jawOpen =
      speechLevel > 0.02
        ? THREE.MathUtils.clamp(0.38 + speechLevel * 2.2, 0.35, 1.85)
        : activeAnim === 'eat'
        ? 0.45 + Math.abs(Math.sin(elapsed * 16)) * 0.95
        : activeAnim === 'laugh'
        ? 1.15
        : activeAnim === 'talk'
        ? 0.45 + Math.abs(Math.sin(elapsed * 18)) * 0.9
        : 0.36;

    if (r.visorBars && r.visorBars.length > 0) {
      for (let i = 0; i < r.visorBars.length; i++) {
        const wave = 0.45 + Math.abs(Math.sin(elapsed * 18 + i * 0.9)) * (jawOpen * 1.1);
        r.visorBars[i].scale.y = speechLevel > 0.02 || activeAnim === 'talk' ? wave : 0.45;
      }
    } else {
      r.jawGroup.scale.y = THREE.MathUtils.damp(r.jawGroup.scale.y, jawOpen, 18, dt);
    }

    // Scale contact shadow with jump height
    const jumpHeight = Math.max(0, bodyY - 0.16);
    const shScale = Math.max(0.45, 1 - jumpHeight * 0.45);
    shadowDisc.scale.set(shScale, shScale, 1);

    // Update pooled burst particles
    let dirtyParticles = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      dirtyParticles = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        partMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vel.y -= 4.2 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      const sc = p.scale * t;
      _vec3.copy(p.pos);
      _quat.setFromAxisAngle(_upAxis, elapsed * 3 + i);
      _scaleVec.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _scaleVec);
      partMesh.setMatrixAt(i, _mat4);
      partMesh.setColorAt(i, p.color);
    }
    if (dirtyParticles) {
      partMesh.instanceMatrix.needsUpdate = true;
      if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
    }

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    setAvatar,
    triggerAnimation,
    setSleeping,
    setListening,
    setCameraPreset,
    setTitleMode,
    spawnBurst,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      currentRig.dispose();
      textures.dispose();
      envTex.dispose();
      partGeo.dispose();
      partMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      rugGeo.dispose();
      rugMat.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
