/**
 * Player settings (mostly presentation and input; `defender` is a testing aid that rebuilds the
 * simulation with or without the Defender), their
 * local-storage persistence, and the settings panel shown while the mouse is released.
 */
export interface Settings {
  /** Show the Landing Marker ring. Hiding it changes nothing in the simulation. */
  landingMarker: boolean;
  /** Multiplier on the input adapter's base mouse sensitivity. */
  mouseSensitivity: number;
  /** Include the Defender. Off is a testing aid for trying out movement with nobody chasing. */
  defender: boolean;
}

export const DEFAULT_SETTINGS: Settings = { landingMarker: true, mouseSensitivity: 1, defender: true };
export const MIN_SENSITIVITY = 0.25;
export const MAX_SENSITIVITY = 3;

const KEY = 'returnman.settings';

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
    defender: typeof saved.defender === 'boolean' ? saved.defender : DEFAULT_SETTINGS.defender,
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

  const defenderRow = document.createElement('label');
  defenderRow.className = 'settings-row';
  const defender = document.createElement('input');
  defender.type = 'checkbox';
  defender.checked = settings.defender;
  defender.addEventListener('change', () => update({ defender: defender.checked }));
  defenderRow.append(defender, ' Defender (untick to test movement alone; restarts the Return)');

  panel.append(title, markerRow, sensRow, defenderRow);
  return { element: panel };
}
