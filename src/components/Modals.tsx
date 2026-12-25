import React, { useMemo, useState } from 'react';
import {
  Phone,
  Search,
  Star,
  X,
  Zap,
} from 'lucide-react';
import type { AppSettings, CallRecord, Contact, SimSlot } from '../types';
import {
  AVATAR_COLORS,
  formatTime,
  getInitials,
} from '../data/initialData';

/* ==================== CONTACT FORM MODAL ==================== */
interface ContactModalProps {
  initialPhone?: string;
  editing?: Contact | null;
  settings: AppSettings;
  onSave: (contact: Omit<Contact, 'id'>, editId?: string) => void;
  onClose: () => void;
}

export const ContactModal: React.FC<ContactModalProps> = ({
  initialPhone = '',
  editing,
  settings,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(editing?.name ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? initialPhone);
  const [company, setCompany] = useState(editing?.company ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [favorite, setFavorite] = useState(editing?.favorite ?? false);
  const [recordAlways, setRecordAlways] = useState(editing?.recordAlways ?? false);
  const [preferredSim, setPreferredSim] = useState<SimSlot | 0>(editing?.preferredSim ?? 0);
  const [speedDial, setSpeedDial] = useState<number | undefined>(editing?.speedDial);
  const [group, setGroup] = useState<string>(editing?.group ?? '');
  const [storage, setStorage] = useState<'device' | 'sim1' | 'sim2'>(editing?.storage ?? 'device');
  const [avatarColor, setAvatarColor] = useState(
    editing?.avatarColor ?? AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onSave(
      {
        name: name.trim(),
        phone: phone.trim(),
        company: company.trim() || undefined,
        note: note.trim() || undefined,
        favorite,
        recordAlways,
        preferredSim,
        speedDial,
        avatarColor,
        group: group || undefined,
        storage,
      },
      editing?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.48)', backdropFilter: 'blur(3px)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl p-6 sheet-anim space-y-4 overflow-y-auto oneui-scroll"
        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[19px] font-bold">{editing ? 'تعديل جهة الاتصال' : 'جهة اتصال جديدة'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="الاسم الكامل"
            className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] outline-none"
            style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
          />
          <input
            type="tel"
            required
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="رقم الهاتف"
            className="w-full min-h-[46px] px-4 rounded-2xl text-[14px] font-num outline-none text-right"
            style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
          />
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="جهة العمل أو الوصف (اختياري)"
            className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] outline-none"
            style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة إضافية (اختياري)"
            className="w-full min-h-[44px] px-4 rounded-2xl text-[14px] outline-none"
            style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
          />

          {/* Preferred SIM card buttons */}
          <div className="space-y-1.5">
            <label className="block text-[12px] font-semibold" style={{ color: 'var(--p-text-2)' }}>
              الخط المفضل للاتصال بهذا الرقم
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { val: 0 as SimSlot | 0, label: 'الافتراضي', color: 'var(--p-text)' },
                { val: 1 as SimSlot | 0, label: `خط 1 · ${settings.sim1.name}`, color: settings.sim1.color },
                { val: 2 as SimSlot | 0, label: `خط 2 · ${settings.sim2.name}`, color: settings.sim2.color },
              ].map((opt) => {
                const active = preferredSim === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setPreferredSim(opt.val)}
                    className="min-h-[40px] px-2 rounded-xl text-[11px] font-bold truncate transition"
                    style={{
                      backgroundColor: active
                        ? opt.val === 0
                          ? 'var(--p-pill)'
                          : opt.color
                        : 'var(--p-surface-2)',
                      color: active ? (opt.val === 0 ? 'var(--p-text)' : '#FFFFFF') : 'var(--p-text-2)',
                      border: active && opt.val === 0 ? '1px solid var(--p-accent)' : '1px solid transparent',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={speedDial ?? ''}
              onChange={(e) => setSpeedDial(e.target.value ? Number(e.target.value) : undefined)}
              className="min-h-[42px] px-3 rounded-2xl text-[13px] outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
              aria-label="الطلب السريع"
            >
              <option value="">الطلب السريع: بدون</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>الزر {n}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setRecordAlways((v) => !v)}
              className="min-h-[42px] px-3 rounded-2xl text-[12px] font-semibold flex items-center justify-center gap-1.5 transition"
              style={{
                backgroundColor: recordAlways ? 'rgba(239,68,68,0.14)' : 'var(--p-surface-2)',
                color: recordAlways ? 'var(--p-red)' : 'var(--p-text-2)',
              }}
            >
              <span>{recordAlways ? '● تسجيل دائم مفعل' : 'تسجيل دائم: لا'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="min-h-[42px] px-3 rounded-2xl text-[13px] outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
              aria-label="المجموعة"
            >
              <option value="">المجموعة: بدون</option>
              {(settings.customGroups ?? []).map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>

            <select
              value={storage}
              onChange={(e) => setStorage(e.target.value as 'device' | 'sim1' | 'sim2')}
              className="min-h-[42px] px-3 rounded-2xl text-[13px] outline-none"
              style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
              aria-label="موقع التخزين"
            >
              <option value="device">التخزين: الجهاز</option>
              <option value="sim1">التخزين: خط 1 · {settings.sim1.name}</option>
              <option value="sim2">التخزين: خط 2 · {settings.sim2.name}</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              {AVATAR_COLORS.slice(0, 6).map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  className="w-7 h-7 rounded-full"
                  style={{
                    backgroundColor: color,
                    outline: avatarColor === color ? '2px solid var(--p-text)' : 'none',
                    outlineOffset: '2px',
                  }}
                  aria-label="اختيار لون"
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setFavorite((f) => !f)}
              className="min-h-[38px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--p-surface-2)', color: favorite ? '#D97706' : 'var(--p-text-2)' }}
            >
              <Star className="w-4 h-4" fill={favorite ? '#F59E0B' : 'none'} />
              <span>مفضلة</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] rounded-2xl text-[14px] font-semibold"
            style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[46px] rounded-2xl text-[14px] font-semibold text-white"
            style={{ backgroundColor: 'var(--p-accent)' }}
          >
            حفظ
          </button>
        </div>
      </form>
    </div>
  );
};

/* ==================== SPEED DIAL MODAL ==================== */
interface SpeedDialModalProps {
  contacts: Contact[];
  settings: AppSettings;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onClose: () => void;
}

export const SpeedDialModal: React.FC<SpeedDialModalProps> = ({
  contacts,
  settings,
  onCall,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    style={{ backgroundColor: 'rgba(0,0,0,0.48)', backdropFilter: 'blur(3px)' }}
    onClick={onClose}
  >
    <div
      className="w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 sheet-anim"
      style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5" style={{ color: 'var(--p-accent)' }} />
          <h2 className="text-[19px] font-bold">الطلب السريع (1–9)</h2>
        </div>
        <button onClick={onClose} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10" aria-label="إغلاق">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => {
          const contact = contacts.find((c) => c.speedDial === slot);
          return (
            <button
              key={slot}
              type="button"
              disabled={!contact}
              onClick={() => {
                if (!contact) return;
                const preferred = contact.preferredSim || settings.defaultSim;
                onClose();
                onCall(contact.phone, preferred, contact);
              }}
              className="p-3 rounded-2xl flex flex-col items-center justify-center gap-1 min-h-[82px] transition disabled:opacity-45"
              style={{ backgroundColor: 'var(--p-surface-2)' }}
            >
              <span className="font-num text-[12px] font-bold" style={{ color: 'var(--p-accent)' }}>{slot}</span>
              <span className="text-[12px] font-semibold truncate max-w-full">
                {contact ? contact.name : 'فارغ'}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[12px] text-center mt-4" style={{ color: 'var(--p-text-2)' }}>
        اضغط مطولاً على الرقم في لوحة المفاتيح للاتصال الفوري، أو خصص الأزرار من تعديل جهة الاتصال.
      </p>
    </div>
  </div>
);

/* ==================== GLOBAL SEARCH MODAL ==================== */
interface GlobalSearchModalProps {
  contacts: Contact[];
  recents: CallRecord[];
  settings: AppSettings;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  contacts,
  recents,
  settings,
  onCall,
  onClose,
}) => {
  const [q, setQ] = useState('');

  const matchedContacts = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return contacts.slice(0, 5);
    return contacts.filter((c) => c.name.toLowerCase().includes(t) || c.phone.includes(t));
  }, [contacts, q]);

  const matchedLogs = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return recents.filter((r) => r.name.toLowerCase().includes(t) || r.phone.includes(t)).slice(0, 6);
  }, [recents, q]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12"
      style={{ backgroundColor: 'rgba(0,0,0,0.48)', backdropFilter: 'blur(3px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl p-4 sheet-anim max-h-[80dvh] flex flex-col"
        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 pb-3 border-b" style={{ borderColor: 'var(--p-border)' }}>
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--p-text-3)' }} />
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث في الأسماء والسجل..."
            className="flex-1 bg-transparent outline-none text-[15px]"
          />
          <button onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 oneui-scroll pt-3 space-y-3">
          {matchedContacts.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold px-2 mb-1" style={{ color: 'var(--p-text-2)' }}>جهات الاتصال</div>
              {matchedContacts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    const preferred = c.preferredSim || settings.defaultSim;
                    onClose();
                    onCall(c.phone, preferred, c);
                  }}
                  className="w-full px-2 py-2.5 rounded-2xl flex items-center justify-between hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-right"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full text-white flex items-center justify-center text-[13px] font-bold shrink-0" style={{ backgroundColor: c.avatarColor }}>
                      {getInitials(c.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold truncate">{c.name}</div>
                      <div className="font-num text-[12px]" style={{ color: 'var(--p-text-2)' }} dir="ltr">{c.phone}</div>
                    </div>
                  </div>
                  <Phone className="w-4 h-4 shrink-0" style={{ color: 'var(--p-accent)' }} />
                </button>
              ))}
            </div>
          )}

          {matchedLogs.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold px-2 mb-1" style={{ color: 'var(--p-text-2)' }}>سجل المكالمات</div>
              {matchedLogs.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    onClose();
                    onCall(r.phone, r.sim);
                  }}
                  className="w-full px-2 py-2.5 rounded-2xl flex items-center justify-between hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-right"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate">{r.name}</div>
                    <div className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>
                      <span className="font-num" dir="ltr">{r.phone}</span> · <span className="font-num">{formatTime(r.timestamp)}</span>
                    </div>
                  </div>
                  <Phone className="w-4 h-4 shrink-0" style={{ color: 'var(--p-accent)' }} />
                </button>
              ))}
            </div>
          )}

          {matchedContacts.length === 0 && matchedLogs.length === 0 && (
            <p className="text-center py-8 text-[13px]" style={{ color: 'var(--p-text-2)' }}>لا توجد نتائج مطابقة</p>
          )}
        </div>
      </div>
    </div>
  );
};
