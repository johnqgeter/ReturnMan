/**
 * Player settings (mostly presentation and input; `defenders` and `blockers` are testing aids that
 * rebuild the simulation with or without the Kicking Team or the Blockers), their
 * local-storage persistence, and the settings panel shown while the mouse is released.
 */
import { DIFFICULTIES, type Difficulty } from '../simulation';

export interface Settings {
  /** Show the Landing Marker ring. Hiding it changes nothing in the simulation. */
  landingMarker: boolean;
  /** Multiplier on the input adapter's base mouse sensitivity. */
  mouseSensitivity: number;
  /** Include the Kicking Team. Off is a testing aid for trying out movement with nobody chasing. */
  defenders: boolean;
  /** Include the Blockers. Off is a testing aid for trying out the coverage with no blocking. */
  blockers: boolean;
  /** How good the Kicking Team is (restarts the Return when changed). */
  difficulty: Difficulty;
  /** Keep the performance overlay (also toggled with F3) on from page load. */
  perfOverlay: boolean;
}

export const DEFAULT_SETTINGS: Settings = { landingMarker: true, mouseSensitivity: 1, defenders: true, blockers: true, difficulty: 'veteran', perfOverlay: false };
export const MIN_SENSITIVITY = 0.25;
export const MAX_SENSITIVITY = 3;

const KEY = 'returnman.settings';

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  rookie: 'Rookie',
  veteran: 'Veteran',
  'hall-of-fame': 'Hall of Fame',
};

function clampSensitivity(value: number): number {
  return Math.max(MIN_SENSITIVITY, Math.min(MAX_SENSITIVITY, value));
}

/** Reads saved settings; any missing or corrupt field falls back to its default. */
export function loadSettings(): Settings {
  let parsed: unknown = null;
  try {
    const raw = localStorage.getItem(KEY);
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const saved = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as Record<string, unknown>;
  return {
    landingMarker:
      typeof saved.landingMarker === 'boolean' ? saved.landingMarker : DEFAULT_SETTINGS.landingMarker,
    mouseSensitivity:
      typeof saved.mouseSensitivity === 'number' && Number.isFinite(saved.mouseSensitivity)
        ? clampSensitivity(saved.mouseSensitivity)
        : DEFAULT_SETTINGS.mouseSensitivity,
    defenders: typeof saved.defenders === 'boolean' ? saved.defenders : DEFAULT_SETTINGS.defenders,
    blockers: typeof saved.blockers === 'boolean' ? saved.blockers : DEFAULT_SETTINGS.blockers,
    difficulty:
      typeof saved.difficulty === 'string' && saved.difficulty in DIFFICULTIES
        ? (saved.difficulty as Difficulty)
        : DEFAULT_SETTINGS.difficulty,
    perfOverlay: typeof saved.perfOverlay === 'boolean' ? saved.perfOverlay : DEFAULT_SETTINGS.perfOverlay,
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable (private mode, quota): settings still apply for this session.
  }
}

export interface SettingsPanel {
  readonly element: HTMLElement;
}

/**
 * Builds the settings controls. Clicks inside the panel are stopped so they never reach the
 * pointer-lock target (only clicking outside the panel resumes play). Each change is saved and
 * reported through `onChange`.
 */
export function createSettingsPanel(
  initial: Settings,
  onChange: (settings: Settings) => void,
): SettingsPanel {
  let settings = { ...initial };
  const update = (patch: Partial<Settings>) => {
    settings = { ...settings, ...patch };
    saveSettings(settings);
    onChange(settings);
  };

  const panel = document.createElement('div');
  panel.id = 'settings';
  for (const type of ['click', 'mousedown', 'pointerdown'] as const) {
    panel.addEventListener(type, (e) => e.stopPropagation());
  }

  const title = document.createElement('div');
  title.className = 'settings-title';
  title.textContent = 'Settings';

  const markerRow = document.createElement('label');
  markerRow.className = 'settings-row';
  const marker = document.createElement('input');
  marker.type = 'checkbox';
  marker.checked = settings.landingMarker;
  marker.addEventListener('change', () => update({ landingMarker: marker.checked }));
  markerRow.append(marker, ' Landing Marker');

  const sensRow = document.createElement('label');
  sensRow.className = 'settings-row';
  const sens = document.createElement('input');
  sens.type = 'range';
  sens.min = String(MIN_SENSITIVITY);
  sens.max = String(MAX_SENSITIVITY);
  sens.step = '0.05';
  sens.value = String(settings.mouseSensitivity);
  const sensValue = document.createElement('span');
  const showSens = () => (sensValue.textContent = `${Number(sens.value).toFixed(2)}×`);
  showSens();
  sens.addEventListener('input', () => {
    showSens();
    update({ mouseSensitivity: clampSensitivity(Number(sens.value)) });
  });
  sensRow.append('Mouse sensitivity ', sens, sensValue);

  const difficultyRow = document.createElement('label');
  difficultyRow.className = 'settings-row';
  const difficulty = document.createElement('select');
  for (const [value, label] of Object.entries(DIFFICULTY_LABELS)) difficulty.add(new Option(label, value));
  difficulty.value = settings.difficulty;
  difficulty.addEventListener('change', () => update({ difficulty: difficulty.value as Difficulty }));
  difficultyRow.append('Difficulty ', difficulty, ' (restarts the Return)');

  const defendersRow = document.createElement('label');
  defendersRow.className = 'settings-row';
  const defenders = document.createElement('input');
  defenders.type = 'checkbox';
  defenders.checked = settings.defenders;
  defenders.addEventListener('change', () => update({ defenders: defenders.checked }));
  defendersRow.append(defenders, ' Defenders (untick to test movement alone; restarts the Return)');

  const blockersRow = document.createElement('label');
  blockersRow.className = 'settings-row';
  const blockers = document.createElement('input');
  blockers.type = 'checkbox';
  blockers.checked = settings.blockers;
  blockers.addEventListener('change', () => update({ blockers: blockers.checked }));
  blockersRow.append(blockers, ' Blockers (untick to test the coverage without blocking; restarts the Return)');

  const perfRow = document.createElement('label');
  perfRow.className = 'settings-row';
  const perf = document.createElement('input');
  perf.type = 'checkbox';
  perf.checked = settings.perfOverlay;
  perf.addEventListener('change', () => update({ perfOverlay: perf.checked }));
  perfRow.append(perf, ' Performance overlay (F3); hitches over 100 ms are also logged to the console');

  panel.append(title, difficultyRow, markerRow, sensRow, defendersRow, blockersRow, perfRow);
  return { element: panel };
}
