import * as THREE from 'three';
import { AvatarId } from '../game/types';

export interface ProceduralTextures {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
  rugBump: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  furRoughness: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sunbeamMap: THREE.CanvasTexture;
  dustMoteMap: THREE.CanvasTexture;
  rippleMap: THREE.CanvasTexture;
  artMap: THREE.CanvasTexture;
  skyDay: THREE.CanvasTexture;
  skySunset: THREE.CanvasTexture;
  skyNight: THREE.CanvasTexture;
  irisMaps: Record<AvatarId, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeIrisTexture(
  outerHex: string,
  innerHex: string,
  glowHex: string,
  isCyber: boolean
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  // Base radial iris gradient
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 122);
  grad.addColorStop(0, glowHex);
  grad.addColorStop(0.45, innerHex);
  grad.addColorStop(0.84, outerHex);
  grad.addColorStop(1, '#120e0b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 126, 0, Math.PI * 2);
  ctx.fill();

  if (isCyber) {
    // Sleek cybernetic segmented HUD iris for Bolt
    ctx.strokeStyle = 'rgba(200, 250, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(60, 225, 245, 0.55)';
    ctx.lineWidth = 6;
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + 0.08;
      const a1 = a0 + 0.42;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, a0, a1);
      ctx.stroke();
    }
  } else {
    // Natural radial iris stroma fibers for organic life
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2 + Math.sin(i * 7.3) * 0.025;
      const r0 = 32 + ((i * 19) % 24);
      const r1 = 104 + ((i * 13) % 16);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(255, 252, 232, 0.24)' : 'rgba(18, 12, 8, 0.22)';
      ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.1;
      ctx.stroke();
    }

    // Soft dark limbal ring for crisp eye depth
    const limb = ctx.createRadialGradient(cx, cy, 94, cx, cy, 126);
    limb.addColorStop(0, 'rgba(12, 10, 8, 0)');
    limb.addColorStop(1, 'rgba(12, 10, 8, 0.65)');
    ctx.fillStyle = limb;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyTexture(mode: 'day' | 'sunset' | 'night'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 384);
  const g = ctx.createLinearGradient(0, 0, 0, 384);
  if (mode === 'day') {
    g.addColorStop(0, '#6db3e8');
    g.addColorStop(0.55, '#b8ddf7');
    g.addColorStop(1, '#fff3dc');
  } else if (mode === 'sunset') {
    g.addColorStop(0, '#3a4a78');
    g.addColorStop(0.42, '#c86c5c');
    g.addColorStop(0.75, '#f2a663');
    g.addColorStop(1, '#ffe4a6');
  } else {
    g.addColorStop(0, '#0d1529');
    g.addColorStop(0.6, '#1a2c4e');
    g.addColorStop(1, '#2b3e62');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 384);

  if (mode === 'night') {
    // Crisp soft stars
    for (let i = 0; i < 42; i++) {
      const sx = (i * 67 + 19) % 244 + 6;
      const sy = (i * 97 + 13) % 220 + 10;
      const r = i % 5 === 0 ? 1.9 : 1.1;
      ctx.fillStyle = `rgba(255, 250, 230, ${0.45 + ((i * 17) % 50) / 100})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing crescent moon
    ctx.save();
    ctx.fillStyle = '#fff5d6';
    ctx.shadowColor = '#fff5d6';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(178, 92, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#13203b';
    ctx.beginPath();
    ctx.arc(189, 86, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Warm sunlit clouds or glowing setting sun
    const sunColor = mode === 'day' ? 'rgba(255, 250, 224, 0.92)' : 'rgba(255, 214, 130, 0.95)';
    const sunY = mode === 'day' ? 115 : 228;
    const sg = ctx.createRadialGradient(170, sunY, 8, 170, sunY, 72);
    sg.addColorStop(0, sunColor);
    sg.addColorStop(1, 'rgba(255, 235, 190, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 256, 384);

    ctx.fillStyle = mode === 'day' ? 'rgba(255, 255, 255, 0.58)' : 'rgba(255, 196, 152, 0.35)';
    const clouds: Array<[number, number, number]> = [
      [62, 165, 28],
      [92, 160, 34],
      [126, 168, 24],
      [158, 240, 26],
      [188, 236, 30],
    ];
    for (const [x, y, r] of clouds) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Warm oak wood plank albedo & bump with subtle knot details
  const [wc, wctx] = makeCanvas(512, 512);
  const [wbc, wbctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#c49d72';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#999999';
  wbctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const tone = ((i * 37) % 21) - 10;
    wctx.fillStyle = `rgb(${198 + tone}, ${160 + tone * 0.8}, ${118 + tone * 0.6})`;
    wctx.fillRect(0, y, 512, plankH - 2);

    // Subtle organic wood grain fibers
    for (let g = 0; g < 32; g++) {
      const gy = y + (g / 32) * plankH;
      const alpha = 0.04 + ((g * 13 + i * 7) % 10) * 0.009;
      wctx.strokeStyle =
        g % 2 === 0 ? `rgba(104, 66, 32, ${alpha})` : `rgba(246, 224, 192, ${alpha * 0.9})`;
      wctx.lineWidth = 1.4;
      wctx.beginPath();
      wctx.moveTo(0, gy);
      const wave = ((i * 19 + g) % 5) - 2;
      wctx.bezierCurveTo(170, gy + wave, 340, gy - wave, 512, gy);
      wctx.stroke();

      wbctx.fillStyle = g % 2 === 0 ? 'rgba(84,84,84,0.24)' : 'rgba(186,186,186,0.2)';
      wbctx.fillRect(0, gy, 512, 1.5);
    }

    // Occasional subtle wood knot
    if (i % 3 === 1) {
      const kx = ((i * 163 + 80) % 380) + 60;
      const ky = y + plankH * 0.5;
      const kg = wctx.createRadialGradient(kx, ky, 2, kx, ky, 14);
      kg.addColorStop(0, 'rgba(92, 58, 30, 0.32)');
      kg.addColorStop(1, 'rgba(92, 58, 30, 0)');
      wctx.fillStyle = kg;
      wctx.fillRect(kx - 16, ky - 16, 32, 32);
    }

    // Plank seam
    wctx.fillStyle = 'rgba(78, 52, 28, 0.42)';
    wctx.fillRect(0, y + plankH - 2, 512, 2);
    wbctx.fillStyle = '#202020';
    wbctx.fillRect(0, y + plankH - 2, 512, 2);

    // Staggered end joint
    const jointX = ((i * 197 + 90) % 440) + 36;
    wctx.fillStyle = 'rgba(78, 52, 28, 0.3)';
    wctx.fillRect(jointX, y, 2, plankH);
    wbctx.fillStyle = '#2f2f2f';
    wbctx.fillRect(jointX, y, 2, plankH);
  }

  const woodMap = new THREE.CanvasTexture(wc);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(4, 4);
  woodMap.anisotropy = aniso;

  const woodBump = new THREE.CanvasTexture(wbc);
  woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.repeat.set(4, 4);
  woodBump.anisotropy = aniso;

  // 2. Woven circular studio rug with braided tassel border detail
  const [rc, rctx] = makeCanvas(512, 512);
  const [rbc, rbctx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  rctx.fillStyle = '#ede3d1';
  rctx.fillRect(0, 0, 512, 512);
  rbctx.fillStyle = '#808080';
  rbctx.fillRect(0, 0, 512, 512);

  const bands: Array<[number, string]> = [
    [252, '#d1bc9d'],
    [236, '#c2623f'],
    [216, '#efe6d6'],
    [176, '#3e736b'],
    [156, '#efe6d6'],
    [120, '#dfcfb6'],
    [86, '#efe6d6'],
    [54, '#c2623f'],
    [36, '#efe6d6'],
  ];
  for (const [rad, col] of bands) {
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.fillStyle = col;
    rctx.fill();
  }

  // Subtle woven diamond motif on outer ring
  rctx.strokeStyle = 'rgba(255, 248, 232, 0.35)';
  rctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    rctx.beginPath();
    rctx.moveTo(cx + Math.cos(a) * 180, cy + Math.sin(a) * 180);
    rctx.lineTo(cx + Math.cos(a + 0.08) * 196, cy + Math.sin(a + 0.08) * 196);
    rctx.lineTo(cx + Math.cos(a + 0.16) * 180, cy + Math.sin(a + 0.16) * 180);
    rctx.stroke();
  }

  for (let r = 8; r < 252; r += 5) {
    rctx.beginPath();
    rctx.arc(cx, cy, r, 0, Math.PI * 2);
    rctx.strokeStyle = r % 10 === 0 ? 'rgba(65, 48, 35, 0.09)' : 'rgba(255, 250, 240, 0.16)';
    rctx.lineWidth = 2;
    rctx.stroke();

    rbctx.beginPath();
    rbctx.arc(cx, cy, r, 0, Math.PI * 2);
    rbctx.strokeStyle = r % 10 === 0 ? '#505050' : '#bebebe';
    rbctx.lineWidth = 2.5;
    rbctx.stroke();
  }

  const rugMap = new THREE.CanvasTexture(rc);
  rugMap.colorSpace = THREE.SRGBColorSpace;
  rugMap.anisotropy = aniso;

  const rugBump = new THREE.CanvasTexture(rbc);
  rugBump.anisotropy = aniso;

  // 3. Soft lime-plaster wall bump
  const [pc, pctx] = makeCanvas(256, 256);
  pctx.fillStyle = '#808080';
  pctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const s = 1 + (i % 6);
    const v = 108 + ((i * 29) % 40);
    pctx.fillStyle = `rgb(${v},${v},${v})`;
    pctx.globalAlpha = 0.24;
    pctx.fillRect(x, y, s, s);
  }
  const plasterBump = new THREE.CanvasTexture(pc);
  plasterBump.wrapS = plasterBump.wrapT = THREE.RepeatWrapping;
  plasterBump.repeat.set(3, 2);

  // 4. Layered plush fur bump + roughness variation
  const [fc, fctx] = makeCanvas(512, 512);
  const [frc, frctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#7e7e7e';
  fctx.fillRect(0, 0, 512, 512);
  frctx.fillStyle = '#c8c8c8';
  frctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 97 + (i % 13) * 11) % 512;
    const y = (i * 53 + (i % 17) * 19) % 512;
    const shade = i % 3 === 0 ? '#bdbdbd' : i % 3 === 1 ? '#545454' : '#969696';
    fctx.fillStyle = shade;
    fctx.globalAlpha = 0.34;
    fctx.save();
    fctx.translate(x, y);
    fctx.rotate(((i % 7) - 3) * 0.08);
    fctx.fillRect(0, 0, 1.8, 9 + (i % 5));
    fctx.restore();
  }
  for (let i = 0; i < 2000; i++) {
    const x = (i * 71) % 256;
    const y = (i * 43) % 256;
    frctx.fillStyle = i % 2 === 0 ? 'rgba(235,235,235,0.3)' : 'rgba(165,165,165,0.3)';
    frctx.fillRect(x, y, 2, 7);
  }
  const furBump = new THREE.CanvasTexture(fc);
  furBump.wrapS = furBump.wrapT = THREE.RepeatWrapping;
  furBump.repeat.set(3, 3);
  furBump.anisotropy = aniso;

  const furRoughness = new THREE.CanvasTexture(frc);
  furRoughness.wrapS = furRoughness.wrapT = THREE.RepeatWrapping;
  furRoughness.repeat.set(3, 3);

  // 5. Brushed anodized metal bump for Bolt
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 98 + ((y * 19) % 56);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(0, y, 256, 1);
  }
  const brushedBump = new THREE.CanvasTexture(bc);
  brushedBump.wrapS = brushedBump.wrapT = THREE.RepeatWrapping;

  // 6. Soft radial contact shadow disc
  const [sc, sctx] = makeCanvas(256, 256);
  const grad = sctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(32, 22, 14, 0.65)');
  grad.addColorStop(0.5, 'rgba(32, 22, 14, 0.28)');
  grad.addColorStop(1, 'rgba(32, 22, 14, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(sc);

  // 7. Volumetric soft sunbeam gradient
  const [sbc, sbctx] = makeCanvas(256, 512);
  const sbg = sbctx.createLinearGradient(0, 0, 0, 512);
  sbg.addColorStop(0, 'rgba(255, 240, 200, 0.34)');
  sbg.addColorStop(0.55, 'rgba(255, 232, 185, 0.14)');
  sbg.addColorStop(1, 'rgba(255, 232, 185, 0)');
  sbctx.fillStyle = sbg;
  sbctx.fillRect(0, 0, 256, 512);
  // Soft lateral falloff mask
  sbctx.globalCompositeOperation = 'destination-in';
  const sideGrad = sbctx.createLinearGradient(0, 0, 256, 0);
  sideGrad.addColorStop(0, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(0.25, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(0.75, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sbctx.fillStyle = sideGrad;
  sbctx.fillRect(0, 0, 256, 512);
  const sunbeamMap = new THREE.CanvasTexture(sbc);

  // 8. Soft golden dust mote sprite
  const [dmc, dmctx] = makeCanvas(64, 64);
  const dmg = dmctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dmg.addColorStop(0, 'rgba(255, 248, 214, 0.95)');
  dmg.addColorStop(0.45, 'rgba(255, 235, 175, 0.42)');
  dmg.addColorStop(1, 'rgba(255, 235, 175, 0)');
  dmctx.fillStyle = dmg;
  dmctx.fillRect(0, 0, 64, 64);
  const dustMoteMap = new THREE.CanvasTexture(dmc);

  // 9. Expanding floor impact ripple ring
  const [rpc, rpctx] = makeCanvas(256, 256);
  rpctx.strokeStyle = 'rgba(255, 236, 198, 0.85)';
  rpctx.lineWidth = 10;
  rpctx.beginPath();
  rpctx.arc(128, 128, 102, 0, Math.PI * 2);
  rpctx.stroke();
  const rippleMap = new THREE.CanvasTexture(rpc);

  // 10. Minimalist warm mid-century framed wall art
  const [ac, actx] = makeCanvas(320, 400);
  actx.fillStyle = '#f2e8d6';
  actx.fillRect(0, 0, 320, 400);
  // Warm sunset arch & rolling hills
  actx.fillStyle = '#d47c54';
  actx.beginPath();
  actx.arc(160, 190, 86, 0, Math.PI * 2);
  actx.fill();
  actx.fillStyle = '#3d6f68';
  actx.beginPath();
  actx.moveTo(0, 290);
  actx.quadraticCurveTo(100, 210, 210, 280);
  actx.quadraticCurveTo(280, 240, 320, 265);
  actx.lineTo(320, 400);
  actx.lineTo(0, 400);
  actx.closePath();
  actx.fill();
  actx.fillStyle = '#b48a5b';
  actx.beginPath();
  actx.moveTo(0, 330);
  actx.quadraticCurveTo(140, 270, 320, 345);
  actx.lineTo(320, 400);
  actx.lineTo(0, 400);
  actx.closePath();
  actx.fill();
  const artMap = new THREE.CanvasTexture(ac);
  artMap.colorSpace = THREE.SRGBColorSpace;
  artMap.anisotropy = aniso;

  const skyDay = makeSkyTexture('day');
  const skySunset = makeSkyTexture('sunset');
  const skyNight = makeSkyTexture('night');

  const irisMaps: Record<AvatarId, THREE.CanvasTexture> = {
    tom: makeIrisTexture('#145037', '#2c9c6b', '#88e6b4', false),
    milo: makeIrisTexture('#261408', '#8a4c1e', '#e3a154', false),
    luna: makeIrisTexture('#2f2252', '#6a58a8', '#c8b8f5', false),
    bolt: makeIrisTexture('#0a4252', '#1ecce0', '#b8fcff', true),
  };

  return {
    woodMap,
    woodBump,
    rugMap,
    rugBump,
    plasterBump,
    furBump,
    furRoughness,
    brushedBump,
    contactShadow,
    sunbeamMap,
    dustMoteMap,
    rippleMap,
    artMap,
    skyDay,
    skySunset,
    skyNight,
    irisMaps,
    dispose: () => {
      woodMap.dispose();
      woodBump.dispose();
      rugMap.dispose();
      rugBump.dispose();
      plasterBump.dispose();
      furBump.dispose();
      furRoughness.dispose();
      brushedBump.dispose();
      contactShadow.dispose();
      sunbeamMap.dispose();
      dustMoteMap.dispose();
      rippleMap.dispose();
      artMap.dispose();
      skyDay.dispose();
      skySunset.dispose();
      skyNight.dispose();
      Object.values(irisMaps).forEach((t) => t.dispose());
    },
  };
}
