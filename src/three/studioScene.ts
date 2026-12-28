import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AvatarId, CameraPreset, PetAnimation, StudioMood } from '../game/types';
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
  setMood: (mood: StudioMood) => void;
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

interface MoodPalette {
  bg: number;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
  wallColor: number;
  floorTint: number;
  beamOpacity: number;
  lampIntensity: number;
  shadeEmissive: number;
  dustOpacity: number;
}

const MOOD_PALETTES: Record<StudioMood, MoodPalette> = {
  day: {
    bg: 0xdccbb2,
    fogDensity: 0.028,
    exposure: 0.84,
    envIntensity: 0.42,
    hemiSky: 0xc2d8ee,
    hemiGround: 0x9c784e,
    hemiIntensity: 0.44,
    keyColor: 0xffe6c4,
    keyIntensity: 1.38,
    rimColor: 0xa4c8ee,
    rimIntensity: 0.56,
    wallColor: 0xdccfb9,
    floorTint: 0xe6d6c0,
    beamOpacity: 0.16,
    lampIntensity: 0,
    shadeEmissive: 0.0,
    dustOpacity: 0.26,
  },
  sunset: {
    bg: 0xc2845e,
    fogDensity: 0.032,
    exposure: 0.82,
    envIntensity: 0.3,
    hemiSky: 0x8d95c4,
    hemiGround: 0x8a4e2b,
    hemiIntensity: 0.4,
    keyColor: 0xffb26b,
    keyIntensity: 1.48,
    rimColor: 0x9584cf,
    rimIntensity: 0.68,
    wallColor: 0xcf9f7f,
    floorTint: 0xd1b090,
    beamOpacity: 0.26,
    lampIntensity: 1.45,
    shadeEmissive: 0.7,
    dustOpacity: 0.36,
  },
  night: {
    bg: 0x101729,
    fogDensity: 0.038,
    exposure: 0.9,
    envIntensity: 0.14,
    hemiSky: 0x2c4878,
    hemiGround: 0x1a1524,
    hemiIntensity: 0.36,
    keyColor: 0x7da4e6,
    keyIntensity: 0.68,
    rimColor: 0xffaa5c,
    rimIntensity: 0.85,
    wallColor: 0x2a354d,
    floorTint: 0x5c534c,
    beamOpacity: 0.04,
    lampIntensity: 4.4,
    shadeEmissive: 1.65,
    dustOpacity: 0.22,
  },
};

const _vec3 = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _curLookTarget = new THREE.Vector3(0, 1.15, 0);
const _targetColor = new THREE.Color();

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
  renderer.toneMappingExposure = MOOD_PALETTES.day.exposure;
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
  const bgColor = new THREE.Color(MOOD_PALETTES.day.bg);
  scene.background = bgColor;
  const fog = new THREE.FogExp2(MOOD_PALETTES.day.bg, MOOD_PALETTES.day.fogDensity);
  scene.fog = fog;

  // Studio PBR environment reflection on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = MOOD_PALETTES.day.envIntensity;
  pmrem.dispose();

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
  camera.position.set(0.35, 1.85, 5.25);

  const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
  const extraDisposables: Array<{ dispose: () => void }> = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    extraDisposables.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    extraDisposables.push(m);
    return m;
  };

  // === THREE-POINT WARM/COOL LIGHTING RIG ===
  const hemi = new THREE.HemisphereLight(
    MOOD_PALETTES.day.hemiSky,
    MOOD_PALETTES.day.hemiGround,
    MOOD_PALETTES.day.hemiIntensity
  );
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(MOOD_PALETTES.day.keyColor, MOOD_PALETTES.day.keyIntensity);
  keyLight.position.set(-2.8, 5.6, 4.4);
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

  const rimLight = new THREE.DirectionalLight(MOOD_PALETTES.day.rimColor, MOOD_PALETTES.day.rimIntensity);
  rimLight.position.set(4.2, 3.6, -2.6);
  scene.add(rimLight);

  // Cozy standing lamp warm pool light (activates in Sunset & Night!)
  const lampPoint = new THREE.PointLight(0xffb866, 0, 9.5, 1.6);
  lampPoint.position.set(2.55, 2.32, -2.15);
  scene.add(lampPoint);

  // === COZY SUNLIT STUDIO LIVING ROOM ===
  const floorGeo = regGeo(new THREE.PlaneGeometry(22, 22));
  const floorMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.026,
      roughness: 0.54,
      metalness: 0.04,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Woven studio rug (offset >= 0.025 on Y to prevent Z-fighting)
  const rugGeo = regGeo(new THREE.CylinderGeometry(1.78, 1.82, 0.034, 52));
  const rugMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.rugMap,
      bumpMap: textures.rugBump,
      bumpScale: 0.032,
      roughness: 0.94,
      sheen: 0.5,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xfff4df),
    })
  );
  const rug = new THREE.Mesh(rugGeo, rugMat);
  rug.position.set(0, 0.017, 0.08);
  rug.receiveShadow = true;
  scene.add(rug);

  // Soft radial contact shadow under avatar
  const shadowDisc = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.98, 36)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    )
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.036, 0.08);
  scene.add(shadowDisc);

  // Expanding floor impact ripple ring on taps / jumps
  const rippleMat = regMat(
    new THREE.MeshBasicMaterial({
      map: textures.rippleMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const rippleRing = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.8, 1.8)), rippleMat);
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.set(0, 0.039, 0.08);
  scene.add(rippleRing);
  let rippleAge = 99;

  function triggerRipple() {
    rippleAge = 0;
  }

  // Curved back plaster studio wall
  const wallGeo = regGeo(new THREE.CylinderGeometry(9.2, 9.2, 8.8, 52, 1, true, Math.PI * 0.45, Math.PI * 1.1));
  const wallMat = regMat(
    new THREE.MeshStandardMaterial({
      color: MOOD_PALETTES.day.wallColor,
      bumpMap: textures.plasterBump,
      bumpScale: 0.015,
      roughness: 0.94,
      side: THREE.BackSide,
    })
  );
  const backWall = new THREE.Mesh(wallGeo, wallMat);
  backWall.position.set(0, 4.35, -1.2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Subtle wood baseboard arc
  const baseGeo = regGeo(new THREE.CylinderGeometry(9.12, 9.12, 0.36, 52, 1, true, Math.PI * 0.45, Math.PI * 1.1));
  const baseMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xb08a60,
      roughness: 0.65,
      side: THREE.BackSide,
    })
  );
  const baseboard = new THREE.Mesh(baseGeo, baseMat);
  baseboard.position.set(0, 0.18, -1.2);
  scene.add(baseboard);

  // === ARCHED SUNLIT STUDIO WINDOW + SHEER CURTAINS ===
  const winGroup = new THREE.Group();
  winGroup.position.set(-2.65, 2.35, -4.55);
  winGroup.rotation.y = 0.28;
  const skyMat = regMat(new THREE.MeshBasicMaterial({ map: textures.skyDay }));
  const winFrameMat = regMat(new THREE.MeshStandardMaterial({ color: 0xe3d6c0, roughness: 0.62 }));
  const pane = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.75, 2.35)), skyMat);
  winGroup.add(pane);
  const archTop = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.875, 28, 0, Math.PI)), skyMat);
  archTop.position.y = 1.175;
  winGroup.add(archTop);
  const mullionV = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.06, 3.15, 0.08)), winFrameMat);
  mullionV.position.set(0, 0.45, 0.02);
  winGroup.add(mullionV);
  const mullionH = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.8, 0.06, 0.08)), winFrameMat);
  mullionH.position.set(0, 0.15, 0.02);
  winGroup.add(mullionH);
  const sill = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.12, 0.11, 0.28)), winFrameMat);
  sill.position.set(0, -1.2, 0.08);
  winGroup.add(sill);

  // Soft sheer flanking curtains
  const curtainMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff8ec,
      roughness: 0.9,
      sheen: 0.6,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    })
  );
  const curtainGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.28, 3.25, 14, 1, true, 0, Math.PI * 1.1));
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(curtainGeo, curtainMat);
    c.position.set(side * 1.02, 0.18, 0.16);
    c.rotation.y = side > 0 ? Math.PI : 0.2;
    c.scale.set(0.85, 1, 0.55);
    winGroup.add(c);
  }
  scene.add(winGroup);

  // === VOLUMETRIC WINDOW SUNBEAM SHAFTS ===
  const beamMat = regMat(
    new THREE.MeshBasicMaterial({
      map: textures.sunbeamMap,
      color: 0xffeec8,
      transparent: true,
      opacity: MOOD_PALETTES.day.beamOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const beamGroup = new THREE.Group();
  const beamGeo = regGeo(new THREE.PlaneGeometry(2.3, 6.2));
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  beam1.position.set(-1.35, 1.5, -1.7);
  beam1.rotation.set(0.15, 0.28, -0.46);
  const beam2 = new THREE.Mesh(beamGeo, beamMat);
  beam2.position.set(-0.65, 1.45, -1.35);
  beam2.rotation.set(0.22, -0.42, -0.48);
  beamGroup.add(beam1, beam2);
  scene.add(beamGroup);

  // === FRAMED MID-CENTURY WALL ART (back-right) ===
  const artGroup = new THREE.Group();
  artGroup.position.set(1.85, 2.55, -4.65);
  artGroup.rotation.y = -0.22;
  const frameMat = regMat(new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.55 }));
  const frameBox = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.48, 1.84, 0.08)), frameMat);
  frameBox.castShadow = true;
  artGroup.add(frameBox);
  const artCanvas = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.32, 1.66)),
    regMat(new THREE.MeshStandardMaterial({ map: textures.artMap, roughness: 0.72 }))
  );
  artCanvas.position.z = 0.044;
  artGroup.add(artCanvas);
  scene.add(artGroup);

  // === POTTED INDOOR PLANT (composite 11 parts) ===
  const plantGroup = new THREE.Group();
  plantGroup.position.set(-2.25, 0, -1.75);
  const potMat = regMat(new THREE.MeshStandardMaterial({ color: 0xb96a48, roughness: 0.78 }));
  const soilMat = regMat(new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.96 }));
  const stemMat = regMat(new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.85 }));
  const leafMat = regMat(new THREE.MeshStandardMaterial({ color: 0x4a7a4f, roughness: 0.52 }));
  const potPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.38, 0.54),
    new THREE.Vector2(0.41, 0.62),
    new THREE.Vector2(0.35, 0.62),
    new THREE.Vector2(0.31, 0.54),
  ];
  const pot = new THREE.Mesh(regGeo(new THREE.LatheGeometry(potPts, 22)), potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  plantGroup.add(pot);
  const soil = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.34, 18)), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.55;
  plantGroup.add(soil);
  const stem = new THREE.Mesh(
    regGeo(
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
      )
    ),
    stemMat
  );
  stem.castShadow = true;
  plantGroup.add(stem);
  const leafGeo = regGeo(new THREE.SphereGeometry(0.22, 12, 10));
  const leafDarkMat = regMat(new THREE.MeshStandardMaterial({ color: 0x345c36, roughness: 0.5 }));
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

  // === COZY OAK SIDE STOOL & CERAMIC MUG ===
  const tableGroup = new THREE.Group();
  tableGroup.position.set(2.15, 0, -1.55);
  const oakMat = regMat(new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.58 }));
  const top = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.52, 0.50, 0.08, 28)), oakMat);
  top.position.y = 0.88;
  top.castShadow = true;
  top.receiveShadow = true;
  tableGroup.add(top);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    const leg = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.036, 0.026, 0.9, 10)), oakMat);
    leg.position.set(Math.cos(a) * 0.28, 0.44, Math.sin(a) * 0.28);
    leg.rotation.z = Math.cos(a) * -0.14;
    leg.rotation.x = Math.sin(a) * 0.14;
    leg.castShadow = true;
    tableGroup.add(leg);
  }
  const book1 = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.36, 0.06, 0.28)),
    regMat(new THREE.MeshStandardMaterial({ color: 0x3b6966, roughness: 0.8 }))
  );
  book1.position.set(-0.08, 0.95, 0.02);
  book1.rotation.y = 0.25;
  book1.castShadow = true;
  tableGroup.add(book1);
  const mug = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.078, 0.072, 0.15, 16)),
    regMat(new THREE.MeshPhysicalMaterial({ color: 0xefe4d2, roughness: 0.2, clearcoat: 0.65 }))
  );
  mug.position.set(0.18, 0.995, 0.1);
  mug.castShadow = true;
  tableGroup.add(mug);
  scene.add(tableGroup);

  // === STANDING TRIPOD FLOOR LAMP (glows warmly in Sunset & Night!) ===
  const lampGroup = new THREE.Group();
  lampGroup.position.set(2.95, 0, -2.55);
  const brassMat = regMat(new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: 0.28, metalness: 0.85 }));
  const shadeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7ecd6,
      emissive: 0xffb35c,
      emissiveIntensity: MOOD_PALETTES.day.shadeEmissive,
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
  );
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.2;
    const leg = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.024, 0.018, 2.25, 10)), oakMat);
    leg.position.set(Math.cos(a) * 0.28, 1.08, Math.sin(a) * 0.28);
    leg.rotation.z = Math.cos(a) * 0.22;
    leg.rotation.x = Math.sin(a) * -0.22;
    leg.castShadow = true;
    lampGroup.add(leg);
  }
  const neck = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.028, 0.036, 0.34, 12)), brassMat);
  neck.position.y = 2.15;
  lampGroup.add(neck);
  const shade = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.32, 0.44, 0.56, 28, 1, true)), shadeMat);
  shade.position.y = 2.52;
  lampGroup.add(shade);
  scene.add(lampGroup);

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
    regGeo(new THREE.LatheGeometry(poufPts, 28)),
    regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xb86442,
        roughness: 0.9,
        sheen: 0.65,
        sheenColor: new THREE.Color(0xf2b595),
      })
    )
  );
  poufMesh.castShadow = true;
  poufMesh.receiveShadow = true;
  poufGroup.add(poufMesh);
  const poufPipe = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.46, 0.018, 8, 32)),
    regMat(new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.85 }))
  );
  poufPipe.rotation.x = Math.PI / 2;
  poufPipe.position.y = 0.34;
  poufGroup.add(poufPipe);
  const poufButton = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.048, 12, 10)),
    regMat(new THREE.MeshStandardMaterial({ color: 0x8f4629, roughness: 0.78 }))
  );
  poufButton.scale.set(1, 0.5, 1);
  poufButton.position.y = 0.35;
  poufGroup.add(poufButton);
  scene.add(poufGroup);

  // === FLOATING SUNLIT DUST MOTES (ZERO-GC POINTS) ===
  const DUST_COUNT = 52;
  const dustBasePos = new Float32Array(DUST_COUNT * 3);
  const dustLivePos = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i++) {
    const x = -2.9 + ((i * 73) % 100) * 0.058;
    const y = 0.5 + ((i * 41) % 100) * 0.032;
    const z = -2.5 + ((i * 59) % 100) * 0.048;
    dustBasePos[i * 3] = x;
    dustBasePos[i * 3 + 1] = y;
    dustBasePos[i * 3 + 2] = z;
    dustLivePos[i * 3] = x;
    dustLivePos[i * 3 + 1] = y;
    dustLivePos[i * 3 + 2] = z;
  }
  const dustGeo = regGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustLivePos, 3));
  const dustMat = regMat(
    new THREE.PointsMaterial({
      map: textures.dustMoteMap,
      size: 0.048,
      transparent: true,
      opacity: MOOD_PALETTES.day.dustOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // === POOLED PARTICLE BURST INSTANCED MESH (ZERO-GC) ===
  const MAX_PARTICLES = 44;
  const partGeo = regGeo(new THREE.OctahedronGeometry(0.064, 1));
  const partMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.15,
      emissive: 0x443322,
      emissiveIntensity: 0.35,
    })
  );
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
      p.maxLife = 0.78 + Math.random() * 0.48;
      p.scale = 0.8 + Math.random() * 0.82;
      p.color.setHex(colorHex);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 1.45;
      p.pos.set(0, 1.3 + Math.random() * 0.45, 0.28);
      p.vel.set(Math.cos(angle) * spd, 1.85 + Math.random() * 1.65, Math.sin(angle) * spd * 0.6 + 0.5);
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
    spawnBurst(0xf0b24b, 18);
    triggerRipple();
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
  let currentMood: StudioMood = 'day';
  let pointerX = 0;
  let pointerY = 0;
  let blinkTimer = 2.4;
  let blinkProgress = 0;
  let saccadeTimer = 1.8;
  let saccadeX = 0;
  let saccadeY = 0;
  let twitchTimer = 3.5;
  let twitchProgress = 0;
  let squashTarget = 1;
  let squashCur = 1;
  let elapsed = 0;
  let lastTime = performance.now();

  function triggerAnimation(anim: PetAnimation, durationSec = 1.4) {
    activeAnim = anim;
    animTimer = 0;
    animDuration = durationSec;
    if (anim === 'jump' || anim === 'pet' || anim === 'happy' || anim === 'dance') {
      squashCur = 0.84;
      triggerRipple();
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

  function setMood(mood: StudioMood) {
    currentMood = mood;
    skyMat.map = mood === 'night' ? textures.skyNight : mood === 'sunset' ? textures.skySunset : textures.skyDay;
    skyMat.needsUpdate = true;
    spawnBurst(mood === 'night' ? 0x8cc2ff : mood === 'sunset' ? 0xffae62 : 0xffe4a0, 10);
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
        triggerRipple();
        callbacks.onTapZone(zone);
      }
    }
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);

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

    // Smoothly transition studio atmosphere palette
    const pal = MOOD_PALETTES[currentMood];
    const moodDamp = elapsed < 0.08 ? 1 : 1 - Math.exp(-3.6 * dt);
    _targetColor.setHex(pal.bg);
    bgColor.lerp(_targetColor, moodDamp);
    fog.color.copy(bgColor);
    fog.density = THREE.MathUtils.lerp(fog.density, pal.fogDensity, moodDamp);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, pal.exposure, moodDamp);

    _targetColor.setHex(pal.hemiSky);
    hemi.color.lerp(_targetColor, moodDamp);
    _targetColor.setHex(pal.hemiGround);
    hemi.groundColor.lerp(_targetColor, moodDamp);
    hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, pal.hemiIntensity, moodDamp);

    _targetColor.setHex(pal.keyColor);
    keyLight.color.lerp(_targetColor, moodDamp);
    keyLight.intensity = THREE.MathUtils.lerp(keyLight.intensity, pal.keyIntensity, moodDamp);

    _targetColor.setHex(pal.rimColor);
    rimLight.color.lerp(_targetColor, moodDamp);
    rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, pal.rimIntensity, moodDamp);

    _targetColor.setHex(pal.wallColor);
    wallMat.color.lerp(_targetColor, moodDamp);
    curtainMat.color.lerp(_targetColor, moodDamp);
    _targetColor.setHex(pal.floorTint);
    floorMat.color.lerp(_targetColor, moodDamp);
    rugMat.color.lerp(_targetColor, moodDamp);
    baseMat.color.lerp(
      currentMood === 'night' ? _targetColor.setHex(0x3a322e) : currentMood === 'sunset' ? _targetColor.setHex(0x9a6d4b) : _targetColor.setHex(0xb08a60),
      moodDamp
    );
    scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, pal.envIntensity, moodDamp);

    beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, pal.beamOpacity, moodDamp);
    lampPoint.intensity = THREE.MathUtils.lerp(lampPoint.intensity, pal.lampIntensity, moodDamp);
    shadeMat.emissiveIntensity = THREE.MathUtils.lerp(shadeMat.emissiveIntensity, pal.shadeEmissive, moodDamp);
    dustMat.opacity = THREE.MathUtils.lerp(dustMat.opacity, pal.dustOpacity, moodDamp);

    // Drift golden dust motes smoothly
    const dustAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < DUST_COUNT; i++) {
      const bx = dustBasePos[i * 3];
      const by = dustBasePos[i * 3 + 1];
      const bz = dustBasePos[i * 3 + 2];
      dustLivePos[i * 3] = bx + Math.sin(elapsed * 0.42 + i) * 0.16;
      dustLivePos[i * 3 + 1] = by + Math.cos(elapsed * 0.31 + i * 1.7) * 0.14;
      dustLivePos[i * 3 + 2] = bz + Math.sin(elapsed * 0.25 + i * 0.9) * 0.1;
    }
    dustAttr.needsUpdate = true;

    // Expanding floor ripple ring
    if (rippleAge < 0.85) {
      rippleAge += dt;
      const p = rippleAge / 0.85;
      const sc = 0.65 + p * 1.35;
      rippleRing.scale.set(sc, sc, 1);
      rippleMat.opacity = (1 - p) * (1 - p) * 0.55;
    } else if (rippleMat.opacity > 0) {
      rippleMat.opacity = 0;
    }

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

    // Camera framing per preset & aspect ratio
    if (isTitleMode) {
      const swayX = Math.sin(elapsed * 0.35) * 0.24;
      _camTargetPos.set(isPortrait ? swayX * 0.5 : -0.58 + swayX, isPortrait ? 1.55 : 1.72, isPortrait ? 6.2 : 5.05);
      _camLookTarget.set(isPortrait ? 0 : -0.22, isPortrait ? 1.0 : 1.05, 0.05);
    } else if (cameraPreset === 'closeup') {
      _camTargetPos.set(pointerX * 0.14, 1.52 + pointerY * 0.08, isPortrait ? 4.4 : 3.35);
      _camLookTarget.set(0, isPortrait ? 0.92 : 1.15, 0.05);
    } else if (cameraPreset === 'studio') {
      _camTargetPos.set(1.65 + Math.sin(elapsed * 0.25) * 0.3, 2.22, isPortrait ? 8.6 : 6.45);
      _camLookTarget.set(0, isPortrait ? 0.2 : 0.72, -0.25);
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

    // Subtle organic eye saccades & ear twitches
    saccadeTimer -= dt;
    if (saccadeTimer <= 0) {
      saccadeX = (Math.random() - 0.5) * 0.018;
      saccadeY = (Math.random() - 0.5) * 0.012;
      saccadeTimer = 1.4 + Math.random() * 2.2;
    }

    twitchTimer -= dt;
    if (twitchTimer <= 0 && !isSleeping) {
      twitchProgress = 1;
      twitchTimer = 2.8 + Math.random() * 3.8;
    }
    if (twitchProgress > 0) {
      twitchProgress = Math.max(0, twitchProgress - dt * 5.2);
    }
    const earTwitch = Math.sin(twitchProgress * Math.PI * 2) * 0.14;

    // Character idle breathing + spring squash
    squashTarget = 1;
    squashCur = THREE.MathUtils.damp(squashCur, squashTarget, 10, dt);

    const breathe = Math.sin(elapsed * (isSleeping ? 1.45 : 2.65)) * 0.026;
    let bodyY = 0.16;
    let bodyRotZ = 0;
    let bodyRotY = 0;
    let headRotX = 0;
    let headRotY = THREE.MathUtils.clamp(pointerX * 0.34, -0.38, 0.38);
    let headRotZ = Math.sin(elapsed * 1.1) * 0.032;
    let armRotL = 0.18 + breathe * 1.25;
    let armRotR = -0.18 - breathe * 1.25;
    let earWiggle = Math.sin(elapsed * 2.1) * 0.05;
    let tailWag = Math.sin(elapsed * 3.6) * 0.28;
    let browLift = 0;
    let browTilt = 0;

    if (isListening) {
      headRotZ += 0.15;
      headRotX -= 0.09;
      earWiggle = Math.sin(elapsed * 9.0) * 0.12;
      tailWag = Math.sin(elapsed * 6.5) * 0.42;
      browLift = 0.036;
      browTilt = 0.12;
    }

    if (speechLevel > 0.03 || activeAnim === 'talk') {
      const talkPulse = Math.max(speechLevel, activeAnim === 'talk' ? 0.35 + Math.abs(Math.sin(elapsed * 16)) * 0.4 : 0);
      headRotX -= talkPulse * 0.13;
      armRotL = 0.45 + Math.sin(elapsed * 11) * 0.3 * talkPulse;
      armRotR = -0.45 - Math.sin(elapsed * 11) * 0.3 * talkPulse;
      tailWag = Math.sin(elapsed * 10) * 0.5;
      earWiggle = Math.sin(elapsed * 12) * 0.11;
      browLift = 0.025 + talkPulse * 0.028;
    } else if (activeAnim === 'pet') {
      headRotZ = Math.sin(elapsed * 9) * 0.18;
      headRotX = 0.14;
      tailWag = Math.sin(elapsed * 12) * 0.58;
      earWiggle = -0.14;
      browLift = 0.022;
      browTilt = -0.18;
    } else if (activeAnim === 'laugh') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 14)) * 0.11;
      headRotX = -0.22 + Math.sin(elapsed * 18) * 0.09;
      armRotL = 0.92 + Math.sin(elapsed * 18) * 0.3;
      armRotR = -0.92 - Math.sin(elapsed * 18) * 0.3;
      bodyRotZ = Math.sin(elapsed * 12) * 0.07;
      browLift = 0.04;
      browTilt = -0.12;
    } else if (activeAnim === 'dance') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 7.5)) * 0.18;
      bodyRotY = Math.sin(elapsed * 3.75) * 0.44;
      bodyRotZ = Math.sin(elapsed * 7.5) * 0.1;
      armRotL = 1.65 + Math.sin(elapsed * 7.5) * 0.65;
      armRotR = -1.65 + Math.sin(elapsed * 7.5) * 0.65;
      headRotZ = -bodyRotZ * 1.4;
      tailWag = Math.sin(elapsed * 12) * 0.6;
      browLift = 0.032;
    } else if (activeAnim === 'jump') {
      const p = animDuration > 0 ? Math.min(1, animTimer / animDuration) : 0;
      const arc = Math.sin(p * Math.PI);
      bodyY = 0.16 + arc * 0.88;
      armRotL = 1.85 * arc + 0.18;
      armRotR = -1.85 * arc - 0.18;
      earWiggle = arc * 0.32;
      browLift = 0.045 * arc;
    } else if (activeAnim === 'eat') {
      headRotX = 0.18 + Math.sin(elapsed * 14) * 0.12;
      armRotR = -1.1 + Math.sin(elapsed * 14) * 0.22;
      tailWag = Math.sin(elapsed * 11) * 0.52;
      browLift = 0.015;
    } else if (activeAnim === 'sleep' || isSleeping) {
      headRotX = 0.26;
      headRotZ = 0.22;
      tailWag = Math.sin(elapsed * 1.0) * 0.08;
      earWiggle = -0.18;
      browLift = -0.02;
    } else if (activeAnim === 'happy') {
      bodyY = 0.16 + Math.abs(Math.sin(elapsed * 9)) * 0.12;
      armRotL = 0.95;
      armRotR = -0.95;
      tailWag = Math.sin(elapsed * 13) * 0.62;
      browLift = 0.038;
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

    r.leftEar.rotation.z = earWiggle + earTwitch;
    r.rightEar.rotation.z = -earWiggle;
    r.tailGroup.rotation.y = tailWag;
    r.collarAccent.rotation.z = Math.sin(elapsed * 4.5) * 0.08 + bodyRotZ * 1.5;

    // Expressive eyebrows
    r.leftBrow.position.y = THREE.MathUtils.damp(r.leftBrow.position.y, 0.265 + browLift, 11, dt);
    r.rightBrow.position.y = THREE.MathUtils.damp(r.rightBrow.position.y, 0.265 + browLift, 11, dt);
    r.leftBrow.rotation.z = THREE.MathUtils.damp(r.leftBrow.rotation.z, browTilt, 11, dt);
    r.rightBrow.rotation.z = THREE.MathUtils.damp(r.rightBrow.rotation.z, -browTilt, 11, dt);

    // Bolt reactive glow pulses
    if (r.chestGlowMat) {
      const glowTarget = 0.85 + Math.sin(elapsed * 4.2) * 0.22 + speechLevel * 1.8;
      r.chestGlowMat.emissiveIntensity = glowTarget;
    }
    if (r.antennaTipMat) {
      r.antennaTipMat.emissiveIntensity = isListening
        ? 1.65 + Math.sin(elapsed * 12) * 0.55
        : 0.75 + Math.sin(elapsed * 3.1) * 0.25 + speechLevel * 1.2;
    }

    // Blinking eyelids + natural saccade gaze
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
      r.leftPupil.position.x = -0.21 + pointerX * 0.025 + saccadeX;
      r.rightPupil.position.x = 0.21 + pointerX * 0.025 + saccadeX;
      r.leftPupil.position.y = 0.11 + pointerY * 0.02 + saccadeY;
      r.rightPupil.position.y = 0.11 + pointerY * 0.02 + saccadeY;
    }

    // Lip-sync mouth / 7-bar visor waveform
    const jawOpen =
      speechLevel > 0.02
        ? THREE.MathUtils.clamp(0.38 + speechLevel * 2.25, 0.35, 1.9)
        : activeAnim === 'eat'
        ? 0.45 + Math.abs(Math.sin(elapsed * 16)) * 0.95
        : activeAnim === 'laugh'
        ? 1.18
        : activeAnim === 'talk'
        ? 0.45 + Math.abs(Math.sin(elapsed * 18)) * 0.92
        : 0.36;

    if (r.visorBars && r.visorBars.length > 0) {
      for (let i = 0; i < r.visorBars.length; i++) {
        const centerBoost = 1 - Math.abs(i - 3) * 0.18;
        const wave = 0.42 + Math.abs(Math.sin(elapsed * 18 + i * 0.85)) * (jawOpen * 1.18 * centerBoost);
        r.visorBars[i].scale.y = speechLevel > 0.02 || activeAnim === 'talk' ? wave : 0.42;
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
    setMood,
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
      extraDisposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
