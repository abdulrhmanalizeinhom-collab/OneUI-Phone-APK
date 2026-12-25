import React, { useEffect, useMemo, useRef } from 'react';
import {
  Delete,
  MessageSquare,
  Mic,
  MoreVertical,
  Phone,
  Search,
  UserPlus,
  Zap,
  ExternalLink,
} from 'lucide-react';
import type { AppSettings, Contact, SimSlot } from '../types';
import { KEYPAD_KEYS, getInitials, matchesT9 } from '../data/initialData';
import { playDTMF, triggerHaptic } from '../utils/audio';
import { PWAInstallButton } from './InstallBanner';

interface KeypadTabProps {
  dialNumber: string;
  setDialNumber: React.Dispatch<React.SetStateAction<string>>;
  contacts: Contact[];
  settings: AppSettings;
  hasRecordings: boolean;
  onCall: (phone: string, sim: SimSlot, contact?: Contact) => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  onOpenAddContact: (phone: string) => void;
  onOpenSpeedDial: () => void;
  onSwitchToRecordings: () => void;
  onShowToast: (msg: string) => void;
}

export const KeypadTab: React.FC<KeypadTabProps> = ({
  dialNumber,
  setDialNumber,
  contacts,
  settings,
  hasRecordings,
  onCall,
  onOpenSettings,
  onOpenSearch,
  onOpenAddContact,
  onOpenSpeedDial,
  onSwitchToRecordings,
  onShowToast,
}) => {
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const backspaceTimerRef = useRef<number | null>(null);

  const t9Matches = useMemo(() => {
    if (!dialNumber.trim()) return [];
    return contacts.filter((c) => matchesT9(c, dialNumber)).slice(0, 3);
  }, [contacts, dialNumber]);

  const exactContact = useMemo(() => {
    const clean = dialNumber.replace(/\D/g, '');
    if (!clean) return undefined;
    return contacts.find((c) => c.phone.replace(/\D/g, '') === clean);
  }, [contacts, dialNumber]);

  const isCurrentBlocked = useMemo(() => {
    const clean = dialNumber.replace(/[^\d+*#]/g, '');
    if (!clean) return false;
    return settings.blockedNumbers.some((b) => b.phone.replace(/[^\d+*#]/g, '') === clean);
  }, [dialNumber, settings.blockedNumbers]);

  useEffect(() => {
    if (!settings.answerWithEnterKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Enter' &&
        dialNumber.trim() &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        onCall(dialNumber.trim(), exactContact?.preferredSim || settings.defaultSim, exactContact);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.answerWithEnterKey, settings.defaultSim, dialNumber, exactContact, onCall]);

  const handleDigitDown = (digit: string) => {
    longPressedRef.current = false;
    if (settings.keypadTones) playDTMF(digit);
    if (settings.haptics) triggerHaptic(10);

    holdTimerRef.current = window.setTimeout(() => {
      if (digit === '0') {
        longPressedRef.current = true;
        setDialNumber((prev) => prev + '+');
        if (settings.haptics) triggerHaptic(22);
      } else if (/^[1-9]$/.test(digit)) {
        const slot = Number(digit);
        const match = contacts.find((c) => c.speedDial === slot);
        if (match) {
          longPressedRef.current = true;
          const preferred = match.preferredSim || settings.defaultSim;
          onCall(match.phone, preferred, match);
        } else {
          longPressedRef.current = true;
          onShowToast(`الزر ${slot} غير مخصص للطلب السريع`);
        }
      }
    }, 520);
  };

  const handleDigitUp = (digit: string) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (!longPressedRef.current) {
      setDialNumber((prev) => (prev.length < 24 ? prev + digit : prev));
    }
  };

  const handleDigitCancel = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleBackspaceDown = () => {
    backspaceTimerRef.current = window.setTimeout(() => {
      setDialNumber('');
      if (settings.haptics) triggerHaptic([12, 30, 12]);
      backspaceTimerRef.current = null;
    }, 500);
  };

  const handleBackspaceUp = () => {
    if (backspaceTimerRef.current) {
      window.clearTimeout(backspaceTimerRef.current);
      backspaceTimerRef.current = null;
      setDialNumber((prev) => prev.slice(0, -1));
      if (settings.haptics) triggerHaptic(8);
    }
  };

  const triggerCall = (sim: SimSlot) => {
    const trimmed = dialNumber.trim();
    if (!trimmed) {
      onShowToast('أدخل رقم الهاتف أولاً');
      return;
    }
    onCall(trimmed, sim, exactContact);
  };

  return (
    <section className="flex-1 flex flex-col min-h-0">
      {/* One UI Top Action Bar */}
      <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-1 shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            onClick={onOpenSettings}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
            title="الإعدادات"
            aria-label="الإعدادات"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
          <button
            onClick={onSwitchToRecordings}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition relative"
            title="تسجيلات المكالمات"
            aria-label="تسجيلات المكالمات"
          >
            <Mic className="w-5 h-5" />
            {hasRecordings && (
              <span
                className="w-1.5 h-1.5 rounded-full absolute top-2.5 left-2.5"
                style={{ backgroundColor: 'var(--p-red)' }}
              />
            )}
          </button>
          <button
            onClick={() => onOpenAddContact(dialNumber)}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
            title="إضافة جهة اتصال"
            aria-label="إضافة جهة اتصال"
          >
            <UserPlus className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="lg:hidden">
            <PWAInstallButton variant="compact" />
          </div>
          <button
            onClick={onOpenSearch}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
            title="بحث"
            aria-label="بحث"
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Top ergonomic display space */}
      <div className="flex-1 flex flex-col justify-end px-5 pb-2 min-h-0">
        {/* Clean unboxed active call mode label */}
        <div
          className="mb-auto pt-1 flex items-center justify-center gap-2 text-[12px]"
          style={{ color: 'var(--p-text-2)' }}
        >
          <span>
            {settings.callActionMode === 'network' ? 'تحويل للشبكة الخارجية' : 'المكالمة داخل التطبيق'}
          </span>
          <span aria-hidden="true">·</span>
          <span style={{ color: 'var(--p-accent)' }} className="font-semibold">
            {settings.sim1.name} / {settings.sim2.name}
          </span>
        </div>

        {/* T9 live suggestions */}
        {t9Matches.length > 0 && (
          <div className="oneui-card divide-y mb-3 overflow-hidden" style={{ borderColor: 'var(--p-border)' }}>
            {t9Matches.map((contact) => (
              <button
                key={contact.id}
                onClick={() => {
                  const preferred = contact.preferredSim || settings.defaultSim;
                  onCall(contact.phone, preferred, contact);
                }}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[14px] font-bold shrink-0"
                    style={{ backgroundColor: contact.avatarColor }}
                  >
                    {getInitials(contact.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate">{contact.name}</div>
                    <div className="text-[12px] font-num truncate" style={{ color: 'var(--p-text-2)' }} dir="ltr">
                      {contact.phone}
                    </div>
                  </div>
                </div>
                <Phone className="w-4 h-4 shrink-0" style={{ color: 'var(--p-accent)' }} />
              </button>
            ))}
          </div>
        )}

        {/* Dialed Number Display */}
        <div className="text-center py-2 min-h-[78px] flex flex-col items-center justify-center">
          {dialNumber ? (
            <>
              <div
                className="font-num font-medium tracking-wider leading-tight break-all max-w-full px-2 select-text"
                style={{
                  fontSize: dialNumber.length > 13 ? '24px' : dialNumber.length > 10 ? '29px' : '34px',
                }}
                dir="ltr"
              >
                {dialNumber}
              </div>
              <div className="flex items-center justify-center gap-4 mt-2 text-[13px] font-semibold flex-wrap">
                {isCurrentBlocked && (
                  <span style={{ color: 'var(--p-red)' }}>رقم محظور</span>
                )}
                {!exactContact ? (
                  <button
                    onClick={() => onOpenAddContact(dialNumber)}
                    className="min-h-[34px] px-2 hover:underline whitespace-nowrap"
                    style={{ color: 'var(--p-accent)' }}
                  >
                    + حفظ الرقم
                  </button>
                ) : (
                  <span style={{ color: 'var(--p-accent)' }}>{exactContact.name}</span>
                )}
                <a
                  href={`sms:${encodeURIComponent(dialNumber)}`}
                  className="min-h-[34px] px-2 inline-flex items-center gap-1 hover:underline whitespace-nowrap"
                  style={{ color: 'var(--p-blue)' }}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>رسالة</span>
                </a>
                <a
                  href={`tel:${encodeURIComponent(dialNumber)}`}
                  className="min-h-[34px] px-2 inline-flex items-center gap-1 hover:underline whitespace-nowrap"
                  style={{ color: 'var(--p-text-2)' }}
                  title="إجراء مكالمة حقيقية عبر شبكة الهاتف"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>اتصال الشبكة</span>
                </a>
              </div>
            </>
          ) : (
            <div className="text-[13px]" style={{ color: 'var(--p-text-3)' }}>
              اكتب رقماً أو ابحث بالأحرف (T9) · اضغط مطولاً على 1–9 للطلب السريع
            </div>
          )}
        </div>
      </div>

      {/* Keypad Grid */}
      <div className="px-6 pb-24 lg:pb-4 max-w-md w-full mx-auto shrink-0" dir="ltr">
        <div className="grid grid-cols-3 gap-x-4 gap-y-1.5">
          {KEYPAD_KEYS.map((key) => (
            <button
              key={key.digit}
              type="button"
              onPointerDown={() => handleDigitDown(key.digit)}
              onPointerUp={() => handleDigitUp(key.digit)}
              onPointerLeave={handleDigitCancel}
              onPointerCancel={handleDigitCancel}
              className="keypad-btn h-[64px] flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2"
              style={{ color: 'var(--p-text)' }}
              aria-label={`الرقم ${key.digit}`}
            >
              <span className="font-num text-[30px] font-medium leading-none">{key.digit}</span>
              <span className="text-[10px] leading-tight mt-0.5 h-[13px] flex items-center gap-1" style={{ color: 'var(--p-text-2)' }}>
                {key.subEn && <span className="tracking-wider font-medium">{key.subEn}</span>}
                {key.subAr && !key.subEn && <span>{key.subAr}</span>}
              </span>
            </button>
          ))}
        </div>

        {/* Dual SIM Call Buttons + Speed Dial + Backspace */}
        <div className="mt-4 flex items-center justify-between gap-2" dir="rtl">
          <button
            type="button"
            onClick={onOpenSpeedDial}
            className="w-12 h-12 rounded-full flex flex-col items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
            style={{ color: 'var(--p-text-2)' }}
            title="الطلب السريع"
            aria-label="الطلب السريع"
          >
            <Zap className="w-5 h-5" />
            <span className="text-[10px] font-semibold leading-none mt-0.5">سريع</span>
          </button>

          <div className="flex items-center gap-2.5 flex-1 justify-center">
            <button
              type="button"
              onClick={() => triggerCall(1)}
              className="sim-call-btn flex-1 max-w-[126px] h-[54px] rounded-full text-white flex items-center justify-center gap-2 shadow-md font-semibold px-3"
              style={{ backgroundColor: settings.sim1.color }}
              aria-label={`اتصال عبر خط 1 ${settings.sim1.name}`}
            >
              <Phone className="w-4 h-4 shrink-0" fill="currentColor" />
              <div className="text-right leading-tight min-w-0">
                <div className="text-[12px] font-bold whitespace-nowrap">خط 1</div>
                <div className="text-[10px] opacity-90 truncate max-w-[60px]">{settings.sim1.name}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => triggerCall(2)}
              className="sim-call-btn flex-1 max-w-[126px] h-[54px] rounded-full text-white flex items-center justify-center gap-2 shadow-md font-semibold px-3"
              style={{ backgroundColor: settings.sim2.color }}
              aria-label={`اتصال عبر خط 2 ${settings.sim2.name}`}
            >
              <Phone className="w-4 h-4 shrink-0" fill="currentColor" />
              <div className="text-right leading-tight min-w-0">
                <div className="text-[12px] font-bold whitespace-nowrap">خط 2</div>
                <div className="text-[10px] opacity-90 truncate max-w-[60px]">{settings.sim2.name}</div>
              </div>
            </button>
          </div>

          <button
            type="button"
            onPointerDown={handleBackspaceDown}
            onPointerUp={handleBackspaceUp}
            onPointerLeave={() => {
              if (backspaceTimerRef.current) {
                window.clearTimeout(backspaceTimerRef.current);
                backspaceTimerRef.current = null;
              }
            }}
            className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
            style={{ color: dialNumber ? 'var(--p-text)' : 'var(--p-text-3)' }}
            title="مسح (اضغط مطولاً لمسح الكل)"
            aria-label="مسح الرقم"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>
    </section>
  );
};
