import type { LevelTheme } from '../types';

export interface ThemeTerrainPalette {
  grassLight: string;
  grassDark: string;
  tallGrassLight: string;
  tallGrassDark: string;
  soil: string;
  water: string;
  stepTrim: string;
  fence: string;
  treeTrunkColor: string;
  treeCanopyColors: [string, string, string];
  bushColors: [string, string, string];
  rockColors: [string, string, string];
}

export interface SceneThemePreset {
  skyColor: string;
  skyTopColor: string;
  skyHorizonColor: string;
  skyBottomColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDirection: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  dustColor: string;
  cloudColor: string;
  cloudOpacity: number;
  seabedColor: string;
  showStars: boolean;
  terrain: ThemeTerrainPalette;
}

/**
 * Presets unificados de atmosfera, iluminação, céu gradiente e terreno/vegetação por bioma (V-01 / ADR-017).
 * - `meadow`: manhã alegre com luz clara e vegetação verde-fresca
 * - `park`: Golden Hour / tarde dourada com sol mais baixo, luz quente e horizonte pêssego-dourado
 * - `beach`: meio-dia tropical vibrante com reflexos turquesa
 * - `night`: noite aconchegante com luar lateral mantendo 100% de legibilidade para crianças
 */
export const SCENE_THEME_PRESETS: Record<LevelTheme, SceneThemePreset> = {
  meadow: {
    skyColor: '#dff2ff',
    skyTopColor: '#6ec3ff',
    skyHorizonColor: '#e4f4ff',
    skyBottomColor: '#cbe8d5',
    fogColor: '#dff2ff',
    fogNear: 22,
    fogFar: 58,
    hemiSkyColor: '#ffffff',
    hemiGroundColor: '#9dc88d',
    hemiIntensity: 0.96,
    sunColor: '#fff6e0',
    sunIntensity: 1.35,
    sunDirection: [8, 14, 7],
    rimColor: '#b8e4ff',
    rimIntensity: 0.42,
    dustColor: '#d9c5a0',
    cloudColor: '#ffffff',
    cloudOpacity: 0.92,
    seabedColor: '#2a7db5',
    showStars: false,
    terrain: {
      grassLight: '#7bd87b',
      grassDark: '#65c465',
      tallGrassLight: '#3ea34b',
      tallGrassDark: '#2b7a38',
      soil: '#9e7450',
      water: '#4cb5f5',
      stepTrim: '#e9dec9',
      fence: '#b07a49',
      treeTrunkColor: '#8b5a2b',
      treeCanopyColors: ['#399e5a', '#2f8f50', '#45ab62'],
      bushColors: ['#3ea85c', '#359650', '#48b566'],
      rockColors: ['#8e9aaf', '#7c899e', '#9ba7ba'],
    },
  },
  park: {
    skyColor: '#ffe4c4',
    skyTopColor: '#5c9be6',
    skyHorizonColor: '#ffcb8c',
    skyBottomColor: '#f2c185',
    fogColor: '#ffe0ba',
    fogNear: 22,
    fogFar: 58,
    hemiSkyColor: '#fff1d4',
    hemiGroundColor: '#b5a86b',
    hemiIntensity: 0.98,
    sunColor: '#ffe0a3',
    sunIntensity: 1.48,
    sunDirection: [13, 8.5, 6],
    rimColor: '#ffbe76',
    rimIntensity: 0.55,
    dustColor: '#e3c28d',
    cloudColor: '#fff0d9',
    cloudOpacity: 0.88,
    seabedColor: '#2d8ac4',
    showStars: false,
    terrain: {
      grassLight: '#94d468',
      grassDark: '#7dc056',
      tallGrassLight: '#52a644',
      tallGrassDark: '#3b8532',
      soil: '#8e6b4f',
      water: '#52b8e8',
      stepTrim: '#f2e6cf',
      fence: '#a36d3e',
      treeTrunkColor: '#7d4e29',
      treeCanopyColors: ['#56a846', '#6eb84c', '#d99b38'],
      bushColors: ['#52ad4c', '#459942', '#64ba56'],
      rockColors: ['#9996a3', '#878491', '#a8a2ad'],
    },
  },
  beach: {
    skyColor: '#bce8ff',
    skyTopColor: '#38a6f5',
    skyHorizonColor: '#c9f2ff',
    skyBottomColor: '#8ad8eb',
    fogColor: '#d8f3ff',
    fogNear: 24,
    fogFar: 62,
    hemiSkyColor: '#fffbe6',
    hemiGroundColor: '#efd08e',
    hemiIntensity: 1.05,
    sunColor: '#ffefc7',
    sunIntensity: 1.46,
    sunDirection: [6, 16, 8],
    rimColor: '#72efdd',
    rimIntensity: 0.48,
    dustColor: '#f5dfa6',
    cloudColor: '#ffffff',
    cloudOpacity: 0.94,
    seabedColor: '#1f88b8',
    showStars: false,
    terrain: {
      grassLight: '#f3dc9b',
      grassDark: '#e7cb82',
      tallGrassLight: '#4eb85c',
      tallGrassDark: '#399648',
      soil: '#cfa866',
      water: '#38bdf8',
      stepTrim: '#fff3d4',
      fence: '#b8864c',
      treeTrunkColor: '#9c6b3b',
      treeCanopyColors: ['#46b359', '#389e4c', '#58c264'],
      bushColors: ['#48b55d', '#3ca150', '#59c26b'],
      rockColors: ['#a6a29a', '#948f87', '#b5b0a6'],
    },
  },
  night: {
    skyColor: '#1e2a45',
    skyTopColor: '#0d1529',
    skyHorizonColor: '#243559',
    skyBottomColor: '#16223b',
    fogColor: '#1e2a45',
    fogNear: 24,
    fogFar: 60,
    hemiSkyColor: '#bdd6ff',
    hemiGroundColor: '#485a7a',
    hemiIntensity: 1.08,
    sunColor: '#dceaff',
    sunIntensity: 1.24,
    sunDirection: [-10, 12, 8],
    rimColor: '#9bbcff',
    rimIntensity: 0.62,
    dustColor: '#8aa4c2',
    cloudColor: '#4d628a',
    cloudOpacity: 0.45,
    seabedColor: '#162f52',
    showStars: true,
    terrain: {
      grassLight: '#569c86',
      grassDark: '#478673',
      tallGrassLight: '#367d6a',
      tallGrassDark: '#276152',
      soil: '#5e5057',
      water: '#2b6cb0',
      stepTrim: '#9cb3c9',
      fence: '#7f6d73',
      treeTrunkColor: '#5c4338',
      treeCanopyColors: ['#2d7a6e', '#24665c', '#368c7d'],
      bushColors: ['#328575', '#287063', '#3d9482'],
      rockColors: ['#6c7a91', '#5c6980', '#7c8ba3'],
    },
  },
};

export function getSceneThemePreset(theme: LevelTheme): SceneThemePreset {
  return SCENE_THEME_PRESETS[theme] ?? SCENE_THEME_PRESETS.meadow;
}

