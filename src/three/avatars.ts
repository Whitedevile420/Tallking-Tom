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
  tailGroup: THREE.Group;
  collarAccent: THREE.Object3D;
  visorBars?: THREE.Mesh[];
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
  const tailGroup = new THREE.Group();
  const collarAccent = new THREE.Group();
  const hitZones: THREE.Mesh[] = [];
  const visorBars: THREE.Mesh[] = [];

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

  // Palette & material configuration per avatar
  const isRobot = id === 'bolt';
  const isBunny = id === 'luna';
  const isShiba = id === 'milo';

  const primaryHex = isRobot ? 0x628c8c : isBunny ? 0xeae2d6 : isShiba ? 0xc8822e : 0xb8753e;
  const secondaryHex = isRobot ? 0xcfdcdb : isBunny ? 0xf2c2c6 : 0xf5ebda;
  const stripeHex = isShiba ? 0x804b18 : 0x633919;
  const accentHex = isRobot ? 0xb86228 : isBunny ? 0xb8526c : isShiba ? 0x207373 : 0xc95228;
  const eyeHex = isRobot ? 0x1fc4d9 : isBunny ? 0x4c3f70 : isShiba ? 0x2c1e14 : 0x247350;
  const noseHex = isRobot ? 0x253034 : isShiba ? 0x261c17 : 0xcf5d57;

  // Varied PBR roughness & metalness across adjacent parts
  const primaryMat = regMat(
    new THREE.MeshStandardMaterial({
      color: primaryHex,
      roughness: isRobot ? 0.28 : 0.86,
      metalness: isRobot ? 0.72 : 0.0,
      bumpMap: isRobot ? textures.brushedBump : textures.furBump,
      bumpScale: isRobot ? 0.008 : 0.018,
    })
  );

  const secondaryMat = regMat(
    new THREE.MeshStandardMaterial({
      color: secondaryHex,
      roughness: isRobot ? 0.42 : 0.92,
      metalness: isRobot ? 0.35 : 0.0,
      bumpMap: isRobot ? textures.brushedBump : textures.furBump,
      bumpScale: isRobot ? 0.006 : 0.012,
    })
  );

  const darkMat = regMat(
    new THREE.MeshStandardMaterial({
      color: isRobot ? 0x222b2e : 0x261c15,
      roughness: 0.74,
      metalness: isRobot ? 0.4 : 0.04,
    })
  );

  const accentMat = regMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: isRobot ? 0.28 : 0.64,
      metalness: isRobot ? 0.82 : 0.04,
    })
  );

  const goldMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca538,
      roughness: 0.22,
      metalness: 0.9,
    })
  );

  const eyeWhiteMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfffcf6,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const eyeIrisMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: eyeHex,
      roughness: 0.14,
      clearcoat: 1.0,
      emissive: isRobot ? 0x1aa4b8 : 0x000000,
      emissiveIntensity: isRobot ? 1.15 : 0,
    })
  );

  const noseMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: noseHex,
      roughness: 0.22,
      clearcoat: 0.85,
    })
  );

  const pinkMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xdf8884,
      roughness: 0.8,
      metalness: 0.0,
    })
  );

  const mouthInMat = regMat(
    new THREE.MeshStandardMaterial({
      color: isRobot ? 0x192326 : 0x5c2324,
      roughness: 0.86,
    })
  );

  const stripeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: stripeHex,
      roughness: 0.88,
    })
  );

  const castShadow = true;

  // === GROUNDED FEET (pivot at y = 0) ===
  const footGeo = regGeo(new THREE.SphereGeometry(0.18, 20, 14));
  const pawPadGeo = regGeo(new THREE.SphereGeometry(0.065, 12, 10));
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, isRobot ? darkMat : primaryMat);
    foot.scale.set(0.95, 0.62, 1.38);
    foot.position.set(side * 0.24, 0.11, 0.08);
    foot.castShadow = castShadow;
    foot.receiveShadow = true;
    root.add(foot);

    const toe = new THREE.Mesh(pawPadGeo, secondaryMat);
    toe.scale.set(1.3, 0.65, 0.9);
    toe.position.set(side * 0.24, 0.10, 0.26);
    root.add(toe);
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
    new THREE.Vector2(0.48, 0.48),
    new THREE.Vector2(0.41, 0.72),
    new THREE.Vector2(0.28, 0.90),
    new THREE.Vector2(0.001, 0.94),
  ];
  const torsoGeo = regGeo(new THREE.LatheGeometry(torsoPts, 32));
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.castShadow = castShadow;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Belly patch seated cleanly proud of torso surface (zero Z-fighting/clipping)
  const bellyGeo = regGeo(new THREE.SphereGeometry(0.31, 24, 20));
  const belly = new THREE.Mesh(bellyGeo, secondaryMat);
  belly.scale.set(0.92, 1.05, 0.56);
  belly.position.set(0, 0.42, 0.345);
  belly.receiveShadow = true;
  bodyGroup.add(belly);

  if (isRobot) {
    // Chest indicator core on Bolt
    const coreRing = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.11, 0.022, 10, 24)), accentMat);
    coreRing.position.set(0, 0.49, 0.525);
    bodyGroup.add(coreRing);
    const coreGlow = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(0.088, 20)),
      regMat(
        new THREE.MeshStandardMaterial({
          color: 0x3adcf0,
          emissive: 0x22b8cf,
          emissiveIntensity: 0.9,
          roughness: 0.15,
        })
      )
    );
    coreGlow.position.set(0, 0.49, 0.53);
    bodyGroup.add(coreGlow);
  }
  addHitProxy(bodyGroup, 'tickle', 0.48, 0.45, hitMat, hitZones);

  // Collar / Bandana / Bow
  const collar = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.295, 0.048, 12, 32)), accentMat);
  collar.rotation.x = Math.PI / 2 + 0.08;
  collar.position.set(0, 0.87, 0.02);
  collar.castShadow = castShadow;
  bodyGroup.add(collar);

  collarAccent.position.set(0, 0.81, 0.31);
  bodyGroup.add(collarAccent);
  if (isBunny) {
    const bowGeo = regGeo(new THREE.SphereGeometry(0.085, 14, 12));
    const bowL = new THREE.Mesh(bowGeo, accentMat);
    bowL.scale.set(1.25, 0.72, 0.55);
    bowL.position.set(-0.085, 0, 0);
    const bowR = bowL.clone();
    bowR.position.set(0.085, 0, 0);
    const knot = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.048, 12, 10)), goldMat);
    collarAccent.add(bowL, bowR, knot);
  } else if (isShiba) {
    const bandana = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.22, 0.25, 4)), accentMat);
    bandana.rotation.set(Math.PI, Math.PI / 4, 0);
    bandana.scale.set(1.0, 1.0, 0.25);
    bandana.position.set(0, -0.08, 0.02);
    collarAccent.add(bandana);
    const tag = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 16)), goldMat);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(0, -0.01, 0.055);
    collarAccent.add(tag);
  } else {
    const bell = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.078, 18, 14)), goldMat);
    collarAccent.add(bell);
    const bellLine = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.076, 0.012, 8, 18)), darkMat);
    bellLine.rotation.x = Math.PI / 2;
    collarAccent.add(bellLine);
  }

  // === ARMS (articulated shoulders) ===
  const armGeo = regGeo(new THREE.CapsuleGeometry(0.115, 0.34, 8, 16));
  const handGeo = regGeo(new THREE.SphereGeometry(0.125, 16, 12));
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

    if (isRobot) {
      const joint = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.1, 14, 12)), accentMat);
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
    const puff = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.17, 16, 14)), secondaryMat);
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
    const tailMesh = new THREE.Mesh(regGeo(new THREE.TubeGeometry(curlCurve, 20, 0.095, 12, false)), primaryMat);
    tailMesh.castShadow = castShadow;
    tailGroup.add(tailMesh);
    const tailTip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.098, 12, 10)), secondaryMat);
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
      regGeo(new THREE.TubeGeometry(tailCurve, 20, isRobot ? 0.045 : 0.068, 12, false)),
      primaryMat
    );
    tailMesh.castShadow = castShadow;
    tailGroup.add(tailMesh);
    const tip = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(isRobot ? 0.07 : 0.074, 14, 12)),
      isRobot ? accentMat : secondaryMat
    );
    tip.position.set(0, 0.62, -0.36);
    tailGroup.add(tip);
  }

  // === HEAD GROUP ===
  headGroup.position.set(0, 1.24, 0.02);
  bodyGroup.add(headGroup);

  const headGeo = regGeo(new THREE.SphereGeometry(0.56, 32, 26));
  const headMesh = new THREE.Mesh(headGeo, primaryMat);
  headMesh.scale.set(1.06, 0.94, 0.96);
  headMesh.castShadow = castShadow;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  addHitProxy(headGroup, 'pet', 0.62, 0.08, hitMat, hitZones);

  // Plush cheeks
  if (!isRobot) {
    const cheekGeo = regGeo(new THREE.SphereGeometry(0.24, 18, 14));
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, isBunny ? secondaryMat : primaryMat);
      cheek.scale.set(1.0, 0.72, 0.62);
      cheek.position.set(side * 0.32, -0.11, 0.36);
      headGroup.add(cheek);
    }
  }

  // Forehead markings (Tabby stripes or Shiba brows)
  if (id === 'tom') {
    const stripeGeo = regGeo(new THREE.CapsuleGeometry(0.032, 0.16, 4, 8));
    for (const [x, rot] of [
      [0, 0],
      [-0.12, -0.18],
      [0.12, 0.18],
    ] as Array<[number, number]>) {
      const st = new THREE.Mesh(stripeGeo, stripeMat);
      st.position.set(x, 0.36, 0.42);
      st.rotation.set(-0.62, 0, rot);
      headGroup.add(st);
    }
  } else if (isShiba) {
    const browGeo = regGeo(new THREE.SphereGeometry(0.068, 12, 10));
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(browGeo, secondaryMat);
      brow.scale.set(1.15, 0.72, 0.55);
      brow.position.set(side * 0.19, 0.24, 0.46);
      headGroup.add(brow);
    }
  }

  // === EYES / VISOR ===
  if (isRobot) {
    const visorGeo = regGeo(new THREE.SphereGeometry(0.49, 28, 20, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.28, Math.PI * 0.42));
    const visorMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x10181b,
        roughness: 0.08,
        metalness: 0.25,
        clearcoat: 1.0,
      })
    );
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.02, 0.09);
    headGroup.add(visor);

    // Glowing LED eyes inside visor
    const ledGeo = regGeo(new THREE.CapsuleGeometry(0.065, 0.08, 6, 12));
    for (const [side, pupilGroup, lidGroup] of [
      [-1, leftPupil, leftEyelid],
      [1, rightPupil, rightEyelid],
    ] as Array<[-1 | 1, THREE.Group, THREE.Group]>) {
      pupilGroup.position.set(side * 0.19, 0.09, 0.535);
      const led = new THREE.Mesh(ledGeo, eyeIrisMat);
      led.scale.set(1.0, 1.0, 0.35);
      pupilGroup.add(led);
      headGroup.add(pupilGroup);

      lidGroup.position.set(side * 0.19, 0.22, 0.54);
      const shutter = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.18, 0.02, 0.06)), visorMat);
      lidGroup.add(shutter);
      headGroup.add(lidGroup);
    }

    // Talking LED waveform bar on Bolt's visor mouth
    jawGroup.position.set(0, -0.11, 0.54);
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.042, 0.055, 0.02)),
        eyeIrisMat
      );
      bar.position.set(i * 0.065, 0, 0);
      jawGroup.add(bar);
      visorBars.push(bar);
    }
    headGroup.add(jawGroup);
  } else {
    const eyeSocketGeo = regGeo(new THREE.SphereGeometry(0.145, 22, 18));
    const irisGeo = regGeo(new THREE.SphereGeometry(0.095, 18, 14));
    const pupilGeo = regGeo(new THREE.SphereGeometry(0.054, 14, 12));
    const glintGeo = regGeo(new THREE.SphereGeometry(0.026, 10, 8));
    const glintMat = regMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const lidGeo = regGeo(new THREE.SphereGeometry(0.156, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));

    for (const [side, pupilGroup, lidGroup] of [
      [-1, leftPupil, leftEyelid],
      [1, rightPupil, rightEyelid],
    ] as Array<[-1 | 1, THREE.Group, THREE.Group]>) {
      const eyeBall = new THREE.Mesh(eyeSocketGeo, eyeWhiteMat);
      eyeBall.scale.set(0.95, 1.08, 0.68);
      eyeBall.position.set(side * 0.21, 0.11, 0.45);
      headGroup.add(eyeBall);

      pupilGroup.position.set(side * 0.21, 0.11, 0.52);
      const iris = new THREE.Mesh(irisGeo, eyeIrisMat);
      iris.scale.set(0.92, 1.02, 0.38);
      pupilGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, darkMat);
      pupil.scale.set(0.88, 1.0, 0.36);
      pupil.position.set(0, 0, 0.028);
      pupilGroup.add(pupil);

      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(side * 0.022 + 0.015, 0.036, 0.044);
      pupilGroup.add(glint);
      headGroup.add(pupilGroup);

      lidGroup.position.set(side * 0.21, 0.11, 0.45);
      const lid = new THREE.Mesh(lidGeo, primaryMat);
      lid.scale.set(0.98, 1.1, 0.72);
      lid.rotation.x = -Math.PI * 0.55; // Open resting pose
      lidGroup.add(lid);
      headGroup.add(lidGroup);
    }

    // Muzzle & sculpted snout
    const muzzle = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.24, 22, 16)), secondaryMat);
    muzzle.scale.set(1.18, 0.78, isShiba ? 1.1 : 0.78);
    muzzle.position.set(0, -0.10, 0.46);
    headGroup.add(muzzle);

    // Nose
    const nose = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.068, 16, 12)), noseMat);
    nose.scale.set(1.18, 0.76, 0.85);
    nose.position.set(0, -0.02, isShiba ? 0.67 : 0.62);
    headGroup.add(nose);

    // Whiskers for Tom & Luna
    if (!isShiba) {
      const whiskerGeo = regGeo(new THREE.CylinderGeometry(0.006, 0.004, 0.28, 6));
      for (const side of [-1, 1]) {
        for (const row of [-1, 0, 1]) {
          const w = new THREE.Mesh(whiskerGeo, darkMat);
          w.position.set(side * 0.34, -0.11 + row * 0.04, 0.49);
          w.rotation.set(0, side * -0.35, Math.PI / 2 + side * row * 0.16);
          headGroup.add(w);
        }
      }
    }

    // Smile curves under nose
    const smileArcGeo = regGeo(new THREE.TorusGeometry(0.058, 0.012, 8, 16, Math.PI));
    for (const side of [-1, 1]) {
      const arc = new THREE.Mesh(smileArcGeo, darkMat);
      arc.position.set(side * 0.055, -0.105, isShiba ? 0.67 : 0.615);
      arc.rotation.set(0, 0, Math.PI);
      headGroup.add(arc);
    }
    const philtrum = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6)), darkMat);
    philtrum.position.set(0, -0.075, isShiba ? 0.68 : 0.625);
    headGroup.add(philtrum);

    // Articulated Jaw / Mouth for lip-sync
    jawGroup.position.set(0, -0.17, isShiba ? 0.63 : 0.585);
    const mouthCavity = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.105, 16, 12)), mouthInMat);
    mouthCavity.scale.set(1.15, 0.36, 0.52);
    jawGroup.add(mouthCavity);

    const tongue = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.062, 12, 10)), pinkMat);
    tongue.scale.set(1.0, 0.42, 0.72);
    tongue.position.set(0, -0.022, 0.028);
    jawGroup.add(tongue);
    headGroup.add(jawGroup);
  }

  // === EARS ===
  if (isBunny) {
    const earGeo = regGeo(new THREE.CapsuleGeometry(0.115, 0.56, 8, 16));
    const innerGeo = regGeo(new THREE.CapsuleGeometry(0.072, 0.42, 6, 12));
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
    const earOuterGeo = regGeo(new THREE.ConeGeometry(0.17, 0.34, 6));
    const antGeo = regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8));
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
      ant.position.set(side * 0.10, 0.30, 0);
      ant.rotation.z = side * -0.18;
      earGroup.add(ant);

      const tip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.045, 12, 10)), eyeIrisMat);
      tip.position.set(side * 0.12, 0.42, 0);
      earGroup.add(tip);
      headGroup.add(earGroup);
    }
  } else {
    const earOuterGeo = regGeo(new THREE.ConeGeometry(0.21, 0.42, 16));
    const earInnerGeo = regGeo(new THREE.ConeGeometry(0.125, 0.30, 12));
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
    tailGroup,
    collarAccent,
    visorBars: isRobot ? visorBars : undefined,
    hitZones,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
