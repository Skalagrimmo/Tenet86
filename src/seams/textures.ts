// === SEAM: PROCEDURAL TEXTURES ===
// Генерація ретро-PS1 / кіберпанк текстур через 2D Canvas без зовнішніх файлів (0 помилок 404).

import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  pixelated = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (pixelated) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  panelka: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  mosaic: THREE.CanvasTexture;
  circuit: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  createSignTexture: (title: string, subtitle: string, accent: string, bg?: string) => THREE.CanvasTexture;
  dispose: () => void;
}

export function buildTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const disposables: THREE.Texture[] = [];

  // 1. Київська панелька (128x128) з вікнами 80-х і теплим світлом
  const [pCanvas, pCtx] = createCanvas(128, 128);
  pCtx.fillStyle = '#1e242c';
  pCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      pCtx.strokeStyle = '#13171d';
      pCtx.lineWidth = 2;
      pCtx.strokeRect(x + 1, y + 1, 30, 30);
      // Random lit amber/cyan CRT window
      const r = ((x * 13 + y * 29) % 11);
      if (r < 3) {
        pCtx.fillStyle = r === 0 ? '#ffb000' : r === 1 ? '#22d3ee' : '#33ff66';
        pCtx.fillRect(x + 7, y + 7, 18, 16);
        pCtx.fillStyle = 'rgba(0,0,0,0.35)';
        pCtx.fillRect(x + 15, y + 7, 2, 16);
      } else {
        pCtx.fillStyle = '#0c1016';
        pCtx.fillRect(x + 7, y + 7, 18, 16);
      }
    }
  }
  const panelka = finalizeTexture(pCanvas, maxAnisotropy, 2, 2);
  disposables.push(panelka);

  // 2. Мокрий асфальт (64x64)
  const [aCanvas, aCtx] = createCanvas(64, 64);
  aCtx.fillStyle = '#141920';
  aCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 420; i++) {
    const x = (i * 37) % 64;
    const y = (i * 53) % 64;
    aCtx.fillStyle = i % 3 === 0 ? '#1f2833' : '#0d1117';
    aCtx.fillRect(x, y, 2, 2);
  }
  aCtx.fillStyle = 'rgba(255, 176, 0, 0.25)';
  aCtx.fillRect(30, 0, 4, 24);
  const asphalt = finalizeTexture(aCanvas, maxAnisotropy, 8, 8);
  disposables.push(asphalt);

  // 3. Подільська бруківка (64x64)
  const [cCanvas, cCtx] = createCanvas(64, 64);
  cCtx.fillStyle = '#1a1f27';
  cCtx.fillRect(0, 0, 64, 64);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const ox = (row % 2) * 8;
      cCtx.fillStyle = (row + col) % 2 === 0 ? '#272f3b' : '#202630';
      cCtx.fillRect((col * 16 + ox) % 64, row * 8, 14, 6);
    }
  }
  const cobble = finalizeTexture(cCanvas, maxAnisotropy, 10, 10);
  disposables.push(cobble);

  // 4. Промисловий бетон ТЕЦ (64x64)
  const [conCanvas, conCtx] = createCanvas(64, 64);
  conCtx.fillStyle = '#252b34';
  conCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 300; i++) {
    conCtx.fillStyle = i % 2 === 0 ? '#2e3642' : '#1b2028';
    conCtx.fillRect((i * 19) % 64, (i * 41) % 64, 3, 2);
  }
  conCtx.strokeStyle = '#161a21';
  conCtx.lineWidth = 2;
  conCtx.strokeRect(0, 0, 64, 64);
  const concrete = finalizeTexture(conCanvas, maxAnisotropy, 4, 4);
  disposables.push(concrete);

  // 5. Попереджувальна смуга ТЕЦ (64x64)
  const [hCanvas, hCtx] = createCanvas(64, 64);
  hCtx.fillStyle = '#15181e';
  hCtx.fillRect(0, 0, 64, 64);
  hCtx.fillStyle = '#ffb000';
  for (let i = -64; i < 128; i += 24) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 12, 0);
    hCtx.lineTo(i - 20, 64);
    hCtx.lineTo(i - 32, 64);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazard = finalizeTexture(hCanvas, maxAnisotropy, 2, 1);
  disposables.push(hazard);

  // 6. Київська модерністська мозаїка 80-х (64x64)
  const [mCanvas, mCtx] = createCanvas(64, 64);
  mCtx.fillStyle = '#17212b';
  mCtx.fillRect(0, 0, 64, 64);
  const colors = ['#ffb000', '#22d3ee', '#ef4444', '#e2e8f0'];
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const dist = Math.abs(x - 28) + Math.abs(y - 28);
      mCtx.fillStyle = dist < 24 ? colors[(x / 8 + y / 8) % colors.length] : '#22303f';
      mCtx.fillRect(x + 1, y + 1, 6, 6);
    }
  }
  const mosaic = finalizeTexture(mCanvas, maxAnisotropy, 2, 1);
  disposables.push(mosaic);

  // 7. Плата «Електрон» (64x64)
  const [cirCanvas, cirCtx] = createCanvas(64, 64);
  cirCtx.fillStyle = '#0a2216';
  cirCtx.fillRect(0, 0, 64, 64);
  cirCtx.strokeStyle = '#33ff66';
  cirCtx.lineWidth = 2;
  for (let i = 8; i < 64; i += 14) {
    cirCtx.beginPath();
    cirCtx.moveTo(0, i);
    cirCtx.lineTo(i, i);
    cirCtx.lineTo(i + 8, 64);
    cirCtx.stroke();
    cirCtx.fillStyle = '#ffb000';
    cirCtx.fillRect(i - 2, i - 2, 4, 4);
  }
  const circuit = finalizeTexture(cirCanvas, maxAnisotropy, 1, 1);
  disposables.push(circuit);

  // 8. Нічний Дніпро (64x64)
  const [wCanvas, wCtx] = createCanvas(64, 64);
  wCtx.fillStyle = '#071420';
  wCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 80; i++) {
    wCtx.fillStyle = i % 4 === 0 ? '#113048' : '#0b2235';
    wCtx.fillRect((i * 23) % 58, (i * 17) % 62, 10, 2);
  }
  const water = finalizeTexture(wCanvas, maxAnisotropy, 12, 12);
  disposables.push(water);

  // 9. Обухівський берег / земля (64x64)
  const [gCanvas, gCtx] = createCanvas(64, 64);
  gCtx.fillStyle = '#131d17';
  gCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 240; i++) {
    gCtx.fillStyle = i % 3 === 0 ? '#1c2b21' : '#0e1611';
    gCtx.fillRect((i * 31) % 64, (i * 17) % 64, 3, 3);
  }
  const grass = finalizeTexture(gCanvas, maxAnisotropy, 12, 12);
  disposables.push(grass);

  const createSignTexture = (
    title: string,
    subtitle: string,
    accent: string,
    bg = '#0c1118'
  ): THREE.CanvasTexture => {
    const [sCanvas, sCtx] = createCanvas(256, 96);
    sCtx.fillStyle = bg;
    sCtx.fillRect(0, 0, 256, 96);
    sCtx.strokeStyle = accent;
    sCtx.lineWidth = 4;
    sCtx.strokeRect(4, 4, 248, 88);

    sCtx.fillStyle = accent;
    sCtx.font = 'bold 26px monospace';
    sCtx.textAlign = 'center';
    sCtx.fillText(title, 128, 44);

    sCtx.fillStyle = '#cbd5e1';
    sCtx.font = 'bold 14px monospace';
    sCtx.fillText(subtitle, 128, 72);

    const tex = finalizeTexture(sCanvas, maxAnisotropy, 1, 1);
    disposables.push(tex);
    return tex;
  };

  return {
    panelka,
    asphalt,
    cobble,
    concrete,
    hazard,
    mosaic,
    circuit,
    water,
    grass,
    createSignTexture,
    dispose: () => {
      disposables.forEach((t) => t.dispose());
    },
  };
}
