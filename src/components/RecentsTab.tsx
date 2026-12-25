import React, { useMemo, useState } from 'react';
import {
  Ban,
  ExternalLink,
  MessageSquare,
  Mic,
  MoreVertical,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { AppSettings, CallRecord, Contact, SimSlot } from '../types';
import { formatDuration, formatRelativeDay, formatTime, getInitials } from '../data/initialData';
import { SwipeableRow } from './SwipeableRow';

type FilterType = 'all' | 'missed' | 'incoming' | 'outgoing' | 'recorded';

interface RecentsTabProps {
  recents: CallRecord[];
  contacts: Contact[];
  settings: AppSettings;
  initialFilter?: FilterType;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onDeleteCall: (id: string) => void;
  onToggleBlock: (phone: string, label?: string) => void;
  onPlayRecording: (recordingId: string) => void;
  onAddContact: (phone: string) => void;
  onOpenSearch: () => void;
  onOpenRecordings: () => void;
  onOpenSettings: () => void;
}

const FILTERS: { id: FilterType; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'missed', label: 'فائتة' },
  { id: 'incoming', label: 'واردة' },
  { id: 'outgoing', label: 'صادرة' },
  { id: 'recorded', label: 'مسجلة' },
];

export const RecentsTab: React.FC<RecentsTabProps> = ({
  recents,
  contacts,
  settings,
  initialFilter = 'all',
  onCall,
  onDeleteCall,
  onToggleBlock,
  onPlayRecording,
  onAddContact,
  onOpenSearch,
  onOpenRecordings,
  onOpenSettings,
}) => {
  const [filter, setFilter] = useState<FilterType>(initialFilter);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);

  const filtered = useMemo(() => {
    return recents.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'recorded') return Boolean(r.recordingId);
      return r.type === filter;
    });
  }, [recents, filter]);

  const groups = useMemo(() => {
    const map = new Map<string, CallRecord[]>();
    filtered.forEach((item) => {
      const key = formatRelativeDay(item.timestamp);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const findContact = (record: CallRecord) => {
    if (record.contactId) {
      return contacts.find((c) => c.id === record.contactId);
    }
    return contacts.find((c) => c.phone.replace(/\D/g, '') === record.phone.replace(/\D/g, ''));
  };

  return (
    <section className="flex-1 flex flex-col min-h-0">
      <header className="px-5 pt-4 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-bold tracking-tight leading-tight">السجل</h1>
          <div className="flex items-center gap-0.5">
            <button
              onClick={onOpenSearch}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="بحث"
              aria-label="بحث"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowMenu((v) => !v)}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
              title="خيارات"
              aria-label="خيارات"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showMenu && (
          <div className="fixed inset-0 z-50" onClick={() => setShowMenu(false)} style={{ backgroundColor: 'rgba(0,0,0,0.08)' }}>
            <div
              className="absolute top-14 left-4 w-56 rounded-[26px] py-2 shadow-2xl border sheet-anim"
              style={{ backgroundColor: 'var(--p-surface)', borderColor: 'var(--p-border)', color: 'var(--p-text)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenRecordings();
                }}
                className="w-full px-5 py-3 text-right text-[15px] font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              >
                التسجيلات الصوتية
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenSettings();
                }}
                className="w-full px-5 py-3 text-right text-[15px] font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              >
                الضبط
              </button>
            </div>
          </div>
        )}

        {/* Interactive filter tabs */}
        <div
          className="mt-3 p-1 rounded-xl flex items-center gap-1 overflow-x-auto oneui-scroll"
          style={{ backgroundColor: 'var(--p-pill)' }}
          role="tablist"
          aria-label="تصفية سجل المكالمات"
        >
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className="flex-1 min-w-[58px] min-h-[34px] px-2.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition"
                style={{
                  backgroundColor: active ? 'var(--p-surface)' : 'transparent',
                  color: active ? 'var(--p-text)' : 'var(--p-text-2)',
                  boxShadow: active ? 'var(--p-shadow)' : 'none',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex-1 oneui-scroll px-3 pb-28 space-y-4 mt-2">
        {groups.length === 0 ? (
          <div className="py-16 text-center px-6">
            <Phone className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-[15px] font-semibold">لا توجد مكالمات هنا</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--p-text-2)' }}>
              المكالمات الصادرة والواردة ستظهر تلقائياً في السجل.
            </p>
          </div>
        ) : (
          groups.map(([dayLabel, items]) => (
            <div key={dayLabel}>
              <h2 className="text-[12px] font-semibold px-3 mb-1.5" style={{ color: 'var(--p-text-2)' }}>
                {dayLabel}
              </h2>
              <div className="oneui-card overflow-hidden">
                {items.map((item, idx) => {
                  const contact = findContact(item);
                  const isExpanded = expandedId === item.id;
                  const isMissed = item.type === 'missed';
                  const simCfg = item.sim === 1 ? settings.sim1 : settings.sim2;
                  const cleanItemPhone = item.phone.replace(/[^\d+*#]/g, '');
                  const isBlocked = settings.blockedNumbers.some(
                    (b) => b.phone.replace(/[^\d+*#]/g, '') === cleanItemPhone
                  );
                  const TypeIcon =
                    item.type === 'incoming'
                      ? PhoneIncoming
                      : item.type === 'outgoing'
                      ? PhoneOutgoing
                      : PhoneMissed;

                  return (
                    <div
                      key={item.id}
                      style={{
                        borderTop: idx === 0 ? 'none' : '1px solid var(--p-border)',
                      }}
                    >
                      <SwipeableRow
                        enabled={settings.swipeToCallOrText !== false}
                        haptics={settings.haptics}
                        rightColor={simCfg.color}
                        onSwipeRight={() => onCall(item.phone, item.sim, contact)}
                        onSwipeLeft={() => {
                          window.location.href = `sms:${encodeURIComponent(item.phone)}`;
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[14px] font-bold shrink-0"
                              style={{ backgroundColor: contact?.avatarColor ?? (isMissed ? '#EF4444' : '#64748B') }}
                            >
                              {getInitials(contact?.name ?? item.name)}
                            </div>
                            <div className="min-w-0">
                              <div
                                className="text-[15px] font-semibold truncate flex items-center gap-1.5"
                                style={{ color: isMissed ? 'var(--p-red)' : 'var(--p-text)' }}
                              >
                                <span className="truncate">{contact?.name ?? item.name}</span>
                                {isBlocked && (
                                  <Ban className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--p-red)' }} />
                                )}
                              </div>
                              <div
                                className="flex items-center gap-1.5 text-[12px] mt-0.5 flex-wrap"
                                style={{ color: 'var(--p-text-2)' }}
                              >
                                <TypeIcon
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{
                                    color: isMissed
                                      ? 'var(--p-red)'
                                      : item.type === 'outgoing'
                                      ? 'var(--p-accent)'
                                      : 'var(--p-blue)',
                                  }}
                                />
                                <span>{simCfg.name}</span>
                                {settings.callerInfoShowLastCall && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-num">{formatTime(item.timestamp)}</span>
                                  </>
                                )}
                                {item.durationSec > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-num">{formatDuration(item.durationSec)}</span>
                                  </>
                                )}
                                {item.recordingId && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--p-accent)' }}>
                                      <Mic className="w-3 h-3" />
                                      مسجلة
                                    </span>
                                  </>
                                )}
                                {isBlocked && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span style={{ color: 'var(--p-red)' }}>محظور</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                            style={{ color: 'var(--p-accent)' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onCall(item.phone, item.sim, contact);
                            }}
                            title="معاودة الاتصال"
                          >
                            <Phone className="w-4.5 h-4.5" />
                          </span>
                        </button>
                      </SwipeableRow>

                      {isExpanded && (
                        <div
                          className="px-4 pb-3.5 pt-2 flex flex-wrap items-center gap-2"
                          style={{ backgroundColor: 'var(--p-surface-2)' }}
                        >
                          <button
                            onClick={() => onCall(item.phone, 1, contact)}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold text-white flex items-center gap-1.5"
                            style={{ backgroundColor: settings.sim1.color }}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>خط 1</span>
                          </button>
                          <button
                            onClick={() => onCall(item.phone, 2, contact)}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold text-white flex items-center gap-1.5"
                            style={{ backgroundColor: settings.sim2.color }}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>خط 2</span>
                          </button>
                          <a
                            href={`tel:${encodeURIComponent(item.phone)}`}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                            style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>الشبكة</span>
                          </a>
                          <a
                            href={`sms:${encodeURIComponent(item.phone)}`}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                            style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-blue)' }}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>رسالة</span>
                          </a>
                          {item.recordingId && (
                            <button
                              onClick={() => onPlayRecording(item.recordingId!)}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-accent)' }}
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>استماع</span>
                            </button>
                          )}
                          {!contact && (
                            <button
                              onClick={() => onAddContact(item.phone)}
                              className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>حفظ</span>
                            </button>
                          )}
                          <button
                            onClick={() => onToggleBlock(item.phone, contact?.name)}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                            style={{ backgroundColor: 'var(--p-surface)', color: isBlocked ? 'var(--p-oneui-blue)' : 'var(--p-red)' }}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{isBlocked ? 'رفع الحظر' : 'حظر'}</span>
                          </button>
                          <button
                            onClick={() => onDeleteCall(item.id)}
                            className="min-h-[38px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 mr-auto"
                            style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-red)' }}
                            aria-label="حذف المكالمة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
    </section>
  );
};
