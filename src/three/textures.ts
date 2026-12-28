import * as THREE from 'three';

export interface ProceduralTextures {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
  rugBump: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Warm oak wood plank albedo & bump
  const [wc, wctx] = makeCanvas(512, 512);
  const [wbc, wbctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#c9a67c';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#999999';
  wbctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const tone = ((i * 37) % 19) - 9;
    wctx.fillStyle = `rgb(${202 + tone}, ${165 + tone * 0.8}, ${122 + tone * 0.6})`;
    wctx.fillRect(0, y, 512, plankH - 2);

    // Subtle wood grain fibers
    for (let g = 0; g < 26; g++) {
      const gy = y + (g / 26) * plankH;
      const alpha = 0.04 + ((g * 13 + i * 7) % 10) * 0.008;
      wctx.fillStyle = g % 2 === 0 ? `rgba(110, 72, 38, ${alpha})` : `rgba(245, 224, 194, ${alpha * 0.9})`;
      wctx.fillRect(0, gy, 512, 1.5);

      wbctx.fillStyle = g % 2 === 0 ? 'rgba(90,90,90,0.22)' : 'rgba(180,180,180,0.18)';
      wbctx.fillRect(0, gy, 512, 1.5);
    }

    // Plank seam
    wctx.fillStyle = 'rgba(92, 62, 36, 0.35)';
    wctx.fillRect(0, y + plankH - 2, 512, 2);
    wbctx.fillStyle = '#262626';
    wbctx.fillRect(0, y + plankH - 2, 512, 2);

    // Staggered vertical end joint
    const jointX = ((i * 197 + 90) % 440) + 36;
    wctx.fillStyle = 'rgba(92, 62, 36, 0.25)';
    wctx.fillRect(jointX, y, 2, plankH);
    wbctx.fillStyle = '#333333';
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

  // 2. Woven circular studio rug
  const [rc, rctx] = makeCanvas(512, 512);
  const [rbc, rbctx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  rctx.fillStyle = '#ede3d1';
  rctx.fillRect(0, 0, 512, 512);
  rbctx.fillStyle = '#808080';
  rbctx.fillRect(0, 0, 512, 512);

  const bands: Array<[number, string]> = [
    [250, '#d8c5a8'],
    [232, '#c86c49'],
    [214, '#efe6d6'],
    [172, '#4a7c73'],
    [156, '#efe6d6'],
    [118, '#e3d5bd'],
    [88, '#efe6d6'],
  ];
  for (const [rad, col] of bands) {
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.fillStyle = col;
    rctx.fill();
  }

  // Concentric woven ribs
  for (let r = 8; r < 252; r += 6) {
    rctx.beginPath();
    rctx.arc(cx, cy, r, 0, Math.PI * 2);
    rctx.strokeStyle = r % 12 === 0 ? 'rgba(65, 48, 35, 0.08)' : 'rgba(255, 250, 240, 0.14)';
    rctx.lineWidth = 2;
    rctx.stroke();

    rbctx.beginPath();
    rbctx.arc(cx, cy, r, 0, Math.PI * 2);
    rbctx.strokeStyle = r % 12 === 0 ? '#555555' : '#b8b8b8';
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
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const s = 1 + (i % 5);
    const v = 112 + ((i * 29) % 34);
    pctx.fillStyle = `rgb(${v},${v},${v})`;
    pctx.globalAlpha = 0.22;
    pctx.fillRect(x, y, s, s);
  }
  const plasterBump = new THREE.CanvasTexture(pc);
  plasterBump.wrapS = plasterBump.wrapT = THREE.RepeatWrapping;
  plasterBump.repeat.set(3, 2);

  // 4. Soft plush fur grain bump
  const [fc, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#808080';
  fctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = (i * 97 + (i % 13) * 7) % 256;
    const y = (i * 53 + (i % 17) * 11) % 256;
    const shade = i % 2 === 0 ? '#a8a8a8' : '#585858';
    fctx.fillStyle = shade;
    fctx.globalAlpha = 0.3;
    fctx.fillRect(x, y, 2, 5);
  }
  const furBump = new THREE.CanvasTexture(fc);
  furBump.wrapS = furBump.wrapT = THREE.RepeatWrapping;
  furBump.repeat.set(2, 2);

  // 5. Brushed metal linear bump for Bolt
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 105 + ((y * 19) % 45);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(0, y, 256, 1);
  }
  const brushedBump = new THREE.CanvasTexture(bc);
  brushedBump.wrapS = brushedBump.wrapT = THREE.RepeatWrapping;

  // 6. Soft radial contact shadow disc
  const [sc, sctx] = makeCanvas(256, 256);
  const grad = sctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(38, 28, 18, 0.56)');
  grad.addColorStop(0.55, 'rgba(38, 28, 18, 0.24)');
  grad.addColorStop(1, 'rgba(38, 28, 18, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(sc);

  return {
    woodMap,
    woodBump,
    rugMap,
    rugBump,
    plasterBump,
    furBump,
    brushedBump,
    contactShadow,
    dispose: () => {
      woodMap.dispose();
      woodBump.dispose();
      rugMap.dispose();
      rugBump.dispose();
      plasterBump.dispose();
      furBump.dispose();
      brushedBump.dispose();
      contactShadow.dispose();
    },
  };
}
