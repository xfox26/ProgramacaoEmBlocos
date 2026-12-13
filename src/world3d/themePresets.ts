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
  envIntensity: number;
  dustColor: string;
  cloudColor: string;
  cloudOpacity: number;
  seabedColor: string;
  showStars: boolean;
  terrain: ThemeTerrainPalette;
}

/**
 * Presets unificados de atmosfera, iluminação, céu gradiente e terreno/vegetação por bioma (V-01 / ADR-017).
 * - `meadow`: manhã alegre com luz clara equilibrada e vegetação verde-fresca
 * - `park`: Golden Hour / tarde dourada com sol mais baixo, luz quente e horizonte pêssego-dourado
 * - `beach`: dia tropical com areia dourada legível e reflexos turquesa sem estourar brilhos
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
    hemiSkyColor: '#f5fbff',
    hemiGroundColor: '#7eb36e',
    hemiIntensity: 0.78,
    sunColor: '#fff4d9',
    sunIntensity: 1.16,
    sunDirection: [8, 14, 7],
    rimColor: '#b8e4ff',
    rimIntensity: 0.34,
    envIntensity: 0.24,
    dustColor: '#d9c5a0',
    cloudColor: '#ffffff',
    cloudOpacity: 0.92,
    seabedColor: '#2a7db5',
    showStars: false,
    terrain: {
      grassLight: '#6ec96e',
      grassDark: '#59b559',
      tallGrassLight: '#389945',
      tallGrassDark: '#267032',
      soil: '#966c49',
      water: '#4cb5f5',
      stepTrim: '#dfd2ba',
      fence: '#a87242',
      treeTrunkColor: '#855528',
      treeCanopyColors: ['#369656', '#2c874b', '#41a35d'],
      bushColors: ['#3ca158', '#328f4c', '#45ad61'],
      rockColors: ['#8692a6', '#748196', '#94a0b3'],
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
    hemiSkyColor: '#fff0d1',
    hemiGroundColor: '#a6985c',
    hemiIntensity: 0.82,
    sunColor: '#ffdda1',
    sunIntensity: 1.26,
    sunDirection: [13, 8.5, 6],
    rimColor: '#ffbe76',
    rimIntensity: 0.44,
    envIntensity: 0.26,
    dustColor: '#e3c28d',
    cloudColor: '#fff0d9',
    cloudOpacity: 0.88,
    seabedColor: '#2d8ac4',
    showStars: false,
    terrain: {
      grassLight: '#88c75e',
      grassDark: '#72b34d',
      tallGrassLight: '#4e9e40',
      tallGrassDark: '#377d2e',
      soil: '#88654a',
      water: '#52b8e8',
      stepTrim: '#e6d9c2',
      fence: '#9e683b',
      treeTrunkColor: '#784a26',
      treeCanopyColors: ['#52a142', '#68b048', '#cf9232'],
      bushColors: ['#4da647', '#40913d', '#5eb350'],
      rockColors: ['#918e9c', '#7f7c8a', '#9f99a6'],
    },
  },
  beach: {
    skyColor: '#bce8ff',
    skyTopColor: '#38a6f5',
    skyHorizonColor: '#b5ebff',
    skyBottomColor: '#78cbe0',
    fogColor: '#cdeeff',
    fogNear: 24,
    fogFar: 62,
    hemiSkyColor: '#f5f8eb',
    hemiGroundColor: '#d9b571',
    hemiIntensity: 0.76,
    sunColor: '#ffecc2',
    sunIntensity: 1.18,
    sunDirection: [6, 16, 8],
    rimColor: '#66dfd0',
    rimIntensity: 0.36,
    envIntensity: 0.22,
    dustColor: '#f5dfa6',
    cloudColor: '#ffffff',
    cloudOpacity: 0.94,
    seabedColor: '#1f88b8',
    showStars: false,
    terrain: {
      grassLight: '#e5cb85',
      grassDark: '#d6b96f',
      tallGrassLight: '#46ab53',
      tallGrassDark: '#338a40',
      soil: '#c29a58',
      water: '#36b5ed',
      stepTrim: '#eadcb9',
      fence: '#ad7d45',
      treeTrunkColor: '#916336',
      treeCanopyColors: ['#40a852', '#339445', '#50b85c'],
      bushColors: ['#42ab56', '#369649', '#52b863'],
      rockColors: ['#9c988f', '#8a857d', '#aba69c'],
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
    hemiIntensity: 1.04,
    sunColor: '#dceaff',
    sunIntensity: 1.22,
    sunDirection: [-10, 12, 8],
    rimColor: '#9bbcff',
    rimIntensity: 0.58,
    envIntensity: 0.34,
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

