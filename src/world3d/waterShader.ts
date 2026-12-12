import * as THREE from 'three';
import { createCausticsTexture } from './proceduralTextures';

export interface ShoreEdges {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
}

export interface StylizedWaterOptions {
  sunDirection?: [number, number, number];
  timeUniform?: { value: number };
}

export interface SeabedCausticsOptions {
  causticsTexture?: THREE.Texture;
  timeUniform?: { value: number };
}

/**
 * Cria a geometria subdividida (4×4 segmentos) de um tile de água com o atributo `aShore`
 * (`0` no centro, `1` nas arestas que encostam em terra/obstáculo), permitindo espuma animada
 * perfeitamente alinhada às margens sem emendas entre tiles vizinhos.
 */
export function createWaterTileGeometry(
  tileSize: number,
  shoreEdges: ShoreEdges,
): THREE.BufferGeometry {
  // Leve sobreposição (1.006) para eliminar frestas sub-pixel entre tiles de água
  const span = tileSize * 1.006;
  const half = span * 0.5;
  const geometry = new THREE.PlaneGeometry(span, span, 4, 4);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const shoreValues = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);

    // Após rotateX(-PI/2): Norte = -Z (-half), Sul = +Z (+half), Oeste = -X (-half), Leste = +X (+half)
    const distN = (vz + half) / half; // 0 na borda Norte, 1 no centro
    const distS = (half - vz) / half; // 0 na borda Sul, 1 no centro
    const distW = (vx + half) / half; // 0 na borda Oeste, 1 no centro
    const distE = (half - vx) / half; // 0 na borda Leste, 1 no centro

    const shoreN = shoreEdges.n ? Math.max(0, Math.min(1, 1 - distN)) : 0;
    const shoreS = shoreEdges.s ? Math.max(0, Math.min(1, 1 - distS)) : 0;
    const shoreW = shoreEdges.w ? Math.max(0, Math.min(1, 1 - distW)) : 0;
    const shoreE = shoreEdges.e ? Math.max(0, Math.min(1, 1 - distE)) : 0;

    shoreValues[i] = Math.max(shoreN, shoreS, shoreW, shoreE);
  }

  geometry.setAttribute('aShore', new THREE.BufferAttribute(shoreValues, 1));
  return geometry;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  attribute float aShore;

  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vShore;
  varying float vWave;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float wx = worldPos.x;
    float wz = worldPos.z;

    // Ondas contínuas em coordenadas de mundo (zero emendas entre tiles adjacentes)
    float w1 = sin(wx * 2.1 + uTime * 2.2);
    float w2 = cos(wz * 1.9 + uTime * 1.7);
    float w3 = sin((wx + wz) * 1.35 - uTime * 1.4) * 0.45;
    float shoreDamp = mix(1.0, 0.42, aShore);
    float amp = 0.018 * shoreDamp;

    worldPos.y += (w1 + w2 + w3) * amp;

    // Normal analítica contínua para brilho especular estilizado
    float dWdX = (cos(wx * 2.1 + uTime * 2.2) * 2.1 + cos((wx + wz) * 1.35 - uTime * 1.4) * 0.6075) * amp;
    float dWdZ = (-sin(wz * 1.9 + uTime * 1.7) * 1.9 + cos((wx + wz) * 1.35 - uTime * 1.4) * 0.6075) * amp;

    vWorldNormal = normalize(vec3(-dWdX, 1.0, -dWdZ));
    vWorldPos = worldPos.xyz;
    vShore = aShore;
    vWave = (w1 + w2) * 0.5;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBaseColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDir;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vShore;
  varying float vWave;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    // Gradiente de cor suave entre cristas e vales + águas mais claras perto da margem
    float waveMix = clamp(vWave * 0.45 + 0.5, 0.0, 1.0);
    vec3 color = mix(uDeepColor, uBaseColor, mix(0.32, 0.96, waveMix));
    color = mix(color, mix(uBaseColor, uFoamColor, 0.34), vShore * 0.48);

    // Iluminação difusa suave e leve fresnel nas bordas rasantes
    float ndl = max(dot(N, L), 0.0);
    color *= 0.86 + 0.22 * ndl;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    color = mix(color, uFoamColor, fresnel * 0.22);

    // Brilho especular estilizado (toon sparkle) sobre as cristas
    float spec = pow(max(dot(N, H), 0.0), 34.0);
    float sparklePattern = sin(vWorldPos.x * 5.2 + uTime * 2.4) * cos(vWorldPos.z * 4.8 - uTime * 1.9);
    float toonSparkle = smoothstep(0.42, 0.54, spec + sparklePattern * 0.14) * 0.58;
    color += uFoamColor * toonSparkle;

    // Espuma branca animada na margem controlada por vShore
    float shoreWobble =
      sin(vWorldPos.x * 5.8 + vWorldPos.z * 5.2 + uTime * 3.0) * 0.12 +
      cos(vWorldPos.x * 3.4 - vWorldPos.z * 4.1 - uTime * 2.2) * 0.08;
    float shoreSignal = vShore + shoreWobble * step(0.02, vShore);
    float mainFoam = smoothstep(0.52, 0.78, shoreSignal);
    float rippleFoam =
      smoothstep(0.24, 0.36, shoreSignal) *
      (1.0 - smoothstep(0.38, 0.50, shoreSignal)) *
      0.48;
    float foam = clamp(mainFoam + rippleFoam, 0.0, 1.0);
    color = mix(color, uFoamColor, foam * 0.92);

    float alpha = mix(0.82, 0.96, foam);
    gl_FragColor = vec4(color, alpha);
  }
`;

/**
 * Cria o ShaderMaterial estilizado leve para água contínua com ondas em coordenadas de mundo,
 * brilho especular toon e espuma animada na margem (`aShore`).
 */
export function createStylizedWaterMaterial(
  baseColorHex: string,
  foamColorHex = '#f0fcff',
  options: StylizedWaterOptions = {},
): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(baseColorHex);
  const deepColor = baseColor.clone().offsetHSL(-0.02, 0.08, -0.18);
  const foamColor = new THREE.Color(foamColorHex);
  const sunDirTuple = options.sunDirection ?? [8, 14, 7];
  const sunDir = new THREE.Vector3(sunDirTuple[0], sunDirTuple[1], sunDirTuple[2]).normalize();
  const timeUniform = options.timeUniform ?? { value: 0 };

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uBaseColor: { value: baseColor },
      uDeepColor: { value: deepColor },
      uFoamColor: { value: foamColor },
      uSunDir: { value: sunDir },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });

  material.userData.isStylizedWater = true;
  return material;
}

const SEABED_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SEABED_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBaseColor;
  uniform vec3 uCausticsColor;
  uniform sampler2D uCausticsMap;

  varying vec3 vWorldPos;

  void main() {
    vec2 uvA = vWorldPos.xz * 0.34 + vec2(uTime * 0.045, uTime * 0.032);
    vec2 uvB = vWorldPos.xz * 0.27 + vec2(-uTime * 0.038, uTime * 0.052);

    float texA = texture2D(uCausticsMap, uvA).g;
    float texB = texture2D(uCausticsMap, uvB).g;
    float texCaustic = smoothstep(0.45, 0.92, (texA + texB) * 0.68);

    // Interferência analítica leve garante cáusticas visíveis e fluidas em qualquer dispositivo
    float waveA = sin(vWorldPos.x * 2.4 + vWorldPos.z * 1.9 + uTime * 1.6);
    float waveB = cos(vWorldPos.x * 1.8 - vWorldPos.z * 2.6 - uTime * 1.3);
    float analytical = smoothstep(0.42, 0.95, abs(waveA + waveB) * 0.5);

    float causticMask = clamp(texCaustic * 0.65 + analytical * 0.45, 0.0, 1.0);
    vec3 color = mix(uBaseColor, uCausticsColor, causticMask * 0.34);

    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Cria o ShaderMaterial para o fundo marinho (`seabed`) com brilho suave de cáusticas animado em `uTime`.
 */
export function createSeabedCausticsMaterial(
  baseColorHex: string,
  options: SeabedCausticsOptions = {},
): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(baseColorHex);
  const causticsColor = baseColor.clone().offsetHSL(0.02, 0.12, 0.36);
  const timeUniform = options.timeUniform ?? { value: 0 };
  const causticsMap = options.causticsTexture ?? createCausticsTexture();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uBaseColor: { value: baseColor },
      uCausticsColor: { value: causticsColor },
      uCausticsMap: { value: causticsMap },
    },
    vertexShader: SEABED_VERTEX_SHADER,
    fragmentShader: SEABED_FRAGMENT_SHADER,
  });

  material.userData.isSeabedCaustics = true;
  return material;
}
