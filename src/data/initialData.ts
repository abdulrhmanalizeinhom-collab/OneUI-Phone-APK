import type {
  AppSettings,
  AutoRecordMode,
  CallBackgroundPreset,
  CallDisplayMode,
  CallQuality,
  CallRecord,
  CallRecording,
  Contact,
  MyProfile,
  RecordingFormat,
  RingtonePreset,
  VibrationPatternId,
  WifiCallingPreference,
} from '../types';

export const AVATAR_COLORS = [
  '#10B981',
  '#0D9488',
  '#2563EB',
  '#4F46E5',
  '#D97706',
  '#DC2626',
  '#0891B2',
  '#475569',
];

export const FAVORITE_CARD_COLORS = [
  'linear-gradient(155deg, #F9A8B8 0%, #F472B6 100%)', // Soft Samsung pink
  'linear-gradient(155deg, #1F2429 0%, #111418 100%)', // Deep charcoal
  'linear-gradient(155deg, #C4B5FD 0%, #A78BFA 100%)', // Pastel lavender
  'linear-gradient(155deg, #6EE7B7 0%, #10B981 100%)', // Emerald mint
  'linear-gradient(155deg, #93C5FD 0%, #3B82F6 100%)', // Sky blue
  'linear-gradient(155deg, #FCD34D 0%, #F59E0B 100%)', // Warm amber
];

export const DEFAULT_GROUPS = ['العائلة', 'العمل', 'الأصدقاء', 'الطوارئ'];

export const DEFAULT_PROFILE: MyProfile = {
  name: 'ملفي الشخصي',
  phone: '',
  email: '',
  avatarColor: '#10B981',
};

export const SIM_COLOR_OPTIONS = [
  { label: 'أخضر زمردي', value: '#10B981' },
  { label: 'تيل داكن', value: '#0D9488' },
  { label: 'أزرق ملكي', value: '#2563EB' },
  { label: 'برتقالي', value: '#EA580C' },
  { label: 'أحمر', value: '#DC2626' },
  { label: 'بنفسجي', value: '#7C3AED' },
];

export const CALL_QUALITY_OPTIONS: {
  id: CallQuality;
  label: string;
  badge: string;
  detail: string;
  sizePerMinKB: number;
}[] = [
  { id: 'standard', label: 'قياسي (موفّر للمساحة)', badge: 'AMR 12k', detail: 'مناسب للمكالمات الطويلة', sizePerMinKB: 95 },
  { id: 'hd', label: 'عالي الوضوح (HD VoLTE)', badge: 'HD VoLTE', detail: 'توازن مثالي بين النقاء والحجم', sizePerMinKB: 480 },
  { id: 'ultra', label: 'فائق النقاء (AAC)', badge: 'AAC 128k', detail: 'وضوح عالٍ للتسجيلات المهمة', sizePerMinKB: 960 },
  { id: 'wav', label: 'استوديو غير مضغوط', badge: 'WAV 48kHz', detail: 'أعلى دقة صوتية ممكنة', sizePerMinKB: 2400 },
];

export const AUTO_RECORD_MODES: {
  id: AutoRecordMode;
  label: string;
  sub: string;
}[] = [
  { id: 'all', label: 'جميع المكالمات', sub: 'تسجيل تلقائي لكل مكالمة واردة أو صادرة' },
  { id: 'unknown', label: 'الأرقام غير المحفوظة', sub: 'تسجيل المكالمات من خارج جهات الاتصال فقط' },
  { id: 'selected', label: 'جهات اتصال محددة', sub: 'تسجيل الأرقام المفعّل لها التسجيل التلقائي فقط' },
  { id: 'off', label: 'إيقاف التلقائي', sub: 'التسجيل اليدوي فقط من شاشة المكالمة' },
];

export const RECORDING_FORMATS: { id: RecordingFormat; label: string; desc: string }[] = [
  { id: 'm4a', label: 'M4A', desc: 'مدعوم ومتوافق على أندرويد وآيفون' },
  { id: 'wav', label: 'WAV', desc: 'بدون فقدان جودة الصوت' },
  { id: 'webm', label: 'WebM', desc: 'حجم صغير للويب والكروم' },
];

export function getQualityLabel(q: CallQuality): string {
  return CALL_QUALITY_OPTIONS.find((item) => item.id === q)?.badge ?? 'HD VoLTE';
}

export interface KeypadKey {
  digit: string;
  subEn: string;
  subAr: string;
}

export const KEYPAD_KEYS: KeypadKey[] = [
  { digit: '1', subEn: '', subAr: 'بريد' },
  { digit: '2', subEn: 'ABC', subAr: 'ابتث' },
  { digit: '3', subEn: 'DEF', subAr: 'جحخد' },
  { digit: '4', subEn: 'GHI', subAr: 'ذرزس' },
  { digit: '5', subEn: 'JKL', subAr: 'شصضط' },
  { digit: '6', subEn: 'MNO', subAr: 'ظعغف' },
  { digit: '7', subEn: 'PQRS', subAr: 'قكلم' },
  { digit: '8', subEn: 'TUV', subAr: 'نهوي' },
  { digit: '9', subEn: 'WXYZ', subAr: 'ءآأؤ' },
  { digit: '*', subEn: '', subAr: '' },
  { digit: '0', subEn: '+', subAr: '' },
  { digit: '#', subEn: '', subAr: '' },
];

const CHAR_TO_T9: Record<string, string> = {
  // Arabic letters
  'ا': '2', 'أ': '2', 'إ': '2', 'آ': '2', 'ب': '2', 'ت': '2', 'ث': '2', 'ة': '2',
  'ج': '3', 'ح': '3', 'خ': '3', 'د': '3',
  'ذ': '4', 'ر': '4', 'ز': '4', 'س': '4',
  'ش': '5', 'ص': '5', 'ض': '5', 'ط': '5',
  'ظ': '6', 'ع': '6', 'غ': '6', 'ف': '6',
  'ق': '7', 'ك': '7', 'ل': '7', 'م': '7',
  'ن': '8', 'ه': '8', 'و': '8', 'ي': '8', 'ى': '8',
  'ء': '9', 'ؤ': '9', 'ئ': '9',
  // English letters
  a: '2', b: '2', c: '2',
  d: '3', e: '3', f: '3',
  g: '4', h: '4', i: '4',
  j: '5', k: '5', l: '5',
  m: '6', n: '6', o: '6',
  p: '7', q: '7', r: '7', s: '7',
  t: '8', u: '8', v: '8',
  w: '9', x: '9', y: '9', z: '9',
};

export function toT9Digits(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map((ch) => CHAR_TO_T9[ch] ?? '')
    .join('');
}

export function cleanPhone(phone: string): string {
  return phone.replace(/[^\d+*#]/g, '');
}

export function matchesT9(contact: Contact, query: string): boolean {
  const q = cleanPhone(query);
  if (!q) return false;
  if (cleanPhone(contact.phone).includes(q)) return true;
  if (toT9Digits(contact.name).includes(q)) return true;
  return false;
}

export const CALL_BACKGROUNDS: {
  id: CallBackgroundPreset;
  label: string;
  gradient: string;
  accent: string;
}[] = [
  {
    id: 'emerald',
    label: 'زمردي هادئ',
    gradient: 'linear-gradient(170deg, #0D2F27 0%, #143D39 38%, #0E1F2A 100%)',
    accent: '#10B981',
  },
  {
    id: 'midnight',
    label: 'أزرق ليلي',
    gradient: 'linear-gradient(170deg, #0B1633 0%, #152C66 42%, #091022 100%)',
    accent: '#3B82F6',
  },
  {
    id: 'ocean',
    label: 'محيط داكن',
    gradient: 'linear-gradient(170deg, #082F49 0%, #0E4F6E 45%, #071A26 100%)',
    accent: '#06B6D4',
  },
  {
    id: 'slate',
    label: 'رمادي معدني',
    gradient: 'linear-gradient(170deg, #1E242B 0%, #2B3440 44%, #11161C 100%)',
    accent: '#94A3B8',
  },
  {
    id: 'sunset',
    label: 'دافئ ليلي',
    gradient: 'linear-gradient(170deg, #3B1822 0%, #4C2538 42%, #19121F 100%)',
    accent: '#F59E0B',
  },
  {
    id: 'aurora',
    label: 'شفق جالاكسي',
    gradient: 'radial-gradient(circle at 22% 18%, #0EA5E9 0%, rgba(14,165,233,0) 42%), radial-gradient(circle at 80% 72%, #8B5CF6 0%, rgba(139,92,246,0) 46%), linear-gradient(165deg, #071326 0%, #0E1F3A 55%, #070B18 100%)',
    accent: '#38BDF8',
  },
  {
    id: 'cosmic',
    label: 'كوني بنفسجي',
    gradient: 'radial-gradient(circle at 75% 24%, #EC4899 0%, rgba(236,72,153,0) 42%), radial-gradient(circle at 20% 78%, #6366F1 0%, rgba(99,102,241,0) 46%), linear-gradient(165deg, #160A24 0%, #23123D 55%, #0C0716 100%)',
    accent: '#C084FC',
  },
];

export const CALL_DISPLAY_MODES: {
  id: CallDisplayMode;
  label: string;
  sub: string;
}[] = [
  { id: 'fullscreen', label: 'ملء الشاشة', sub: 'عرض شاشة المكالمة كاملة دائماً' },
  { id: 'popup', label: 'إطار منبثق صغير', sub: 'نافذة صغيرة قابلة للعرض أثناء استخدام التطبيق' },
  { id: 'mini', label: 'شريط علوي مصغّر', sub: 'شريط رفيع أعلى الشاشة مع مدة المكالمة والإنهاء' },
];

export const WIFI_CALLING_PREFERENCES: {
  id: WifiCallingPreference;
  label: string;
  sub: string;
}[] = [
  {
    id: 'mobile_preferred',
    label: 'شبكة الهاتف المحمول مفضلة',
    sub: 'استخدم Wi-Fi فقط عند ضعف إشارة الشبكة',
  },
  {
    id: 'wifi_preferred',
    label: 'شبكة Wi-Fi مفضلة',
    sub: 'استخدم Wi-Fi للاتصال متى كانت متاحة',
  },
  {
    id: 'wifi_only',
    label: 'Wi-Fi فقط',
    sub: 'تفضيل الاتصال عبر شبكة الواي فاي في الإعدادات',
  },
];

export const RINGTONE_PRESETS: {
  id: Exclude<RingtonePreset, 'custom'>;
  label: string;
  sub: string;
  samsungBadge?: boolean;
}[] = [
  { id: 'over_the_horizon', label: 'Over the Horizon (سامسونج)', sub: 'نغمة جالاكسي المميزة بتدرّج دافئ', samsungBadge: true },
  { id: 'galaxy_bells', label: 'Galaxy Bells (أجراس جالاكسي)', sub: 'أجراس كريستالية لامعة', samsungBadge: true },
  { id: 'morning_flower', label: 'Morning Flower (زهرة الصباح)', sub: 'نغمة صباحية ناعمة وواضحة', samsungBadge: true },
  { id: 'atomic_bell', label: 'Atomic Bell (جرس حديث)', sub: 'إيقاع جرس مزدوج واضح', samsungBadge: true },
  { id: 'orbit', label: 'Orbit (مدار One UI)', sub: 'رنين هادئ ومتناغم', samsungBadge: true },
  { id: 'classic', label: 'رنين سامسونج الكلاسيكي', sub: 'نغمة متوازنة وواضحة' },
  { id: 'chime', label: 'أجراس هادئة', sub: 'نغمة ناعمة تصاعدية' },
  { id: 'pulse', label: 'نبضة سريعة', sub: 'إيقاع منتظم للتنبيه الفوري' },
  { id: 'quiet', label: 'صامت (اهتزاز فقط)', sub: 'بدون نغمة مسموعة عند التنبيه' },
];

export const VIBRATION_PATTERNS: {
  id: VibrationPatternId;
  label: string;
  sub: string;
}[] = [
  { id: 'basic', label: 'أساسي', sub: 'اهتزاز قياسي منتظم' },
  { id: 'heartbeat', label: 'نبض القلب', sub: 'نبضتان متتاليتان ثم توقف قصير' },
  { id: 'zigzag', label: 'متعرج', sub: 'إيقاع متصاعد ومتدرج' },
  { id: 'ticktock', label: 'تيك توك', sub: 'اهتزازات قصيرة متقطعة' },
  { id: 'none', label: 'بدون اهتزاز', sub: 'صوت النغمة فقط' },
];

export const ONEUI_OTHER_CAPABILITIES: { key: string; label: string; defaultOn: boolean }[] = [
  { key: 'audio_settings', label: 'تغيير إعداداتك الصوتية', defaultOn: true },
  { key: 'dnd_access', label: 'الوصول إلى إعداد "عدم الإزعاج"', defaultOn: true },
  { key: 'group_sharing', label: 'حصول على معلومات من مشاركة مجموعة', defaultOn: true },
  { key: 'foreground_service', label: 'تشغيل الخدمة في المقدمة', defaultOn: true },
  { key: 'sync_toggle', label: 'التبديل بين تفعيل المزامنة وإيقافها', defaultOn: true },
  { key: 'run_at_boot', label: 'العمل عند بدء التشغيل', defaultOn: true },
  { key: 'speech_rec', label: 'خدمة التعرف على الكلام وضبطها', defaultOn: true },
  { key: 'full_network', label: 'الإذن بالوصول الكامل إلى الشبكة', defaultOn: true },
  { key: 'data_sync', label: 'تشغيل الخدمة التي تعمل في المقدمة ذات النوع "dataSync"', defaultOn: true },
  { key: 'view_network', label: 'عرض اتصالات الشبكة', defaultOn: true },
  { key: 'sync_stats', label: 'قراءة إحصاءات المزامنة', defaultOn: true },
  { key: 'call_routing', label: 'توجيه المكالمات من خلال النظام', defaultOn: true },
  { key: 'vibrate_ctrl', label: 'التحكم في الاهتزاز', defaultOn: true },
  { key: 'msg_settings', label: 'قراءة ضبط الرسائل', defaultOn: true },
  { key: 'wake_lock', label: 'منع الهاتف من الدخول في وضع السكون', defaultOn: true },
];

export const DEFAULT_QUICK_DECLINE_MESSAGES: string[] = [
  'مشغول حالياً، سأعاود الاتصال بك لاحقاً.',
  'أنا في اجتماع، هل يمكنك إرسال رسالة؟',
  'في الطريق الآن، سأتصل بك فور وصولي.',
  'لا أستطيع الرد الآن، راسلني عبر واتساب أو SMS.',
];

export interface UssdService {
  id: string;
  group: 'network' | 'balance';
  title: string;
  sub: string;
  code: string;
}

export const EGYPT_USSD_SERVICES: UssdService[] = [
  { id: 'cw_check', group: 'network', title: 'فحص انتظار المكالمات', sub: 'التحقق من تفعيل الخدمة', code: '*#43#' },
  { id: 'cw_on', group: 'network', title: 'تفعيل انتظار المكالمات', sub: 'تنبيهك بمكالمة ثانية أثناء التحدث', code: '*43#' },
  { id: 'cw_off', group: 'network', title: 'إيقاف انتظار المكالمات', sub: 'تعطيل انتظار المكالمات', code: '#43#' },
  { id: 'cf_check', group: 'network', title: 'فحص تحويل المكالمات', sub: 'معرفة الرقم المحوَّل إليه', code: '*#21#' },
  { id: 'cf_cancel', group: 'network', title: 'إلغاء جميع التحويلات', sub: 'مسح كل تحويلات المكالمات فوراً', code: '##002#' },
  { id: 'cid_status', group: 'network', title: 'حالة إظهار رقم المتصل', sub: 'معرفة وضع إخفاء/إظهار الرقم', code: '*#31#' },
  { id: 'imei', group: 'network', title: 'عرض الرقم التسلسلي (IMEI)', sub: 'معرفة هوية الجهاز عبر شبكة الهاتف', code: '*#06#' },
  { id: 'bal_vf', group: 'balance', title: 'استعلام رصيد فودافون', sub: 'Vodafone Egypt', code: '*868*1#' },
  { id: 'bal_or', group: 'balance', title: 'استعلام رصيد أورنج', sub: 'Orange Egypt', code: '#100#' },
  { id: 'bal_et', group: 'balance', title: 'استعلام رصيد اتصالات', sub: 'e& Egypt', code: '*555#' },
  { id: 'bal_we', group: 'balance', title: 'استعلام رصيد وي (WE)', sub: 'Telecom Egypt', code: '*322#' },
];

export function getCallBackgroundGradient(id: CallBackgroundPreset): string {
  return CALL_BACKGROUNDS.find((b) => b.id === id)?.gradient ?? CALL_BACKGROUNDS[0].gradient;
}

export function getDisplayModeLabel(id: CallDisplayMode): string {
  return CALL_DISPLAY_MODES.find((m) => m.id === id)?.label ?? 'إطار منبثق صغير';
}

export function getWifiPreferenceLabel(id: WifiCallingPreference): string {
  return WIFI_CALLING_PREFERENCES.find((p) => p.id === id)?.label ?? 'شبكة الهاتف المحمول مفضلة';
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  callActionMode: 'inapp',
  autoRecord: true,
  autoRecordMode: 'all',
  recordIncoming: true,
  recordOutgoing: true,
  callQuality: 'hd',
  recordingFormat: 'm4a',
  noiseSuppression: true,
  keypadTones: true,
  haptics: true,
  defaultSim: 1,
  sim1: {
    id: 1,
    name: 'فودافون',
    color: '#10B981',
    number: '',
  },
  sim2: {
    id: 2,
    name: 'أورنج',
    color: '#0D9488',
    number: '',
  },
  blockedNumbers: [],
  blockUnknown: false,
  liveVoicemailEnabled: false,
  voicemailGreetingText: 'مرحباً، لا أستطيع الرد حالياً. يرجى ترك رسالة وسأعاود الاتصال بك قريباً.',
  voicemailNumberSim1: '808',
  voicemailNumberSim2: '100',
  callBackground: 'aurora',
  customBackgrounds: [],
  activeCustomBackgroundId: null,
  callBackgroundLayout: 'fullscreen',
  callBackgroundDim: 0.35,
  callBackgroundBlur: 0,
  callerInfoShowCompany: true,
  callerInfoShowNote: true,
  callerInfoShowLastCall: true,
  ringtonePreset: 'over_the_horizon',
  customRingtones: [],
  activeCustomRingtoneId: null,
  sim1Ringtone: 'over_the_horizon',
  sim2Ringtone: 'galaxy_bells',
  vibrationPattern: 'basic',
  ringVolume: 0.75,
  vibrateOnAnswer: true,
  vibrateOnEnd: true,
  playToneOnConnect: true,
  playToneOnEnd: true,
  autoSpeakerOnDial: false,
  confirmBeforeDial: false,
  answerWithEnterKey: true,
  endWithEscapeKey: true,
  swipeToCallOrText: true,
  quickDeclineMessages: DEFAULT_QUICK_DECLINE_MESSAGES,
  callDisplayMode: 'popup',
  wifiCallingEnabled: true,
  wifiCallingPreference: 'mobile_preferred',
  showMyCallerId: 'network',
  callWaitingEnabled: true,
  autoDeleteOldLogsDays: 0,
  favoritesView: 'cards',
  favoritesOrder: [],
  customGroups: DEFAULT_GROUPS,
  defaultPhoneChoice: 'oneui',
  allowModifySystemSettings: true,
  appPermissionsPrefs: {
    call_log_read: true,
    call_log_write: true,
    sms_read: true,
    ...Object.fromEntries(ONEUI_OTHER_CAPABILITIES.map((c) => [c.key, c.defaultOn])),
  },
};

export const INITIAL_CONTACTS: Contact[] = [
  {
    id: 'srv_vf',
    name: 'خدمة عملاء فودافون',
    phone: '888',
    company: 'Vodafone Egypt',
    favorite: true,
    preferredSim: 1,
    avatarColor: '#DC2626',
    speedDial: 1,
  },
  {
    id: 'srv_or',
    name: 'خدمة عملاء أورنج',
    phone: '110',
    company: 'Orange Egypt',
    favorite: true,
    preferredSim: 2,
    avatarColor: '#EA580C',
    speedDial: 2,
  },
  {
    id: 'srv_et',
    name: 'خدمة عملاء اتصالات',
    phone: '333',
    company: 'e& Egypt',
    favorite: false,
    preferredSim: 0,
    avatarColor: '#10B981',
  },
  {
    id: 'srv_we',
    name: 'خدمة عملاء وي (WE)',
    phone: '111',
    company: 'Telecom Egypt',
    favorite: false,
    preferredSim: 0,
    avatarColor: '#7C3AED',
  },
  {
    id: 'em_pol',
    name: 'شرطة النجدة',
    phone: '122',
    company: 'طوارئ مصر',
    favorite: false,
    preferredSim: 0,
    avatarColor: '#2563EB',
  },
  {
    id: 'em_amb',
    name: 'الإسعاف',
    phone: '123',
    company: 'طوارئ مصر',
    favorite: false,
    preferredSim: 0,
    avatarColor: '#0D9488',
  },
  {
    id: 'em_fire',
    name: 'المطافئ والإطفاء',
    phone: '180',
    company: 'طوارئ مصر',
    favorite: false,
    preferredSim: 0,
    avatarColor: '#D97706',
  },
];

export const INITIAL_RECORDINGS: CallRecording[] = [];

export const INITIAL_RECENTS: CallRecord[] = [];

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDay(timestamp: number): string {
  const d = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'اليوم';
  if (d.toDateString() === yesterday.toDateString()) return 'أمس';
  return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'short' });
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '؟';
  if (/^\+?[\d\s-]+$/.test(trimmed)) return '#';
  const parts = trimmed.split(/\s+/);
  return parts[0].charAt(0);
}

export function normalizeWhatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    return `20${digits.slice(1)}`;
  }
  return digits;
}
