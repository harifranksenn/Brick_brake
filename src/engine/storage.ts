import type { BallSkinId } from './types';

export interface PersistedData {
  highScore: number;
  gems: number;
  stageStars: Record<number, number>;
  skin: BallSkinId;
  is3D: boolean;
}

const STORAGE_KEY = 'brick_brake_save_v1';

const VALID_SKINS: ReadonlySet<BallSkinId> = new Set([
  'classic',
  'cyan',
  'gold',
  'emerald',
  'ruby',
  'plasma',
]);

export function getDefaultPersistedData(): PersistedData {
  return {
    highScore: 0,
    gems: 500,
    stageStars: {},
    skin: 'classic',
    is3D: false,
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadPersistedData(): PersistedData {
  const defaults = getDefaultPersistedData();
  const storage = getSafeStorage();
  if (!storage) {
    return defaults;
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    const stageStars: Record<number, number> = {};
    if (parsed.stageStars && typeof parsed.stageStars === 'object') {
      for (const [k, v] of Object.entries(parsed.stageStars)) {
        const idx = Number(k);
        const stars = Number(v);
        if (Number.isInteger(idx) && idx >= 0 && Number.isFinite(stars)) {
          stageStars[idx] = Math.max(0, Math.min(3, Math.floor(stars)));
        }
      }
    }

    return {
      highScore:
        typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore) && parsed.highScore >= 0
          ? Math.floor(parsed.highScore)
          : defaults.highScore,
      gems:
        typeof parsed.gems === 'number' && Number.isFinite(parsed.gems) && parsed.gems >= 0
          ? Math.floor(parsed.gems)
          : defaults.gems,
      stageStars,
      skin:
        typeof parsed.skin === 'string' && VALID_SKINS.has(parsed.skin as BallSkinId)
          ? (parsed.skin as BallSkinId)
          : defaults.skin,
      is3D: typeof parsed.is3D === 'boolean' ? parsed.is3D : defaults.is3D,
    };
  } catch {
    return defaults;
  }
}

export function savePersistedData(data: PersistedData): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}
