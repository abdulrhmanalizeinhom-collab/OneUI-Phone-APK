export type TabId = 'keypad' | 'recents' | 'contacts' | 'recordings' | 'settings';

export type SimSlot = 1 | 2;

export type CallType = 'incoming' | 'outgoing' | 'missed';

export type CallQuality = 'standard' | 'hd' | 'ultra' | 'wav';

export type AutoRecordMode = 'all' | 'unknown' | 'selected' | 'off';

export type RecordingFormat = 'm4a' | 'wav' | 'webm';

export interface SimConfig {
  id: SimSlot;
  name: string;
  color: string;
  number: string;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  company?: string;
  note?: string;
  favorite: boolean;
  preferredSim?: SimSlot | 0; // 0 = ask / default
  recordAlways?: boolean;
  avatarColor: string;
  speedDial?: number; // 1..9
  group?: string;
  storage?: 'device' | 'sim1' | 'sim2';
  deletedAt?: number;
}

export interface MyProfile {
  name: string;
  phone: string;
  email: string;
  avatarColor: string;
  photoDataUrl?: string;
}

export interface CallRecord {
  id: string;
  contactId?: string;
  name: string;
  phone: string;
  type: CallType;
  sim: SimSlot;
  timestamp: number;
  durationSec: number;
  recordingId?: string;
}

export interface CallRecording {
  id: string;
  name: string;
  phone: string;
  sim: SimSlot;
  timestamp: number;
  durationSec: number;
  sizeBytes: number;
  hasRealAudio: boolean;
  source: 'call' | 'memo';
  direction?: 'incoming' | 'outgoing' | 'memo';
  quality: string;
  format?: RecordingFormat;
  note?: string;
}

export type CallActionMode = 'network' | 'inapp';

export type CallBackgroundPreset =
  | 'emerald'
  | 'midnight'
  | 'ocean'
  | 'slate'
  | 'sunset'
  | 'aurora'
  | 'cosmic'
  | 'custom_image'
  | 'custom_video';

export type CallBackgroundLayout = 'fullscreen' | 'centered';

export type CallDisplayMode = 'fullscreen' | 'popup' | 'mini';

export type WifiCallingPreference = 'mobile_preferred' | 'wifi_preferred' | 'wifi_only';

export type RingtonePreset =
  | 'over_the_horizon'
  | 'galaxy_bells'
  | 'morning_flower'
  | 'atomic_bell'
  | 'orbit'
  | 'classic'
  | 'chime'
  | 'pulse'
  | 'quiet'
  | 'custom';

export type VibrationPatternId = 'basic' | 'heartbeat' | 'zigzag' | 'ticktock' | 'none';

export interface CustomRingtone {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
}

export interface CustomCallBackgroundMeta {
  id: string;
  name: string;
  type: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
}

export type CallerIdVisibility = 'network' | 'show' | 'hide';

export interface BlockedNumber {
  id: string;
  phone: string;
  note?: string;
  blockedAt: number;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  callActionMode: CallActionMode;
  autoRecord: boolean;
  autoRecordMode: AutoRecordMode;
  recordIncoming: boolean;
  recordOutgoing: boolean;
  callQuality: CallQuality;
  recordingFormat: RecordingFormat;
  noiseSuppression: boolean;
  keypadTones: boolean;
  haptics: boolean;
  defaultSim: SimSlot;
  sim1: SimConfig;
  sim2: SimConfig;
  // Block numbers
  blockedNumbers: BlockedNumber[];
  blockUnknown: boolean;
  // Voicemail
  liveVoicemailEnabled: boolean;
  voicemailGreetingText: string;
  voicemailNumberSim1: string;
  voicemailNumberSim2: string;
  // Call background
  callBackground: CallBackgroundPreset;
  customBackgrounds: CustomCallBackgroundMeta[];
  activeCustomBackgroundId: string | null;
  callBackgroundLayout: CallBackgroundLayout;
  callBackgroundDim: number;
  callBackgroundBlur: number;
  // Caller information
  callerInfoShowCompany: boolean;
  callerInfoShowNote: boolean;
  callerInfoShowLastCall: boolean;
  // Call alerts & ringtone
  ringtonePreset: RingtonePreset;
  customRingtones: CustomRingtone[];
  activeCustomRingtoneId: string | null;
  sim1Ringtone: string;
  sim2Ringtone: string;
  vibrationPattern: VibrationPatternId;
  ringVolume: number;
  vibrateOnAnswer: boolean;
  vibrateOnEnd: boolean;
  playToneOnConnect: boolean;
  playToneOnEnd: boolean;
  // Answering & ending
  autoSpeakerOnDial: boolean;
  confirmBeforeDial: boolean;
  answerWithEnterKey: boolean;
  endWithEscapeKey: boolean;
  swipeToCallOrText: boolean;
  // Quick decline messages
  quickDeclineMessages: string[];
  // Call display while using apps
  callDisplayMode: CallDisplayMode;
  // Wi-Fi calling
  wifiCallingEnabled: boolean;
  wifiCallingPreference: WifiCallingPreference;
  // Supplementary & other
  showMyCallerId: CallerIdVisibility;
  callWaitingEnabled: boolean;
  autoDeleteOldLogsDays: 0 | 30 | 90 | 180;
  // Contacts One UI 7 preferences
  favoritesView: 'cards' | 'list';
  favoritesOrder: string[];
  customGroups: string[];
  // Default app & full permissions preferences (One UI 7)
  defaultPhoneChoice: 'oneui' | 'system' | 'other';
  allowModifySystemSettings: boolean;
  appPermissionsPrefs: Record<string, boolean>;
}

export interface ActiveCall {
  name: string;
  phone: string;
  contactId?: string;
  sim: SimSlot;
  startedAt: number;
  phase: 'incoming' | 'dialing' | 'connected';
  direction?: 'incoming' | 'outgoing';
  muted: boolean;
  speaker: boolean;
  onHold: boolean;
  recording: boolean;
  minimized?: boolean;
}


