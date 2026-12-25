import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Info,
  MessageSquare,
  Mic,
  Moon,
  Music,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  Upload,
  Vibrate,
  Video,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AutoRecordMode,
  CallActionMode,
  CallBackgroundLayout,
  CallBackgroundPreset,
  CallDisplayMode,
  CallQuality,
  CallerIdVisibility,
  Contact,
  CustomCallBackgroundMeta,
  CustomRingtone,
  RecordingFormat,
  RingtonePreset,
  SimSlot,
  TabId,
  VibrationPatternId,
  WifiCallingPreference,
} from '../types';
import {
  AUTO_RECORD_MODES,
  CALL_BACKGROUNDS,
  CALL_DISPLAY_MODES,
  CALL_QUALITY_OPTIONS,
  EGYPT_USSD_SERVICES,
  ONEUI_OTHER_CAPABILITIES,
  RECORDING_FORMATS,
  RINGTONE_PRESETS,
  SIM_COLOR_OPTIONS,
  VIBRATION_PATTERNS,
  WIFI_CALLING_PREFERENCES,
  formatFileSize,
  getDisplayModeLabel,
  getQualityLabel,
  getWifiPreferenceLabel,
} from '../data/initialData';
import {
  getVibrationPatternArray,
  playCustomAudioBlob,
  playRingtonePreview,
  stopActiveRingtone,
  triggerHaptic,
} from '../utils/audio';
import {
  deleteAudioBlob,
  getStorageEstimate,
  loadAudioBlob,
  saveAudioBlob,
} from '../utils/storage';
import { runPWADiagnostics, warmOfflineCache, type PWADiagnostics } from '../utils/offlineStatus';
import { PWAInstallButton } from './InstallBanner';

type SettingsSection =
  | 'main'
  | 'recording'
  | 'live_voicemail'
  | 'block'
  | 'background'
  | 'caller_info'
  | 'alerts'
  | 'answering'
  | 'quick_decline'
  | 'display_mode'
  | 'speed_dial'
  | 'wifi_calling'
  | 'voicemail'
  | 'supplementary'
  | 'other'
  | 'default_app'
  | 'permissions'
  | 'app_info'
  | 'about';

type IconShape = 'squircle' | 'circle' | 'rounded';
type PermState = 'granted' | 'denied' | 'prompt' | 'unknown';

interface SettingsTabProps {
  settings: AppSettings;
  contacts: Contact[];
  counts: { contacts: number; recents: number; recordings: number };
  onChange: (next: AppSettings) => void;
  onAssignSpeedDial: (slot: number, contactId: string | null) => void;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onClearRecents: () => void;
  onExportContacts: () => void;
  onImportContacts: (file: File) => void;
  onResetAll: () => void;
  onSimulateIncomingCall?: (sim?: SimSlot) => void;
  onNavigateTab: (tab: TabId) => void;
  onShowToast: (msg: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  contacts,
  counts,
  onChange,
  onAssignSpeedDial,
  onCall,
  onClearRecents,
  onExportContacts,
  onImportContacts,
  onResetAll,
  onSimulateIncomingCall,
  onNavigateTab,
  onShowToast,
}) => {
  const [section, setSection] = useState<SettingsSection>('main');
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [iconShape, setIconShape] = useState<IconShape>('squircle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [diag, setDiag] = useState<PWADiagnostics | null>(null);
  const [warming, setWarming] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'clear' | 'reset' | null>(null);

  // Block numbers local form
  const [newBlockPhone, setNewBlockPhone] = useState('');
  const [newBlockNote, setNewBlockNote] = useState('');

  // Quick decline local form
  const [newDeclineMsg, setNewDeclineMsg] = useState('');

  // Speed dial active slot picker
  const [editingSlot, setEditingSlot] = useState<number | null>(null);

  // Live permissions state
  const [perms, setPerms] = useState<{
    microphone: PermState;
    notifications: PermState;
    clipboard: PermState;
  }>({
    microphone: 'unknown',
    notifications: 'unknown',
    clipboard: 'unknown',
  });

  const fileRef = useRef<HTMLInputElement | null>(null);
  const ringtoneInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  // Custom media state
  const [playingToneId, setPlayingToneId] = useState<string | null>(null);
  const [previewBgUrls, setPreviewBgUrls] = useState<Record<string, string>>({});
  const [storageEst, setStorageEst] = useState<{ usageBytes: number; quotaBytes: number } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const settingsUrl = `${origin}/?tab=settings`;
  const appUrl = `${origin}/`;

  const refreshDiagnostics = async () => {
    const result = await runPWADiagnostics();
    setDiag(result);
  };

  const refreshPermissions = async () => {
    const check = async (name: string): Promise<PermState> => {
      try {
        if (!navigator.permissions?.query) return 'unknown';
        const status = await navigator.permissions.query({ name: name as PermissionName });
        return status.state;
      } catch {
        return 'unknown';
      }
    };
    const [microphone, notifications, clipboard] = await Promise.all([
      check('microphone'),
      typeof Notification !== 'undefined'
        ? Promise.resolve(
            Notification.permission === 'default' ? 'prompt' : (Notification.permission as PermState)
          )
        : Promise.resolve('unknown' as PermState),
      check('clipboard-write'),
    ]);
    setPerms({ microphone, notifications, clipboard });
  };

  useEffect(() => {
    if (section === 'about' || section === 'app_info') {
      refreshDiagnostics();
      getStorageEstimate().then(setStorageEst);
    }
    if (section === 'permissions') {
      refreshPermissions();
    }
    if (section !== 'alerts') {
      stopActiveRingtone();
      setPlayingToneId(null);
    }
  }, [section]);

  // Load preview object URLs for custom call backgrounds when inside 'background'
  useEffect(() => {
    if (section !== 'background') return;
    let cancelled = false;
    const urlsCreated: string[] = [];

    const loadAll = async () => {
      const map: Record<string, string> = {};
      for (const bg of settings.customBackgrounds) {
        const blob = await loadAudioBlob(bg.id);
        if (cancelled) return;
        if (blob) {
          const u = URL.createObjectURL(blob);
          urlsCreated.push(u);
          map[bg.id] = u;
        }
      }
      if (!cancelled) setPreviewBgUrls(map);
    };
    loadAll();

    return () => {
      cancelled = true;
      urlsCreated.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [section, settings.customBackgrounds]);

  useEffect(() => {
    return () => {
      stopActiveRingtone();
    };
  }, []);

  useEffect(() => {
    const onReady = () => refreshDiagnostics();
    window.addEventListener('pwa-offline-ready', onReady);
    return () => window.removeEventListener('pwa-offline-ready', onReady);
  }, []);

  const handleCopyLink = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      onShowToast('تم نسخ الرابط');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onShowToast('تعذر النسخ التلقائي — حدد الرابط وانسخه يدوياً');
    }
  };

  const handleShareLink = async (title: string, url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // fallback to copy
      }
    }
    handleCopyLink(url, 'share');
  };

  const handleRefreshAppFiles = async () => {
    setWarming(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      await warmOfflineCache();
      await refreshDiagnostics();
      onShowToast('تم تحديث ملفات التطبيق على جهازك');
    } catch {
      onShowToast('تعذر التحديث الآن');
    } finally {
      setWarming(false);
    }
  };

  const handleRequestMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onShowToast('المتصفح لا يدعم الوصول إلى الميكروفون');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      onShowToast('تم منح إذن الميكروفون');
      refreshPermissions();
    } catch {
      onShowToast('تم رفض إذن الميكروفون من المتصفح');
      refreshPermissions();
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      onShowToast('المتصفح لا يدعم الإشعارات');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      onShowToast(res === 'granted' ? 'تم تفعيل الإشعارات' : 'تم رفض إذن الإشعارات');
      refreshPermissions();
    } catch {
      onShowToast('تعذر طلب إذن الإشعارات');
    }
  };

  const handleAddBlockNumber = () => {
    const clean = newBlockPhone.replace(/[^\d+*#]/g, '');
    if (clean.length < 2) {
      onShowToast('أدخل رقم هاتف صحيحاً للحظر');
      return;
    }
    const exists = settings.blockedNumbers.some((b) => b.phone.replace(/[^\d+*#]/g, '') === clean);
    if (exists) {
      onShowToast('هذا الرقم محظور بالفعل');
      return;
    }
    onChange({
      ...settings,
      blockedNumbers: [
        { id: `blk_${Date.now()}`, phone: newBlockPhone.trim(), note: newBlockNote.trim() || undefined, blockedAt: Date.now() },
        ...settings.blockedNumbers,
      ],
    });
    setNewBlockPhone('');
    setNewBlockNote('');
    onShowToast('تمت إضافة الرقم إلى قائمة الحظر');
  };

  const handleRemoveBlocked = (id: string) => {
    onChange({
      ...settings,
      blockedNumbers: settings.blockedNumbers.filter((b) => b.id !== id),
    });
    onShowToast('تم رفع الحظر عن الرقم');
  };

  const handleAddQuickDecline = () => {
    const text = newDeclineMsg.trim();
    if (!text) return;
    onChange({
      ...settings,
      quickDeclineMessages: [...settings.quickDeclineMessages, text],
    });
    setNewDeclineMsg('');
    onShowToast('تمت إضافة رسالة رفض سريعة');
  };

  const handleDeleteQuickDecline = (idx: number) => {
    onChange({
      ...settings,
      quickDeclineMessages: settings.quickDeclineMessages.filter((_, i) => i !== idx),
    });
    onShowToast('تم حذف الرسالة');
  };

  const handleUploadRingtone = async (file: File) => {
    if (file.size > 12 * 1024 * 1024) {
      onShowToast('حجم ملف الصوت كبير جداً (الحد الأقصى 12 ميجابايت)');
      return;
    }
    const id = `ring_${Date.now()}`;
    const saved = await saveAudioBlob(id, file);
    if (!saved) {
      onShowToast('تعذر حفظ النغمة في مساحة التطبيق');
      return;
    }
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'نغمة مخصصة';
    const meta: CustomRingtone = {
      id,
      name: cleanName,
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      addedAt: Date.now(),
    };
    onChange({
      ...settings,
      customRingtones: [meta, ...settings.customRingtones],
      ringtonePreset: 'custom',
      activeCustomRingtoneId: id,
      sim1Ringtone: id,
    });
    playCustomAudioBlob(file, settings.ringVolume, false);
    setPlayingToneId(id);
    onShowToast(`تمت إضافة وتعيين النغمة «${cleanName}»`);
  };

  const handleDeleteCustomRingtone = async (id: string) => {
    await deleteAudioBlob(id);
    if (playingToneId === id) {
      stopActiveRingtone();
      setPlayingToneId(null);
    }
    const nextList = settings.customRingtones.filter((r) => r.id !== id);
    const resetActive = settings.activeCustomRingtoneId === id;
    onChange({
      ...settings,
      customRingtones: nextList,
      activeCustomRingtoneId: resetActive ? nextList[0]?.id ?? null : settings.activeCustomRingtoneId,
      ringtonePreset:
        resetActive && nextList.length === 0 ? 'over_the_horizon' : settings.ringtonePreset,
      sim1Ringtone: settings.sim1Ringtone === id ? 'over_the_horizon' : settings.sim1Ringtone,
      sim2Ringtone: settings.sim2Ringtone === id ? 'galaxy_bells' : settings.sim2Ringtone,
    });
    onShowToast('تم حذف النغمة المخصصة');
  };

  const handlePlayCustomRingtone = async (id: string) => {
    if (playingToneId === id) {
      stopActiveRingtone();
      setPlayingToneId(null);
      return;
    }
    const blob = await loadAudioBlob(id);
    if (!blob) {
      onShowToast('تعذر العثور على ملف النغمة');
      return;
    }
    setPlayingToneId(id);
    const audio = playCustomAudioBlob(blob, settings.ringVolume, false);
    audio.onended = () => setPlayingToneId((cur) => (cur === id ? null : cur));
  };

  const handleUploadBackground = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      onShowToast('حجم الملف كبير جداً (الحد الأقصى 25 ميجابايت)');
      return;
    }
    const isVideo = file.type.startsWith('video/');
    const id = `bg_${Date.now()}`;
    const saved = await saveAudioBlob(id, file);
    if (!saved) {
      onShowToast('تعذر حفظ الخلفية داخل الجهاز');
      return;
    }
    const meta: CustomCallBackgroundMeta = {
      id,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 32) || (isVideo ? 'فيديو مكالمة' : 'صورة مكالمة'),
      type: isVideo ? 'video' : 'image',
      mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      sizeBytes: file.size,
      addedAt: Date.now(),
    };
    onChange({
      ...settings,
      customBackgrounds: [meta, ...settings.customBackgrounds],
      activeCustomBackgroundId: id,
      callBackground: isVideo ? 'custom_video' : 'custom_image',
    });
    onShowToast(`تم تعيين ${isVideo ? 'الفيديو' : 'الصورة'} كخلفية للمكالمة`);
  };

  const handleDeleteCustomBackground = async (id: string) => {
    await deleteAudioBlob(id);
    const nextList = settings.customBackgrounds.filter((b) => b.id !== id);
    const resetActive = settings.activeCustomBackgroundId === id;
    onChange({
      ...settings,
      customBackgrounds: nextList,
      activeCustomBackgroundId: resetActive ? nextList[0]?.id ?? null : settings.activeCustomBackgroundId,
      callBackground:
        resetActive && nextList.length === 0
          ? 'aurora'
          : resetActive && nextList[0]
          ? nextList[0].type === 'video'
            ? 'custom_video'
            : 'custom_image'
          : settings.callBackground,
    });
    onShowToast('تم حذف الخلفية المخصصة');
  };

  const togglePermPref = (key: string) => {
    onChange({
      ...settings,
      appPermissionsPrefs: {
        ...settings.appPermissionsPrefs,
        [key]: !(settings.appPermissionsPrefs[key] ?? true),
      },
    });
  };

  const allowAllPermissionsAndSettings = async () => {
    const nextPrefs: Record<string, boolean> = {
      call_log_read: true,
      call_log_write: true,
      sms_read: true,
      ...Object.fromEntries(ONEUI_OTHER_CAPABILITIES.map((c) => [c.key, true])),
    };
    onChange({
      ...settings,
      allowModifySystemSettings: true,
      wifiCallingEnabled: true,
      callWaitingEnabled: true,
      autoRecord: true,
      appPermissionsPrefs: nextPrefs,
    });
    onShowToast('تم تفعيل جميع أذونات وإعدادات التطبيق');
  };

  const iconRadiusClass =
    iconShape === 'circle'
      ? 'rounded-full'
      : iconShape === 'rounded'
      ? 'rounded-2xl'
      : 'rounded-[26%]';

  // Flat searchable catalog for optional quick search
  const searchCatalog: { id: SettingsSection; title: string; sub?: string; keywords: string }[] = useMemo(
    () => [
      { id: 'recording', title: 'تسجيل المكالمات', sub: AUTO_RECORD_MODES.find((m) => m.id === settings.autoRecordMode)?.label, keywords: 'تسجيل صوت تلقائي جودة m4a wav' },
      { id: 'live_voicemail', title: 'البريد الصوتي المباشر', sub: settings.liveVoicemailEnabled ? 'مفعّل' : 'متوقف', keywords: 'بريد صوتي مباشر ترحيب' },
      { id: 'block', title: 'حظر الأرقام', sub: settings.blockedNumbers.length ? `${settings.blockedNumbers.length} رقم محظور` : undefined, keywords: 'حظر منع ازعاج بلوك block' },
      { id: 'background', title: 'خلفية المكالمة', sub: CALL_BACKGROUNDS.find((b) => b.id === settings.callBackground)?.label, keywords: 'خلفية لون شاشة مكالمة' },
      { id: 'caller_info', title: 'معلومات المتصل', keywords: 'معلومات متصل شركة ملاحظة' },
      { id: 'alerts', title: 'تنبيهات المكالمات ونغمة رنين', sub: RINGTONE_PRESETS.find((r) => r.id === settings.ringtonePreset)?.label, keywords: 'نغمة رنين اهتزاز صوت تنبيهات dtmf' },
      { id: 'answering', title: 'الرد على المكالمات وإنهاؤها', keywords: 'رد انهاء مكبر صوت تاكيد' },
      { id: 'quick_decline', title: 'رسائل الرفض السريع', sub: `${settings.quickDeclineMessages.length} رسائل`, keywords: 'رفض سريع رسائل sms' },
      { id: 'display_mode', title: 'عرض المكالمة أثناء استخدام التطبيقات', sub: getDisplayModeLabel(settings.callDisplayMode), keywords: 'عرض منبثق صغير شريط كامل' },
      { id: 'speed_dial', title: 'أرقام الاتصال السريع', keywords: 'اتصال سريع اختصار ارقام 1 9' },
      { id: 'wifi_calling', title: 'الاتصال عبر شبكة Wi-Fi', sub: getWifiPreferenceLabel(settings.wifiCallingPreference), keywords: 'واي فاي wifi اتصال شبكة' },
      { id: 'voicemail', title: 'البريد الصوتي', keywords: 'بريد صوتي رقم شريحة' },
      { id: 'supplementary', title: 'خدمات إضافية', sub: 'انتظار وتحويل المكالمات وأكواد الشبكة', keywords: 'خدمات اضافية انتظار تحويل اكواد ussd رصيد' },
      { id: 'other', title: 'ضبط أخر للمكالمات', sub: 'الشريحتان · المظهر · النسخ الاحتياطي', keywords: 'شريحة sim مظهر داكن فاتح نسخ احتياطي مسح' },
      { id: 'default_app', title: 'تطبيق الهاتف التلقائي', sub: settings.defaultPhoneChoice === 'oneui' ? 'الهاتف — One UI' : 'الإعداد التلقائي للنظام', keywords: 'افتراضي تلقائي قفل الشاشة رئيسي ريلمي سامسونج tel' },
      { id: 'permissions', title: 'كل الأذونات', sub: 'السجل · الرسائل · الميكروفون · الإشعارات', keywords: 'اذونات ميكروفون اشعارات خصوصية كل الاذونات' },
      { id: 'app_info', title: 'معلومات التطبيق', sub: 'الإصدار 16.3.52.1 · التخزين · الإعدادات الافتراضية', keywords: 'معلومات التطبيق اصدار تخزين بطارية تغيير ضبط النظام' },
      { id: 'about', title: 'حول الهاتف', sub: 'الأيقونة والرابط المباشر والتثبيت', keywords: 'حول هاتف رابط ايقونة تثبيت كروم' },
    ],
    [settings]
  );

  const filteredSearch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return searchCatalog.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.sub?.toLowerCase().includes(q) ?? false) ||
        item.keywords.includes(q)
    );
  }, [query, searchCatalog]);

  const sectionTitleMap: Record<Exclude<SettingsSection, 'main'>, string> = {
    recording: 'تسجيل المكالمات',
    live_voicemail: 'البريد الصوتي المباشر',
    block: 'حظر الأرقام',
    background: 'خلفية المكالمة',
    caller_info: 'معلومات المتصل',
    alerts: 'تنبيهات المكالمات ونغمة رنين',
    answering: 'الرد على المكالمات وإنهاؤها',
    quick_decline: 'رسائل الرفض السريع',
    display_mode: 'عرض المكالمة أثناء استخدام التطبيقات',
    speed_dial: 'أرقام الاتصال السريع',
    wifi_calling: 'الاتصال عبر شبكة Wi-Fi',
    voicemail: 'البريد الصوتي',
    supplementary: 'خدمات إضافية',
    other: 'ضبط أخر للمكالمات',
    default_app: 'تطبيق الهاتف التلقائي',
    permissions: 'كل الأذونات',
    app_info: 'معلومات التطبيق',
    about: 'حول الهاتف',
  };

  /* -------------------- SUB-PAGE VIEW -------------------- */
  if (section !== 'main') {
    return (
      <section className="flex-1 flex flex-col min-h-0" style={{ backgroundColor: 'var(--p-bg)' }}>
        <header className="px-3 pt-4 pb-3 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSection('main');
              setConfirmAction(null);
              setEditingSlot(null);
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
            aria-label="رجوع إلى ضبط المكالمة"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <h1 className="text-[21px] font-bold tracking-tight truncate">
            {sectionTitleMap[section]}
          </h1>
        </header>

        <div className="flex-1 oneui-scroll px-4 pb-8 space-y-3.5">
          {/* 1. تسجيل المكالمات */}
          {section === 'recording' && (
            <>
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">وضع التسجيل التلقائي</h2>
                {AUTO_RECORD_MODES.map((m) => {
                  const active = settings.autoRecordMode === m.id;
                  return (
                    <RadioRow
                      key={m.id}
                      label={m.label}
                      sub={m.sub}
                      active={active}
                      onSelect={() =>
                        onChange({
                          ...settings,
                          autoRecordMode: m.id as AutoRecordMode,
                          autoRecord: m.id !== 'off',
                        })
                      }
                    />
                  );
                })}
                {settings.autoRecordMode !== 'off' && (
                  <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--p-border)' }}>
                    <OneUISwitchRow
                      label="تسجيل المكالمات الواردة"
                      sub="تفعيل التسجيل للمكالمات المستقبلة"
                      checked={settings.recordIncoming}
                      onToggle={() => onChange({ ...settings, recordIncoming: !settings.recordIncoming })}
                    />
                    <OneUISwitchRow
                      label="تسجيل المكالمات الصادرة"
                      sub="تفعيل التسجيل للمكالمات الصادرة"
                      checked={settings.recordOutgoing}
                      onToggle={() => onChange({ ...settings, recordOutgoing: !settings.recordOutgoing })}
                    />
                  </div>
                )}
              </div>

              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-[14px] font-bold">جودة الصوت وصيغة الحفظ</h2>
                <div className="grid grid-cols-2 gap-2">
                  {CALL_QUALITY_OPTIONS.map((q) => {
                    const active = settings.callQuality === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onChange({ ...settings, callQuality: q.id as CallQuality })}
                        className="p-3 rounded-2xl text-right transition"
                        style={{
                          backgroundColor: active ? 'rgba(0, 114, 222, 0.1)' : 'var(--p-surface-2)',
                          border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                        }}
                      >
                        <div className="text-[13px] font-bold font-num" style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}>
                          {q.badge}
                        </div>
                        <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--p-text-2)' }}>{q.label}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {RECORDING_FORMATS.map((f) => {
                    const active = settings.recordingFormat === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onChange({ ...settings, recordingFormat: f.id as RecordingFormat })}
                        className="min-h-[40px] rounded-xl text-[13px] font-num font-bold transition"
                        style={{
                          backgroundColor: active ? 'var(--p-oneui-blue)' : 'var(--p-surface-2)',
                          color: active ? '#FFFFFF' : 'var(--p-text)',
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 border-t" style={{ borderColor: 'var(--p-border)' }}>
                  <OneUISwitchRow
                    label="عزل الضوضاء أثناء التسجيل"
                    sub="تقليل صوت الخلفية عند تسجيل الصوت عبر الميكروفون"
                    checked={settings.noiseSuppression}
                    onToggle={() => onChange({ ...settings, noiseSuppression: !settings.noiseSuppression })}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTab('recordings')}
                className="oneui-card rounded-[26px] w-full px-5 py-4 flex items-center justify-between text-right"
              >
                <div>
                  <div className="text-[15px] font-semibold">المكالمات المسجلة</div>
                  <div className="text-[12px] mt-0.5" style={{ color: 'var(--p-oneui-blue)' }}>
                    {counts.recordings} تسجيل محفوظ
                  </div>
                </div>
                <ChevronLeft className="w-5 h-5" style={{ color: 'var(--p-text-3)' }} />
              </button>
            </>
          )}

          {/* 2. البريد الصوتي المباشر */}
          {section === 'live_voicemail' && (
            <>
              <div className="oneui-card rounded-[26px] px-5 py-2">
                <OneUISwitchRow
                  label="تفعيل البريد الصوتي المباشر"
                  sub="إعداد رسالة ترحيب مخصصة وحفظ الملاحظات الصوتية"
                  checked={settings.liveVoicemailEnabled}
                  onToggle={() => onChange({ ...settings, liveVoicemailEnabled: !settings.liveVoicemailEnabled })}
                />
              </div>

              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <label className="block text-[14px] font-bold" htmlFor="vm-greeting">
                  نص رسالة الترحيب
                </label>
                <textarea
                  id="vm-greeting"
                  rows={3}
                  value={settings.voicemailGreetingText}
                  onChange={(e) => onChange({ ...settings, voicemailGreetingText: e.target.value })}
                  className="w-full p-3.5 rounded-2xl text-[14px] outline-none resize-none leading-relaxed"
                  style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('recordings')}
                    className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-white flex items-center gap-2"
                    style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                  >
                    <Mic className="w-4 h-4" />
                    <span>تسجيل رسالة ترحيب صوتية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCall(settings.voicemailNumberSim1 || '808', 1)}
                    className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold flex items-center gap-2"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                  >
                    <Phone className="w-4 h-4" />
                    <span>الاتصال بالبريد</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* 3. حظر الأرقام */}
          {section === 'block' && (
            <>
              <div className="oneui-card rounded-[26px] px-5 py-2">
                <OneUISwitchRow
                  label="التحذير من الأرقام غير المحفوظة"
                  sub="تنبيهك قبل إجراء اتصال لرقم غير موجود في الأسماء"
                  checked={settings.blockUnknown}
                  onToggle={() => onChange({ ...settings, blockUnknown: !settings.blockUnknown })}
                />
              </div>

              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-[14px] font-bold">إضافة رقم هاتف إلى قائمة الحظر</h2>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    dir="ltr"
                    value={newBlockPhone}
                    onChange={(e) => setNewBlockPhone(e.target.value)}
                    placeholder="مثال: 010xxxxxxxx"
                    className="flex-1 min-h-[46px] px-4 rounded-2xl text-[14px] font-num text-right outline-none"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddBlockNumber}
                    className="w-12 h-[46px] rounded-2xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                    aria-label="إضافة للحظر"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={newBlockNote}
                  onChange={(e) => setNewBlockNote(e.target.value)}
                  placeholder="سبب الحظر (اختياري)"
                  className="w-full min-h-[44px] px-4 rounded-2xl text-[13px] outline-none"
                  style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                />
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
                  عند محاولة الاتصال بأي رقم في هذه القائمة داخل التطبيق، سيتم إيقاف الاتصال وعرض تحذير فوري.
                </p>
              </div>

              <div className="oneui-card rounded-[26px] overflow-hidden">
                {settings.blockedNumbers.length === 0 ? (
                  <div className="p-8 text-center">
                    <Ban className="w-9 h-9 mx-auto mb-2 opacity-30" />
                    <p className="text-[14px] font-semibold">لا توجد أرقام محظورة حالياً</p>
                  </div>
                ) : (
                  settings.blockedNumbers.map((item, idx) => (
                    <div
                      key={item.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                      style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-num text-[15px] font-semibold" dir="ltr">
                          {item.phone}
                        </div>
                        {item.note && (
                          <div className="text-[12px] truncate" style={{ color: 'var(--p-text-2)' }}>
                            {item.note}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveBlocked(item.id)}
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--p-red)' }}
                        aria-label="إزالة من الحظر"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* 4. خلفية المكالمة (خلفيات جالاكسي + رفع صورة أو فيديو + معاينة حية) */}
          {section === 'background' && (() => {
            const activeCustomMeta = settings.customBackgrounds.find(
              (b) => b.id === settings.activeCustomBackgroundId
            );
            const activeCustomUrl =
              (settings.callBackground === 'custom_image' || settings.callBackground === 'custom_video') &&
              settings.activeCustomBackgroundId
                ? previewBgUrls[settings.activeCustomBackgroundId]
                : null;
            const activePreset =
              CALL_BACKGROUNDS.find((b) => b.id === settings.callBackground) ?? CALL_BACKGROUNDS[0];

            return (
              <div className="space-y-4">
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadBackground(file);
                    e.target.value = '';
                  }}
                />

                {/* Realistic Samsung One UI 7 Live Call Screen Preview */}
                <div
                  className="relative rounded-[32px] overflow-hidden shadow-xl min-h-[300px] flex flex-col justify-between p-5 text-white"
                  style={{ background: activeCustomUrl ? '#090D16' : activePreset.gradient }}
                >
                  {activeCustomUrl && activeCustomMeta?.type === 'video' && (
                    <video
                      src={activeCustomUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{
                        filter: settings.callBackgroundBlur > 0 ? `blur(${settings.callBackgroundBlur}px)` : undefined,
                        transform: settings.callBackgroundBlur > 0 ? 'scale(1.06)' : undefined,
                      }}
                    />
                  )}
                  {activeCustomUrl && activeCustomMeta?.type === 'image' && (
                    <img
                      src={activeCustomUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{
                        filter: settings.callBackgroundBlur > 0 ? `blur(${settings.callBackgroundBlur}px)` : undefined,
                        transform: settings.callBackgroundBlur > 0 ? 'scale(1.06)' : undefined,
                      }}
                    />
                  )}
                  {activeCustomUrl && (
                    <div
                      className="absolute inset-0"
                      style={{ backgroundColor: `rgba(0,0,0,${settings.callBackgroundDim})` }}
                    />
                  )}

                  <div className="relative z-10 text-center text-[12px] text-white/85">
                    مكالمة واردة · معاينة حية
                  </div>

                  <div
                    className={`relative z-10 flex flex-col items-center text-center my-4 ${
                      settings.callBackgroundLayout === 'centered'
                        ? 'rounded-[24px] p-4 backdrop-blur-lg bg-black/30 border border-white/15'
                        : ''
                    }`}
                  >
                    <div
                      className="w-18 h-18 rounded-full flex items-center justify-center text-[28px] font-bold mb-2.5 shadow-xl border-2 border-white/30"
                      style={{ backgroundColor: activePreset.accent }}
                    >
                      أ
                    </div>
                    <div className="text-[20px] font-bold drop-shadow">اسم المتصل</div>
                    <div className="font-num text-[14px] text-white/80 drop-shadow" dir="ltr">
                      010 0000 0000
                    </div>
                  </div>

                  <div className="relative z-10 flex items-center justify-around px-6">
                    <span className="w-12 h-12 rounded-full bg-red-500 flex items-center justify-center shadow-lg">
                      <Phone className="w-5 h-5 rotate-[135deg]" />
                    </span>
                    <span className="w-12 h-12 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg">
                      <Phone className="w-5 h-5" />
                    </span>
                  </div>
                </div>

                {/* Primary Actions: Add Image/Video + Test Incoming Call */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    className="min-h-[48px] px-4 rounded-2xl text-[14px] font-bold text-white flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                    style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                  >
                    <Plus className="w-5 h-5" />
                    <span>إضافة صورة أو فيديو من جهازك</span>
                  </button>
                  {onSimulateIncomingCall && (
                    <button
                      type="button"
                      onClick={() => onSimulateIncomingCall()}
                      className="min-h-[48px] px-4 rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
                      style={{ backgroundColor: 'var(--p-accent)', color: '#FFFFFF' }}
                    >
                      <Phone className="w-4 h-4" />
                      <span>تجربة مكالمة واردة الآن</span>
                    </button>
                  )}
                </div>

                {/* Layout + Dim + Blur Controls */}
                <div className="oneui-card rounded-[26px] p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold">التخطيط</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'fullscreen', label: 'ملء الشاشة' },
                          { id: 'centered', label: 'بطاقة وسطية' },
                        ] as { id: CallBackgroundLayout; label: string }[]
                      ).map((opt) => {
                        const active = settings.callBackgroundLayout === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChange({ ...settings, callBackgroundLayout: opt.id })}
                            className="min-h-[34px] px-3 rounded-xl text-[12px] font-semibold transition"
                            style={{
                              backgroundColor: active ? 'var(--p-oneui-blue)' : 'var(--p-surface-2)',
                              color: active ? '#FFFFFF' : 'var(--p-text)',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {settings.customBackgrounds.length > 0 && (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span style={{ color: 'var(--p-text-2)' }}>تعتيم الخلفية لوضوح الاسم</span>
                          <span className="font-num font-bold">{Math.round(settings.callBackgroundDim * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={0.75}
                          step={0.05}
                          value={settings.callBackgroundDim}
                          onChange={(e) => onChange({ ...settings, callBackgroundDim: Number(e.target.value) })}
                          className="w-full accent-[#0072DE]"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span style={{ color: 'var(--p-text-2)' }}>ضبابية الخلفية (Blur)</span>
                          <span className="font-num font-bold">{settings.callBackgroundBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          step={1}
                          value={settings.callBackgroundBlur}
                          onChange={(e) => onChange({ ...settings, callBackgroundBlur: Number(e.target.value) })}
                          className="w-full accent-[#0072DE]"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* Custom Uploaded Backgrounds Gallery */}
                {settings.customBackgrounds.length > 0 && (
                  <div className="oneui-card rounded-[26px] p-4 space-y-3">
                    <div className="text-[14px] font-bold">خلفياتك المضافة من الجهاز</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {settings.customBackgrounds.map((bg) => {
                        const url = previewBgUrls[bg.id];
                        const active =
                          settings.activeCustomBackgroundId === bg.id &&
                          (settings.callBackground === 'custom_image' ||
                            settings.callBackground === 'custom_video');
                        return (
                          <div
                            key={bg.id}
                            className="relative rounded-2xl overflow-hidden bg-black/80 h-28"
                            style={{
                              border: active ? '2.5px solid var(--p-oneui-blue)' : '2px solid transparent',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onChange({
                                  ...settings,
                                  activeCustomBackgroundId: bg.id,
                                  callBackground: bg.type === 'video' ? 'custom_video' : 'custom_image',
                                })
                              }
                              className="w-full h-full relative text-right"
                            >
                              {url && bg.type === 'video' ? (
                                <video src={url} muted playsInline className="w-full h-full object-cover" />
                              ) : url ? (
                                <img src={url} alt={bg.name} className="w-full h-full object-cover" />
                              ) : null}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end justify-between p-2 text-white">
                                <span className="text-[11px] font-bold truncate flex items-center gap-1">
                                  {bg.type === 'video' ? (
                                    <Video className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  {bg.name}
                                </span>
                                {active && <Check className="w-4 h-4 text-sky-400 shrink-0" />}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomBackground(bg.id)}
                              className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition"
                              aria-label={`حذف ${bg.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Built-in Galaxy / One UI Gradients */}
                <div className="oneui-card rounded-[26px] p-4 space-y-2.5">
                  <div className="text-[14px] font-bold">خلفيات سامسونج جالاكسي الجاهزة</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {CALL_BACKGROUNDS.map((bg) => {
                      const active = settings.callBackground === bg.id;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              callBackground: bg.id as CallBackgroundPreset,
                            })
                          }
                          className="rounded-2xl overflow-hidden text-right transition active:scale-[0.98]"
                          style={{
                            border: active ? '2.5px solid var(--p-oneui-blue)' : '2px solid transparent',
                          }}
                        >
                          <div
                            className="h-20 w-full flex items-end justify-start p-2.5"
                            style={{ background: bg.gradient }}
                          >
                            <span className="text-[12px] font-bold text-white flex items-center gap-1 drop-shadow">
                              {active && <Check className="w-3.5 h-3.5" />}
                              {bg.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 5. معلومات المتصل */}
          {section === 'caller_info' && (
            <div className="oneui-card rounded-[26px] px-5 py-2 divide-y" style={{ borderColor: 'var(--p-border)' }}>
              <OneUISwitchRow
                label="إظهار الشركة أو الجهة"
                sub="عرض اسم الشركة بجانب اسم المتصل في الأسماء والسجل"
                checked={settings.callerInfoShowCompany}
                onToggle={() => onChange({ ...settings, callerInfoShowCompany: !settings.callerInfoShowCompany })}
              />
              <OneUISwitchRow
                label="إظهار الملاحظات المحفوظة"
                sub="عرض ملاحظة جهة الاتصال عند التوسيع أو البحث"
                checked={settings.callerInfoShowNote}
                onToggle={() => onChange({ ...settings, callerInfoShowNote: !settings.callerInfoShowNote })}
              />
              <OneUISwitchRow
                label="إظهار وقت آخر مكالمة"
                sub="عرض تاريخ وتفاصيل المكالمة السابقة في السجل"
                checked={settings.callerInfoShowLastCall}
                onToggle={() => onChange({ ...settings, callerInfoShowLastCall: !settings.callerInfoShowLastCall })}
              />
            </div>
          )}

          {/* 6. تنبيهات المكالمات ونغمة رنين (نغمات سامسونج + إضافة نغمة من الجهاز + اهتزاز) */}
          {section === 'alerts' && (
            <>
              <input
                ref={ringtoneInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadRingtone(file);
                  e.target.value = '';
                }}
              />

              {/* Top Actions: Upload Custom Ringtone + Test Incoming Ring */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => ringtoneInputRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-2xl text-[14px] font-bold text-white flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                  style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                >
                  <Plus className="w-5 h-5" />
                  <span>إضافة نغمة من جهازك</span>
                </button>
                {onSimulateIncomingCall && (
                  <button
                    type="button"
                    onClick={() => onSimulateIncomingCall()}
                    className="min-h-[48px] px-4 rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
                    style={{ backgroundColor: 'var(--p-accent)', color: '#FFFFFF' }}
                  >
                    <Bell className="w-4 h-4" />
                    <span>تجربة الرنين كاتصال وارد</span>
                  </button>
                )}
              </div>

              {/* Uploaded Custom Ringtones */}
              {settings.customRingtones.length > 0 && (
                <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                  <h2 className="text-[14px] font-bold flex items-center gap-2">
                    <Music className="w-4 h-4" style={{ color: 'var(--p-oneui-blue)' }} />
                    <span>نغماتك المضافة</span>
                  </h2>
                  {settings.customRingtones.map((tone) => {
                    const active =
                      settings.ringtonePreset === 'custom' &&
                      settings.activeCustomRingtoneId === tone.id;
                    const playing = playingToneId === tone.id;
                    return (
                      <div
                        key={tone.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-2xl transition"
                        style={{
                          backgroundColor: active ? 'rgba(0, 114, 222, 0.09)' : 'var(--p-surface-2)',
                          border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChange({
                              ...settings,
                              ringtonePreset: 'custom',
                              activeCustomRingtoneId: tone.id,
                              sim1Ringtone: tone.id,
                            });
                            handlePlayCustomRingtone(tone.id);
                          }}
                          className="flex-1 text-right min-w-0"
                        >
                          <div
                            className="text-[14px] font-semibold truncate"
                            style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}
                          >
                            {tone.name}
                          </div>
                          <div className="text-[11px] font-num" style={{ color: 'var(--p-text-2)' }}>
                            {formatFileSize(tone.sizeBytes)} · ملف صوتي مخصص
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePlayCustomRingtone(tone.id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-oneui-blue)' }}
                          aria-label={playing ? 'إيقاف' : 'تشغيل'}
                        >
                          {playing ? <Square className="w-3.5 h-3.5" fill="currentColor" /> : <Play className="w-4 h-4" fill="currentColor" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomRingtone(tone.id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-red)' }}
                          aria-label={`حذف ${tone.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Built-in Samsung Ringtones */}
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">نغمات سامسونج جالاكسي المدمجة</h2>
                {RINGTONE_PRESETS.map((preset) => {
                  const active = settings.ringtonePreset === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-2xl transition"
                      style={{
                        backgroundColor: active ? 'rgba(0, 114, 222, 0.08)' : 'var(--p-surface-2)',
                        border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          stopActiveRingtone();
                          setPlayingToneId(null);
                          onChange({
                            ...settings,
                            ringtonePreset: preset.id as RingtonePreset,
                            sim1Ringtone: preset.id,
                          });
                          playRingtonePreview(preset.id, settings.ringVolume);
                        }}
                        className="flex-1 text-right min-w-0"
                      >
                        <div
                          className="text-[14px] font-semibold flex items-center gap-1.5"
                          style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}
                        >
                          <span className="truncate">{preset.label}</span>
                        </div>
                        <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>
                          {preset.sub}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopActiveRingtone();
                          setPlayingToneId(null);
                          playRingtonePreview(preset.id, settings.ringVolume);
                        }}
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-oneui-blue)' }}
                        aria-label={`تشغيل ${preset.label}`}
                      >
                        <Play className="w-4 h-4" fill="currentColor" />
                      </button>
                    </div>
                  );
                })}

                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span style={{ color: 'var(--p-text-2)' }}>مستوى صوت النغمة</span>
                    <span className="font-num font-bold">{Math.round(settings.ringVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.ringVolume}
                    onChange={(e) => onChange({ ...settings, ringVolume: Number(e.target.value) })}
                    className="w-full accent-[#0072DE]"
                  />
                </div>
              </div>

              {/* Per-SIM Ringtone Selection */}
              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-[14px] font-bold">نغمة مخصصة لكل شريحة</h2>
                {(
                  [
                    { slot: 1 as const, label: `خط 1 (${settings.sim1.name})`, val: settings.sim1Ringtone },
                    { slot: 2 as const, label: `خط 2 (${settings.sim2.name})`, val: settings.sim2Ringtone },
                  ]
                ).map((item) => (
                  <div key={item.slot} className="space-y-1">
                    <label className="text-[12px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                      {item.label}
                    </label>
                    <select
                      value={item.val}
                      onChange={(e) => {
                        const v = e.target.value;
                        onChange({
                          ...settings,
                          ...(item.slot === 1 ? { sim1Ringtone: v } : { sim2Ringtone: v }),
                        });
                        if (v.startsWith('ring_')) {
                          handlePlayCustomRingtone(v);
                        } else {
                          playRingtonePreview(v, settings.ringVolume);
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl text-[13px] font-semibold outline-none"
                      style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                    >
                      {settings.customRingtones.map((ct) => (
                        <option key={ct.id} value={ct.id}>
                          مخصص: {ct.name}
                        </option>
                      ))}
                      {RINGTONE_PRESETS.map((rp) => (
                        <option key={rp.id} value={rp.id}>
                          {rp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Vibration Patterns */}
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold flex items-center gap-2">
                  <Vibrate className="w-4 h-4" style={{ color: 'var(--p-oneui-blue)' }} />
                  <span>نمط اهتزاز المكالمات</span>
                </h2>
                <div className="grid grid-cols-1 gap-1.5">
                  {VIBRATION_PATTERNS.map((vp) => {
                    const active = settings.vibrationPattern === vp.id;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => {
                          onChange({ ...settings, vibrationPattern: vp.id as VibrationPatternId });
                          const arr = getVibrationPatternArray(vp.id);
                          if (arr.length > 0) triggerHaptic(arr);
                        }}
                        className="p-3 rounded-2xl text-right flex items-center justify-between transition"
                        style={{
                          backgroundColor: active ? 'rgba(0, 114, 222, 0.08)' : 'var(--p-surface-2)',
                          border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                        }}
                      >
                        <div>
                          <div className="text-[14px] font-semibold" style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}>
                            {vp.label}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--p-text-2)' }}>{vp.sub}</div>
                        </div>
                        {active && <Check className="w-4 h-4" style={{ color: 'var(--p-oneui-blue)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="oneui-card rounded-[26px] px-5 py-2 divide-y" style={{ borderColor: 'var(--p-border)' }}>
                <OneUISwitchRow
                  label="الاهتزاز عند الاتصال"
                  sub="اهتزاز قصير عند بدء توصيل المكالمة"
                  checked={settings.vibrateOnAnswer}
                  onToggle={() => {
                    const next = !settings.vibrateOnAnswer;
                    onChange({ ...settings, vibrateOnAnswer: next });
                    if (next) triggerHaptic(24);
                  }}
                />
                <OneUISwitchRow
                  label="الاهتزاز عند إنهاء المكالمة"
                  sub="اهتزاز خفيف عند إغلاق الخط"
                  checked={settings.vibrateOnEnd}
                  onToggle={() => onChange({ ...settings, vibrateOnEnd: !settings.vibrateOnEnd })}
                />
                <OneUISwitchRow
                  label="نغمة عند توصيل المكالمة"
                  sub="صوت هادئ عند بدء المكالمة"
                  checked={settings.playToneOnConnect}
                  onToggle={() => onChange({ ...settings, playToneOnConnect: !settings.playToneOnConnect })}
                />
                <OneUISwitchRow
                  label="نغمة عند إنهاء المكالمة"
                  sub="صوت قصير عند إنهاء المكالمة"
                  checked={settings.playToneOnEnd}
                  onToggle={() => onChange({ ...settings, playToneOnEnd: !settings.playToneOnEnd })}
                />
                <OneUISwitchRow
                  label="نغمات لوحة المفاتيح (DTMF)"
                  sub="إصدار نغمة عند الضغط على الأرقام"
                  checked={settings.keypadTones}
                  onToggle={() => onChange({ ...settings, keypadTones: !settings.keypadTones })}
                />
                <OneUISwitchRow
                  label="الاهتزاز عند اللمس"
                  sub="استجابة لمسية في لوحة المفاتيح"
                  checked={settings.haptics}
                  onToggle={() => onChange({ ...settings, haptics: !settings.haptics })}
                />
              </div>
            </>
          )}

          {/* 7. الرد على المكالمات وإنهاؤها */}
          {section === 'answering' && (
            <div className="oneui-card rounded-[26px] px-5 py-2 divide-y" style={{ borderColor: 'var(--p-border)' }}>
              <OneUISwitchRow
                label="فتح مكبر الصوت تلقائياً"
                sub="تشغيل المكبر مباشرة عند بدء مكالمة داخل التطبيق"
                checked={settings.autoSpeakerOnDial}
                onToggle={() => onChange({ ...settings, autoSpeakerOnDial: !settings.autoSpeakerOnDial })}
              />
              <OneUISwitchRow
                label="تأكيد قبل إجراء المكالمة"
                sub="إظهار رسالة تأكيد سريعة قبل الاتصال برقم جديد"
                checked={settings.confirmBeforeDial}
                onToggle={() => onChange({ ...settings, confirmBeforeDial: !settings.confirmBeforeDial })}
              />
              <OneUISwitchRow
                label="الرد أو الاتصال بمفتاح Enter"
                sub="عند استخدام لوحة مفاتيح خارجية أو كمبيوتر"
                checked={settings.answerWithEnterKey}
                onToggle={() => onChange({ ...settings, answerWithEnterKey: !settings.answerWithEnterKey })}
              />
              <OneUISwitchRow
                label="إنهاء المكالمة بمفتاح Esc"
                sub="إغلاق شاشة المكالمة النشطة بسرعة"
                checked={settings.endWithEscapeKey}
                onToggle={() => onChange({ ...settings, endWithEscapeKey: !settings.endWithEscapeKey })}
              />
            </div>
          )}

          {/* 8. رسائل الرفض السريع */}
          {section === 'quick_decline' && (
            <>
              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-[14px] font-bold">إضافة رسالة رفض سريعة جديدة</h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDeclineMsg}
                    onChange={(e) => setNewDeclineMsg(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddQuickDecline();
                    }}
                    placeholder="اكتب نص الرسالة..."
                    className="flex-1 min-h-[46px] px-4 rounded-2xl text-[14px] outline-none"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickDecline}
                    className="w-12 h-[46px] rounded-2xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                    aria-label="إضافة رسالة"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>
                  تظهر هذه الرسائل داخل شاشة المكالمة لإرسال رد SMS حقيقي بنقرة واحدة.
                </p>
              </div>

              <div className="oneui-card rounded-[26px] overflow-hidden">
                {settings.quickDeclineMessages.map((msg, idx) => (
                  <div
                    key={`${idx}_${msg.slice(0, 8)}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                    style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                  >
                    <span className="text-[14px] leading-relaxed flex-1">{msg}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={`sms:?body=${encodeURIComponent(msg)}`}
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--p-oneui-blue)' }}
                        title="تجربة في تطبيق الرسائل"
                        aria-label="تجربة في تطبيق الرسائل"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuickDecline(idx)}
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--p-red)' }}
                        aria-label="حذف الرسالة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 9. عرض المكالمة أثناء استخدام التطبيقات */}
          {section === 'display_mode' && (
            <div className="oneui-card rounded-[26px] p-5 space-y-3">
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
                اختر كيف تظهر المكالمة النشطة عندما تتنقل بين جهات الاتصال والسجل والمفاتيح.
              </p>
              {CALL_DISPLAY_MODES.map((mode) => (
                <RadioRow
                  key={mode.id}
                  label={mode.label}
                  sub={mode.sub}
                  active={settings.callDisplayMode === mode.id}
                  onSelect={() => onChange({ ...settings, callDisplayMode: mode.id as CallDisplayMode })}
                />
              ))}
            </div>
          )}

          {/* 10. أرقام الاتصال السريع */}
          {section === 'speed_dial' && (
            <div className="space-y-3">
              <p className="text-[13px] px-1" style={{ color: 'var(--p-text-2)' }}>
                اضغط مطولاً على أي رقم من 1 إلى 9 في لوحة المفاتيح للاتصال المباشر بالجهة المخصصة.
              </p>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot, idx) => {
                  const assigned = contacts.find((c) => c.speedDial === slot);
                  const isEditing = editingSlot === slot;
                  return (
                    <div
                      key={slot}
                      style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                    >
                      <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setEditingSlot(isEditing ? null : slot)}
                          className="flex items-center gap-3.5 flex-1 text-right min-w-0"
                        >
                          <span
                            className="w-10 h-10 rounded-full flex items-center justify-center font-num text-[17px] font-bold shrink-0"
                            style={{
                              backgroundColor: assigned ? 'rgba(0, 114, 222, 0.12)' : 'var(--p-surface-2)',
                              color: assigned ? 'var(--p-oneui-blue)' : 'var(--p-text-2)',
                            }}
                          >
                            {slot}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold truncate">
                              {assigned ? assigned.name : 'غير مخصص — اضغط للتعيين'}
                            </div>
                            {assigned && (
                              <div className="font-num text-[12px]" dir="ltr" style={{ color: 'var(--p-text-2)' }}>
                                {assigned.phone}
                              </div>
                            )}
                          </div>
                        </button>
                        {assigned && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onCall(assigned.phone, assigned.preferredSim || settings.defaultSim, assigned)}
                              className="w-9 h-9 rounded-full flex items-center justify-center"
                              style={{ color: 'var(--p-accent)' }}
                              aria-label={`اتصال بـ ${assigned.name}`}
                            >
                              <Phone className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onAssignSpeedDial(slot, null);
                                onShowToast(`تم إلغاء تعيين الرقم ${slot}`);
                              }}
                              className="w-9 h-9 rounded-full flex items-center justify-center"
                              style={{ color: 'var(--p-red)' }}
                              aria-label="إلغاء التعيين"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing && (
                        <div className="px-4 pb-3 pt-1 max-h-52 oneui-scroll space-y-1" style={{ backgroundColor: 'var(--p-surface-2)' }}>
                          {contacts.length === 0 ? (
                            <p className="text-[12px] p-2 text-center" style={{ color: 'var(--p-text-2)' }}>
                              أضف جهات اتصال أولاً لتخصيصها.
                            </p>
                          ) : (
                            contacts.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  onAssignSpeedDial(slot, c.id);
                                  setEditingSlot(null);
                                  onShowToast(`تم تعيين ${c.name} للرقم ${slot}`);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-right hover:bg-black/5 dark:hover:bg-white/10 transition"
                              >
                                <span className="text-[13px] font-semibold truncate">{c.name}</span>
                                <span className="font-num text-[12px]" dir="ltr" style={{ color: 'var(--p-text-2)' }}>
                                  {c.phone}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 11. الاتصال عبر شبكة Wi-Fi */}
          {section === 'wifi_calling' && (
            <>
              <div className="oneui-card rounded-[26px] px-5 py-2">
                <OneUISwitchRow
                  label="الاتصال عبر شبكة Wi-Fi"
                  sub={settings.wifiCallingEnabled ? 'مفعّل' : 'متوقف'}
                  checked={settings.wifiCallingEnabled}
                  onToggle={() => onChange({ ...settings, wifiCallingEnabled: !settings.wifiCallingEnabled })}
                />
              </div>

              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">تفضيل الاتصال</h2>
                {WIFI_CALLING_PREFERENCES.map((pref) => (
                  <RadioRow
                    key={pref.id}
                    label={pref.label}
                    sub={pref.sub}
                    active={settings.wifiCallingPreference === pref.id}
                    onSelect={() => onChange({ ...settings, wifiCallingPreference: pref.id as WifiCallingPreference })}
                  />
                ))}
              </div>
            </>
          )}

          {/* 12. البريد الصوتي */}
          {section === 'voicemail' && (
            <div className="space-y-3">
              {([1, 2] as SimSlot[]).map((slot) => {
                const key = slot === 1 ? 'voicemailNumberSim1' : 'voicemailNumberSim2';
                const simCfg = slot === 1 ? settings.sim1 : settings.sim2;
                const val = settings[key];
                return (
                  <div key={slot} className="oneui-card rounded-[26px] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[15px] font-bold">بريد خط {slot} · {simCfg.name}</span>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: simCfg.color }} />
                    </div>
                    <input
                      type="tel"
                      dir="ltr"
                      value={val}
                      onChange={(e) => onChange({ ...settings, [key]: e.target.value })}
                      placeholder="رقم البريد الصوتي"
                      className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-num text-right outline-none"
                      style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                    />
                    <a
                      href={`tel:${encodeURIComponent(val)}`}
                      className="min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-white inline-flex items-center gap-2"
                      style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                    >
                      <Phone className="w-4 h-4" />
                      <span>الاتصال بالبريد الصوتي الآن</span>
                    </a>
                  </div>
                );
              })}
            </div>
          )}

          {/* 13. خدمات إضافية (أكواد شبكة حقيقية تعمل عبر tel:) */}
          {section === 'supplementary' && (
            <>
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">إظهار رقمي للمتصل</h2>
                {(
                  [
                    { id: 'network', label: 'الافتراضي حسب الشبكة', sub: 'اترك الإعداد لمزود الخدمة' },
                    { id: 'show', label: 'إظهار الرقم دائماً', sub: 'كود الشبكة *31#' },
                    { id: 'hide', label: 'إخفاء الرقم (خاص)', sub: 'كود الشبكة #31#' },
                  ] as { id: CallerIdVisibility; label: string; sub: string }[]
                ).map((opt) => (
                  <RadioRow
                    key={opt.id}
                    label={opt.label}
                    sub={opt.sub}
                    active={settings.showMyCallerId === opt.id}
                    onSelect={() => onChange({ ...settings, showMyCallerId: opt.id })}
                  />
                ))}
              </div>

              <div className="px-2 pt-1 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                أكواد خدمات الشبكة الحقيقية (تفتح في الاتصال)
              </div>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {EGYPT_USSD_SERVICES.filter((s) => s.group === 'network').map((srv, idx) => (
                  <a
                    key={srv.id}
                    href={`tel:${encodeURIComponent(srv.code)}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.04] transition"
                    style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold">{srv.title}</div>
                      <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>{srv.sub}</div>
                    </div>
                    <span
                      className="font-num text-[13px] font-bold flex items-center gap-1 shrink-0"
                      dir="ltr"
                      style={{ color: 'var(--p-oneui-blue)' }}
                    >
                      {srv.code}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>

              <div className="px-2 pt-1 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                أكواد الرصيد (مصر)
              </div>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {EGYPT_USSD_SERVICES.filter((s) => s.group === 'balance').map((srv, idx) => (
                  <a
                    key={srv.id}
                    href={`tel:${encodeURIComponent(srv.code)}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.04] transition"
                    style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold">{srv.title}</div>
                      <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>{srv.sub}</div>
                    </div>
                    <span
                      className="font-num text-[13px] font-bold flex items-center gap-1 shrink-0"
                      dir="ltr"
                      style={{ color: 'var(--p-oneui-blue)' }}
                    >
                      {srv.code}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </>
          )}

          {/* 14. ضبط أخر للمكالمات */}
          {section === 'other' && (
            <>
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">طريقة إجراء المكالمة</h2>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'network' as CallActionMode, title: 'اتصال فعلي بالشبكة', sub: 'يفتح اتصال شريحة الهاتف' },
                      { id: 'inapp' as CallActionMode, title: 'شاشة المكالمة والتسجيل', sub: 'تسجيل صوتي عبر الميكروفون' },
                    ]
                  ).map((opt) => {
                    const active = settings.callActionMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...settings, callActionMode: opt.id })}
                        className="p-3 rounded-2xl text-right transition"
                        style={{
                          backgroundColor: active ? 'rgba(0, 114, 222, 0.1)' : 'var(--p-surface-2)',
                          border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                        }}
                      >
                        <div className="text-[13px] font-bold" style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}>
                          {opt.title}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--p-text-2)' }}>{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="oneui-card rounded-[26px] px-5 py-2">
                <OneUISwitchRow
                  label="السحب للاتصال أو إرسال رسالة"
                  sub="اسحب لليمين للاتصال أو لليسار لإرسال رسالة SMS في السجل والأسماء"
                  checked={settings.swipeToCallOrText !== false}
                  onToggle={() =>
                    onChange({
                      ...settings,
                      swipeToCallOrText: settings.swipeToCallOrText === false ? true : false,
                    })
                  }
                />
              </div>

              {/* Entry to Default App & Lock Screen guide */}
              <button
                type="button"
                onClick={() => setSection('default_app')}
                className="oneui-card rounded-[26px] w-full px-5 py-4 flex items-center justify-between text-right"
              >
                <div>
                  <div className="text-[15px] font-semibold">التطبيق الافتراضي وقفل الشاشة</div>
                  <div className="text-[12px] mt-0.5" style={{ color: 'var(--p-oneui-blue)' }}>
                    تعيين التطبيق وربط روابط الاتصال (tel:)
                  </div>
                </div>
                <ChevronLeft className="w-5 h-5" style={{ color: 'var(--p-text-3)' }} />
              </button>

              {/* Dual SIM Settings */}
              {([1, 2] as SimSlot[]).map((slot) => {
                const cfg = slot === 1 ? settings.sim1 : settings.sim2;
                const updateSim = (patch: Partial<typeof cfg>) =>
                  onChange({ ...settings, [slot === 1 ? 'sim1' : 'sim2']: { ...cfg, ...patch } });
                return (
                  <div key={slot} className="oneui-card rounded-[26px] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: cfg.color }} />
                        <span className="text-[15px] font-bold">بطاقة SIM {slot}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChange({ ...settings, defaultSim: slot })}
                        className="min-h-[34px] px-3 rounded-xl text-[12px] font-semibold"
                        style={{
                          backgroundColor: settings.defaultSim === slot ? 'var(--p-oneui-blue)' : 'var(--p-pill)',
                          color: settings.defaultSim === slot ? '#FFFFFF' : 'var(--p-text-2)',
                        }}
                      >
                        {settings.defaultSim === slot ? 'الافتراضي' : 'تعيين كافتراضي'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={cfg.name}
                      onChange={(e) => updateSim({ name: e.target.value })}
                      placeholder="اسم الشبكة"
                      className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] outline-none"
                      style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                    />
                    <input
                      type="tel"
                      dir="ltr"
                      value={cfg.number}
                      onChange={(e) => updateSim({ number: e.target.value })}
                      placeholder="رقم الشريحة"
                      className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] font-num text-right outline-none"
                      style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      {SIM_COLOR_OPTIONS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => updateSim({ color: c.value })}
                          className="w-7 h-7 rounded-full"
                          style={{
                            backgroundColor: c.value,
                            outline: cfg.color === c.value ? '2px solid var(--p-text)' : 'none',
                            outlineOffset: '2px',
                          }}
                          aria-label={c.label}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Theme */}
              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <h2 className="text-[14px] font-bold">المظهر</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'light' as const, label: 'فاتح (One UI)', icon: Sun, bg: '#F2F2F7', fg: '#111111' },
                    { id: 'dark' as const, label: 'داكن (AMOLED)', icon: Moon, bg: '#09090B', fg: '#F5F5F7' },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = settings.theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...settings, theme: opt.id })}
                        className="p-3.5 rounded-2xl flex flex-col items-center gap-1.5"
                        style={{
                          backgroundColor: opt.bg,
                          color: opt.fg,
                          border: active ? '2px solid var(--p-oneui-blue)' : '1px solid var(--p-border)',
                        }}
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-[13px] font-bold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Backup & Reset */}
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5">
                <h2 className="text-[14px] font-bold">البيانات والنسخ الاحتياطي</h2>
                <button
                  type="button"
                  onClick={onExportContacts}
                  className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-semibold flex items-center justify-between"
                  style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                >
                  <span className="flex items-center gap-2"><Download className="w-4 h-4" /> تصدير جهات الاتصال</span>
                  <ChevronLeft className="w-4 h-4 opacity-50" />
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-semibold flex items-center justify-between"
                  style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                >
                  <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> استيراد جهات اتصال</span>
                  <ChevronLeft className="w-4 h-4 opacity-50" />
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportContacts(file);
                    e.target.value = '';
                  }}
                />

                {confirmAction === 'clear' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearRecents();
                        setConfirmAction(null);
                      }}
                      className="flex-1 min-h-[44px] rounded-2xl text-[13px] font-bold text-white"
                      style={{ backgroundColor: 'var(--p-red)' }}
                    >
                      تأكيد مسح السجل
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="min-h-[44px] px-4 rounded-2xl text-[13px] font-semibold"
                      style={{ backgroundColor: 'var(--p-pill)' }}
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('clear')}
                    className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-semibold flex items-center gap-2"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-red)' }}
                  >
                    <Trash2 className="w-4 h-4" /> مسح سجل المكالمات
                  </button>
                )}

                {confirmAction === 'reset' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAll();
                        setConfirmAction(null);
                      }}
                      className="flex-1 min-h-[44px] rounded-2xl text-[13px] font-bold text-white"
                      style={{ backgroundColor: 'var(--p-red)' }}
                    >
                      تأكيد الاستعادة
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="min-h-[44px] px-4 rounded-2xl text-[13px] font-semibold"
                      style={{ backgroundColor: 'var(--p-pill)' }}
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('reset')}
                    className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-semibold flex items-center gap-2"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text-2)' }}
                  >
                    <RotateCcw className="w-4 h-4" /> استعادة الإعدادات الافتراضية
                  </button>
                )}
              </div>
            </>
          )}

          {/* 14b. تطبيق الهاتف التلقائي (مطابق لشاشة One UI 7 المرفقة) */}
          {section === 'default_app' && (
            <div className="space-y-4">
              {/* Radio picker card matching Screenshot 1 */}
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {(
                  [
                    {
                      id: 'oneui' as const,
                      label: 'الهاتف — One UI',
                      sub: 'هذا التطبيق (موصى به)',
                      iconBg: '#10B981',
                    },
                    {
                      id: 'system' as const,
                      label: 'الهاتف (الإعداد التلقائي للنظام)',
                      sub: 'تطبيق الاتصال الأساسي في الجهاز',
                      iconBg: '#0EA5E9',
                    },
                    {
                      id: 'other' as const,
                      label: 'تطبيق اتصال خارجي (تروكولر أو غيره)',
                      sub: 'تحويل الأرقام إلى النظام الخارجي',
                      iconBg: '#2563EB',
                    },
                  ]
                ).map((opt, idx) => {
                  const selected = settings.defaultPhoneChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChange({
                          ...settings,
                          defaultPhoneChoice: opt.id,
                          callActionMode: opt.id === 'oneui' ? 'inapp' : 'network',
                        });
                        onShowToast(
                          opt.id === 'oneui'
                            ? 'تم اختيار «الهاتف — One UI» للاتصال داخل التطبيق'
                            : 'تم اختيار توجيه المكالمات لتطبيق النظام'
                        );
                      }}
                      className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right transition hover:bg-black/[0.02] dark:hover:bg-white/[0.04]"
                      style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className="w-11 h-11 rounded-[15px] flex items-center justify-center text-white shrink-0 shadow-sm"
                          style={{ backgroundColor: opt.iconBg }}
                        >
                          <Phone className="w-5 h-5" fill="currentColor" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[16px] font-bold leading-snug">{opt.label}</div>
                          <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>
                            {opt.sub}
                          </div>
                        </div>
                      </div>
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition"
                        style={{
                          border: selected ? '2px solid var(--p-oneui-blue)' : '2px solid var(--p-text-3)',
                        }}
                      >
                        {selected && (
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Samsung info line */}
              <div className="px-4 flex items-start gap-2.5 text-[13px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
                <Info className="w-4 h-4 shrink-0 mt-1" />
                <span>التطبيقات التي تتيح لك إمكانية إجراء مكالمات هاتفية وتلقّيها على جهازك.</span>
              </div>

              {/* Quick actions */}
              <div className="oneui-card rounded-[26px] p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      if (typeof navigator.registerProtocolHandler === 'function') {
                        navigator.registerProtocolHandler('tel', `${origin}/?dial=%s`);
                        onShowToast('تم إرسال طلب تسجيل روابط tel: للمتصفح');
                      } else {
                        onShowToast('تم تفعيل الربط الداخلي لروابط tel:');
                      }
                    } catch {
                      onShowToast('نظام الهاتف يفرض تأكيد الروابط من إعدادات أندرويد');
                    }
                  }}
                  className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-bold text-white flex items-center justify-center gap-2"
                  style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                >
                  <Phone className="w-4 h-4" />
                  <span>ربط روابط الأرقام (tel:) بالتطبيق</span>
                </button>
                {onSimulateIncomingCall && (
                  <button
                    type="button"
                    onClick={() => onSimulateIncomingCall()}
                    className="w-full min-h-[44px] px-4 rounded-2xl text-[13px] font-bold flex items-center justify-center gap-2"
                    style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
                  >
                    <Bell className="w-4 h-4" style={{ color: 'var(--p-accent)' }} />
                    <span>معاينة شاشة المكالمة الواردة</span>
                  </button>
                )}
              </div>

              <div
                className="rounded-[24px] p-4 text-[12px] leading-relaxed"
                style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: 'var(--p-text)' }}
              >
                <strong className="block mb-1">ملاحظة عن إعدادات أندرويد الأصلية:</strong>
                تطبيقات الويب من جوجل كروم تعمل بالكامل داخل التطبيق وروابط <span className="font-num" dir="ltr">tel:</span>، لكن أندرويد يحصر الظهور في قائمة «تطبيق الهاتف الافتراضي للنظام» وشاشة القفل على تطبيقات APK الأصلية فقط.
              </div>

              <PWAInstallButton variant="card" />
            </div>
          )}

          {/* 15. كل الأذونات (مطابق لشاشة One UI 7 المرفقة) */}
          {section === 'permissions' && (
            <div className="space-y-4">
              {/* Allow All Quick Button */}
              <button
                type="button"
                onClick={allowAllPermissionsAndSettings}
                className="w-full min-h-[48px] px-4 rounded-2xl text-[14px] font-bold text-white flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                style={{ backgroundColor: 'var(--p-accent)' }}
              >
                <ShieldCheck className="w-5 h-5" />
                <span>السماح بجميع الإعدادات والأذونات داخل التطبيق</span>
              </button>

              {/* Real Live Browser Permissions */}
              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                أذونات المتصفح الفعلية
              </div>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {[
                  {
                    id: 'mic',
                    title: 'الميكروفون',
                    sub: 'مطلوب لتسجيل الصوت والملاحظات الصوتية',
                    state: perms.microphone,
                    action: handleRequestMic,
                  },
                  {
                    id: 'notif',
                    title: 'الإشعارات',
                    sub: 'لإظهار تنبيهات المكالمات والتسجيل',
                    state: perms.notifications,
                    action: handleRequestNotifications,
                  },
                  {
                    id: 'clip',
                    title: 'الحافظة (النسخ)',
                    sub: 'لنسخ روابط الضبط والأرقام بسهولة',
                    state: perms.clipboard,
                    action: () => handleCopyLink(settingsUrl, 'perm_clip'),
                  },
                ].map((p, idx) => (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                    style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold">{p.title}</div>
                      <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>{p.sub}</div>
                      <div
                        className="text-[12px] font-semibold mt-0.5"
                        style={{
                          color:
                            p.state === 'granted'
                              ? 'var(--p-accent)'
                              : p.state === 'denied'
                              ? 'var(--p-red)'
                              : 'var(--p-oneui-blue)',
                        }}
                      >
                        {p.state === 'granted'
                          ? 'مسموح'
                          : p.state === 'denied'
                          ? 'مرفوض من المتصفح'
                          : p.state === 'prompt'
                          ? 'غير محدد بعد'
                          : 'مسموح عند الاستخدام'}
                      </div>
                    </div>
                    {p.state !== 'granted' && (
                      <button
                        type="button"
                        onClick={p.action}
                        className="min-h-[36px] px-3.5 rounded-xl text-[12px] font-semibold text-white shrink-0"
                        style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                      >
                        سماح
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Exact Samsung One UI 7 Section: سجلّ المكالمات */}
              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                سجلّ المكالمات
              </div>
              <div className="oneui-card rounded-[26px] px-5 py-1.5 divide-y" style={{ borderColor: 'var(--p-border)' }}>
                <OneUISwitchRow
                  label="قراءة سجل المكالمات"
                  checked={settings.appPermissionsPrefs.call_log_read ?? true}
                  onToggle={() => togglePermPref('call_log_read')}
                />
                <OneUISwitchRow
                  label="كتابة سجل المكالمات"
                  checked={settings.appPermissionsPrefs.call_log_write ?? true}
                  onToggle={() => togglePermPref('call_log_write')}
                />
              </div>

              {/* Exact Samsung One UI 7 Section: SMS */}
              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                SMS
              </div>
              <div className="oneui-card rounded-[26px] px-5 py-1.5">
                <OneUISwitchRow
                  label="قراءة الرسائل النصية (الرسائل القصيرة SMS أو رسائل الوسائط المتعددة)"
                  checked={settings.appPermissionsPrefs.sms_read ?? true}
                  onToggle={() => togglePermPref('sms_read')}
                />
              </div>

              {/* Exact Samsung One UI 7 Section: إمكانات التطبيق الأخرى */}
              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                إمكانات التطبيق الأخرى
              </div>
              <div className="oneui-card rounded-[26px] px-5 py-1.5 divide-y" style={{ borderColor: 'var(--p-border)' }}>
                {ONEUI_OTHER_CAPABILITIES.map((cap) => (
                  <OneUISwitchRow
                    key={cap.key}
                    label={cap.label}
                    checked={settings.appPermissionsPrefs[cap.key] ?? cap.defaultOn}
                    onToggle={() => togglePermPref(cap.key)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 15b. معلومات التطبيق (مطابق لشاشتي One UI 7 المرفقتين) */}
          {section === 'app_info' && (
            <div className="space-y-4 pb-16">
              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                الإعدادات الافتراضية
              </div>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                <OneUIRow
                  label="الضبط كالتطبيق الافتراضي"
                  sub="في هذا التطبيق"
                  onClick={() => setSection('default_app')}
                />
                <OneUIRow
                  label="تطبيق الاتصال"
                  sub={settings.defaultPhoneChoice === 'oneui' ? 'الهاتف — One UI' : 'الهاتف'}
                  divider
                  onClick={() => setSection('default_app')}
                />
              </div>

              <div className="px-4 text-[13px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                الاستخدام
              </div>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                <div className="px-5 py-4 min-h-[60px]">
                  <div className="text-[16px] font-medium">بيانات التطبيق المحلية</div>
                  <div className="text-[13px] mt-0.5 font-num" style={{ color: 'var(--p-text-2)' }}>
                    {counts.contacts} جهة اتصال · {counts.recents} مكالمة · {counts.recordings} تسجيل · {settings.customRingtones.length} نغمة
                  </div>
                </div>
                <div className="mx-5 h-px" style={{ backgroundColor: 'var(--p-border)' }} />
                <div className="px-5 py-4 min-h-[60px]">
                  <div className="text-[16px] font-medium">البطارية</div>
                  <div className="text-[13px] mt-0.5" style={{ color: 'var(--p-text-2)' }}>
                    إبقاء الشاشة مضاءة أثناء المكالمة فقط (Wake Lock)
                  </div>
                </div>
                <div className="mx-5 h-px" style={{ backgroundColor: 'var(--p-border)' }} />
                <div className="px-5 py-4 min-h-[60px]">
                  <div className="text-[16px] font-medium">مكان التخزين</div>
                  <div className="text-[13px] mt-0.5 font-num" style={{ color: 'var(--p-text-2)' }}>
                    {storageEst
                      ? `${formatFileSize(storageEst.usageBytes)} مستخدمة في مكان التخزين الداخلي`
                      : 'متاح ومخزّن محلياً على جهازك'}
                  </div>
                </div>
              </div>

              <div className="oneui-card rounded-[26px] px-5 py-2">
                <OneUISwitchRow
                  label="تغيير ضبط النظام"
                  sub={settings.allowModifySystemSettings ? 'مسموح' : 'غير مسموح'}
                  checked={settings.allowModifySystemSettings}
                  onToggle={() => {
                    const next = !settings.allowModifySystemSettings;
                    onChange({ ...settings, allowModifySystemSettings: next });
                    onShowToast(next ? 'تغيير ضبط النظام: مسموح' : 'تغيير ضبط النظام: متوقف');
                  }}
                />
              </div>

              <div className="oneui-card rounded-[26px] px-5 py-4">
                <div className="text-[16px] font-num font-semibold" style={{ color: 'var(--p-text-2)' }}>
                  إصدار 16.3.52.1
                </div>
              </div>

              {/* Samsung-style floating bottom action pill bar */}
              <div className="oneui-card rounded-full p-2 grid grid-cols-3 gap-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    stopActiveRingtone();
                    onNavigateTab('keypad');
                    onShowToast('تم فتح لوحة المفاتيح');
                  }}
                  className="py-2 rounded-full flex flex-col items-center gap-0.5 hover:bg-black/5 dark:hover:bg-white/10 transition"
                >
                  <ExternalLink className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">فتح</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset')}
                  className="py-2 rounded-full flex flex-col items-center gap-0.5 hover:bg-black/5 dark:hover:bg-white/10 transition"
                >
                  <RotateCcw className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">إعادة ضبط</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopActiveRingtone();
                    onShowToast('تم إيقاف الصوتيات النشطة');
                  }}
                  className="py-2 rounded-full flex flex-col items-center gap-0.5 hover:bg-black/5 dark:hover:bg-white/10 transition"
                >
                  <Ban className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">إيقاف إجباري</span>
                </button>
              </div>
              {confirmAction === 'reset' && (
                <div className="oneui-card rounded-[24px] p-4 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold">استعادة الإعدادات والبيانات؟</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-3 py-1.5 rounded-xl text-[12px] font-semibold"
                      style={{ backgroundColor: 'var(--p-surface-2)' }}
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetAll();
                        setConfirmAction(null);
                      }}
                      className="px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white bg-red-500"
                    >
                      تأكيد
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 16. حول الهاتف (الأيقونة والرابط المباشر والتثبيت) */}
          {section === 'about' && (
            <>
              <div className="oneui-card rounded-[26px] p-5 text-center space-y-3">
                <img
                  src="/pwa-512x512.png"
                  alt="شعار تطبيق الهاتف"
                  className={`w-20 h-20 mx-auto shadow-md transition-all ${iconRadiusClass}`}
                />
                <div>
                  <h2 className="text-[20px] font-bold">الهاتف — One UI</h2>
                  <p className="text-[12px] mt-0.5" style={{ color: 'var(--p-text-2)' }}>
                    تطبيق اتصال عربي بتصميم سامسونج One UI
                  </p>
                </div>

                {/* Shape preview */}
                <div className="flex items-center justify-center gap-2 pt-1">
                  {(
                    [
                      { id: 'squircle', label: 'سامسونج' },
                      { id: 'circle', label: 'دائري' },
                      { id: 'rounded', label: 'مربع' },
                    ] as { id: IconShape; label: string }[]
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setIconShape(sh.id)}
                      className="min-h-[34px] px-3 rounded-xl text-[12px] font-semibold transition"
                      style={{
                        backgroundColor: iconShape === sh.id ? 'var(--p-oneui-blue)' : 'var(--p-surface-2)',
                        color: iconShape === sh.id ? '#FFFFFF' : 'var(--p-text)',
                      }}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Direct Settings Link */}
              <div className="oneui-card rounded-[26px] p-5 space-y-3">
                <div className="text-[14px] font-bold">رابط ضبط المكالمة المباشر</div>
                <div
                  className="p-3 rounded-2xl font-num text-[12px] break-all select-all"
                  dir="ltr"
                  style={{ backgroundColor: 'var(--p-surface-2)' }}
                >
                  {settingsUrl}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(settingsUrl, 'about_settings')}
                    className="min-h-[42px] rounded-xl text-[13px] font-semibold text-white flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                  >
                    {copiedKey === 'about_settings' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedKey === 'about_settings' ? 'تم النسخ' : 'نسخ الرابط'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareLink('ضبط المكالمة — الهاتف', settingsUrl)}
                    className="min-h-[42px] rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: 'var(--p-surface-2)' }}
                  >
                    <Share2 className="w-4 h-4" />
                    <span>مشاركة</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyLink(appUrl, 'about_app')}
                  className="w-full min-h-[38px] rounded-xl text-[12px] font-semibold"
                  style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text-2)' }}
                >
                  {copiedKey === 'about_app' ? 'تم نسخ رابط التطبيق الرئيسي' : 'نسخ رابط التطبيق الرئيسي'}
                </button>
              </div>

              {/* Storage & Install Diagnostics */}
              <div className="oneui-card rounded-[26px] p-5 space-y-2.5 text-[13px]">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--p-text-2)' }}>جهات الاتصال</span>
                  <span className="font-num font-bold">{counts.contacts}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--p-text-2)' }}>سجل المكالمات</span>
                  <span className="font-num font-bold">{counts.recents}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--p-text-2)' }}>التسجيلات</span>
                  <span className="font-num font-bold">{counts.recordings}</span>
                </div>
                <div className="flex justify-between pt-2 border-t" style={{ borderColor: 'var(--p-border)' }}>
                  <span style={{ color: 'var(--p-text-2)' }}>ملف التطبيق</span>
                  <span className="font-semibold" style={{ color: diag?.manifestOk ? 'var(--p-accent)' : 'var(--p-red)' }}>
                    {diag ? diag.manifestDetail : 'جاري الفحص...'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--p-text-2)' }}>الملفات المحفوظة</span>
                  <span className="font-num font-semibold" style={{ color: (diag?.cachedFilesCount ?? 0) > 0 ? 'var(--p-accent)' : '#D97706' }}>
                    {diag ? `${diag.cachedFilesCount} ملف` : '...'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={warming}
                  onClick={handleRefreshAppFiles}
                  className="w-full min-h-[40px] mt-1 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: 'var(--p-surface-2)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{warming ? 'جاري التحديث...' : 'تحديث ملفات التطبيق'}</span>
                </button>
              </div>

              <PWAInstallButton variant="card" />
            </>
          )}
        </div>
      </section>
    );
  }

  /* -------------------- MAIN SAMSUNG ONE UI "ضبط المكالمة" SCREEN -------------------- */
  return (
    <section className="flex-1 flex flex-col min-h-0" style={{ backgroundColor: 'var(--p-bg)' }}>
      {/* Clean Samsung One UI Call Settings Top Bar: > ضبط المكالمة */}
      <header className="px-3 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onNavigateTab('keypad')}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
            aria-label="العودة إلى لوحة المفاتيح"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight">ضبط المكالمة</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowSearch((s) => !s);
            setQuery('');
          }}
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
          aria-label="البحث في ضبط المكالمة"
        >
          {showSearch ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
        </button>
      </header>

      {showSearch && (
        <div className="px-4 pb-3 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--p-text-3)' }}
            />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="البحث في ضبط المكالمة..."
              className="w-full min-h-[44px] pr-10 pl-4 rounded-full text-[14px] outline-none"
              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)', boxShadow: 'var(--p-shadow)' }}
            />
          </div>
        </div>
      )}

      <div className="flex-1 oneui-scroll px-3.5 pb-6 space-y-3">
        {query.trim() ? (
          <div className="oneui-card rounded-[26px] overflow-hidden">
            {filteredSearch.length === 0 ? (
              <div className="p-8 text-center text-[14px]" style={{ color: 'var(--p-text-2)' }}>
                لا توجد إعدادات مطابقة للبحث
              </div>
            ) : (
              filteredSearch.map((item, idx) => (
                <OneUIRow
                  key={item.id}
                  label={item.title}
                  sub={item.sub}
                  divider={idx > 0}
                  onClick={() => {
                    setSection(item.id);
                    setQuery('');
                    setShowSearch(false);
                  }}
                />
              ))
            )}
          </div>
        ) : (
          <>
            {/* Group 1: Separate single rounded cards matching screenshot */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="تسجيل المكالمات"
                onClick={() => setSection('recording')}
              />
            </div>

            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="البريد الصوتي المباشر"
                onClick={() => setSection('live_voicemail')}
              />
            </div>

            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="حظر الأرقام"
                onClick={() => setSection('block')}
              />
            </div>

            {/* Group 2: Multi-row card matching screenshot */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="خلفية المكالمة"
                onClick={() => setSection('background')}
              />
              <OneUIRow
                label="معلومات المتصل"
                divider
                onClick={() => setSection('caller_info')}
              />
              <OneUIRow
                label="تنبيهات المكالمات ونغمة رنين"
                divider
                onClick={() => setSection('alerts')}
              />
              <OneUIRow
                label="الرد على المكالمات وإنهاؤها"
                divider
                onClick={() => setSection('answering')}
              />
              <OneUIRow
                label="رسائل الرفض السريع"
                divider
                onClick={() => setSection('quick_decline')}
              />
              <OneUIRow
                label="عرض المكالمة أثناء استخدام التطبيقات"
                sub={getDisplayModeLabel(settings.callDisplayMode)}
                divider
                onClick={() => setSection('display_mode')}
              />
            </div>

            {/* Group 3: Speed dial numbers */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="أرقام الاتصال السريع"
                onClick={() => setSection('speed_dial')}
              />
            </div>

            {/* Group 4: Wi-Fi Calling (inline switch + vertical divider) & Voicemail */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <div className="px-5 py-3.5 min-h-[64px] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSection('wifi_calling')}
                  className="flex-1 text-right min-w-0 py-0.5"
                >
                  <div className="text-[17px] font-medium leading-snug" style={{ color: 'var(--p-text)' }}>
                    الاتصال عبر شبكة Wi-Fi
                  </div>
                  <div className="text-[13px] mt-0.5 leading-snug" style={{ color: 'var(--p-oneui-blue)' }}>
                    {settings.wifiCallingEnabled
                      ? getWifiPreferenceLabel(settings.wifiCallingPreference)
                      : 'متوقف'}
                  </div>
                </button>
                <div className="flex items-center gap-3.5 shrink-0">
                  <span className="h-7 w-px" style={{ backgroundColor: 'var(--p-border)' }} aria-hidden="true" />
                  <OneUISwitch
                    checked={settings.wifiCallingEnabled}
                    label="تبديل الاتصال عبر شبكة Wi-Fi"
                    onToggle={() => onChange({ ...settings, wifiCallingEnabled: !settings.wifiCallingEnabled })}
                  />
                </div>
              </div>
              <OneUIRow
                label="البريد الصوتي"
                divider
                onClick={() => setSection('voicemail')}
              />
            </div>

            {/* Group 5: Supplementary, Default App & Other call settings */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="خدمات إضافية"
                onClick={() => setSection('supplementary')}
              />
              <OneUIRow
                label="ضبط أخر للمكالمات"
                divider
                onClick={() => setSection('other')}
              />
              <OneUIRow
                label="تطبيق الهاتف التلقائي"
                sub={settings.defaultPhoneChoice === 'oneui' ? 'الهاتف — One UI' : 'الإعداد التلقائي للنظام'}
                divider
                onClick={() => setSection('default_app')}
              />
            </div>

            {/* Quiet Privacy Section Header */}
            <div className="px-4 pt-2 pb-0.5 text-[14px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
              الخصوصية
            </div>

            {/* Group 6: Permissions, App Info & About Phone */}
            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="الأذونات"
                sub="كل الأذونات والصلاحيات"
                onClick={() => setSection('permissions')}
              />
              <OneUIRow
                label="معلومات التطبيق"
                sub="الإصدار 16.3.52.1 · تغيير ضبط النظام: مسموح"
                divider
                onClick={() => setSection('app_info')}
              />
            </div>

            <div className="oneui-card rounded-[26px] overflow-hidden">
              <OneUIRow
                label="حول الهاتف"
                onClick={() => setSection('about')}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
};

/* -------------------- AUTHENTIC ONE UI PRIMITIVES -------------------- */

const OneUIRow: React.FC<{
  label: string;
  sub?: string;
  divider?: boolean;
  onClick: () => void;
}> = ({ label, sub, divider, onClick }) => (
  <div className="relative">
    {divider && (
      <div
        className="mx-5 h-px"
        style={{ backgroundColor: 'var(--p-border)' }}
        aria-hidden="true"
      />
    )}
    <button
      type="button"
      onClick={onClick}
      className="w-full px-5 py-4 min-h-[58px] text-right hover:bg-black/[0.025] dark:hover:bg-white/[0.04] active:bg-black/[0.04] dark:active:bg-white/[0.06] transition"
    >
      <div className="text-[17px] font-medium leading-snug" style={{ color: 'var(--p-text)' }}>
        {label}
      </div>
      {sub && (
        <div className="text-[13px] mt-0.5 leading-snug" style={{ color: 'var(--p-oneui-blue)' }}>
          {sub}
        </div>
      )}
    </button>
  </div>
);

const OneUISwitch: React.FC<{
  checked: boolean;
  label: string;
  onToggle: () => void;
}> = ({ checked, label, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className="w-[46px] h-[27px] rounded-full relative transition-colors shrink-0"
    style={{ backgroundColor: checked ? 'var(--p-oneui-blue)' : 'var(--p-text-3)' }}
  >
    <span
      className="w-[21px] h-[21px] rounded-full bg-white shadow-sm absolute top-[3px] transition-all"
      style={{
        left: checked ? '3px' : '22px',
      }}
    />
  </button>
);

const OneUISwitchRow: React.FC<{
  label: string;
  sub?: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ label, sub, checked, onToggle }) => (
  <div className="py-3.5 flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-[15px] font-semibold">{label}</div>
      {sub && (
        <div className="text-[12px] mt-0.5 leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
          {sub}
        </div>
      )}
    </div>
    <OneUISwitch checked={checked} label={label} onToggle={onToggle} />
  </div>
);

const RadioRow: React.FC<{
  label: string;
  sub?: string;
  active: boolean;
  onSelect: () => void;
}> = ({ label, sub, active, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    className="w-full px-3.5 py-3 rounded-2xl text-right flex items-center justify-between gap-3 transition"
    style={{
      backgroundColor: active ? 'rgba(0, 114, 222, 0.08)' : 'var(--p-surface-2)',
      border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
    }}
  >
    <div className="min-w-0">
      <div className="text-[14px] font-semibold" style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}>
        {label}
      </div>
      {sub && (
        <div className="text-[12px] mt-0.5" style={{ color: 'var(--p-text-2)' }}>
          {sub}
        </div>
      )}
    </div>
    <span
      className="w-[18px] h-[18px] rounded-full shrink-0"
      style={{
        border: active ? '5px solid var(--p-oneui-blue)' : '2px solid var(--p-text-3)',
      }}
    />
  </button>
);
