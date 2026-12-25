import React, { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card' | 'menu';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled && variant !== 'menu') {
    return null;
  }

  const handlePress = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'menu') {
    return (
      <>
        <div className="flex items-center justify-between gap-3 py-3 border-b" style={{ borderColor: 'var(--p-border)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: 'var(--p-accent)' }}
            >
              {isInstalled ? <CheckCircle2 className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold truncate">
                {isInstalled ? 'التطبيق مثبت على جهازك' : 'تثبيت التطبيق من جوجل كروم'}
              </div>
              <div className="text-[12px] truncate" style={{ color: 'var(--p-text-2)' }}>
                {isInstalled
                  ? 'مثبت ويعمل كتطبيق مستقل على الشاشة الرئيسية'
                  : 'أضف أيقونة الهاتف مباشرة على الشاشة الرئيسية'}
              </div>
            </div>
          </div>
          {!isInstalled && (
            <button
              onClick={handlePress}
              className="px-4 min-h-[40px] rounded-xl text-[13px] font-semibold text-white whitespace-nowrap shrink-0 transition active:scale-95"
              style={{ backgroundColor: 'var(--p-accent)' }}
            >
              {isInstallable ? 'تثبيت الآن' : 'طريقة التثبيت'}
            </button>
          )}
        </div>
        {showGuide && <InstallGuideModal isIOS={isIOS} isAndroid={isAndroid} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  if (variant === 'card') {
    return (
      <>
        <div className="oneui-card p-5 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="أيقونة تطبيق الهاتف"
              className="w-12 h-12 rounded-2xl shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold truncate">تنزيل التطبيق كتطبيق خارجي</h3>
              <p className="text-[12px] leading-relaxed" style={{ color: 'var(--p-text-2)' }}>
                ثبّته مباشرة من متصفح جوجل كروم على هاتفك للوصول السريع من الشاشة الرئيسية.
              </p>
            </div>
          </div>
          <button
            onClick={handlePress}
            className="w-full min-h-[44px] rounded-xl text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition hover:brightness-105 active:scale-[0.98]"
            style={{ backgroundColor: 'var(--p-accent)' }}
          >
            <Download className="w-4 h-4" />
            <span>{isInstallable ? 'تثبيت التطبيق على الجهاز' : 'خطوات التثبيت من كروم'}</span>
          </button>
        </div>
        {showGuide && <InstallGuideModal isIOS={isIOS} isAndroid={isAndroid} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  return (
    <>
      <button
        onClick={handlePress}
        className="min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition hover:brightness-105 active:scale-95"
        style={{ backgroundColor: 'var(--p-accent)' }}
        aria-label="تثبيت التطبيق"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
      {showGuide && <InstallGuideModal isIOS={isIOS} isAndroid={isAndroid} onClose={() => setShowGuide(false)} />}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  isAndroid: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isIOS, isAndroid, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(3px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 sheet-anim"
        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <img src="/pwa-192x192.png" alt="أيقونة التطبيق" className="w-11 h-11 rounded-2xl" />
            <div>
              <h3 className="text-[17px] font-bold">تثبيت تطبيق الهاتف</h3>
              <p className="text-[12px]" style={{ color: 'var(--p-text-2)' }}>
                {isIOS ? 'متصفح Safari على iPhone / iPad' : 'متصفح Google Chrome على Android / الكمبيوتر'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-3 text-[14px] leading-relaxed">
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>1</span>
              <span>اضغط على أيقونة <strong className="inline-flex items-center gap-1">المشاركة <Share className="w-3.5 h-3.5" /></strong> في شريط Safari بالأسفل.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>2</span>
              <span>مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>3</span>
              <span>اضغط <strong>إضافة</strong> وسيظهر التطبيق على شاشة هاتفك مباشرة.</span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3 text-[14px] leading-relaxed">
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>1</span>
              <span>
                {isAndroid
                  ? 'افتح هذه الصفحة في متصفح Google Chrome (إن كنت داخل نافذة المعاينة، انسخ الرابط وافتحه في كروم).'
                  : 'في متصفح Google Chrome، انظر إلى شريط العنوان في الأعلى.'}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>2</span>
              <span>
                {isAndroid ? (
                  <>اضغط على قائمة المتصفح <MoreVertical className="w-4 h-4 inline mx-0.5" /> ثم اختر <strong>تثبيت التطبيق</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</>
                ) : (
                  <>اضغط على أيقونة التثبيت <Download className="w-4 h-4 inline mx-0.5" /> داخل شريط العنوان أو قائمة <strong>⋮</strong> ← <strong>حفظ ومشاركة</strong> ← <strong>تثبيت التطبيق</strong>.</>
                )}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="font-num w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold text-white shrink-0 mt-0.5" style={{ backgroundColor: 'var(--p-accent)' }}>3</span>
              <span>أكد التثبيت؛ سيعمل التطبيق في نافذة مستقلة كاملة الشاشة مع حفظ جميع الأسماء والسجلات والتسجيلات محلياً.</span>
            </li>
          </ol>
        )}

        <button
          onClick={onClose}
          className="mt-6 w-full min-h-[46px] rounded-2xl text-[14px] font-semibold transition active:scale-[0.98]"
          style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
        >
          حسناً، فهمت
        </button>
      </div>
    </div>
  );
};


