import React, { useEffect, useRef, useState } from 'react';
import {
  Disc,
  ExternalLink,
  Grid3X3,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Phone,
  PhoneOff,
  Volume2,
  X,
} from 'lucide-react';
import type { ActiveCall, AppSettings, CallRecording } from '../types';
import {
  KEYPAD_KEYS,
  formatDuration,
  getCallBackgroundGradient,
  getInitials,
  getQualityLabel,
} from '../data/initialData';
import {
  playConnectTone,
  playDTMF,
  playEndCallTone,
  startRingtoneLoop,
  stopActiveRingtone,
  triggerHaptic,
} from '../utils/audio';
import { loadAudioBlob, saveAudioBlob } from '../utils/storage';

interface InCallOverlayProps {
  call: ActiveCall;
  settings: AppSettings;
  onUpdateCall: (patch: Partial<ActiveCall>) => void;
  onEndCall: (durationSec: number, newRecording?: CallRecording, declined?: boolean) => void;
}

export const InCallOverlay: React.FC<InCallOverlayProps> = ({
  call,
  settings,
  onUpdateCall,
  onEndCall,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showDtmf, setShowDtmf] = useState(false);
  const [showQuickSms, setShowQuickSms] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState('');
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [customBgType, setCustomBgType] = useState<'image' | 'video' | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const hasRealAudioRef = useRef(false);
  const endingRef = useRef(false);

  const simCfg = call.sim === 1 ? settings.sim1 : settings.sim2;
  const bgGradient = getCallBackgroundGradient(settings.callBackground);

  // Load custom call background image/video from IndexedDB when active
  useEffect(() => {
    let active = true;
    let urlToRevoke: string | null = null;
    const isCustom =
      (settings.callBackground === 'custom_image' || settings.callBackground === 'custom_video') &&
      !!settings.activeCustomBackgroundId;

    if (!isCustom || !settings.activeCustomBackgroundId) {
      setCustomBgUrl(null);
      setCustomBgType(null);
      return;
    }

    const meta = settings.customBackgrounds.find((b) => b.id === settings.activeCustomBackgroundId);
    loadAudioBlob(settings.activeCustomBackgroundId).then((blob) => {
      if (!active || !blob) return;
      urlToRevoke = URL.createObjectURL(blob);
      setCustomBgUrl(urlToRevoke);
      setCustomBgType(meta?.type ?? (settings.callBackground === 'custom_video' ? 'video' : 'image'));
    });

    return () => {
      active = false;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [settings.callBackground, settings.activeCustomBackgroundId, settings.customBackgrounds]);

  // Ringtone + vibration loop when phase === 'incoming'
  useEffect(() => {
    if (call.phase !== 'incoming') return;
    let cancelled = false;
    let stopLoop: (() => void) | null = null;

    const simToneChoice = call.sim === 1 ? settings.sim1Ringtone : settings.sim2Ringtone;
    const targetPreset = simToneChoice || settings.ringtonePreset;

    const run = async () => {
      let customBlob: Blob | null = null;
      let resolvedPreset = targetPreset;

      if (targetPreset === 'custom' && settings.activeCustomRingtoneId) {
        customBlob = await loadAudioBlob(settings.activeCustomRingtoneId);
      } else if (targetPreset.startsWith('ring_')) {
        customBlob = await loadAudioBlob(targetPreset);
        if (customBlob) resolvedPreset = 'custom';
      }

      if (cancelled) return;
      stopLoop = startRingtoneLoop({
        preset: resolvedPreset,
        volume: settings.ringVolume,
        vibrationPattern: settings.vibrationPattern,
        customBlob,
      });
    };

    run();
    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      stopActiveRingtone();
    };
  }, [
    call.phase,
    call.sim,
    settings.ringtonePreset,
    settings.sim1Ringtone,
    settings.sim2Ringtone,
    settings.activeCustomRingtoneId,
    settings.ringVolume,
    settings.vibrationPattern,
  ]);

  // Outgoing call: transition from dialing -> connected after 1.5s
  useEffect(() => {
    if (call.phase !== 'dialing') return;
    const t = window.setTimeout(() => {
      onUpdateCall({ phase: 'connected' });
      if (settings.playToneOnConnect) playConnectTone();
      if (settings.vibrateOnAnswer) triggerHaptic(22);
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.phase]);

  // Keep screen awake during active call using Wake Lock API when supported
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const reqLock = async () => {
      try {
        if ('wakeLock' in navigator && navigator.wakeLock?.request) {
          lock = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Wake lock unsupported or denied
      }
    };
    reqLock();
    return () => {
      if (lock && !lock.released) {
        lock.release().catch(() => {});
      }
    };
  }, []);

  // Ticking call timer when connected and not on hold
  useEffect(() => {
    if (call.phase !== 'connected' || call.onHold) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [call.phase, call.onHold]);

  // Keyboard shortcuts: Enter to answer incoming, Escape to end/decline
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && settings.endWithEscapeKey) {
        handleHangup(call.phase === 'incoming');
      } else if (e.key === 'Enter' && settings.answerWithEnterKey && call.phase === 'incoming') {
        handleAnswer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.endWithEscapeKey, settings.answerWithEnterKey, call.phase, elapsedSec, call.recording]);

  // Start/stop MediaRecorder when call.recording toggles
  useEffect(() => {
    let active = true;
    const startRec = async () => {
      if (recorderRef.current) return;
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { noiseSuppression: settings.noiseSuppression, echoCancellation: true },
        });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.start();
        hasRealAudioRef.current = true;
      } catch {
        hasRealAudioRef.current = false;
      }
    };

    const stopRec = () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      recorderRef.current = null;
    };

    if (call.recording && call.phase === 'connected') {
      startRec();
    } else if (!call.recording && recorderRef.current) {
      stopRec();
    }

    return () => {
      active = false;
    };
  }, [call.recording, call.phase, settings.noiseSuppression]);

  // Cleanup media stream & ringtone on unmount
  useEffect(() => {
    return () => {
      stopActiveRingtone();
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const handleAnswer = () => {
    stopActiveRingtone();
    if (settings.playToneOnConnect) playConnectTone();
    if (settings.vibrateOnAnswer) triggerHaptic(24);
    onUpdateCall({ phase: 'connected', startedAt: Date.now() });
  };

  const handleHangup = async (declined = false) => {
    if (endingRef.current) return;
    endingRef.current = true;

    stopActiveRingtone();
    if (settings.playToneOnEnd) playEndCallTone();
    if (settings.vibrateOnEnd) triggerHaptic([16, 40, 16]);

    let newRec: CallRecording | undefined;
    const shouldSaveRec = call.recording && elapsedSec >= 1;

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      const recObj = recorderRef.current;
      await new Promise<void>((resolve) => {
        recObj.onstop = () => resolve();
        try {
          recObj.stop();
        } catch {
          resolve();
        }
      });
    }
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    recorderRef.current = null;

    if (shouldSaveRec && chunksRef.current.length > 0 && hasRealAudioRef.current) {
      const id = `call_${Date.now()}`;
      const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
      if (blob.size > 0) {
        const savedReal = await saveAudioBlob(id, blob);
        if (savedReal) {
          newRec = {
            id,
            name: call.name,
            phone: call.phone,
            sim: call.sim,
            timestamp: Date.now(),
            durationSec: elapsedSec,
            sizeBytes: blob.size,
            hasRealAudio: true,
            source: 'call',
            direction: call.direction ?? 'outgoing',
            quality: getQualityLabel(settings.callQuality),
            format: settings.recordingFormat,
          };
        }
      }
    }

    onEndCall(elapsedSec, newRec, declined);
  };

  const renderBackgroundLayer = () => (
    <>
      {customBgUrl && customBgType === 'video' ? (
        <video
          src={customBgUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          style={{
            filter: settings.callBackgroundBlur > 0 ? `blur(${settings.callBackgroundBlur}px)` : undefined,
            transform: settings.callBackgroundBlur > 0 ? 'scale(1.06)' : undefined,
          }}
        />
      ) : customBgUrl && customBgType === 'image' ? (
        <img
          src={customBgUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          style={{
            filter: settings.callBackgroundBlur > 0 ? `blur(${settings.callBackgroundBlur}px)` : undefined,
            transform: settings.callBackgroundBlur > 0 ? 'scale(1.06)' : undefined,
          }}
        />
      ) : null}
      {customBgUrl && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `rgba(0, 0, 0, ${Math.min(0.8, Math.max(0.1, settings.callBackgroundDim))})`,
          }}
        />
      )}
    </>
  );

  /* -------------------- MINIMIZED POP-UP OR MINI BAR -------------------- */
  if (call.minimized && call.phase !== 'incoming' && settings.callDisplayMode !== 'fullscreen') {
    if (settings.callDisplayMode === 'mini') {
      return (
        <div
          className="fixed top-2 left-3 right-3 z-50 rounded-2xl px-4 py-2.5 text-white shadow-2xl flex items-center justify-between gap-3 pt-safe"
          style={{ background: bgGradient }}
          role="status"
          aria-label="مكالمة نشطة مصغرة"
        >
          <button
            type="button"
            onClick={() => onUpdateCall({ minimized: false })}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-right"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-[14px] font-bold truncate">{call.name}</span>
            <span className="font-num text-[12px] text-white/80 shrink-0">
              {call.phase === 'dialing' ? 'جاري الاتصال...' : formatDuration(elapsedSec)}
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateCall({ minimized: false })}
              className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center"
              aria-label="تكبير شاشة المكالمة"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleHangup(false)}
              className="w-9 h-9 rounded-full bg-red-500 flex items-center justify-center"
              aria-label="إنهاء المكالمة"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        className="fixed top-4 left-4 z-50 w-[264px] rounded-[24px] p-4 text-white shadow-2xl border border-white/15 space-y-3"
        style={{ background: bgGradient }}
        role="dialog"
        aria-label="إطار المكالمة المنبثق الصغير"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-[15px] font-bold shrink-0"
              style={{ backgroundColor: simCfg.color }}
            >
              {getInitials(call.name)}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold truncate">{call.name}</div>
              <div className="font-num text-[12px] text-white/80">
                {call.phase === 'dialing' ? 'جاري الاتصال...' : formatDuration(elapsedSec)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateCall({ minimized: false })}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
            aria-label="تكبير"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onUpdateCall({ speaker: !call.speaker })}
            className="flex-1 h-9 rounded-full flex items-center justify-center transition"
            style={{ backgroundColor: call.speaker ? '#FFFFFF' : 'rgba(255,255,255,0.14)', color: call.speaker ? '#0F172A' : '#FFFFFF' }}
            aria-label="مكبر الصوت"
          >
            <Volume2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateCall({ muted: !call.muted })}
            className="flex-1 h-9 rounded-full flex items-center justify-center transition"
            style={{ backgroundColor: call.muted ? '#FFFFFF' : 'rgba(255,255,255,0.14)', color: call.muted ? '#0F172A' : '#FFFFFF' }}
            aria-label="كتم"
          >
            {call.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => handleHangup(false)}
            className="flex-1 h-9 rounded-full bg-red-500 flex items-center justify-center"
            aria-label="إنهاء المكالمة"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const isCenteredLayout = settings.callBackgroundLayout === 'centered';

  /* -------------------- FULLSCREEN INCOMING & ACTIVE OVERLAY -------------------- */
  return (
    <div
      className="fixed inset-0 z-50 text-white flex flex-col justify-between overflow-hidden px-6 py-8 pt-safe pb-safe transition-all"
      style={{ background: customBgUrl ? '#090D16' : bgGradient }}
      role="dialog"
      aria-label={call.phase === 'incoming' ? 'شاشة المكالمة الواردة' : 'شاشة المكالمة النشطة'}
    >
      {renderBackgroundLayer()}

      {/* Content wrapper */}
      <div className="relative z-10 flex flex-col justify-between flex-1 min-h-0">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-2 mt-2">
          <div className="w-10 shrink-0" />
          <div className="text-center space-y-1 flex-1">
            <div className="flex items-center justify-center gap-2 text-[13px] text-white/85 drop-shadow">
              <span>خط {call.sim} · {simCfg.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-num">{getQualityLabel(settings.callQuality)}</span>
            </div>

            <div className="flex items-center justify-center gap-2 text-[15px] font-semibold min-h-[26px] drop-shadow">
              {call.phase === 'incoming' ? (
                <span className="text-emerald-200 animate-pulse">مكالمة واردة...</span>
              ) : call.phase === 'dialing' ? (
                <span className="text-emerald-200">جاري الاتصال...</span>
              ) : call.onHold ? (
                <span className="text-amber-300">المكالمة قيد الانتظار</span>
              ) : (
                <span className="font-num text-white text-[18px] tracking-wider">{formatDuration(elapsedSec)}</span>
              )}
              {call.recording && call.phase === 'connected' && (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-red-300 mr-2">
                  <span className="w-2 h-2 rounded-full bg-red-400 rec-dot" />
                  تسجيل
                </span>
              )}
            </div>
          </div>
          {call.phase !== 'incoming' && settings.callDisplayMode !== 'fullscreen' ? (
            <button
              type="button"
              onClick={() => onUpdateCall({ minimized: true })}
              className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md hover:bg-white/25 flex items-center justify-center shrink-0 transition"
              title={settings.callDisplayMode === 'popup' ? 'تصغير إلى إطار منبثق صغير' : 'تصغير إلى شريط علوي'}
              aria-label="تصغير شاشة المكالمة"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10 shrink-0" />
          )}
        </div>

        {/* Caller avatar & name OR In-call DTMF keypad */}
        {!showDtmf ? (
          <div
            className={`flex flex-col items-center text-center my-auto ${
              isCenteredLayout
                ? 'rounded-[32px] p-8 backdrop-blur-xl bg-black/30 border border-white/15 max-w-sm w-full mx-auto shadow-2xl'
                : ''
            }`}
          >
            <div className="relative w-32 h-32 flex items-center justify-center mb-5">
              {(call.phase === 'dialing' || call.phase === 'incoming') && (
                <>
                  <span className="absolute inset-0 rounded-full border-2 border-white/50 pulse-ring" />
                  <span
                    className="absolute inset-2 rounded-full border-2 border-white/30 pulse-ring"
                    style={{ animationDelay: '0.6s' }}
                  />
                </>
              )}
              <div
                className="w-24 h-24 rounded-full flex items-center justify-center text-[36px] font-bold text-white shadow-2xl border-2 border-white/30"
                style={{ backgroundColor: simCfg.color }}
              >
                {getInitials(call.name)}
              </div>
            </div>

            <h2 className="text-[28px] font-bold tracking-tight leading-snug max-w-sm truncate drop-shadow">
              {call.name}
            </h2>
            <p className="font-num text-[17px] text-white/85 mt-1 drop-shadow" dir="ltr">
              {call.phone}
            </p>

            {call.phase !== 'incoming' && (
              <a
                href={`tel:${encodeURIComponent(call.phone)}`}
                className="mt-5 min-h-[40px] px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 bg-white/15 backdrop-blur-md hover:bg-white/25 transition text-white"
              >
                <ExternalLink className="w-4 h-4" />
                <span>تحويل إلى مكالمة الشبكة الحقيقية</span>
              </a>
            )}
          </div>
        ) : (
          <div className="my-auto max-w-xs w-full mx-auto bg-black/30 backdrop-blur-xl rounded-[32px] p-5 border border-white/15">
            <div className="text-center font-num text-[24px] tracking-widest min-h-[38px] mb-3 text-white" dir="ltr">
              {dtmfDigits || '—'}
            </div>
            <div className="grid grid-cols-3 gap-2" dir="ltr">
              {KEYPAD_KEYS.map((k) => (
                <button
                  key={k.digit}
                  type="button"
                  onClick={() => {
                    if (settings.keypadTones) playDTMF(k.digit);
                    if (settings.haptics) triggerHaptic(8);
                    setDtmfDigits((prev) => prev + k.digit);
                  }}
                  className="h-14 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition flex items-center justify-center font-num text-[24px] font-medium text-white"
                >
                  {k.digit}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Controls: INCOMING vs ACTIVE */}
        {call.phase === 'incoming' ? (
          <div className="max-w-sm w-full mx-auto space-y-6 mb-4">
            {/* Quick decline pill */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowQuickSms(true)}
                className="min-h-[40px] px-5 rounded-full bg-white/15 backdrop-blur-md hover:bg-white/25 text-[13px] font-semibold inline-flex items-center gap-2 transition active:scale-95"
              >
                <MessageSquare className="w-4 h-4" />
                <span>إرسال رسالة للرفض السريع</span>
              </button>
            </div>

            {/* Answer & Decline buttons */}
            <div className="flex items-center justify-around px-4">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleHangup(true)}
                  className="w-[74px] h-[74px] rounded-full flex items-center justify-center text-white shadow-2xl transition hover:brightness-110 active:scale-95 border-4 border-white/25"
                  style={{ backgroundColor: '#EF4444' }}
                  aria-label="رفض المكالمة"
                >
                  <PhoneOff className="w-8 h-8" />
                </button>
                <span className="text-[13px] font-semibold drop-shadow">رفض</span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleAnswer}
                  className="w-[74px] h-[74px] rounded-full flex items-center justify-center text-white shadow-2xl transition hover:brightness-110 active:scale-95 border-4 border-white/25 animate-pulse"
                  style={{ backgroundColor: '#10B981' }}
                  aria-label="الرد على المكالمة"
                >
                  <Phone className="w-8 h-8" />
                </button>
                <span className="text-[13px] font-semibold drop-shadow">رد</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-sm w-full mx-auto space-y-6 mb-2">
            <div className="grid grid-cols-3 gap-y-5 gap-x-4 text-center">
              <CallControlBtn
                active={call.recording}
                activeColor="#EF4444"
                onClick={() => onUpdateCall({ recording: !call.recording })}
                label={call.recording ? 'إيقاف التسجيل' : 'تسجيل'}
                icon={<Disc className="w-6 h-6" />}
              />
              <CallControlBtn
                active={call.onHold}
                onClick={() => onUpdateCall({ onHold: !call.onHold })}
                label={call.onHold ? 'استئناف' : 'تعليق'}
                icon={<Pause className="w-6 h-6" />}
              />
              <CallControlBtn
                active={showDtmf}
                onClick={() => setShowDtmf((v) => !v)}
                label="المفاتيح"
                icon={<Grid3X3 className="w-6 h-6" />}
              />
              <CallControlBtn
                active={call.muted}
                onClick={() => onUpdateCall({ muted: !call.muted })}
                label={call.muted ? 'مكتوم' : 'كتم'}
                icon={call.muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              />
              <CallControlBtn
                active={call.speaker}
                onClick={() => onUpdateCall({ speaker: !call.speaker })}
                label="مكبر الصوت"
                icon={<Volume2 className="w-6 h-6" />}
              />
              <CallControlBtn
                active={showQuickSms}
                onClick={() => setShowQuickSms(true)}
                label="رفض برسالة"
                icon={<MessageSquare className="w-6 h-6" />}
              />
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => handleHangup(false)}
                className="w-[70px] h-[70px] rounded-full flex items-center justify-center text-white shadow-xl transition hover:brightness-110 active:scale-95"
                style={{ backgroundColor: '#EF4444' }}
                aria-label="إنهاء المكالمة"
              >
                <PhoneOff className="w-7 h-7" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Decline Messages Sheet (real SMS launch!) */}
      {showQuickSms && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 flex items-end justify-center p-4"
          onClick={() => setShowQuickSms(false)}
        >
          <div
            className="w-full max-w-md rounded-[28px] p-5 space-y-2.5 sheet-anim"
            style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-[16px] font-bold">رسائل الرفض السريع (SMS)</h3>
              <button
                type="button"
                onClick={() => setShowQuickSms(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {settings.quickDeclineMessages.map((msg, i) => (
              <a
                key={`${i}_${msg.slice(0, 6)}`}
                href={`sms:${encodeURIComponent(call.phone)}?body=${encodeURIComponent(msg)}`}
                onClick={() => {
                  setShowQuickSms(false);
                  handleHangup(true);
                }}
                className="block w-full p-3.5 rounded-2xl text-[14px] text-right transition hover:brightness-95"
                style={{ backgroundColor: 'var(--p-surface-2)', color: 'var(--p-text)' }}
              >
                {msg}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface CallControlBtnProps {
  active: boolean;
  activeColor?: string;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}

const CallControlBtn: React.FC<CallControlBtnProps> = ({ active, activeColor, onClick, label, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex flex-col items-center gap-1.5 transition active:scale-95"
  >
    <div
      className="w-14 h-14 rounded-full flex items-center justify-center backdrop-blur-md transition"
      style={{
        backgroundColor: active ? activeColor ?? '#FFFFFF' : 'rgba(255, 255, 255, 0.16)',
        color: active ? (activeColor ? '#FFFFFF' : '#0F172A') : '#FFFFFF',
      }}
    >
      {icon}
    </div>
    <span className="text-[12px] text-white/95 whitespace-nowrap drop-shadow">{label}</span>
  </button>
);
