import * as THREE from 'three';
import type { CollectibleVisual, ItemColor } from '../types';

export interface ItemColorPalette {
  main: string;
  light: string;
  dark: string;
}

export const ITEM_COLOR_PALETTES: Record<ItemColor, ItemColorPalette> = {
  blue: { main: '#339af0', light: '#74c0fc', dark: '#1c7ed6' },
  yellow: { main: '#fcc419', light: '#ffe066', dark: '#f08c00' },
  pink: { main: '#ff6b9d', light: '#ff94ba', dark: '#e64980' },
  green: { main: '#51cf66', light: '#8ce99a', dark: '#2f9e44' },
};

/**
 * Retorna a cor hex principal de um coletável para sincronizar efeitos de partículas coloridas.
 */
export function getItemPrimaryColorHex(
  visual: CollectibleVisual,
  color?: ItemColor,
): string {
  if (visual === 'yarn') {
    return ITEM_COLOR_PALETTES[color ?? 'pink'].main;
  }
  if (visual === 'star') {
    return color ? ITEM_COLOR_PALETTES[color].main : '#ffd43b';
  }
  return color ? ITEM_COLOR_PALETTES[color].main : '#ffb703';
}

/**
 * Cria geometria extrudada de estrela de 5 pontas com chanfro suave (bevel), centralizada na origem.
 */
export function createFivePointStarGeometry(
  outerRadius = 0.23,
  innerRadius = 0.105,
  depth = 0.06,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.max(0.014, depth * 0.4),
    bevelSize: Math.max(0.012, outerRadius * 0.08),
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.center();
  return geo;
}

/**
 * Cria o modelo 3D de um item coletável (novelo com fios enrolados e fiozinho solto, peixinho ou estrela),
 * usado tanto no mapa quanto na mochila do gatinho e dentro dos cestos de entrega.
 */
export function createCollectibleVisualGroup(
  visual: CollectibleVisual,
  color?: ItemColor,
  scale = 1,
): THREE.Group {
  const group = new THREE.Group();

  if (visual === 'yarn') {
    const yarnPalette = ITEM_COLOR_PALETTES[color ?? 'pink'];
    const coreMat = new THREE.MeshStandardMaterial({
      color: yarnPalette.main,
      roughness: 0.75,
    });
    const strandLightMat = new THREE.MeshStandardMaterial({
      color: yarnPalette.light,
      roughness: 0.7,
    });
    const strandDarkMat = new THREE.MeshStandardMaterial({
      color: yarnPalette.dark,
      roughness: 0.72,
    });

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), coreMat);
    core.castShadow = true;
    group.add(core);

    const ringGeo = new THREE.TorusGeometry(0.148, 0.022, 6, 18);
    const ringAngles: Array<[number, number, number]> = [
      [0.35, 0.2, 0],
      [1.25, -0.4, 0.5],
      [-0.6, 1.1, 0.3],
      [0.85, 1.8, -0.4],
      [-1.1, -0.7, 0.8],
    ];
    ringAngles.forEach(([rx, ry, rz], idx) => {
      const strand = new THREE.Mesh(
        ringGeo,
        idx % 2 === 0 ? strandLightMat : strandDarkMat,
      );
      strand.rotation.set(rx, ry, rz);
      strand.castShadow = true;
      group.add(strand);
    });

    const looseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, -0.05, 0.06),
      new THREE.Vector3(0.22, -0.14, 0.12),
      new THREE.Vector3(0.28, -0.19, 0.02),
      new THREE.Vector3(0.24, -0.22, -0.09),
    ]);
    const looseThread = new THREE.Mesh(
      new THREE.TubeGeometry(looseCurve, 12, 0.016, 6, false),
      strandLightMat,
    );
    looseThread.castShadow = true;
    group.add(looseThread);
  } else if (visual === 'star') {
    const starPalette = color ? ITEM_COLOR_PALETTES[color] : null;
    const starGeo = createFivePointStarGeometry(0.23, 0.105, 0.06);
    const star = new THREE.Mesh(
      starGeo,
      new THREE.MeshStandardMaterial({
        color: starPalette ? starPalette.main : '#ffd43b',
        emissive: starPalette ? starPalette.dark : '#f59f00',
        emissiveIntensity: 0.34,
        roughness: 0.24,
        metalness: 0.18,
      }),
    );
    star.castShadow = true;
    group.add(star);
  } else {
    const fishPalette = color ? ITEM_COLOR_PALETTES[color] : null;
    const fishMat = new THREE.MeshStandardMaterial({
      color: fishPalette ? fishPalette.main : '#ffb703',
      emissive: fishPalette ? fishPalette.dark : '#fb8500',
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: fishPalette ? fishPalette.light : '#ffd166',
      emissive: fishPalette ? fishPalette.dark : '#f59f00',
      emissiveIntensity: 0.15,
      roughness: 0.4,
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.25,
    });
    const eyePupilMat = new THREE.MeshStandardMaterial({
      color: '#1b263b',
      roughness: 0.2,
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fishMat);
    body.scale.set(1.35, 0.85, 0.75);
    body.castShadow = true;
    group.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), fishMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.22;
    tail.castShadow = true;
    group.add(tail);

    // Barbatana dorsal
    const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.12, 4), finMat);
    dorsalFin.scale.set(1.25, 1, 0.32);
    dorsalFin.position.set(-0.01, 0.145, 0);
    dorsalFin.rotation.z = 0.35;
    dorsalFin.castShadow = true;
    group.add(dorsalFin);

    // Olhinhos fofos + barbatanas peitorais dos dois lados
    const scleraGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const pupilGeo = new THREE.SphereGeometry(0.018, 6, 6);
    const pectoralGeo = new THREE.ConeGeometry(0.044, 0.095, 4);

    for (const side of [-1, 1] as const) {
      const sclera = new THREE.Mesh(scleraGeo, eyeWhiteMat);
      sclera.position.set(0.11, 0.036, side * 0.088);
      group.add(sclera);

      const pupil = new THREE.Mesh(pupilGeo, eyePupilMat);
      pupil.position.set(0.124, 0.039, side * 0.11);
      group.add(pupil);

      const pectoralFin = new THREE.Mesh(pectoralGeo, finMat);
      pectoralFin.scale.set(0.85, 1, 0.34);
      pectoralFin.position.set(0.02, -0.028, side * 0.118);
      pectoralFin.rotation.x = side * 0.95;
      pectoralFin.rotation.z = 0.45;
      group.add(pectoralFin);
    }
  }

  if (scale !== 1) {
    group.scale.setScalar(scale);
  }

  return group;
}
