import type { ThemeMode } from '../engine/types';

export type EffectiveTheme = 'amoled';

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'amoled';
}

export function resolveEffectiveTheme(
  _preference: ThemeMode | string | null | undefined,
  _legacyHint?: string
): EffectiveTheme {
  return 'amoled';
}

export function getThemeChromeColor(_theme?: EffectiveTheme): string {
  return '#000000';
}
