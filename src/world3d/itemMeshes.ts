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
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: starPalette ? starPalette.main : '#ffd43b',
        emissive: starPalette ? starPalette.dark : '#f59f00',
        emissiveIntensity: 0.25,
        roughness: 0.3,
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
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fishMat);
    body.scale.set(1.35, 0.85, 0.75);
    body.castShadow = true;
    group.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), fishMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.22;
    tail.castShadow = true;
    group.add(tail);
  }

  if (scale !== 1) {
    group.scale.setScalar(scale);
  }

  return group;
}
