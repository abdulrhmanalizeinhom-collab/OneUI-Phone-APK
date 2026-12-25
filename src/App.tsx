import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Grid3X3,
  Mic,
  Moon,
  PhoneCall,
  Settings,
  Sun,
  User,
  Users,
} from 'lucide-react';
import type { ActiveCall, AppSettings, CallRecord, CallRecording, Contact, MyProfile, SimSlot, TabId } from './types';
import { DEFAULT_PROFILE, DEFAULT_SETTINGS, INITIAL_CONTACTS, INITIAL_RECENTS, INITIAL_RECORDINGS } from './data/initialData';
import {
  deleteAudioBlob,
  loadContacts,
  loadProfile,
  loadRecents,
  loadRecordings,
  loadSettings,
  loadTrash,
  saveContacts,
  saveProfile,
  saveRecents,
  saveRecordings,
  saveSettings,
  saveTrash,
} from './utils/storage';
import { KeypadTab } from './components/KeypadTab';
import { RecentsTab } from './components/RecentsTab';
import { ContactsTab } from './components/ContactsTab';
import { RecordingsTab } from './components/RecordingsTab';
import { SettingsTab } from './components/SettingsTab';
import { InCallOverlay } from './components/InCallOverlay';
import { ContactModal, GlobalSearchModal, SpeedDialModal } from './components/Modals';
import { PWAInstallButton } from './components/InstallBanner';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'keypad', label: 'لوحة المفاتيح', icon: Grid3X3 },
  { id: 'recents', label: 'سجل', icon: Clock },
  { id: 'contacts', label: 'جهات الاتصال', icon: Users },
  { id: 'recordings', label: 'التسجيلات', icon: Mic },
  { id: 'settings', label: 'الضبط', icon: Settings },
];

const ONEUI_PILL_TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string; fill?: string }> }[] = [
  { id: 'keypad', label: 'لوحة المفاتيح', icon: Grid3X3 },
  { id: 'recents', label: 'سجل', icon: PhoneCall },
  { id: 'contacts', label: 'جهات الاتصال', icon: User },
];

function readTabFromUrl(): TabId {
  const param = new URLSearchParams(window.location.search).get('tab');
  const hash = window.location.hash.replace('#', '');
  const candidate = param || hash;
  if (
    candidate === 'keypad' ||
    candidate === 'recents' ||
    candidate === 'contacts' ||
    candidate === 'recordings' ||
    candidate === 'settings'
  ) {
    return candidate;
  }
  return 'keypad';
}

function readDialFromUrl(): string {
  const raw = new URLSearchParams(window.location.search).get('dial');
  if (!raw) return '';
  return raw.replace(/^tel:/i, '').replace(/[^\d+*#]/g, '');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>(() => (readDialFromUrl() ? 'keypad' : readTabFromUrl()));
  const tabSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [dialNumber, setDialNumber] = useState(() => readDialFromUrl());
  const [contacts, setContacts] = useState<Contact[]>(() => loadContacts());
  const [trash, setTrash] = useState<Contact[]>(() => loadTrash());
  const [profile, setProfile] = useState<MyProfile>(() => loadProfile());
  const [recents, setRecents] = useState<CallRecord[]>(() => loadRecents());
  const [recordings, setRecordings] = useState<CallRecording[]>(() => loadRecordings());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [recentsInitialFilter] = useState<'all' | 'missed'>(() =>
    new URLSearchParams(window.location.search).get('filter') === 'missed' ? 'missed' : 'all'
  );

  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [activeRecordingId, setActiveRecordingId] = useState<string | null>(null);

  const [showSearch, setShowSearch] = useState(
    () => new URLSearchParams(window.location.search).get('action') === 'search'
  );
  const [showSpeedDial, setShowSpeedDial] = useState(false);
  const [contactModal, setContactModal] = useState<{ open: boolean; phone: string; editing: Contact | null }>(() => ({
    open: new URLSearchParams(window.location.search).get('action') === 'add-contact',
    phone: '',
    editing: null,
  }));

  const [dialConfirm, setDialConfirm] = useState<{
    reason: 'blocked' | 'unknown' | 'confirm';
    phone: string;
    sim: SimSlot;
    contact?: Contact;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync URL query param (?tab=...) so every screen including الضبط has a direct link
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== activeTab) {
      url.searchParams.set('tab', activeTab);
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, [activeTab]);

  useEffect(() => {
    const onPop = () => setActiveTab(readTabFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Persist data to localStorage
  useEffect(() => { saveContacts(contacts); }, [contacts]);
  useEffect(() => { saveTrash(trash); }, [trash]);
  useEffect(() => { saveProfile(profile); }, [profile]);
  useEffect(() => { saveRecents(recents); }, [recents]);
  useEffect(() => { saveRecordings(recordings); }, [recordings]);
  useEffect(() => { saveSettings(settings); }, [settings]);

  // Sync Tailwind dark class & theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#000000' : '#10B981');
    }
  }, [settings.theme]);

  const proceedCall = (phone: string, sim: SimSlot, found?: Contact) => {
    // Real carrier call via phone network (tel:)
    if (settings.callActionMode === 'network') {
      const log: CallRecord = {
        id: `l_${Date.now()}`,
        contactId: found?.id,
        name: found?.name ?? phone,
        phone,
        type: 'outgoing',
        sim,
        timestamp: Date.now(),
        durationSec: 0,
      };
      setRecents((prev) => [log, ...prev]);
      const cleaned = phone.replace(/[^\d+*#]/g, '');
      window.location.href = `tel:${cleaned}`;
      return;
    }

    const shouldRecord =
      settings.recordOutgoing &&
      (settings.autoRecordMode === 'all' ||
        (settings.autoRecordMode === 'unknown' && !found) ||
        (settings.autoRecordMode === 'selected' && Boolean(found?.recordAlways)));

    setActiveCall({
      name: found?.name ?? phone,
      phone,
      contactId: found?.id,
      sim,
      startedAt: Date.now(),
      phase: 'dialing',
      muted: false,
      speaker: settings.autoSpeakerOnDial,
      onHold: false,
      recording: shouldRecord,
      minimized: false,
    });
  };

  const startCall = (phone: string, sim: SimSlot, contact?: Contact) => {
    const cleanTarget = phone.replace(/[^\d+*#]/g, '');
    const found =
      contact ?? contacts.find((c) => c.phone.replace(/[^\d+*#]/g, '') === cleanTarget);

    const isBlocked = settings.blockedNumbers.some(
      (b) => b.phone.replace(/[^\d+*#]/g, '') === cleanTarget
    );
    if (isBlocked) {
      setDialConfirm({ reason: 'blocked', phone, sim, contact: found });
      return;
    }

    if (settings.blockUnknown && !found) {
      setDialConfirm({ reason: 'unknown', phone, sim, contact: found });
      return;
    }

    if (settings.confirmBeforeDial) {
      setDialConfirm({ reason: 'confirm', phone, sim, contact: found });
      return;
    }

    proceedCall(phone, sim, found);
  };

  const handleAssignSpeedDial = (slot: number, contactId: string | null) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (contactId && c.id === contactId) return { ...c, speedDial: slot };
        if (c.speedDial === slot) return { ...c, speedDial: undefined };
        return c;
      })
    );
  };

  const handleToggleBlockPhone = (phone: string, label?: string) => {
    const clean = phone.replace(/[^\d+*#]/g, '');
    const exists = settings.blockedNumbers.some((b) => b.phone.replace(/[^\d+*#]/g, '') === clean);
    if (exists) {
      setSettings((s) => ({
        ...s,
        blockedNumbers: s.blockedNumbers.filter((b) => b.phone.replace(/[^\d+*#]/g, '') !== clean),
      }));
      showToast('تم رفع الحظر عن الرقم');
    } else {
      setSettings((s) => ({
        ...s,
        blockedNumbers: [
          { id: `blk_${Date.now()}`, phone, note: label, blockedAt: Date.now() },
          ...s.blockedNumbers,
        ],
      }));
      showToast('تم حظر الرقم');
    }
  };

  const handleSimulateIncomingCall = (simOverride?: SimSlot) => {
    const sample = contacts.find((c) => c.favorite) ?? contacts[0];
    const sim = simOverride ?? settings.defaultSim;
    const shouldRecord =
      settings.autoRecordMode === 'all' && settings.recordIncoming;
    setActiveCall({
      name: sample?.name ?? 'متصل تجريبي',
      phone: sample?.phone ?? '01001234567',
      contactId: sample?.id,
      sim,
      startedAt: Date.now(),
      phase: 'incoming',
      direction: 'incoming',
      muted: false,
      speaker: settings.autoSpeakerOnDial,
      onHold: false,
      recording: shouldRecord,
      minimized: false,
    });
  };

  const handleEndCall = (durationSec: number, newRecording?: CallRecording, declined?: boolean) => {
    if (!activeCall) return;
    if (newRecording) {
      setRecordings((prev) => [newRecording, ...prev]);
    }
    const callType =
      activeCall.direction === 'incoming'
        ? declined || durationSec === 0
          ? 'missed'
          : 'incoming'
        : 'outgoing';
    const log: CallRecord = {
      id: `l_${Date.now()}`,
      contactId: activeCall.contactId,
      name: activeCall.name,
      phone: activeCall.phone,
      type: callType,
      sim: activeCall.sim,
      timestamp: Date.now(),
      durationSec,
      recordingId: newRecording?.id,
    };
    setRecents((prev) => [log, ...prev]);
    setActiveCall(null);
    if (newRecording) {
      showToast('تم إنهاء المكالمة وحفظ التسجيل');
    } else if (callType === 'missed') {
      showToast('مكالمة فائتة مسجّلة في السجل');
    }
  };

  const handleSaveContact = (data: Omit<Contact, 'id'>, editId?: string) => {
    if (editId) {
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id === editId) return { ...c, ...data };
          if (data.speedDial && c.speedDial === data.speedDial) return { ...c, speedDial: undefined };
          return c;
        })
      );
      showToast('تم تحديث جهة الاتصال');
    } else {
      const next: Contact = { id: `c_${Date.now()}`, ...data };
      setContacts((prev) => {
        const cleaned = data.speedDial
          ? prev.map((c) => (c.speedDial === data.speedDial ? { ...c, speedDial: undefined } : c))
          : prev;
        return [next, ...cleaned];
      });
      showToast('تم حفظ جهة الاتصال');
    }
    setContactModal({ open: false, phone: '', editing: null });
  };

  const handleDeleteContact = (id: string) => {
    const target = contacts.find((c) => c.id === id);
    setContacts((prev) => prev.filter((c) => c.id !== id));
    if (target) {
      setTrash((prev) => [{ ...target, deletedAt: Date.now() }, ...prev]);
    }
    showToast('تم نقل جهة الاتصال إلى سلة المحذوفات');
  };

  const handleBulkDelete = (ids: string[]) => {
    const removed = contacts.filter((c) => ids.includes(c.id));
    setContacts((prev) => prev.filter((c) => !ids.includes(c.id)));
    if (removed.length > 0) {
      setTrash((prev) => [...removed.map((c) => ({ ...c, deletedAt: Date.now() })), ...prev]);
    }
    showToast(`تم نقل ${removed.length} إلى سلة المحذوفات`);
  };

  const handleBulkFavorite = (ids: string[]) => {
    setContacts((prev) =>
      prev.map((c) => (ids.includes(c.id) ? { ...c, favorite: true } : c))
    );
    showToast('تمت الإضافة إلى المفضلة');
  };

  const handleMergeDuplicates = () => {
    const seen = new Map<string, Contact>();
    let merged = 0;
    contacts.forEach((c) => {
      const clean = c.phone.replace(/[^\d+]/g, '');
      if (clean.length < 3) {
        seen.set(c.id, c);
        return;
      }
      const existing = seen.get(clean);
      if (!existing) {
        seen.set(clean, c);
      } else {
        merged++;
        seen.set(clean, {
          ...existing,
          favorite: existing.favorite || c.favorite,
          recordAlways: existing.recordAlways || c.recordAlways,
          company: existing.company || c.company,
          note: existing.note || c.note,
          group: existing.group || c.group,
          speedDial: existing.speedDial || c.speedDial,
        });
      }
    });
    if (merged > 0) {
      setContacts(Array.from(seen.values()));
      showToast(`تم دمج ${merged} جهة اتصال مكررة`);
    } else {
      showToast('لا توجد جهات اتصال مكررة');
    }
  };

  const handleRestoreFromTrash = (id: string) => {
    const target = trash.find((c) => c.id === id);
    if (!target) return;
    const { deletedAt: _ignored, ...rest } = target;
    void _ignored;
    setTrash((prev) => prev.filter((c) => c.id !== id));
    setContacts((prev) => [rest, ...prev]);
    showToast('تمت استعادة جهة الاتصال');
  };

  const handlePermanentDelete = (id: string) => {
    setTrash((prev) => prev.filter((c) => c.id !== id));
    showToast('تم الحذف نهائياً');
  };

  const handleEmptyTrash = () => {
    setTrash([]);
    showToast('تم إفراغ سلة المحذوفات');
  };

  const handleToggleFavorite = (id: string) => {
    setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c)));
  };

  const handleToggleRecordAlways = (id: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, recordAlways: !c.recordAlways } : c))
    );
    showToast('تم تحديث تفضيل التسجيل للرقم');
  };

  const handleUpdateRecordingNote = (id: string, note: string) => {
    setRecordings((prev) => prev.map((r) => (r.id === id ? { ...r, note } : r)));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleDeleteRecording = (id: string) => {
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    setRecents((prev) => prev.map((l) => (l.recordingId === id ? { ...l, recordingId: undefined } : l)));
    deleteAudioBlob(id);
    if (activeRecordingId === id) setActiveRecordingId(null);
    showToast('تم حذف التسجيل');
  };

  const handleExportContacts = () => {
    const blob = new Blob([JSON.stringify(contacts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'oneui-contacts-backup.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('تم تصدير نسخة احتياطية من الأسماء');
  };

  const handleImportContacts = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((x) => x && typeof x.name === 'string' && typeof x.phone === 'string');
        setContacts(valid);
        showToast(`تم استيراد ${valid.length} جهة اتصال`);
      } else {
        showToast('تنسيق الملف غير صحيح');
      }
    } catch {
      showToast('تعذر قراءة الملف');
    }
  };

  const handleResetAll = () => {
    setContacts(INITIAL_CONTACTS);
    setTrash([]);
    setProfile(DEFAULT_PROFILE);
    setRecents(INITIAL_RECENTS);
    setRecordings(INITIAL_RECORDINGS);
    setSettings(DEFAULT_SETTINGS);
    setActiveRecordingId(null);
    showToast('تمت استعادة الإعدادات والبيانات الافتراضية');
  };

  const missedCount = recents.filter((r) => r.type === 'missed').length;

  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col lg:flex-row lg:items-stretch"
      style={{ backgroundColor: 'var(--p-bg)', color: 'var(--p-text)' }}
    >
      {/* Desktop Companion Sidebar (visible on lg+) */}
      <aside
        className="hidden lg:flex flex-col justify-between w-[340px] xl:w-[380px] shrink-0 p-7 border-l"
        style={{ backgroundColor: 'var(--p-surface-2)', borderColor: 'var(--p-border)' }}
      >
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/pwa-192x192.png" alt="شعار تطبيق الهاتف" className="w-11 h-11 rounded-2xl shadow-sm" />
              <div>
                <h2 className="text-[19px] font-bold leading-tight">الهاتف — One UI</h2>
                <p className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>تطبيق اتصال مستقل قابل للتثبيت</p>
              </div>
            </div>
            <button
              onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))}
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="تبديل المظهر"
              aria-label="تبديل المظهر"
            >
              {settings.theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>

          {/* Primary PWA Install Card */}
          <PWAInstallButton variant="card" />

          {/* Desktop Tab Navigation */}
          <nav className="space-y-1.5" aria-label="التنقل الرئيسي">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className="w-full min-h-[46px] px-4 rounded-2xl flex items-center justify-between text-[14px] font-semibold transition"
                  style={{
                    backgroundColor: active ? 'var(--p-surface)' : 'transparent',
                    color: active ? 'var(--p-accent)' : 'var(--p-text)',
                    boxShadow: active ? 'var(--p-shadow)' : 'none',
                  }}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-5 h-5" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'recents' && missedCount > 0 && (
                    <span className="font-num text-[12px]" style={{ color: 'var(--p-red)' }}>{missedCount}</span>
                  )}
                  {item.id === 'recordings' && recordings.length > 0 && (
                    <span className="font-num text-[12px]" style={{ color: 'var(--p-text-2)' }}>{recordings.length}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Dual SIM Summary */}
          <div className="oneui-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-bold">الشريحتان النشطتان</h3>
              <button
                onClick={() => setActiveTab('settings')}
                className="text-[12px] font-semibold inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--p-accent)' }}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>تخصيص</span>
              </button>
            </div>
            {[settings.sim1, settings.sim2].map((sim) => (
              <div key={sim.id} className="flex items-center justify-between text-[13px]">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sim.color }} />
                  <span className="font-semibold">خط {sim.id} · {sim.name}</span>
                </div>
                <span className="text-[11px]" style={{ color: 'var(--p-text-2)' }}>
                  {settings.defaultSim === sim.id ? 'افتراضي' : 'VoLTE'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Summary footer */}
        <div className="text-[12px] flex items-center justify-between pt-4 border-t" style={{ borderColor: 'var(--p-border)', color: 'var(--p-text-2)' }}>
          <span className="font-num">{contacts.length} اسم · {recents.length} مكالمة</span>
          <span>محفوظ على جهازك</span>
        </div>
      </aside>

      {/* Main App Viewport (Full-bleed 100dvh on mobile; supports Samsung-style horizontal swipe between tabs) */}
      <main
        className="flex-1 flex flex-col h-[100dvh] lg:max-w-2xl lg:mx-auto w-full relative overflow-hidden pt-safe"
        onTouchStart={(e) => {
          if (activeCall && !activeCall.minimized) return;
          if (showSearch || showSpeedDial || contactModal.open || dialConfirm) return;
          const target = e.target as HTMLElement | null;
          if (
            target?.closest('[data-no-tab-swipe="true"]') ||
            target?.closest('input, textarea, select, [role="tablist"]') ||
            target?.closest('.keypad-btn')
          ) {
            tabSwipeStartRef.current = null;
            return;
          }
          const t = e.touches[0];
          tabSwipeStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = tabSwipeStartRef.current;
          tabSwipeStartRef.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          // Require clear horizontal swipe
          if (Math.abs(dx) < 68 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
          const idx = ONEUI_PILL_TABS.findIndex((item) => item.id === activeTab);
          if (idx === -1) return;
          // In RTL, tabs go right-to-left: swipe left (dx < 0) advances forward, swipe right (dx > 0) goes back
          if (dx < 0 && idx < ONEUI_PILL_TABS.length - 1) {
            setActiveTab(ONEUI_PILL_TABS[idx + 1].id);
          } else if (dx > 0 && idx > 0) {
            setActiveTab(ONEUI_PILL_TABS[idx - 1].id);
          }
        }}
      >
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeTab === 'keypad' && (
            <KeypadTab
              dialNumber={dialNumber}
              setDialNumber={setDialNumber}
              contacts={contacts}
              settings={settings}
              hasRecordings={recordings.length > 0}
              onCall={startCall}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenSearch={() => setShowSearch(true)}
              onOpenAddContact={(phone) => setContactModal({ open: true, phone, editing: null })}
              onOpenSpeedDial={() => setShowSpeedDial(true)}
              onSwitchToRecordings={() => setActiveTab('recordings')}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'recents' && (
            <RecentsTab
              recents={recents}
              contacts={contacts}
              settings={settings}
              initialFilter={recentsInitialFilter}
              onCall={startCall}
              onDeleteCall={(id) => {
                setRecents((prev) => prev.filter((r) => r.id !== id));
                showToast('تم حذف السجل');
              }}
              onToggleBlock={handleToggleBlockPhone}
              onPlayRecording={(recordingId) => {
                setActiveRecordingId(recordingId);
                setActiveTab('recordings');
              }}
              onAddContact={(phone) => setContactModal({ open: true, phone, editing: null })}
              onOpenSearch={() => setShowSearch(true)}
              onOpenRecordings={() => setActiveTab('recordings')}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'contacts' && (
            <ContactsTab
              contacts={contacts}
              trash={trash}
              profile={profile}
              settings={settings}
              onCall={startCall}
              onAddContact={() => setContactModal({ open: true, phone: '', editing: null })}
              onEditContact={(c) => setContactModal({ open: true, phone: c.phone, editing: c })}
              onDeleteContact={handleDeleteContact}
              onBulkDelete={handleBulkDelete}
              onBulkFavorite={handleBulkFavorite}
              onMergeDuplicates={handleMergeDuplicates}
              onRestoreFromTrash={handleRestoreFromTrash}
              onPermanentDelete={handlePermanentDelete}
              onEmptyTrash={handleEmptyTrash}
              onToggleFavorite={handleToggleFavorite}
              onToggleRecordAlways={handleToggleRecordAlways}
              onUpdateProfile={setProfile}
              onUpdateSettings={handleUpdateSettings}
              onNavigateTab={setActiveTab}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'recordings' && (
            <RecordingsTab
              recordings={recordings}
              settings={settings}
              activeRecordingId={activeRecordingId}
              setActiveRecordingId={setActiveRecordingId}
              onAddRecording={(rec) => setRecordings((prev) => [rec, ...prev])}
              onDeleteRecording={handleDeleteRecording}
              onUpdateRecordingNote={handleUpdateRecordingNote}
              onUpdateSettings={handleUpdateSettings}
              onCall={(phone, sim) => startCall(phone, sim)}
              onOpenSettings={() => setActiveTab('settings')}
              onBack={() => setActiveTab('contacts')}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              settings={settings}
              contacts={contacts}
              counts={{
                contacts: contacts.length,
                recents: recents.length,
                recordings: recordings.length,
              }}
              onChange={setSettings}
              onAssignSpeedDial={handleAssignSpeedDial}
              onCall={startCall}
              onClearRecents={() => {
                setRecents([]);
                showToast('تم مسح سجل المكالمات');
              }}
              onExportContacts={handleExportContacts}
              onImportContacts={handleImportContacts}
              onResetAll={handleResetAll}
              onSimulateIncomingCall={handleSimulateIncomingCall}
              onNavigateTab={setActiveTab}
              onShowToast={showToast}
            />
          )}
        </div>

        {/* Exact Samsung One UI 7 Floating Translucent Pill Bottom Navigation (3 core tabs!) */}
        {(activeTab === 'keypad' || activeTab === 'recents' || activeTab === 'contacts') && (
          <nav
            className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-36px)] max-w-[356px] p-1.5 rounded-full backdrop-blur-xl border pb-safe-none"
            style={{
              backgroundColor:
                settings.theme === 'dark' ? 'rgba(28, 28, 32, 0.88)' : 'rgba(255, 255, 255, 0.88)',
              borderColor:
                settings.theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
              boxShadow:
                settings.theme === 'dark'
                  ? '0 10px 30px rgba(0,0,0,0.55)'
                  : '0 8px 28px rgba(0,0,0,0.11)',
              marginBottom: 'env(safe-area-inset-bottom, 0px)',
            }}
            aria-label="شريط التنقل السفلي"
          >
            <div className="grid grid-cols-3 items-center gap-1">
              {ONEUI_PILL_TABS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className="h-[52px] px-2 rounded-full flex flex-col items-center justify-center gap-0.5 relative transition active:scale-95"
                    style={{
                      backgroundColor: active
                        ? settings.theme === 'dark'
                          ? 'rgba(255,255,255,0.14)'
                          : 'rgba(0,0,0,0.08)'
                        : 'transparent',
                      color: active ? 'var(--p-text)' : 'var(--p-text-2)',
                    }}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon
                      className="w-[20px] h-[20px]"
                      fill={active && item.id === 'contacts' ? 'currentColor' : 'none'}
                    />
                    <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                      {item.label}
                    </span>
                    {item.id === 'recents' && missedCount > 0 && !active && (
                      <span
                        className="absolute top-2 left-[28%] w-2 h-2 rounded-full"
                        style={{ backgroundColor: 'var(--p-red)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </main>

      {/* Active In-Call Overlay */}
      {activeCall && (
        <InCallOverlay
          call={activeCall}
          settings={settings}
          onUpdateCall={(patch) => setActiveCall((prev) => (prev ? { ...prev, ...patch } : prev))}
          onEndCall={handleEndCall}
        />
      )}

      {/* Modals */}
      {showSearch && (
        <GlobalSearchModal
          contacts={contacts}
          recents={recents}
          settings={settings}
          onCall={startCall}
          onClose={() => setShowSearch(false)}
        />
      )}

      {showSpeedDial && (
        <SpeedDialModal
          contacts={contacts}
          settings={settings}
          onCall={startCall}
          onClose={() => setShowSpeedDial(false)}
        />
      )}

      {contactModal.open && (
        <ContactModal
          initialPhone={contactModal.phone}
          editing={contactModal.editing}
          settings={settings}
          onSave={handleSaveContact}
          onClose={() => setContactModal({ open: false, phone: '', editing: null })}
        />
      )}

      {/* Blocked / Unknown / Confirm Dial Sheet */}
      {dialConfirm && (
        <div
          className="fixed inset-0 z-[65] bg-black/45 flex items-end sm:items-center justify-center p-4"
          onClick={() => setDialConfirm(null)}
        >
          <div
            className="w-full max-w-sm oneui-card rounded-[28px] p-5 space-y-4 sheet-anim"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-[17px] font-bold">
                {dialConfirm.reason === 'blocked'
                  ? 'هذا الرقم في قائمة الحظر'
                  : dialConfirm.reason === 'unknown'
                  ? 'رقم غير محفوظ في الأسماء'
                  : 'تأكيد إجراء المكالمة'}
              </h3>
              <p className="text-[13px]" style={{ color: 'var(--p-text-2)' }}>
                {dialConfirm.contact?.name ? `${dialConfirm.contact.name} · ` : ''}
                <span className="font-num" dir="ltr">{dialConfirm.phone}</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = dialConfirm;
                  setDialConfirm(null);
                  if (target.reason === 'blocked') {
                    handleToggleBlockPhone(target.phone);
                  }
                  proceedCall(target.phone, target.sim, target.contact);
                }}
                className="flex-1 min-h-[44px] rounded-2xl text-[13px] font-bold text-white"
                style={{ backgroundColor: dialConfirm.reason === 'blocked' ? 'var(--p-oneui-blue)' : 'var(--p-accent)' }}
              >
                {dialConfirm.reason === 'blocked' ? 'رفع الحظر والاتصال' : 'متابعة الاتصال'}
              </button>
              <button
                type="button"
                onClick={() => setDialConfirm(null)}
                className="min-h-[44px] px-5 rounded-2xl text-[13px] font-semibold"
                style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full text-[13px] font-semibold text-white shadow-xl toast-anim whitespace-nowrap max-w-[90vw] truncate"
          style={{ backgroundColor: 'rgba(17, 24, 39, 0.94)' }}
          role="status"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
