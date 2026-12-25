import type { AppSettings, CallRecord, CallRecording, Contact, MyProfile } from '../types';
import {
  DEFAULT_GROUPS,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  INITIAL_CONTACTS,
  INITIAL_RECENTS,
  INITIAL_RECORDINGS,
} from '../data/initialData';

const KEYS = {
  contacts: 'oneui_dialer_contacts_v1',
  trash: 'oneui_dialer_trash_v1',
  profile: 'oneui_dialer_profile_v1',
  recents: 'oneui_dialer_recents_v1',
  recordings: 'oneui_dialer_recordings_v1',
  settings: 'oneui_dialer_settings_v1',
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export const loadContacts = (): Contact[] => readJSON(KEYS.contacts, INITIAL_CONTACTS);
export const saveContacts = (data: Contact[]): void => writeJSON(KEYS.contacts, data);

export const loadTrash = (): Contact[] => readJSON(KEYS.trash, []);
export const saveTrash = (data: Contact[]): void => writeJSON(KEYS.trash, data);

export const loadProfile = (): MyProfile => readJSON(KEYS.profile, DEFAULT_PROFILE);
export const saveProfile = (data: MyProfile): void => writeJSON(KEYS.profile, data);

export const loadRecents = (): CallRecord[] => readJSON(KEYS.recents, INITIAL_RECENTS);
export const saveRecents = (data: CallRecord[]): void => writeJSON(KEYS.recents, data);

export const loadRecordings = (): CallRecording[] => readJSON(KEYS.recordings, INITIAL_RECORDINGS);
export const saveRecordings = (data: CallRecording[]): void => writeJSON(KEYS.recordings, data);

export const loadSettings = (): AppSettings => {
  const saved = readJSON<Partial<AppSettings>>(KEYS.settings, DEFAULT_SETTINGS);
  const autoRecordMode = saved.autoRecordMode ?? (saved.autoRecord === false ? 'off' : DEFAULT_SETTINGS.autoRecordMode);
  let callActionMode = saved.callActionMode ?? 'inapp';
  try {
    const MIGRATION_KEY = 'oneui_dialer_inapp_migrated_v1';
    if (!localStorage.getItem(MIGRATION_KEY)) {
      callActionMode = 'inapp';
      localStorage.setItem(MIGRATION_KEY, '1');
    }
  } catch {
    callActionMode = 'inapp';
  }
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    callActionMode,
    autoRecordMode,
    autoRecord: autoRecordMode !== 'off',
    sim1: { ...DEFAULT_SETTINGS.sim1, ...(saved.sim1 ?? {}) },
    sim2: { ...DEFAULT_SETTINGS.sim2, ...(saved.sim2 ?? {}) },
    blockedNumbers: Array.isArray(saved.blockedNumbers) ? saved.blockedNumbers : [],
    quickDeclineMessages:
      Array.isArray(saved.quickDeclineMessages) && saved.quickDeclineMessages.length > 0
        ? saved.quickDeclineMessages
        : DEFAULT_SETTINGS.quickDeclineMessages,
    favoritesView: saved.favoritesView === 'list' ? 'list' : 'cards',
    favoritesOrder: Array.isArray(saved.favoritesOrder) ? saved.favoritesOrder : [],
    customGroups:
      Array.isArray(saved.customGroups) && saved.customGroups.length > 0
        ? saved.customGroups
        : DEFAULT_GROUPS,
    customRingtones: Array.isArray(saved.customRingtones) ? saved.customRingtones : [],
    activeCustomRingtoneId: saved.activeCustomRingtoneId ?? null,
    sim1Ringtone: saved.sim1Ringtone ?? saved.ringtonePreset ?? DEFAULT_SETTINGS.ringtonePreset,
    sim2Ringtone: saved.sim2Ringtone ?? saved.ringtonePreset ?? DEFAULT_SETTINGS.ringtonePreset,
    vibrationPattern: saved.vibrationPattern ?? DEFAULT_SETTINGS.vibrationPattern,
    customBackgrounds: Array.isArray(saved.customBackgrounds) ? saved.customBackgrounds : [],
    activeCustomBackgroundId: saved.activeCustomBackgroundId ?? null,
    callBackgroundLayout: saved.callBackgroundLayout === 'centered' ? 'centered' : 'fullscreen',
    callBackgroundDim: typeof saved.callBackgroundDim === 'number' ? saved.callBackgroundDim : 0.35,
    callBackgroundBlur: typeof saved.callBackgroundBlur === 'number' ? saved.callBackgroundBlur : 0,
    defaultPhoneChoice: saved.defaultPhoneChoice ?? 'oneui',
    allowModifySystemSettings:
      typeof saved.allowModifySystemSettings === 'boolean' ? saved.allowModifySystemSettings : true,
    appPermissionsPrefs: {
      ...DEFAULT_SETTINGS.appPermissionsPrefs,
      ...(saved.appPermissionsPrefs ?? {}),
    },
  };
};
export const saveSettings = (data: AppSettings): void => writeJSON(KEYS.settings, data);

// IndexedDB storage for real audio recordings, custom ringtones & custom call backgrounds (Blobs)
const DB_NAME = 'oneui_dialer_audio_db';
const STORE_NAME = 'blobs';

function openAudioDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openAudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadAudioBlob(id: string): Promise<Blob | null> {
  const db = await openAudioDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteAudioBlob(id: string): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
  } catch {
    // Ignore errors
  }
}

export async function getStorageEstimate(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}

