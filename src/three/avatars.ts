import * as THREE from 'three';
import { AvatarId } from '../game/types';
import { ProceduralTextures } from './textures';

export interface AvatarRig {
  id: AvatarId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftEar: THREE.Object3D;
  rightEar: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftEyelid: THREE.Object3D;
  rightEyelid: THREE.Object3D;
  leftPupil: THREE.Object3D;
  rightPupil: THREE.Object3D;
  leftBrow: THREE.Object3D;
  rightBrow: THREE.Object3D;
  tailGroup: THREE.Group;
  collarAccent: THREE.Object3D;
  visorBars?: THREE.Mesh[];
  chestGlowMat?: THREE.MeshStandardMaterial;
  antennaTipMat?: THREE.MeshStandardMaterial;
  hitZones: THREE.Mesh[];
  dispose: () => void;
}

function addHitProxy(
  parent: THREE.Object3D,
  zone: 'pet' | 'tickle' | 'jump',
  radius: number,
  y: number,
  mat: THREE.Material,
  out: THREE.Mesh[]
) {
  const geo = new THREE.SphereGeometry(radius, 12, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, y, 0.05);
  mesh.userData = { hitZone: zone };
  mesh.layers.set(1);
  parent.add(mesh);
  out.push(mesh);
}

export function buildAvatarRig(id: AvatarId, textures: ProceduralTextures): AvatarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const jawGroup = new THREE.Group();
  const leftEar = new THREE.Group();
  const rightEar = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftEyelid = new THREE.Group();
  const rightEyelid = new THREE.Group();
  const leftPupil = new THREE.Group();
  const rightPupil = new THREE.Group();
  const leftBrow = new THREE.Group();
  const rightBrow = new THREE.Group();
  const tailGroup = new THREE.Group();
  const collarAccent = new THREE.Group();
  const hitZones: THREE.Mesh[] = [];
  const visorBars: THREE.Mesh[] = [];
  let chestGlowMat: THREE.MeshStandardMaterial | undefined;
  let antennaTipMat: THREE.MeshStandardMaterial | undefined;

  const disposables: Array<{ dispose: () => void }> = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const hitMat = regMat(new THREE.MeshBasicMaterial({ visible: false }));

  // Rich cinematic palette per avatar
  const isRobot = id === 'bolt';
  const isBunny = id === 'luna';
  const isShiba = id === 'milo';

  const primaryHex = isRobot ? 0x628f92 : isBunny ? 0xeae1d5 : isShiba ? 0xc9802b : 0xb8723a;
  const secondaryHex = isRobot ? 0xcfdcdc : isBunny ? 0xf5cfd2 : 0xf6ecdc;
  const sheenHex = isRobot ? 0xa9e4ec : isBunny ? 0xfff5f0 : isShiba ? 0xffdfb0 : 0xffcfa0;
  const stripeHex = isShiba ? 0x7b4514 : 0x5c3416;
  const accentHex = isRobot ? 0xc4672b : isBunny ? 0xc25472 : isShiba ? 0x1f7676 : 0xd05328;
  const noseHex = isRobot ? 0x222c30 : isShiba ? 0x241a15 : 0xd65e57;

  // Velvet-sheen physical fur (or anisotropic brushed metal for Bolt!)
  const primaryMat = regMat(
    isRobot
      ? new THREE.MeshPhysicalMaterial({
          color: primaryHex,
          roughness: 0.24,
          metalness: 0.88,
          anisotropy: 0.8,
          clearcoat: 0.35,
          clearcoatRoughness: 0.22,
          bumpMap: textures.brushedBump,
          bumpScale: 0.01,
        })
      : new THREE.MeshPhysicalMaterial({
          color: primaryHex,
          roughness: 0.84,
          roughnessMap: textures.furRoughness,
          metalness: 0.0,
          sheen: 0.34,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color(sheenHex),
          bumpMap: textures.furBump,
          bumpScale: 0.022,
        })
  );

  const secondaryMat = regMat(
    isRobot
      ? new THREE.MeshPhysicalMaterial({
          color: secondaryHex,
          roughness: 0.34,
          metalness: 0.45,
          clearcoat: 0.25,
          bumpMap: textures.brushedBump,
          bumpScale: 0.008,
        })
      : new THREE.MeshPhysicalMaterial({
          color: secondaryHex,
          roughness: 0.88,
          roughnessMap: textures.furRoughness,
          metalness: 0.0,
          sheen: 0.28,
          sheenRoughness: 0.72,
          sheenColor: new THREE.Color(0xf6ecdc),
          bumpMap: textures.furBump,
          bumpScale: 0.015,
        })
  );

  const darkMat = regMat(
    new THREE.MeshStandardMaterial({
      color: isRobot ? 0x1d2629 : 0x241912,
      roughness: isRobot ? 0.45 : 0.72,
      metalness: isRobot ? 0.55 : 0.04,
    })
  );

  const accentMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: accentHex,
      roughness: isRobot ? 0.24 : 0.58,
      metalness: isRobot ? 0.85 : 0.06,
      clearcoat: isRobot ? 0.5 : 0.15,
    })
  );

  const goldMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe3ad3d,
      roughness: 0.18,
      metalness: 0.95,
      clearcoat: 0.4,
    })
  );

  const eyeWhiteMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfffdf8,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );

  const irisMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.irisMaps[id],
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      emissive: isRobot ? new THREE.Color(0x1cb4c9) : new THREE.Color(0x000000),
      emissiveIntensity: isRobot ? 0.85 : 0,
    })
  );

  const corneaMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
    })
  );

  const noseMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: noseHex,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const pinkMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe08482,
      roughness: 0.78,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffc9c6),
    })
  );

  const blushMat = regMat(
    new THREE.MeshBasicMaterial({
      color: isRobot ? 0x3ecae0 : 0xe88b84,
      transparent: true,
      opacity: isRobot ? 0.16 : 0.24,
      depthWrite: false,
    })
  );

  const teethMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      roughness: 0.3,
    })
  );

  const mouthInMat = regMat(
    new THREE.MeshStandardMaterial({
      color: isRobot ? 0x162024 : 0x521d1f,
      roughness: 0.88,
    })
  );

  const stripeMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: stripeHex,
      roughness: 0.86,
      sheen: 0.5,
      sheenColor: new THREE.Color(0x9a6436),
      bumpMap: textures.furBump,
      bumpScale: 0.018,
    })
  );

  const castShadow = true;

  // === GROUNDED TOED FEET (pivot at y = 0) ===
  const footGeo = regGeo(new THREE.SphereGeometry(0.18, 22, 16));
  const toeGeo = regGeo(new THREE.SphereGeometry(0.068, 14, 10));
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, isRobot ? darkMat : primaryMat);
    foot.scale.set(0.95, 0.62, 1.38);
    foot.position.set(side * 0.24, 0.11, 0.08);
    foot.castShadow = castShadow;
    foot.receiveShadow = true;
    root.add(foot);

    // 3 sculpted front toes per foot for real anatomy
    for (const [tx, tz, sy] of [
      [-0.075, 0.245, 0.72],
      [0, 0.275, 0.78],
      [0.075, 0.245, 0.72],
    ] as Array<[number, number, number]>) {
      const toe = new THREE.Mesh(toeGeo, secondaryMat);
      toe.scale.set(0.92, sy, 0.98);
      toe.position.set(side * 0.24 + tx, 0.082, tz);
      toe.castShadow = true;
      root.add(toe);
    }
  }
  addHitProxy(root, 'jump', 0.42, 0.18, hitMat, hitZones);

  // === BODY GROUP (squashes & breathes cleanly from foot anchor) ===
  bodyGroup.position.set(0, 0.16, 0);
  root.add(bodyGroup);

  // Plump tapered torso using LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.46, 0.26),
    new THREE.Vector2(0.485, 0.48),
    new THREE.Vector2(0.415, 0.72),
    new THREE.Vector2(0.285, 0.90),
    new THREE.Vector2(0.001, 0.94),
  ];
  const torsoGeo = regGeo(new THREE.LatheGeometry(torsoPts, 36));
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.castShadow = castShadow;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Plush belly patch seated cleanly proud of torso surface (zero Z-fighting)
  const bellyGeo = regGeo(new THREE.SphereGeometry(0.31, 26, 22));
  const belly = new THREE.Mesh(bellyGeo, secondaryMat);
  belly.scale.set(0.92, 1.06, 0.56);
  belly.position.set(0, 0.42, 0.348);
  belly.receiveShadow = true;
  bodyGroup.add(belly);

  if (isRobot) {
    // Sleek armored chest arc reactor core on Bolt
    const coreBezel = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.125, 0.024, 12, 28)), goldMat);
    coreBezel.position.set(0, 0.49, 0.525);
    bodyGroup.add(coreBezel);

    const coreRing = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.098, 0.012, 10, 24)), accentMat);
    coreRing.position.set(0, 0.49, 0.535);
    bodyGroup.add(coreRing);

    chestGlowMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x4ae8ff,
        emissive: 0x1fc4e0,
        emissiveIntensity: 1.1,
        roughness: 0.12,
      })
    );
    const coreGlow = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.088, 24)), chestGlowMat);
    coreGlow.position.set(0, 0.49, 0.538);
    bodyGroup.add(coreGlow);

    // Shoulder seam rings
    for (const side of [-1, 1]) {
      const boltPlate = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.105, 0.018, 10, 18)), goldMat);
      boltPlate.rotation.y = Math.PI / 2;
      boltPlate.position.set(side * 0.39, 0.72, 0.04);
      bodyGroup.add(boltPlate);
    }
  }
  addHitProxy(bodyGroup, 'tickle', 0.48, 0.45, hitMat, hitZones);

  // Collar / Bandana / Bow
  const collar = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.298, 0.048, 14, 36)), accentMat);
  collar.rotation.x = Math.PI / 2 + 0.08;
  collar.position.set(0, 0.87, 0.02);
  collar.castShadow = castShadow;
  bodyGroup.add(collar);

  collarAccent.position.set(0, 0.81, 0.315);
  bodyGroup.add(collarAccent);
  if (isBunny) {
    const bowGeo = regGeo(new THREE.SphereGeometry(0.085, 16, 12));
    const bowL = new THREE.Mesh(bowGeo, accentMat);
    bowL.scale.set(1.25, 0.72, 0.55);
    bowL.position.set(-0.085, 0, 0);
    const bowR = bowL.clone();
    bowR.position.set(0.085, 0, 0);
    const knot = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.048, 12, 10)), goldMat);
    collarAccent.add(bowL, bowR, knot);
  } else if (isShiba) {
    const bandana = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.22, 0.26, 4)), accentMat);
    bandana.rotation.set(Math.PI, Math.PI / 4, 0);
    bandana.scale.set(1.0, 1.0, 0.25);
    bandana.position.set(0, -0.08, 0.02);
    collarAccent.add(bandana);
    const tag = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.022, 18)), goldMat);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(0, -0.01, 0.055);
    collarAccent.add(tag);
  } else {
    const bell = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.08, 22, 16)), goldMat);
    collarAccent.add(bell);
    const bellLine = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.078, 0.012, 8, 22)), darkMat);
    bellLine.rotation.x = Math.PI / 2;
    collarAccent.add(bellLine);
    const clapper = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.018, 10, 8)), darkMat);
    clapper.position.set(0, -0.07, 0.02);
    collarAccent.add(clapper);
  }

  // === ARMS (articulated shoulders + paw fingers) ===
  const armGeo = regGeo(new THREE.CapsuleGeometry(0.115, 0.34, 10, 18));
  const handGeo = regGeo(new THREE.SphereGeometry(0.125, 18, 14));
  const fingerGeo = regGeo(new THREE.SphereGeometry(0.044, 10, 8));
  const setupArm = (group: THREE.Group, side: -1 | 1) => {
    group.position.set(side * 0.44, 0.72, 0.04);
    const armMesh = new THREE.Mesh(armGeo, primaryMat);
    armMesh.position.set(side * 0.06, -0.22, 0);
    armMesh.rotation.z = side * 0.28;
    armMesh.castShadow = castShadow;
    group.add(armMesh);

    const hand = new THREE.Mesh(handGeo, isRobot ? darkMat : secondaryMat);
    hand.position.set(side * 0.12, -0.44, 0.04);
    hand.scale.set(1.0, 0.85, 1.08);
    hand.castShadow = castShadow;
    group.add(hand);

    // Subtle thumb/paw pad accent
    const thumb = new THREE.Mesh(fingerGeo, isRobot ? accentMat : secondaryMat);
    thumb.position.set(side * 0.045, -0.43, 0.13);
    group.add(thumb);

    if (isRobot) {
      const joint = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.1, 16, 12)), accentMat);
      group.add(joint);
    }
    bodyGroup.add(group);
  };
  setupArm(leftArm, -1);
  setupArm(rightArm, 1);

  // === TAIL ===
  tailGroup.position.set(0, 0.24, -0.36);
  bodyGroup.add(tailGroup);
  if (isBunny) {
    const puff = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.175, 18, 14)), secondaryMat);
    puff.position.set(0, 0.04, -0.06);
    puff.castShadow = castShadow;
    tailGroup.add(puff);
  } else if (isShiba) {
    const curlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.24, -0.18),
      new THREE.Vector3(0, 0.44, -0.06),
      new THREE.Vector3(0, 0.40, 0.10),
    ]);
    const tailMesh = new THREE.Mesh(regGeo(new THREE.TubeGeometry(curlCurve, 22, 0.095, 14, false)), primaryMat);
    tailMesh.castShadow = castShadow;
    tailGroup.add(tailMesh);
    const tailTip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.098, 14, 10)), secondaryMat);
    tailTip.position.set(0, 0.40, 0.10);
    tailGroup.add(tailTip);
  } else {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.14, -0.28),
      new THREE.Vector3(0, 0.36, -0.44),
      new THREE.Vector3(0, 0.62, -0.36),
    ]);
    const tailMesh = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(tailCurve, 22, isRobot ? 0.045 : 0.068, 14, false)),
      primaryMat
    );
    tailMesh.castShadow = castShadow;
    tailGroup.add(tailMesh);
    const tip = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(isRobot ? 0.072 : 0.074, 14, 12)),
      isRobot ? accentMat : secondaryMat
    );
    tip.position.set(0, 0.62, -0.36);
    tailGroup.add(tip);
  }

  // === HEAD GROUP ===
  headGroup.position.set(0, 1.24, 0.02);
  bodyGroup.add(headGroup);

  const headGeo = regGeo(new THREE.SphereGeometry(0.56, 36, 28));
  const headMesh = new THREE.Mesh(headGeo, primaryMat);
  headMesh.scale.set(1.06, 0.94, 0.96);
  headMesh.castShadow = castShadow;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  addHitProxy(headGroup, 'pet', 0.62, 0.08, hitMat, hitZones);

  // Soft plush cheek tufts + subtle rosy blush
  if (!isRobot) {
    const cheekGeo = regGeo(new THREE.SphereGeometry(0.24, 20, 16));
    const blushGeo = regGeo(new THREE.CircleGeometry(0.088, 16));
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, isBunny ? secondaryMat : primaryMat);
      cheek.scale.set(1.0, 0.72, 0.62);
      cheek.position.set(side * 0.32, -0.11, 0.36);
      headGroup.add(cheek);

      const blush = new THREE.Mesh(blushGeo, blushMat);
      blush.scale.set(1.25, 0.72, 1);
      blush.position.set(side * 0.32, -0.04, 0.50);
      blush.rotation.y = side * 0.48;
      headGroup.add(blush);
    }
  }

  // Forehead markings (Tabby stripes)
  if (id === 'tom') {
    const stripeGeo = regGeo(new THREE.CapsuleGeometry(0.026, 0.13, 6, 10));
    for (const [x, rot] of [
      [0, 0],
      [-0.105, -0.18],
      [0.105, 0.18],
    ] as Array<[number, number]>) {
      const st = new THREE.Mesh(stripeGeo, stripeMat);
      st.position.set(x, 0.39, 0.375);
      st.rotation.set(-0.72, 0, rot);
      st.scale.set(1, 1, 0.45);
      headGroup.add(st);
    }
  }

  // === EXPRESSIVE ANIMATED EYEBROWS (horizontal cute resting arch) ===
  const browGeo = regGeo(new THREE.CapsuleGeometry(0.018, 0.095, 6, 10));
  for (const [side, browGroup] of [
    [-1, leftBrow],
    [1, rightBrow],
  ] as Array<[-1 | 1, THREE.Group]>) {
    browGroup.position.set(side * 0.21, 0.265, 0.472);
    const brow = new THREE.Mesh(browGeo, isRobot ? accentMat : isShiba ? secondaryMat : stripeMat);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    brow.scale.set(isShiba ? 1.4 : 1.0, 1.0, 0.55);
    browGroup.add(brow);
    headGroup.add(browGroup);
  }

  // === EYES / VISOR ===
  if (isRobot) {
    const visorGeo = regGeo(
      new THREE.SphereGeometry(0.495, 32, 22, -Math.PI * 0.39, Math.PI * 0.78, Math.PI * 0.27, Math.PI * 0.44)
    );
    const visorMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0c1417,
        roughness: 0.06,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      })
    );
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.02, 0.09);
    headGroup.add(visor);

    // Subtle cybernetic visor rim frame
    const visorTrim = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.36, 0.015, 8, 32)),
      goldMat
    );
    visorTrim.scale.set(1.22, 0.68, 0.4);
    visorTrim.position.set(0, 0.05, 0.465);
    headGroup.add(visorTrim);

    // Glowing radial cyber-iris LED eyes inside visor
    const ledGeo = regGeo(new THREE.CircleGeometry(0.088, 24));
    for (const [side, pupilGroup, lidGroup] of [
      [-1, leftPupil, leftEyelid],
      [1, rightPupil, rightEyelid],
    ] as Array<[-1 | 1, THREE.Group, THREE.Group]>) {
      pupilGroup.position.set(side * 0.19, 0.095, 0.542);
      const led = new THREE.Mesh(ledGeo, irisMat);
      pupilGroup.add(led);
      headGroup.add(pupilGroup);

      lidGroup.position.set(side * 0.19, 0.22, 0.546);
      const shutter = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.18, 0.02, 0.06)), visorMat);
      lidGroup.add(shutter);
      headGroup.add(lidGroup);
    }

    // Talking LED 7-bar waveform equalizer on Bolt's visor mouth
    jawGroup.position.set(0, -0.105, 0.546);
    const barMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3ee8ff,
        emissive: 0x1fc4e0,
        emissiveIntensity: 1.0,
        roughness: 0.15,
      })
    );
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.032, 0.056, 0.018)), barMat);
      bar.position.set(i * 0.048, 0, 0);
      jawGroup.add(bar);
      visorBars.push(bar);
    }
    headGroup.add(jawGroup);
  } else {
    const eyeSocketGeo = regGeo(new THREE.SphereGeometry(0.148, 24, 20));
    const irisGeo = regGeo(new THREE.CircleGeometry(0.096, 26));
    const pupilGeo = regGeo(new THREE.CircleGeometry(0.052, 20));
    const glintLgGeo = regGeo(new THREE.CircleGeometry(0.026, 14));
    const glintSmGeo = regGeo(new THREE.CircleGeometry(0.012, 10));
    const corneaGeo = regGeo(new THREE.SphereGeometry(0.152, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45));
    const glintMat = regMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const lidGeo = regGeo(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52));

    for (const [side, pupilGroup, lidGroup] of [
      [-1, leftPupil, leftEyelid],
      [1, rightPupil, rightEyelid],
    ] as Array<[-1 | 1, THREE.Group, THREE.Group]>) {
      const eyeBall = new THREE.Mesh(eyeSocketGeo, eyeWhiteMat);
      eyeBall.scale.set(0.95, 1.08, 0.68);
      eyeBall.position.set(side * 0.21, 0.11, 0.45);
      headGroup.add(eyeBall);

      // Textured radial iris + deep pupil + dual studio window catchlights
      pupilGroup.position.set(side * 0.21, 0.11, 0.553);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(0.94, 1.02, 1);
      pupilGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, darkMat);
      pupil.scale.set(id === 'tom' ? 0.72 : 0.92, id === 'tom' ? 1.18 : 1.0, 1);
      pupil.position.set(0, 0, 0.004);
      pupilGroup.add(pupil);

      const glintLg = new THREE.Mesh(glintLgGeo, glintMat);
      glintLg.position.set(side * 0.015 + 0.024, 0.036, 0.008);
      pupilGroup.add(glintLg);

      const glintSm = new THREE.Mesh(glintSmGeo, glintMat);
      glintSm.position.set(side * -0.01 - 0.024, -0.032, 0.008);
      pupilGroup.add(glintSm);
      headGroup.add(pupilGroup);

      // Glossy clearcoat cornea glass shell for wet life-like reflection
      const cornea = new THREE.Mesh(corneaGeo, corneaMat);
      cornea.rotation.x = Math.PI / 2;
      cornea.scale.set(0.96, 1.09, 0.7);
      cornea.position.set(side * 0.21, 0.11, 0.454);
      headGroup.add(cornea);

      lidGroup.position.set(side * 0.21, 0.11, 0.452);
      const lid = new THREE.Mesh(lidGeo, primaryMat);
      lid.scale.set(1.0, 1.12, 0.74);
      lid.rotation.x = -Math.PI * 0.55;
      lidGroup.add(lid);
      headGroup.add(lidGroup);
    }

    // Muzzle & sculpted snout
    const muzzle = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.242, 24, 18)), secondaryMat);
    muzzle.scale.set(1.18, 0.78, isShiba ? 1.1 : 0.78);
    muzzle.position.set(0, -0.10, 0.46);
    headGroup.add(muzzle);

    // Glossy wet nose with highlight
    const nose = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.068, 18, 14)), noseMat);
    nose.scale.set(1.18, 0.76, 0.85);
    nose.position.set(0, -0.02, isShiba ? 0.67 : 0.625);
    headGroup.add(nose);

    // Curved tapered whiskers (organic TubeGeometry arcs!)
    if (!isShiba) {
      const whiskerMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.6 }));
      for (const side of [-1, 1]) {
        for (const row of [-1, 0, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.19, -0.105 + row * 0.032, 0.55),
            new THREE.Vector3(side * 0.36, -0.10 + row * 0.05, 0.51),
            new THREE.Vector3(side * 0.52, -0.13 + row * 0.068, 0.43),
          ]);
          const w = new THREE.Mesh(regGeo(new THREE.TubeGeometry(curve, 10, 0.005, 5, false)), whiskerMat);
          headGroup.add(w);
        }
      }
    }

    // Smile curves under nose (seated cleanly proud of muzzle)
    const smileArcGeo = regGeo(new THREE.TorusGeometry(0.056, 0.011, 8, 18, Math.PI));
    for (const side of [-1, 1]) {
      const arc = new THREE.Mesh(smileArcGeo, darkMat);
      arc.position.set(side * 0.055, -0.108, isShiba ? 0.695 : 0.635);
      arc.rotation.set(0, 0, Math.PI);
      headGroup.add(arc);
    }
    const philtrum = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.058, 6)), darkMat);
    philtrum.position.set(0, -0.075, isShiba ? 0.70 : 0.638);
    headGroup.add(philtrum);

    // Articulated Jaw / Mouth with upper teeth hint + soft tongue for expressive lip-sync
    jawGroup.position.set(0, -0.17, isShiba ? 0.63 : 0.588);
    const mouthCavity = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.106, 18, 12)), mouthInMat);
    mouthCavity.scale.set(1.16, 0.36, 0.52);
    jawGroup.add(mouthCavity);

    const teeth = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.095, 0.022, 0.024)), teethMat);
    teeth.position.set(0, 0.026, 0.036);
    jawGroup.add(teeth);

    const tongue = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.064, 14, 10)), pinkMat);
    tongue.scale.set(1.02, 0.42, 0.72);
    tongue.position.set(0, -0.022, 0.028);
    jawGroup.add(tongue);
    headGroup.add(jawGroup);
  }

  // === EARS ===
  if (isBunny) {
    const earGeo = regGeo(new THREE.CapsuleGeometry(0.115, 0.58, 10, 18));
    const innerGeo = regGeo(new THREE.CapsuleGeometry(0.072, 0.44, 6, 12));
    for (const [side, earGroup] of [
      [-1, leftEar],
      [1, rightEar],
    ] as Array<[-1 | 1, THREE.Group]>) {
      earGroup.position.set(side * 0.46, 0.24, 0.02);
      const outer = new THREE.Mesh(earGeo, primaryMat);
      outer.position.set(side * 0.06, -0.24, 0.06);
      outer.rotation.z = side * -0.24;
      outer.scale.set(0.9, 1.0, 0.52);
      outer.castShadow = castShadow;
      earGroup.add(outer);

      const inner = new THREE.Mesh(innerGeo, pinkMat);
      inner.position.set(side * 0.055, -0.24, 0.11);
      inner.rotation.z = side * -0.24;
      inner.scale.set(0.9, 1.0, 0.22);
      earGroup.add(inner);
      headGroup.add(earGroup);
    }
  } else if (isRobot) {
    const earOuterGeo = regGeo(new THREE.ConeGeometry(0.175, 0.35, 6));
    const antGeo = regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.25, 8));
    antennaTipMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x4ae8ff,
        emissive: 0x1fc4e0,
        emissiveIntensity: 1.0,
        roughness: 0.12,
      })
    );
    for (const [side, earGroup] of [
      [-1, leftEar],
      [1, rightEar],
    ] as Array<[-1 | 1, THREE.Group]>) {
      earGroup.position.set(side * 0.34, 0.42, -0.02);
      const ear = new THREE.Mesh(earOuterGeo, primaryMat);
      ear.position.set(side * 0.04, 0.12, 0);
      ear.rotation.z = side * -0.28;
      ear.castShadow = castShadow;
      earGroup.add(ear);

      const ant = new THREE.Mesh(antGeo, accentMat);
      ant.position.set(side * 0.10, 0.31, 0);
      ant.rotation.z = side * -0.18;
      earGroup.add(ant);

      const tip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.048, 12, 10)), antennaTipMat);
      tip.position.set(side * 0.12, 0.43, 0);
      earGroup.add(tip);
      headGroup.add(earGroup);
    }
  } else {
    const earOuterGeo = regGeo(new THREE.ConeGeometry(0.215, 0.43, 18));
    const earInnerGeo = regGeo(new THREE.ConeGeometry(0.128, 0.31, 14));
    for (const [side, earGroup] of [
      [-1, leftEar],
      [1, rightEar],
    ] as Array<[-1 | 1, THREE.Group]>) {
      earGroup.position.set(side * 0.34, 0.40, -0.02);
      const outer = new THREE.Mesh(earOuterGeo, primaryMat);
      outer.position.set(side * 0.04, 0.15, 0);
      outer.rotation.z = side * (isShiba ? -0.36 : -0.26);
      outer.scale.set(1.0, 1.0, 0.56);
      outer.castShadow = castShadow;
      earGroup.add(outer);

      const inner = new THREE.Mesh(earInnerGeo, isShiba ? secondaryMat : pinkMat);
      inner.position.set(side * 0.04, 0.13, 0.068);
      inner.rotation.z = side * (isShiba ? -0.36 : -0.26);
      inner.scale.set(1.0, 1.0, 0.25);
      earGroup.add(inner);
      headGroup.add(earGroup);
    }
  }

  return {
    id,
    root,
    bodyGroup,
    headGroup,
    jawGroup,
    leftEar,
    rightEar,
    leftArm,
    rightArm,
    leftEyelid,
    rightEyelid,
    leftPupil,
    rightPupil,
    leftBrow,
    rightBrow,
    tailGroup,
    collarAccent,
    visorBars: isRobot ? visorBars : undefined,
    chestGlowMat,
    antennaTipMat,
    hitZones,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
