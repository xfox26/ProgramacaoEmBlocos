import * as THREE from 'three';

export interface WindClockUniform {
  value: number;
}

export interface WindInstancedMaterialOptions {
  timeUniform?: WindClockUniform;
  roughness?: number;
  flatShading?: boolean;
  vertexColors?: boolean;
}

/**
 * Cria um uniform de relógio de vento compartilhável para que `Scene3DController`
 * atualize `uTime.value = t` em um único número por frame.
 */
export function createWindClockUniform(initialTime = 0): WindClockUniform {
  return { value: initialTime };
}

/**
 * Cria um MeshStandardMaterial com shader de vento via `onBeforeCompile` para `InstancedMesh`
 * de grama comum, grama alta e florzinhas silvestres:
 * - Raiz fixa (`position.y <= 0` não move; topo move proporcional a `max(0.0, position.y)`);
 * - Ondas contínuas de vento em coordenadas de mundo (`worldPos.xz`) + rajadas suaves (*gusts*);
 * - Mantém iluminação padrão, neblina, ACES tone mapping e `instanceColor` do Three.js.
 */
export function createWindInstancedMaterial(
  baseColorHex: string,
  swayStrength = 0.26,
  options: WindInstancedMaterialOptions = {},
): THREE.MeshStandardMaterial {
  const timeUniform = options.timeUniform ?? createWindClockUniform(0);
  const strengthUniform = { value: swayStrength };

  const material = new THREE.MeshStandardMaterial({
    color: baseColorHex,
    roughness: options.roughness ?? 0.72,
    metalness: 0,
    flatShading: options.flatShading ?? true,
    vertexColors: options.vertexColors ?? false,
  });

  material.customProgramCacheKey = () => 'wind-instanced-foliage-v1';
  material.userData.isWindInstanced = true;
  material.userData.uTime = timeUniform;
  material.userData.swayStrength = swayStrength;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uSwayStrength = strengthUniform;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
uniform float uTime;
uniform float uSwayStrength;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 windWorldPos = modelMatrix * mvPosition;
float windHeight = max( 0.0, position.y );
float windBend = windHeight * ( 0.45 + windHeight * 0.95 );
float windPhase = windWorldPos.x * 1.15 + windWorldPos.z * 0.85;
float windPrimary = sin( windPhase + uTime * 2.4 );
float windSecondary = cos( windWorldPos.x * 0.55 - windWorldPos.z * 0.72 + uTime * 1.35 ) * 0.5;
float windGust = 0.65 + 0.35 * sin( windWorldPos.x * 0.24 + windWorldPos.z * 0.18 - uTime * 0.85 );
float windDispX = ( windPrimary + windSecondary ) * windGust * uSwayStrength * windBend;
float windDispZ = cos( windPhase * 0.8 + uTime * 1.9 ) * 0.52 * windGust * uSwayStrength * windBend;
windWorldPos.x += windDispX;
windWorldPos.z += windDispZ;
windWorldPos.y -= ( windDispX * windDispX + windDispZ * windDispZ ) * 0.32;
mvPosition = viewMatrix * windWorldPos;
gl_Position = projectionMatrix * mvPosition;`,
    );
  };

  return material;
}
