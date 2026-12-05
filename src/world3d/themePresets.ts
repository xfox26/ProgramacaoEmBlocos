import type { LevelTheme } from '../types';

export interface SceneThemePreset {
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  seabedColor: string;
  showStars: boolean;
}

/**
 * Presets de atmosfera e iluminação por tema (V-01 / ADR-017).
 * Mesmo no tema `night`, a iluminação lunar mantém o tabuleiro 100% legível para crianças.
 */
export const SCENE_THEME_PRESETS: Record<LevelTheme, SceneThemePreset> = {
  meadow: {
    skyColor: '#dff2ff',
    fogColor: '#dff2ff',
    fogNear: 22,
    fogFar: 58,
    hemiSkyColor: '#ffffff',
    hemiGroundColor: '#9dc88d',
    hemiIntensity: 0.96,
    sunColor: '#fff6e0',
    sunIntensity: 1.35,
    seabedColor: '#2a7db5',
    showStars: false,
  },
  park: {
    skyColor: '#d7f1ff',
    fogColor: '#e2f5ff',
    fogNear: 22,
    fogFar: 58,
    hemiSkyColor: '#fffef5',
    hemiGroundColor: '#92cc7e',
    hemiIntensity: 1.0,
    sunColor: '#fff2cc',
    sunIntensity: 1.42,
    seabedColor: '#2d8ac4',
    showStars: false,
  },
  beach: {
    skyColor: '#bce8ff',
    fogColor: '#d8f3ff',
    fogNear: 24,
    fogFar: 62,
    hemiSkyColor: '#fffbe6',
    hemiGroundColor: '#efd08e',
    hemiIntensity: 1.05,
    sunColor: '#ffefc7',
    sunIntensity: 1.46,
    seabedColor: '#1f88b8',
    showStars: false,
  },
  night: {
    skyColor: '#1e2a45',
    fogColor: '#1e2a45',
    fogNear: 24,
    fogFar: 60,
    hemiSkyColor: '#bdd6ff',
    hemiGroundColor: '#485a7a',
    hemiIntensity: 1.08,
    sunColor: '#dceaff',
    sunIntensity: 1.24,
    seabedColor: '#162f52',
    showStars: true,
  },
};

export function getSceneThemePreset(theme: LevelTheme): SceneThemePreset {
  return SCENE_THEME_PRESETS[theme] ?? SCENE_THEME_PRESETS.meadow;
}
