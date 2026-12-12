import * as THREE from 'three';

export interface ProceduralTextureOptions {
  repeatX?: number;
  repeatY?: number;
  srgb?: boolean;
}

/**
 * Cria uma textura procedural estilizada usando Canvas2D no navegador (128×128, SRGBColorSpace, RepeatWrapping)
 * e faz fallback seguro para uma DataTexture 4×4 em ambientes Node/Vitest sem contexto 2D, sem nunca lançar erro.
 */
export function createProceduralCanvasTexture(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void,
  fallbackRgb: readonly [number, number, number] = [210, 210, 210],
  options: ProceduralTextureOptions = {},
): THREE.Texture {
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? 1;
  const useSrgb = options.srgb ?? true;
  const colorSpace = useSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawFn(ctx, size);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = colorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeatX, repeatY);
        texture.needsUpdate = true;
        return texture;
      }
    } catch {
      // Fallback seguro abaixo para Node/Vitest ou JSDOM sem suporte a Canvas2D
    }
  }

  const fbSize = 4;
  const data = new Uint8Array(fbSize * fbSize * 4);
  const [r, g, b] = fallbackRgb;
  for (let y = 0; y < fbSize; y++) {
    for (let x = 0; x < fbSize; x++) {
      const delta = ((x + y) % 2 === 0 ? 4 : -4);
      const idx = (y * fbSize + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r + delta));
      data[idx + 1] = Math.max(0, Math.min(255, g + delta));
      data[idx + 2] = Math.max(0, Math.min(255, b + delta));
      data[idx + 3] = 255;
    }
  }

  const fallback = new THREE.DataTexture(data, fbSize, fbSize, THREE.RGBAFormat);
  fallback.colorSpace = colorSpace;
  fallback.wrapS = THREE.RepeatWrapping;
  fallback.wrapT = THREE.RepeatWrapping;
  fallback.repeat.set(repeatX, repeatY);
  fallback.needsUpdate = true;
  return fallback;
}

/**
 * Textura leve de madeira estilizada pintada à mão (tábuas suaves, veios ondulados e nós sutis)
 * para pontes, portões, cercas, pisos `wood` e troncos.
 */
export function createWoodTexture(): THREE.Texture {
  return createProceduralCanvasTexture(
    128,
    (ctx, s) => {
      // Base clara neutra para multiplicar bem com cores do tema sem escurecer demais
      ctx.fillStyle = '#efe2d0';
      ctx.fillRect(0, 0, s, s);

      // 4 faixas de tábuas com leve variação tonal
      const plankH = s / 4;
      const tints = ['#f3e7d7', '#e9d8c2', '#efe1ce', '#e5d2ba'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = tints[i]!;
        ctx.fillRect(0, i * plankH, s, plankH);

        // Veios suaves ondulados dentro da tábua
        ctx.strokeStyle = 'rgba(150, 108, 68, 0.22)';
        ctx.lineWidth = 1.4;
        for (let g = 0; g < 3; g++) {
          const baseY = i * plankH + 6 + g * 8;
          ctx.beginPath();
          for (let x = 0; x <= s; x += 8) {
            const wave = Math.sin((x / s) * Math.PI * 2 + i * 1.4 + g * 0.9) * 2.1;
            if (x === 0) ctx.moveTo(x, baseY + wave);
            else ctx.lineTo(x, baseY + wave);
          }
          ctx.stroke();
        }

        // Nó sutil de madeira
        const knotX = ((i * 37 + 26) % (s - 24)) + 12;
        const knotY = i * plankH + plankH * 0.55;
        ctx.strokeStyle = 'rgba(132, 90, 52, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(knotX, knotY, 7, 3.2, 0.12, 0, Math.PI * 2);
        ctx.stroke();

        // Divisória horizontal entre tábuas + brilho sutil no chanfro superior
        ctx.fillStyle = 'rgba(110, 74, 42, 0.34)';
        ctx.fillRect(0, i * plankH, s, 2);
        ctx.fillStyle = 'rgba(255, 248, 238, 0.35)';
        ctx.fillRect(0, i * plankH + 2, s, 1.5);
      }

      // Emendas verticais alternadas entre tábuas
      ctx.fillStyle = 'rgba(110, 74, 42, 0.28)';
      ctx.fillRect(42, 0, 2, plankH);
      ctx.fillRect(92, plankH, 2, plankH);
      ctx.fillRect(28, plankH * 2, 2, plankH);
      ctx.fillRect(78, plankH * 3, 2, plankH);
    },
    [232, 214, 192],
  );
}

/**
 * Textura leve de lajotas de pedra estilizadas com rejunte sutil para pisos `stone`.
 */
export function createStoneTexture(): THREE.Texture {
  return createProceduralCanvasTexture(
    128,
    (ctx, s) => {
      // Fundo do rejunte suave
      ctx.fillStyle = '#aeb9c7';
      ctx.fillRect(0, 0, s, s);

      const blocks: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [
        { x: 4, y: 4, w: 56, h: 36, fill: '#eef3f8' },
        { x: 64, y: 4, w: 60, h: 36, fill: '#e2e9f2' },
        { x: 4, y: 44, w: 36, h: 38, fill: '#e4ebf3' },
        { x: 44, y: 44, w: 46, h: 38, fill: '#f1f5fa' },
        { x: 94, y: 44, w: 30, h: 38, fill: '#dfe7f0' },
        { x: 4, y: 86, w: 64, h: 38, fill: '#eaeff6' },
        { x: 72, y: 86, w: 52, h: 38, fill: '#e3eaf2' },
      ];

      for (const b of blocks) {
        const r = 6;
        ctx.fillStyle = b.fill;
        ctx.beginPath();
        ctx.moveTo(b.x + r, b.y);
        ctx.lineTo(b.x + b.w - r, b.y);
        ctx.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + r);
        ctx.lineTo(b.x + b.w, b.y + b.h - r);
        ctx.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w - r, b.y + b.h);
        ctx.lineTo(b.x + r, b.y + b.h);
        ctx.quadraticCurveTo(b.x, b.y + b.h, b.x, b.y + b.h - r);
        ctx.lineTo(b.x, b.y + r);
        ctx.quadraticCurveTo(b.x, b.y, b.x + r, b.y);
        ctx.closePath();
        ctx.fill();

        // Realce superior suave para sensação de chanfro
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(b.x + r, b.y + 1.5);
        ctx.lineTo(b.x + b.w - r, b.y + 1.5);
        ctx.stroke();
      }

      // Pontinhos sutis de textura mineral
      ctx.fillStyle = 'rgba(118, 132, 150, 0.24)';
      for (let i = 0; i < 36; i++) {
        const px = ((i * 53 + 11) % (s - 8)) + 4;
        const py = ((i * 31 + 19) % (s - 8)) + 4;
        ctx.fillRect(px, py, 2, 2);
      }
    },
    [224, 232, 240],
  );
}

/**
 * Textura leve de areia praiana com ondinhas suaves moldadas pelo vento para o bioma `beach`.
 */
export function createSandTexture(): THREE.Texture {
  return createProceduralCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#fbf3de';
      ctx.fillRect(0, 0, s, s);

      // Ondinhas suaves de duna repetíveis
      for (let row = 0; row < 6; row++) {
        const baseY = row * (s / 6) + 8;

        ctx.strokeStyle = 'rgba(205, 174, 114, 0.34)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let x = 0; x <= s; x += 6) {
          const y = baseY + Math.sin((x / s) * Math.PI * 2 + row * 1.05) * 3.4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 252, 240, 0.58)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let x = 0; x <= s; x += 6) {
          const y = baseY - 2.2 + Math.sin((x / s) * Math.PI * 2 + row * 1.05) * 3.4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Grãozinhos sutis dourados e perolados
      for (let i = 0; i < 64; i++) {
        const px = (i * 37 + 7) % s;
        const py = (i * 61 + 13) % s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(184, 146, 84, 0.25)';
        ctx.fillRect(px, py, 2, 2);
      }
    },
    [245, 233, 200],
  );
}

/**
 * Textura estilizada de caixa móvel (moldura de tábuas/papelão reforçado com travessas cruzadas).
 */
export function createCrateTexture(): THREE.Texture {
  return createProceduralCanvasTexture(
    128,
    (ctx, s) => {
      // Fundo interno de papelão/madeira clara
      ctx.fillStyle = '#e5b87c';
      ctx.fillRect(0, 0, s, s);

      // Linhas sutis horizontais de fibra/ondulado
      ctx.strokeStyle = 'rgba(156, 102, 46, 0.2)';
      ctx.lineWidth = 1.5;
      for (let y = 16; y < s - 16; y += 10) {
        ctx.beginPath();
        ctx.moveTo(14, y);
        ctx.lineTo(s - 14, y);
        ctx.stroke();
      }

      // Travessas diagonais cruzadas
      ctx.strokeStyle = '#c88c48';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(14, 14);
      ctx.lineTo(s - 14, s - 14);
      ctx.moveTo(s - 14, 14);
      ctx.lineTo(14, s - 14);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 236, 205, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 12);
      ctx.lineTo(s - 12, s - 16);
      ctx.stroke();

      // Moldura externa reforçada
      const border = 14;
      ctx.fillStyle = '#bd7f3c';
      ctx.fillRect(0, 0, s, border);
      ctx.fillRect(0, s - border, s, border);
      ctx.fillRect(0, 0, border, s);
      ctx.fillRect(s - border, 0, border, s);

      // Contorno interno da moldura
      ctx.strokeStyle = 'rgba(92, 56, 24, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(border, border, s - border * 2, s - border * 2);

      // Preguinhos/rebites nos 4 cantos
      const nails: Array<[number, number]> = [
        [7, 7],
        [s - 7, 7],
        [7, s - 7],
        [s - 7, s - 7],
      ];
      ctx.fillStyle = '#7c4d24';
      for (const [nx, ny] of nails) {
        ctx.beginPath();
        ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [214, 162, 102],
  );
}

/**
 * Textura luminosa de cáusticas estilizadas para projetar reflexos suaves no fundo da água (`seabed`).
 */
export function createCausticsTexture(): THREE.Texture {
  return createProceduralCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#0e283b';
      ctx.fillRect(0, 0, s, s);

      // Malha orgânica de anéis luminosos sobrepostos (seam-friendly via wrap 3×3)
      const cells: Array<[number, number, number]> = [
        [24, 28, 22],
        [74, 22, 26],
        [110, 44, 20],
        [44, 72, 25],
        [94, 88, 24],
        [20, 104, 22],
        [66, 114, 19],
      ];

      ctx.lineCap = 'round';
      for (const [cx, cy, r] of cells) {
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            const x = cx + ox;
            const y = cy + oy;
            if (x < -r - 8 || x > s + r + 8 || y < -r - 8 || y > s + r + 8) continue;

            ctx.strokeStyle = 'rgba(130, 232, 255, 0.35)';
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(235, 253, 255, 0.72)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    },
    [135, 218, 245],
    { srgb: false },
  );
}
