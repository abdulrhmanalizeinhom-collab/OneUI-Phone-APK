import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Camera,
  Check,
  ChevronLeft,
  Disc,
  Download,
  ExternalLink,
  MessageCircle,
  MessageSquare,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AppSettings, Contact, MyProfile, SimSlot, TabId } from '../types';
import {
  AVATAR_COLORS,
  FAVORITE_CARD_COLORS,
  getInitials,
  normalizeWhatsappNumber,
} from '../data/initialData';
import { SwipeableRow } from './SwipeableRow';

type StorageFilter = 'all' | 'device' | 'sim1' | 'sim2';
type SubSheet =
  | null
  | 'menu'
  | 'storage'
  | 'qr'
  | 'reorder'
  | 'trash'
  | 'profile'
  | 'groups'
  | 'contact_settings';

interface ContactsTabProps {
  contacts: Contact[];
  trash: Contact[];
  profile: MyProfile;
  settings: AppSettings;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onAddContact: () => void;
  onEditContact: (contact: Contact) => void;
  onDeleteContact: (id: string) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkFavorite: (ids: string[]) => void;
  onMergeDuplicates: () => void;
  onRestoreFromTrash: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onEmptyTrash: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleRecordAlways: (id: string) => void;
  onUpdateProfile: (next: MyProfile) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onNavigateTab: (tab: TabId) => void;
  onShowToast: (msg: string) => void;
}

export const ContactsTab: React.FC<ContactsTabProps> = ({
  contacts,
  trash,
  profile,
  settings,
  onCall,
  onAddContact,
  onEditContact,
  onDeleteContact,
  onBulkDelete,
  onBulkFavorite,
  onMergeDuplicates,
  onRestoreFromTrash,
  onPermanentDelete,
  onEmptyTrash,
  onToggleFavorite,
  onToggleRecordAlways,
  onUpdateProfile,
  onUpdateSettings,
  onNavigateTab,
  onShowToast,
}) => {
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [query, setQuery] = useState('');
  const [storageFilter, setStorageFilter] = useState<StorageFilter>('all');
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SubSheet>(null);
  const [dupDismissed, setDupDismissed] = useState(false);

  // Multi-select mode ("تحديد")
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Groups manager state
  const [newGroupName, setNewGroupName] = useState('');

  // Profile editor state
  const [draftProfile, setDraftProfile] = useState<MyProfile>(profile);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Compute duplicate groups (same normalized digits)
  const duplicateCount = useMemo(() => {
    const counts = new Map<string, number>();
    contacts.forEach((c) => {
      const clean = c.phone.replace(/[^\d+]/g, '');
      if (clean.length < 3) return;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    });
    let extra = 0;
    counts.forEach((cnt) => {
      if (cnt > 1) extra += cnt - 1;
    });
    return extra;
  }, [contacts]);

  // Ordered favorites respecting settings.favoritesOrder
  const favorites = useMemo(() => {
    const favs = contacts.filter((c) => c.favorite);
    const order = settings.favoritesOrder ?? [];
    if (order.length === 0) return favs;
    return [...favs].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [contacts, settings.favoritesOrder]);

  // Filtered contacts
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = contacts.filter((c) => {
      if (storageFilter !== 'all') {
        const st = c.storage ?? 'device';
        if (st !== storageFilter) return false;
      }
      if (groupFilter && c.group !== groupFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        (c.company?.toLowerCase().includes(q) ?? false) ||
        (c.note?.toLowerCase().includes(q) ?? false)
      );
    });
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [contacts, query, storageFilter, groupFilter]);

  // Alphabetical groups matching Samsung One UI 7
  const grouped = useMemo(() => {
    const map = new Map<string, Contact[]>();
    filtered.forEach((c) => {
      const first = c.name.trim().charAt(0) || '؟';
      const bucket = map.get(first) ?? [];
      bucket.push(c);
      map.set(first, bucket);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const moveFavorite = (id: string, dir: -1 | 1) => {
    const currentOrder = favorites.map((f) => f.id);
    const idx = currentOrder.indexOf(id);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= currentOrder.length) return;
    const next = [...currentOrder];
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;
    onUpdateSettings({ favoritesOrder: next });
  };

  const handleDownloadVCard = () => {
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${profile.name}`,
      profile.phone ? `TEL;TYPE=CELL:${profile.phone}` : '',
      profile.email ? `EMAIL:${profile.email}` : '',
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\n');
    const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.name || 'profile'}.vcf`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onShowToast('تم حفظ بطاقة الاتصال vCard');
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftProfile((prev) => ({ ...prev, photoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const storageLabelMap: Record<StorageFilter, string> = {
    all: 'الكل',
    device: 'الجهاز',
    sim1: `خط 1 · ${settings.sim1.name}`,
    sim2: `خط 2 · ${settings.sim2.name}`,
  };

  return (
    <section className="flex-1 flex flex-col min-h-0 relative" style={{ backgroundColor: 'var(--p-bg)' }}>
      {/* Scrollable full One UI 7 Contacts experience */}
      <div className="flex-1 oneui-scroll px-3.5 pb-28 space-y-4">
        {/* Top Smart Duplicate Card (exact Samsung One UI 7 look — only shows when duplicates exist!) */}
        {duplicateCount > 0 && !dupDismissed && !query && !selectMode && (
          <div className="pt-4">
            <div className="oneui-card rounded-[28px] px-5 pt-5 pb-4 text-center relative">
              <button
                type="button"
                onClick={() => setDupDismissed(true)}
                className="w-8 h-8 rounded-full flex items-center justify-center absolute top-3.5 left-3.5 hover:bg-black/5 dark:hover:bg-white/10"
                style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text-2)' }}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
              <p className="text-[16px] font-bold mt-2">
                لديك {duplicateCount} جهات اتصال مكررة.
              </p>
              <button
                type="button"
                onClick={() => {
                  onMergeDuplicates();
                  setDupDismissed(false);
                }}
                className="mt-3 min-h-[38px] px-7 rounded-full text-[14px] font-semibold transition active:scale-95"
                style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
              >
                دمج
              </button>
            </div>
          </div>
        )}

        {/* Top Action Icon Row matching Screenshot 2 (+ , Search , ⋮ on the left side in RTL!) */}
        <header className={`${duplicateCount > 0 && !dupDismissed && !query ? 'pt-1' : 'pt-4'} pb-0.5 flex items-center justify-between gap-2`}>
          <div className="min-w-0 flex items-center gap-2">
            {selectMode ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds([]);
                  }}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  aria-label="إلغاء التحديد"
                >
                  <X className="w-5 h-5" />
                </button>
                <span className="text-[16px] font-bold font-num">
                  تم تحديد {selectedIds.length}
                </span>
              </div>
            ) : (storageFilter !== 'all' || groupFilter) ? (
              <button
                type="button"
                onClick={() => {
                  setStorageFilter('all');
                  setGroupFilter(null);
                }}
                className="min-h-[34px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-oneui-blue)', boxShadow: 'var(--p-shadow)' }}
              >
                <span>{groupFilter ? `المجموعة: ${groupFilter}` : storageLabelMap[storageFilter]}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="sr-only">جهات الاتصال</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            <button
              type="button"
              onClick={onAddContact}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="إنشاء جهة اتصال"
              aria-label="إنشاء جهة اتصال"
            >
              <Plus className="w-[24px] h-[24px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearchBar((v) => !v);
                if (showSearchBar) setQuery('');
              }}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="بحث"
              aria-label="بحث"
            >
              <Search className="w-[22px] h-[22px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => setSheet(sheet === 'menu' ? null : 'menu')}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="خيارات أخرى"
              aria-label="خيارات أخرى"
            >
              <MoreVertical className="w-[22px] h-[22px]" strokeWidth={1.8} />
            </button>
          </div>
        </header>

        {/* Inline search bar when toggled */}
        {showSearchBar && (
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
              placeholder="بحث في جهات الاتصال..."
              className="w-full min-h-[44px] pr-10 pl-10 rounded-full text-[14px] outline-none"
              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)', boxShadow: 'var(--p-shadow)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-8 h-8 rounded-full flex items-center justify-center absolute left-2 top-1/2 -translate-y-1/2"
                aria-label="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Bulk action bar in select mode */}
        {selectMode && selectedIds.length > 0 && (
          <div className="oneui-card rounded-[24px] p-2.5 flex items-center justify-around gap-2">
            <button
              type="button"
              onClick={() => {
                onBulkFavorite(selectedIds);
                setSelectMode(false);
                setSelectedIds([]);
              }}
              className="flex-1 min-h-[42px] rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
              style={{ backgroundColor: 'var(--p-surface-2)', color: '#D97706' }}
            >
              <Star className="w-4 h-4" />
              <span>مفضلة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkDelete(selectedIds);
                setSelectMode(false);
                setSelectedIds([]);
              }}
              className="flex-1 min-h-[42px] rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-red)' }}
            >
              <Trash2 className="w-4 h-4" />
              <span>نقل للسلة</span>
            </button>
          </div>
        )}

        {/* ★ المفضلة — Exact Samsung One UI 7 Square Pastel Cards OR List View */}
        {favorites.length > 0 && !query && !groupFilter && storageFilter === 'all' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 px-1.5" style={{ color: 'var(--p-text-2)' }}>
              <Star className="w-4 h-4" fill="currentColor" />
              <h2 className="text-[15px] font-semibold">المفضلة</h2>
            </div>

            {settings.favoritesView === 'cards' ? (
              <div
                className="flex items-stretch gap-2.5 overflow-x-auto oneui-scroll pb-1 px-0.5"
                data-no-tab-swipe="true"
              >
                {favorites.map((c, idx) => {
                  const preferred = c.preferredSim || settings.defaultSim;
                  const cardBg = FAVORITE_CARD_COLORS[idx % FAVORITE_CARD_COLORS.length];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onCall(c.phone, preferred, c)}
                      className="w-[116px] h-[132px] rounded-[24px] p-3 flex flex-col items-center justify-between text-white shrink-0 shadow-sm active:scale-95 transition"
                      style={{ background: cardBg }}
                    >
                      <div className="w-15 h-15 rounded-full border-[1.5px] border-white/65 bg-white/15 flex items-center justify-center text-[24px] font-bold">
                        {getInitials(c.name)}
                      </div>
                      <span className="text-[13px] font-bold leading-tight text-center line-clamp-2 w-full">
                        {c.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {favorites.map((c, idx) => {
                  const preferred = c.preferredSim || settings.defaultSim;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onCall(c.phone, preferred, c)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-right"
                      style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[15px] font-bold shrink-0"
                          style={{ backgroundColor: c.avatarColor }}
                        >
                          {getInitials(c.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[15px] font-semibold truncate">{c.name}</div>
                          <div className="font-num text-[12px]" dir="ltr" style={{ color: 'var(--p-text-2)' }}>
                            {c.phone}
                          </div>
                        </div>
                      </div>
                      <Phone className="w-4 h-4 shrink-0" style={{ color: 'var(--p-accent)' }} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ملف التعريف (My Profile card matching Screenshot 2) */}
        {!query && !groupFilter && storageFilter === 'all' && (
          <div className="space-y-2">
            <h2 className="text-[14px] font-semibold px-2" style={{ color: 'var(--p-text-2)' }}>
              ملف التعريف
            </h2>
            <button
              type="button"
              onClick={() => {
                setDraftProfile(profile);
                setSheet('profile');
              }}
              className="oneui-card rounded-[28px] w-full px-5 py-3.5 min-h-[68px] flex items-center justify-between gap-3.5 text-right active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {profile.photoDataUrl ? (
                  <img
                    src={profile.photoDataUrl}
                    alt={profile.name}
                    className="w-11 h-11 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center text-white text-[17px] font-bold shrink-0"
                    style={{ backgroundColor: profile.avatarColor }}
                  >
                    {getInitials(profile.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[19px] font-bold truncate">{profile.name || 'ملفي الشخصي'}</div>
                  {profile.phone && (
                    <div className="font-num text-[12px]" dir="ltr" style={{ color: 'var(--p-text-2)' }}>
                      {profile.phone}
                    </div>
                  )}
                </div>
              </div>
              <ChevronLeft className="w-4 h-4 shrink-0 opacity-40" />
            </button>
          </div>
        )}

        {/* المجموعات (Groups pill card matching Screenshot 2) */}
        {!query && !groupFilter && storageFilter === 'all' && (
          <button
            type="button"
            onClick={() => setSheet('groups')}
            className="oneui-card rounded-[28px] w-full px-5 py-3.5 min-h-[64px] flex items-center justify-between gap-3.5 text-right active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-surface)' }}
              >
                <Users className="w-5 h-5" style={{ color: 'var(--p-text-2)' }} />
              </div>
              <span className="text-[19px] font-bold">المجموعات</span>
            </div>
            <ChevronLeft className="w-4 h-4 shrink-0 opacity-40" />
          </button>
        )}

        {/* Alphabetical Contact Groups (with Samsung Swipe Right Call / Swipe Left SMS!) */}
        {grouped.length === 0 ? (
          <div className="oneui-card rounded-[26px] p-10 text-center">
            <p className="text-[15px] font-semibold">لا توجد جهات اتصال مطابقة</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--p-text-2)' }}>
              اضغط على زر + لإضافة جهة اتصال جديدة.
            </p>
            <button
              type="button"
              onClick={onAddContact}
              className="mt-4 min-h-[42px] px-5 rounded-full text-[13px] font-semibold text-white"
              style={{ backgroundColor: 'var(--p-accent)' }}
            >
              + إنشاء جهة اتصال
            </button>
          </div>
        ) : (
          grouped.map(([letter, list]) => (
            <div key={letter} className="space-y-1.5">
              <h2 className="text-[14px] font-bold px-3" style={{ color: 'var(--p-text-2)' }}>
                {letter}
              </h2>
              <div className="oneui-card rounded-[26px] overflow-hidden">
                {list.map((contact, idx) => {
                  const isExpanded = expandedId === contact.id && !selectMode;
                  const preferred = contact.preferredSim || settings.defaultSim;
                  const isConfirming = confirmDeleteId === contact.id;
                  const cleanContactPhone = contact.phone.replace(/[^\d+*#]/g, '');
                  const isBlocked = settings.blockedNumbers.some(
                    (b) => b.phone.replace(/[^\d+*#]/g, '') === cleanContactPhone
                  );
                  const isChecked = selectedIds.includes(contact.id);

                  return (
                    <div
                      key={contact.id}
                      style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)' }}
                    >
                      <SwipeableRow
                        enabled={settings.swipeToCallOrText !== false && !selectMode}
                        haptics={settings.haptics}
                        rightColor={preferred === 1 ? settings.sim1.color : settings.sim2.color}
                        onSwipeRight={() => onCall(contact.phone, preferred, contact)}
                        onSwipeLeft={() => {
                          window.location.href = `sms:${encodeURIComponent(contact.phone)}`;
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (selectMode) {
                              toggleSelected(contact.id);
                              return;
                            }
                            setExpandedId(isExpanded ? null : contact.id);
                            setConfirmDeleteId(null);
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {selectMode && (
                              <span
                                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 transition"
                                style={{
                                  borderColor: isChecked ? 'var(--p-oneui-blue)' : 'var(--p-text-3)',
                                  backgroundColor: isChecked ? 'var(--p-oneui-blue)' : 'transparent',
                                }}
                              >
                                {isChecked && <Check className="w-3.5 h-3.5 text-white" />}
                              </span>
                            )}
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[15px] font-bold shrink-0"
                              style={{ backgroundColor: contact.avatarColor }}
                            >
                              {getInitials(contact.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[16px] font-semibold truncate">{contact.name}</span>
                                {contact.favorite && (
                                  <Star className="w-3.5 h-3.5 shrink-0" fill="#F59E0B" color="#F59E0B" />
                                )}
                                {isBlocked && (
                                  <Ban className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--p-red)' }} />
                                )}
                              </div>
                              <div
                                className="flex items-center gap-1.5 text-[12px] mt-0.5 flex-wrap"
                                style={{ color: 'var(--p-text-2)' }}
                              >
                                <span className="font-num" dir="ltr">{contact.phone}</span>
                                {settings.callerInfoShowCompany && contact.company && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">{contact.company}</span>
                                  </>
                                )}
                                {contact.group && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span style={{ color: 'var(--p-oneui-blue)' }}>{contact.group}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {!selectMode && (
                            <span
                              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                              style={{ color: preferred === 1 ? settings.sim1.color : settings.sim2.color }}
                              onClick={(e) => {
                                e.stopPropagation();
                                onCall(contact.phone, preferred, contact);
                              }}
                              title={`اتصال عبر خط ${preferred}`}
                            >
                              <Phone className="w-4 h-4" />
                            </span>
                          )}
                        </button>
                      </SwipeableRow>

                      {isExpanded && (
                        <div
                          className="px-4 pb-3.5 pt-2.5 space-y-2.5"
                          style={{ backgroundColor: 'var(--p-surface-2)' }}
                        >
                          {settings.callerInfoShowNote && contact.note && (
                            <p className="text-[12px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
                              ملاحظة: {contact.note}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => onCall(contact.phone, 1, contact)}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: settings.sim1.color }}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>خط 1</span>
                            </button>
                            <button
                              onClick={() => onCall(contact.phone, 2, contact)}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: settings.sim2.color }}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>خط 2</span>
                            </button>
                            <a
                              href={`tel:${encodeURIComponent(contact.phone)}`}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>الشبكة</span>
                            </a>
                            <a
                              href={`sms:${encodeURIComponent(contact.phone)}`}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-blue)' }}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>رسالة</span>
                            </a>
                            <a
                              href={`https://wa.me/${normalizeWhatsappNumber(contact.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: 'var(--p-surface)', color: '#16A34A' }}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>واتساب</span>
                            </a>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--p-border)' }}>
                            <button
                              onClick={() => onToggleFavorite(contact.id)}
                              className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: 'var(--p-surface)', color: '#D97706' }}
                            >
                              <Star className="w-3.5 h-3.5" fill={contact.favorite ? '#F59E0B' : 'none'} />
                              <span>{contact.favorite ? 'إزالة من المفضلة' : 'مفضلة'}</span>
                            </button>
                            <button
                              onClick={() => onToggleRecordAlways(contact.id)}
                              className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{
                                backgroundColor: 'var(--p-surface)',
                                color: contact.recordAlways ? 'var(--p-red)' : 'var(--p-text-2)',
                              }}
                            >
                              <Disc className="w-3.5 h-3.5" />
                              <span>{contact.recordAlways ? 'إيقاف التسجيل' : 'تسجيل دائم'}</span>
                            </button>
                            <button
                              onClick={() => onEditContact(contact)}
                              className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>
                            {!isConfirming ? (
                              <button
                                onClick={() => setConfirmDeleteId(contact.id)}
                                className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 mr-auto whitespace-nowrap"
                                style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-red)' }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 mr-auto">
                                <button
                                  onClick={() => {
                                    onDeleteContact(contact.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="min-h-[36px] px-3 rounded-xl text-[12px] font-bold text-white whitespace-nowrap"
                                  style={{ backgroundColor: 'var(--p-red)' }}
                                >
                                  نقل للسلة
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[36px] px-2.5 rounded-xl text-[12px] font-semibold whitespace-nowrap"
                                  style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
                                >
                                  إلغاء
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* EXACT Samsung One UI 7 Floating ⋮ Overflow Menu (matching Screenshot 3!) */}
      {sheet === 'menu' && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setSheet(null)}
          style={{ backgroundColor: 'rgba(0,0,0,0.08)' }}
        >
          <div
            className="absolute top-12 left-4 right-4 max-w-[310px] rounded-[28px] py-2.5 shadow-2xl border sheet-anim"
            style={{
              backgroundColor: 'var(--p-surface)',
              borderColor: 'var(--p-border)',
              color: 'var(--p-text)',
            }}
            onClick={(e) => e.stopPropagation()}
            role="menu"
          >
            <MenuOption
              label="تحديد"
              onClick={() => {
                setSelectMode(true);
                setSelectedIds([]);
                setSheet(null);
              }}
            />
            <MenuOption
              label="عرض حسب موقع مكان التخزين"
              onClick={() => setSheet('storage')}
            />
            <MenuOption
              label="مسح رمز QR"
              onClick={() => setSheet('qr')}
            />
            <MenuOption
              label="إعادة ترتيب المفضلة"
              onClick={() => setSheet('reorder')}
            />
            <MenuOption
              label={settings.favoritesView === 'cards' ? 'عرض المفضلة كقائمة' : 'عرض المفضلة كبطاقات'}
              onClick={() => {
                onUpdateSettings({
                  favoritesView: settings.favoritesView === 'cards' ? 'list' : 'cards',
                });
                setSheet(null);
              }}
            />

            {/* Authentic dotted divider matching Screenshot 3 */}
            <div
              className="mx-6 my-2 border-t border-dotted"
              style={{ borderColor: 'var(--p-text-3)', opacity: 0.45 }}
            />

            <MenuOption
              label={trash.length > 0 ? `سلة المحذوفات (${trash.length})` : 'سلة المحذوفات'}
              onClick={() => setSheet('trash')}
            />
            <MenuOption
              label="التسجيلات الصوتية"
              onClick={() => {
                setSheet(null);
                onNavigateTab('recordings');
              }}
            />
            <MenuOption
              label="إعدادات جهات الاتصال"
              onClick={() => setSheet('contact_settings')}
            />
            <MenuOption
              label="الضبط"
              onClick={() => {
                setSheet(null);
                onNavigateTab('settings');
              }}
            />
          </div>
        </div>
      )}

      {/* Storage Filter Sheet */}
      {sheet === 'storage' && (
        <ModalShell title="عرض حسب موقع مكان التخزين" onClose={() => setSheet(null)}>
          {(['all', 'device', 'sim1', 'sim2'] as StorageFilter[]).map((opt) => {
            const active = storageFilter === opt;
            const count =
              opt === 'all'
                ? contacts.length
                : contacts.filter((c) => (c.storage ?? 'device') === opt).length;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setStorageFilter(opt);
                  setSheet(null);
                }}
                className="w-full px-4 py-3.5 rounded-2xl flex items-center justify-between text-right"
                style={{
                  backgroundColor: active ? 'rgba(0, 114, 222, 0.1)' : 'var(--p-surface-2)',
                  border: active ? '1.5px solid var(--p-oneui-blue)' : '1.5px solid transparent',
                }}
              >
                <span className="text-[15px] font-semibold" style={{ color: active ? 'var(--p-oneui-blue)' : 'var(--p-text)' }}>
                  {storageLabelMap[opt]}
                </span>
                <span className="font-num text-[13px]" style={{ color: 'var(--p-text-2)' }}>
                  {count}
                </span>
              </button>
            );
          })}
        </ModalShell>
      )}

      {/* QR / vCard Share Sheet */}
      {sheet === 'qr' && (
        <ModalShell title="بطاقة QR ومشاركة ملف التعريف" onClose={() => setSheet(null)}>
          <div className="text-center space-y-3 py-2">
            <div className="w-36 h-36 mx-auto rounded-3xl flex flex-col items-center justify-center gap-2 border-2 border-dashed" style={{ borderColor: 'var(--p-oneui-blue)', backgroundColor: 'var(--p-surface-2)' }}>
              <QrCode className="w-16 h-16" style={{ color: 'var(--p-oneui-blue)' }} />
              <span className="text-[11px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
                {profile.name}
              </span>
            </div>
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
              يمكنك حفظ بطاقة التعريف كملف <span className="font-num" dir="ltr">vCard (.vcf)</span> ومشاركتها مباشرة مع أي هاتف آخر.
            </p>
            <button
              type="button"
              onClick={handleDownloadVCard}
              className="w-full min-h-[46px] rounded-2xl text-[14px] font-semibold text-white flex items-center justify-center gap-2"
              style={{ backgroundColor: 'var(--p-oneui-blue)' }}
            >
              <Download className="w-4 h-4" />
              <span>حفظ ومشاركة بطاقة الاتصال (vCard)</span>
            </button>
          </div>
        </ModalShell>
      )}

      {/* Reorder Favorites Sheet */}
      {sheet === 'reorder' && (
        <ModalShell title="إعادة ترتيب المفضلة" onClose={() => setSheet(null)}>
          {favorites.length === 0 ? (
            <p className="text-center py-6 text-[14px]" style={{ color: 'var(--p-text-2)' }}>
              لا توجد جهات اتصال في المفضلة بعد.
            </p>
          ) : (
            <div className="space-y-2">
              {favorites.map((c, idx) => (
                <div
                  key={c.id}
                  className="px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--p-surface-2)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[13px] font-bold shrink-0"
                      style={{ backgroundColor: c.avatarColor }}
                    >
                      {getInitials(c.name)}
                    </div>
                    <span className="text-[14px] font-semibold truncate">{c.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFavorite(c.id, -1)}
                      className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                      style={{ backgroundColor: 'var(--p-surface)' }}
                      aria-label="تحريك للأعلى"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === favorites.length - 1}
                      onClick={() => moveFavorite(c.id, 1)}
                      className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30"
                      style={{ backgroundColor: 'var(--p-surface)' }}
                      aria-label="تحريك للأسفل"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ModalShell>
      )}

      {/* Recycle Bin (سلة المحذوفات) */}
      {sheet === 'trash' && (
        <ModalShell title={`سلة المحذوفات (${trash.length})`} onClose={() => setSheet(null)}>
          {trash.length === 0 ? (
            <div className="py-8 text-center">
              <Trash2 className="w-9 h-9 mx-auto mb-2 opacity-30" />
              <p className="text-[14px] font-semibold">سلة المحذوفات فارغة</p>
              <p className="text-[12px] mt-1" style={{ color: 'var(--p-text-2)' }}>
                جهات الاتصال المحذوفة تُحفظ هنا مؤقتاً لاستعادتها في أي وقت.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {trash.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-2xl flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--p-surface-2)' }}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate">{c.name}</div>
                    <div className="font-num text-[12px]" dir="ltr" style={{ color: 'var(--p-text-2)' }}>
                      {c.phone}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreFromTrash(c.id)}
                      className="min-h-[34px] px-2.5 rounded-xl text-[12px] font-semibold flex items-center gap-1"
                      style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-accent)' }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استعادة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDelete(c.id)}
                      className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-red)' }}
                      aria-label="حذف نهائي"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  onEmptyTrash();
                  setSheet(null);
                }}
                className="w-full min-h-[42px] rounded-2xl text-[13px] font-bold text-white"
                style={{ backgroundColor: 'var(--p-red)' }}
              >
                إفراغ سلة المحذوفات نهائياً
              </button>
            </div>
          )}
        </ModalShell>
      )}

      {/* My Profile Editor Sheet */}
      {sheet === 'profile' && (
        <ModalShell title="ملف التعريف الشخصي" onClose={() => setSheet(null)}>
          <div className="space-y-3.5">
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                {draftProfile.photoDataUrl ? (
                  <img
                    src={draftProfile.photoDataUrl}
                    alt={draftProfile.name}
                    className="w-20 h-20 rounded-full object-cover shadow"
                  />
                ) : (
                  <div
                    className="w-20 h-20 rounded-full flex items-center justify-center text-white text-[30px] font-bold shadow"
                    style={{ backgroundColor: draftProfile.avatarColor }}
                  >
                    {getInitials(draftProfile.name)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white absolute bottom-0 left-0 shadow-md"
                  style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                  aria-label="اختيار صورة"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePickPhoto} />
              </div>
              <div className="flex items-center gap-2">
                {AVATAR_COLORS.slice(0, 6).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setDraftProfile((p) => ({ ...p, avatarColor: col, photoDataUrl: undefined }))}
                    className="w-6 h-6 rounded-full"
                    style={{
                      backgroundColor: col,
                      outline: !draftProfile.photoDataUrl && draftProfile.avatarColor === col ? '2px solid var(--p-text)' : 'none',
                      outlineOffset: '2px',
                    }}
                    aria-label="لون"
                  />
                ))}
              </div>
            </div>

            <input
              type="text"
              value={draftProfile.name}
              onChange={(e) => setDraftProfile((p) => ({ ...p, name: e.target.value }))}
              placeholder="اسمك الكامل"
              className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
            />
            <input
              type="tel"
              dir="ltr"
              value={draftProfile.phone}
              onChange={(e) => setDraftProfile((p) => ({ ...p, phone: e.target.value }))}
              placeholder="رقم هاتفك"
              className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-num text-right outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
            />
            <input
              type="email"
              dir="ltr"
              value={draftProfile.email}
              onChange={(e) => setDraftProfile((p) => ({ ...p, email: e.target.value }))}
              placeholder="البريد الإلكتروني (اختياري)"
              className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] text-right outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
            />
            <button
              type="button"
              onClick={() => {
                onUpdateProfile(draftProfile);
                setSheet(null);
                onShowToast('تم حفظ ملف التعريف');
              }}
              className="w-full min-h-[46px] rounded-2xl text-[14px] font-semibold text-white"
              style={{ backgroundColor: 'var(--p-oneui-blue)' }}
            >
              حفظ ملف التعريف
            </button>
          </div>
        </ModalShell>
      )}

      {/* Groups Manager Sheet */}
      {sheet === 'groups' && (
        <ModalShell title="المجموعات" onClose={() => setSheet(null)}>
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="اسم مجموعة جديدة..."
                className="flex-1 min-h-[44px] px-4 rounded-2xl text-[14px] outline-none"
                style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
              />
              <button
                type="button"
                onClick={() => {
                  const name = newGroupName.trim();
                  if (!name) return;
                  if (settings.customGroups.includes(name)) {
                    onShowToast('المجموعة موجودة بالفعل');
                    return;
                  }
                  onUpdateSettings({ customGroups: [...settings.customGroups, name] });
                  setNewGroupName('');
                  onShowToast('تم إنشاء المجموعة');
                }}
                className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: 'var(--p-oneui-blue)' }}
                aria-label="إضافة مجموعة"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {settings.customGroups.map((g) => {
                const count = contacts.filter((c) => c.group === g).length;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGroupFilter(g);
                      setSheet(null);
                    }}
                    className="w-full px-4 py-3 rounded-2xl flex items-center justify-between text-right"
                    style={{ backgroundColor: 'var(--p-surface-2)' }}
                  >
                    <span className="text-[15px] font-semibold">{g}</span>
                    <span className="font-num text-[13px]" style={{ color: 'var(--p-text-2)' }}>
                      {count} اسم
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ModalShell>
      )}

      {/* Contact Settings Sheet */}
      {sheet === 'contact_settings' && (
        <ModalShell title="إعدادات جهات الاتصال" onClose={() => setSheet(null)}>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onMergeDuplicates();
                setSheet(null);
              }}
              className="w-full px-4 py-3.5 rounded-2xl text-right flex items-center justify-between"
              style={{ backgroundColor: 'var(--p-surface-2)' }}
            >
              <span className="text-[14px] font-semibold">دمج جهات الاتصال المكررة</span>
              <span className="font-num text-[12px]" style={{ color: 'var(--p-oneui-blue)' }}>
                {duplicateCount > 0 ? `${duplicateCount} مكرر` : 'لا يوجد'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({
                  favoritesView: settings.favoritesView === 'cards' ? 'list' : 'cards',
                });
              }}
              className="w-full px-4 py-3.5 rounded-2xl text-right flex items-center justify-between"
              style={{ backgroundColor: 'var(--p-surface-2)' }}
            >
              <span className="text-[14px] font-semibold">طريقة عرض المفضلة</span>
              <span className="text-[12px] font-semibold" style={{ color: 'var(--p-oneui-blue)' }}>
                {settings.favoritesView === 'cards' ? 'بطاقات ملونة' : 'قائمة'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSheet(null);
                onNavigateTab('settings');
              }}
              className="w-full px-4 py-3.5 rounded-2xl text-right flex items-center justify-between"
              style={{ backgroundColor: 'var(--p-surface-2)' }}
            >
              <span className="text-[14px] font-semibold">الانتقال إلى ضبط المكالمة الكامل</span>
              <ChevronLeft className="w-4 h-4 opacity-50" />
            </button>
          </div>
        </ModalShell>
      )}
    </section>
  );
};

/* -------------------- SHARED POPUP PRIMITIVES -------------------- */

const MenuOption: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className="w-full px-6 py-3.5 min-h-[48px] text-right text-[16px] font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition"
  >
    {label}
  </button>
);

const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      className="w-full max-w-md max-h-[85dvh] rounded-t-[30px] sm:rounded-[30px] p-5 space-y-3.5 overflow-y-auto oneui-scroll sheet-anim"
      style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[18px] font-bold">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      {children}
    </div>
  </div>
);
