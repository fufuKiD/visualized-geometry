import type { UITheme } from "@/stores/ui";
import type { SegmentDrawMode, SegmentStyle } from "@/core/geometry/types";

export type AuxOptionsPref = {
  style: SegmentStyle;
  mode: SegmentDrawMode;
  spanFactor: number;
};

export type UserPrefs = {
  theme: UITheme;
  autoCenterOnCreate: boolean;
  auxOptions: AuxOptionsPref;
};

const PREFS_KEY = "vg:user_prefs:v1";
const LEGACY_UI_KEY = "vg:ui:prefs:v1";

const defaultPrefs: UserPrefs = {
  theme: "light",
  autoCenterOnCreate: false,
  auxOptions: {
    style: "solid",
    mode: "segment",
    spanFactor: 1,
  },
};

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function safeParse(raw: string | null): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeTheme(theme: any, fallback: UITheme): UITheme {
  return theme === "dark" || theme === "green" || theme === "light" ? theme : fallback;
}

function normalizeBoolean(val: any, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

function normalizeAuxOptions(input: any, fallback: AuxOptionsPref): AuxOptionsPref {
  const style: SegmentStyle = input?.style === "dashed" ? "dashed" : "solid";
  const mode: SegmentDrawMode = input?.mode === "ray" || input?.mode === "line" ? input.mode : "segment";
  const parsedSpan = Number(input?.spanFactor);
  const spanFactor = Number.isFinite(parsedSpan) && parsedSpan > 0 ? parsedSpan : fallback.spanFactor;
  return { style, mode, spanFactor };
}

function normalizePrefs(raw: any): UserPrefs {
  return {
    theme: normalizeTheme(raw?.theme, defaultPrefs.theme),
    autoCenterOnCreate: normalizeBoolean(raw?.autoCenterOnCreate, defaultPrefs.autoCenterOnCreate),
    auxOptions: normalizeAuxOptions(raw?.auxOptions, defaultPrefs.auxOptions),
  };
}

function readLegacyPrefs(): Partial<UserPrefs> | null {
  const legacyRaw = safeParse(safeGetItem(LEGACY_UI_KEY));
  if (!legacyRaw) return null;
  return {
    theme: normalizeTheme(legacyRaw.theme, defaultPrefs.theme),
    autoCenterOnCreate: normalizeBoolean(legacyRaw.autoCenterOnCreate, defaultPrefs.autoCenterOnCreate),
  } as Partial<UserPrefs>;
}

function persistPrefs(prefs: UserPrefs): UserPrefs {
  safeSetItem(PREFS_KEY, JSON.stringify(prefs));
  return prefs;
}

export function loadUserPrefs(): UserPrefs {
  const raw = safeParse(safeGetItem(PREFS_KEY));
  if (raw) return normalizePrefs(raw);

  const legacy = readLegacyPrefs();
  if (legacy) {
    const migrated = normalizePrefs({ ...defaultPrefs, ...legacy });
    return persistPrefs(migrated);
  }

  return {
    ...defaultPrefs,
    auxOptions: { ...defaultPrefs.auxOptions },
  };
}

export function saveUserPrefs(patch: Partial<UserPrefs> & { auxOptions?: Partial<AuxOptionsPref> }): UserPrefs {
  const current = loadUserPrefs();
  const next: UserPrefs = {
    theme: normalizeTheme(patch.theme ?? current.theme, current.theme),
    autoCenterOnCreate: normalizeBoolean(
      patch.autoCenterOnCreate ?? current.autoCenterOnCreate,
      current.autoCenterOnCreate
    ),
    auxOptions: normalizeAuxOptions({ ...current.auxOptions, ...patch.auxOptions }, current.auxOptions),
  };

  return persistPrefs(next);
}
