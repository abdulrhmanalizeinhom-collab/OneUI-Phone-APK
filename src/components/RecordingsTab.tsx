import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Mic,
  Pause,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, CallQuality, CallRecording, AutoRecordMode, SimSlot } from '../types';
import {
  AUTO_RECORD_MODES,
  CALL_QUALITY_OPTIONS,
  formatDuration,
  formatFileSize,
  formatRelativeDay,
  formatTime,
  getQualityLabel,
} from '../data/initialData';
import { loadAudioBlob, saveAudioBlob } from '../utils/storage';

type RecFilter = 'all' | 'call' | 'memo' | 'sim1' | 'sim2';

interface RecordingsTabProps {
  recordings: CallRecording[];
  settings: AppSettings;
  activeRecordingId: string | null;
  setActiveRecordingId: (id: string | null) => void;
  onAddRecording: (rec: CallRecording) => void;
  onDeleteRecording: (id: string) => void;
  onUpdateRecordingNote: (id: string, note: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCall: (phone: string, sim: SimSlot) => void;
  onOpenSettings: () => void;
  onBack?: () => void;
  onShowToast: (msg: string) => void;
}

export const RecordingsTab: React.FC<RecordingsTabProps> = ({
  recordings,
  settings,
  activeRecordingId,
  setActiveRecordingId,
  onAddRecording,
  onDeleteRecording,
  onUpdateRecordingNote,
  onUpdateSettings,
  onCall,
  onOpenSettings,
  onBack,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<RecFilter>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [progressSec, setProgressSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5 | 2>(1);

  const [isRecordingMemo, setIsRecordingMemo] = useState(false);
  const [memoSeconds, setMemoSeconds] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const memoTimerRef = useRef<number | null>(null);
  const memoSecRef = useRef(0);

  const activeRec = recordings.find((r) => r.id === activeRecordingId) ?? null;

  const stats = useMemo(() => {
    const totalDuration = recordings.reduce((acc, r) => acc + r.durationSec, 0);
    const totalSize = recordings.reduce((acc, r) => acc + r.sizeBytes, 0);
    return { totalDuration, totalSize };
  }, [recordings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recordings.filter((r) => {
      if (filter === 'call' && r.source !== 'call') return false;
      if (filter === 'memo' && r.source !== 'memo') return false;
      if (filter === 'sim1' && r.sim !== 1) return false;
      if (filter === 'sim2' && r.sim !== 2) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [recordings, filter, query]);

  const stopPlayback = () => {
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (memoTimerRef.current) window.clearInterval(memoTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!activeRecordingId) return;
    const rec = recordings.find((r) => r.id === activeRecordingId);
    if (rec && !isPlaying && progressSec === 0) {
      startPlay(rec);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRecordingId]);

  const startPlay = async (rec: CallRecording) => {
    stopPlayback();
    setActiveRecordingId(rec.id);
    setProgressSec(0);

    const blob = await loadAudioBlob(rec.id);
    if (!blob) {
      onShowToast('الملف الصوتي غير موجود على الجهاز');
      setActiveRecordingId(null);
      return;
    }

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(blob);
    objectUrlRef.current = url;
    const audio = new Audio(url);
    audio.playbackRate = playbackRate;
    audioRef.current = audio;
    audio.ontimeupdate = () => setProgressSec(audio.currentTime);
    audio.onended = () => {
      setIsPlaying(false);
      setProgressSec(0);
    };
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      onShowToast('تعذر تشغيل الصوت، يرجى المحاولة مرة أخرى');
    }
  };

  const togglePlay = (rec: CallRecording) => {
    if (activeRecordingId === rec.id && isPlaying) {
      stopPlayback();
    } else if (activeRecordingId === rec.id && !isPlaying && audioRef.current && rec.hasRealAudio) {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      startPlay(rec);
    }
  };

  const handleSeek = (val: number) => {
    const max = activeRec?.durationSec ?? 1;
    const clamped = Math.max(0, Math.min(max, val));
    setProgressSec(clamped);
    if (audioRef.current && activeRec?.hasRealAudio) {
      audioRef.current.currentTime = clamped;
    }
  };

  const handleCycleSpeed = () => {
    const speeds: (1 | 1.25 | 1.5 | 2)[] = [1, 1.25, 1.5, 2];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const handleDownload = async (rec: CallRecording) => {
    if (!rec.hasRealAudio) {
      onShowToast('تسجيل تجريبي — سجل مكالمة أو ملاحظة صوتية لتنزيل ملف الصوت الفعلي');
      return;
    }
    const blob = await loadAudioBlob(rec.id);
    if (!blob) {
      onShowToast('الملف الصوتي غير متاح');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recording-${rec.id}.${rec.format ?? 'webm'}`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const startMemoRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onShowToast('المتصفح لا يدعم تسجيل الميكروفون');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: settings.noiseSuppression, echoCancellation: true },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const id = `memo_${Date.now()}`;
        const saved = await saveAudioBlob(id, blob);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const duration = Math.max(1, memoSecRef.current);
        onAddRecording({
          id,
          name: `ملاحظة صوتية ${new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`,
          phone: 'تسجيل محلي',
          sim: settings.defaultSim,
          timestamp: Date.now(),
          durationSec: duration,
          sizeBytes: blob.size,
          hasRealAudio: saved,
          source: 'memo',
          direction: 'memo',
          quality: getQualityLabel(settings.callQuality),
          format: settings.recordingFormat,
        });
        onShowToast('تم حفظ التسجيل الصوتي بنجاح');
      };

      recorder.start();
      setIsRecordingMemo(true);
      setMemoSeconds(0);
      memoSecRef.current = 0;
      memoTimerRef.current = window.setInterval(() => {
        memoSecRef.current += 1;
        setMemoSeconds(memoSecRef.current);
      }, 1000);
    } catch {
      onShowToast('يرجى السماح بصلاحية الميكروفون للتسجيل');
    }
  };

  const stopMemoRecording = () => {
    if (memoTimerRef.current) {
      window.clearInterval(memoTimerRef.current);
      memoTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecordingMemo(false);
  };

  const currentModeLabel =
    AUTO_RECORD_MODES.find((m) => m.id === settings.autoRecordMode)?.label ?? 'متوقف';

  const filterItems: { id: RecFilter; label: string }[] = [
    { id: 'all', label: 'الكل' },
    { id: 'call', label: 'المكالمات' },
    { id: 'memo', label: 'ملاحظات' },
    { id: 'sim1', label: `خط 1` },
    { id: 'sim2', label: `خط 2` },
  ];

  return (
    <section className="flex-1 flex flex-col min-h-0">
      <header className="px-5 pt-4 pb-2 shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition"
                aria-label="رجوع"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-[28px] font-bold tracking-tight leading-tight">التسجيلات</h1>
              <p className="text-[12px] mt-0.5 font-num truncate" style={{ color: 'var(--p-text-2)' }}>
                {recordings.length} ملف · {formatDuration(stats.totalDuration)} · {formatFileSize(stats.totalSize)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowControls((v) => !v)}
              className="min-h-[40px] px-3 rounded-full text-[12px] font-semibold flex items-center gap-1.5 transition"
              style={{
                backgroundColor: showControls ? 'var(--p-accent)' : 'var(--p-surface)',
                color: showControls ? '#FFFFFF' : 'var(--p-text)',
                boxShadow: 'var(--p-shadow)',
              }}
              aria-expanded={showControls}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>الجودة والتسجيل</span>
            </button>
          </div>
        </div>

        {/* Inline Call Quality & Auto-Record Panel */}
        {showControls && (
          <div className="oneui-card p-4 space-y-3.5 sheet-anim">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold">التحكم في الجودة والتسجيل التلقائي</span>
              <button
                onClick={onOpenSettings}
                className="text-[12px] font-semibold hover:underline"
                style={{ color: 'var(--p-accent)' }}
              >
                كل الإعدادات
              </button>
            </div>

            {/* Auto-record mode */}
            <div>
              <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--p-text-2)' }}>
                وضع التسجيل التلقائي: {currentModeLabel}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {AUTO_RECORD_MODES.map((m) => {
                  const active = settings.autoRecordMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          autoRecordMode: m.id as AutoRecordMode,
                          autoRecord: m.id !== 'off',
                        })
                      }
                      className="min-h-[38px] px-2.5 rounded-xl text-[12px] font-semibold text-right transition"
                      style={{
                        backgroundColor: active ? 'var(--p-accent)' : 'var(--p-surface-2)',
                        color: active ? '#FFFFFF' : 'var(--p-text)',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quality selector */}
            <div>
              <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--p-text-2)' }}>
                جودة الصوت للمكالمات والتسجيل
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CALL_QUALITY_OPTIONS.map((opt) => {
                  const active = settings.callQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ callQuality: opt.id as CallQuality })}
                      className="px-2.5 py-2 rounded-xl text-right transition"
                      style={{
                        backgroundColor: active ? 'rgba(16,185,129,0.14)' : 'var(--p-surface-2)',
                        color: active ? 'var(--p-accent)' : 'var(--p-text)',
                        border: active ? '1px solid var(--p-accent)' : '1px solid transparent',
                      }}
                    >
                      <div className="text-[12px] font-bold">{opt.badge}</div>
                      <div className="text-[10px] font-num opacity-80">~{opt.sizePerMinKB} KB/دقيقة</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Noise cancellation toggle */}
            <div className="flex items-center justify-between pt-1 border-t" style={{ borderColor: 'var(--p-border)' }}>
              <div>
                <div className="text-[13px] font-semibold">عزل الضوضاء الذكي</div>
                <div className="text-[11px]" style={{ color: 'var(--p-text-2)' }}>
                  تحسين نقاء الصوت وتقليل التشويش المحيط
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.noiseSuppression}
                onClick={() => onUpdateSettings({ noiseSuppression: !settings.noiseSuppression })}
                className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                style={{
                  backgroundColor: settings.noiseSuppression ? 'var(--p-accent)' : 'var(--p-pill)',
                  justifyContent: settings.noiseSuppression ? 'flex-start' : 'flex-end',
                }}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          </div>
        )}

        {/* Voice memo quick recorder */}
        {!isRecordingMemo ? (
          <button
            onClick={startMemoRecording}
            className="w-full min-h-[44px] rounded-2xl text-[13px] font-semibold text-white flex items-center justify-center gap-2 transition hover:brightness-105 active:scale-[0.98]"
            style={{ backgroundColor: 'var(--p-accent)' }}
          >
            <Mic className="w-4 h-4" />
            <span>تسجيل صوتي جديد · {getQualityLabel(settings.callQuality)}</span>
          </button>
        ) : (
          <div
            className="w-full min-h-[48px] px-4 rounded-2xl text-white flex items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--p-red)' }}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-white rec-dot" />
              <span className="text-[13px] font-semibold">جاري التسجيل</span>
              <span className="font-num text-[14px] font-bold">{formatDuration(memoSeconds)}</span>
            </div>
            <button
              onClick={stopMemoRecording}
              className="min-h-[34px] px-3 rounded-xl bg-white text-red-600 text-[12px] font-bold flex items-center gap-1.5"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>إيقاف وحفظ</span>
            </button>
          </div>
        )}

        {/* Simplified Audio Player Card (visible when a recording is selected) */}
        {activeRec && (
          <div className="oneui-card p-3.5 space-y-2.5" style={{ border: '1px solid var(--p-accent)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[14px] font-bold truncate">{activeRec.name}</div>
                <div className="text-[11px] font-num truncate" style={{ color: 'var(--p-text-2)' }}>
                  {activeRec.quality} · {(activeRec.format ?? 'webm').toUpperCase()} · {formatFileSize(activeRec.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className={`flex items-end gap-[2px] h-4 ${isPlaying ? 'eq-playing' : 'opacity-35'}`} aria-hidden="true">
                  {[10, 16, 8, 16, 12, 14].map((h, i) => (
                    <span key={i} className="w-[2.5px] rounded-full" style={{ height: `${h}px`, backgroundColor: 'var(--p-accent)' }} />
                  ))}
                </div>
                <button
                  onClick={() => {
                    stopPlayback();
                    setActiveRecordingId(null);
                    setProgressSec(0);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  aria-label="إغلاق المشغل"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-num text-[11px] w-9 text-center" style={{ color: 'var(--p-text-2)' }}>
                {formatDuration(progressSec)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, activeRec.durationSec)}
                step={0.1}
                value={Math.min(progressSec, activeRec.durationSec)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 accent-emerald-500 cursor-pointer"
                aria-label="تقديم أو تأخير التسجيل"
              />
              <span className="font-num text-[11px] w-9 text-center" style={{ color: 'var(--p-text-2)' }}>
                {formatDuration(activeRec.durationSec)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                onClick={handleCycleSpeed}
                className="font-num min-h-[34px] px-2.5 rounded-xl text-[12px] font-bold"
                style={{ backgroundColor: 'var(--p-pill)', color: 'var(--p-text)' }}
              >
                {playbackRate}x
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSeek(progressSec + 10)}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  title="تقديم 10 ثوانٍ"
                  aria-label="تقديم 10 ثوانٍ"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => togglePlay(activeRec)}
                  className="w-11 h-11 rounded-full text-white flex items-center justify-center shadow-sm active:scale-95 transition"
                  style={{ backgroundColor: 'var(--p-accent)' }}
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                >
                  {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current mr-0.5" />}
                </button>
                <button
                  onClick={() => handleSeek(progressSec - 10)}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  title="إرجاع 10 ثوانٍ"
                  aria-label="إرجاع 10 ثوانٍ"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => handleDownload(activeRec)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                title="تنزيل التسجيل"
                aria-label="تنزيل التسجيل"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Search & Filter */}
        <div className="flex flex-col gap-2">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--p-text-3)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في سجل التسجيلات والملاحظات..."
              className="w-full min-h-[40px] pr-10 pl-9 rounded-xl text-[13px] outline-none"
              style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)', boxShadow: 'var(--p-shadow)' }}
            />
            {query && (
              <button onClick={() => setQuery('')} className="w-7 h-7 rounded-full flex items-center justify-center absolute left-2 top-1/2 -translate-y-1/2" aria-label="مسح">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            className="p-1 rounded-xl flex items-center gap-1 overflow-x-auto oneui-scroll"
            style={{ backgroundColor: 'var(--p-pill)' }}
            role="tablist"
          >
            {filterItems.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className="flex-1 min-w-[58px] min-h-[32px] px-2 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition"
                  style={{
                    backgroundColor: active ? 'var(--p-surface)' : 'transparent',
                    color: active ? 'var(--p-text)' : 'var(--p-text-2)',
                    boxShadow: active ? 'var(--p-shadow)' : 'none',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Detailed Recordings Log */}
      <div className="flex-1 oneui-scroll px-3 pb-4 space-y-2 mt-1">
        {filtered.length === 0 ? (
          <div className="oneui-card p-10 text-center">
            <Mic className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-[15px] font-semibold">لا توجد تسجيلات مطابقة</p>
            <p className="text-[13px] mt-1" style={{ color: 'var(--p-text-2)' }}>
              يمكنك تسجيل ملاحظة صوتية جديدة أو تفعيل التسجيل التلقائي للمكالمات.
            </p>
          </div>
        ) : (
          filtered.map((rec) => {
            const isActive = activeRecordingId === rec.id;
            const isExpanded = expandedId === rec.id;
            const simCfg = rec.sim === 1 ? settings.sim1 : settings.sim2;
            const DirIcon =
              rec.direction === 'incoming'
                ? PhoneIncoming
                : rec.direction === 'outgoing'
                ? PhoneOutgoing
                : Mic;
            const dirLabel =
              rec.direction === 'incoming'
                ? 'واردة'
                : rec.direction === 'outgoing'
                ? 'صادرة'
                : 'ملاحظة صوتية';
            const isConfirming = confirmDeleteId === rec.id;

            return (
              <div
                key={rec.id}
                className="oneui-card overflow-hidden transition"
                style={{
                  border: isActive ? '1px solid rgba(16,185,129,0.5)' : '1px solid transparent',
                }}
              >
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      onClick={() => togglePlay(rec)}
                      className="w-10 h-10 rounded-full text-white flex items-center justify-center shrink-0 transition active:scale-95"
                      style={{ backgroundColor: isActive && isPlaying ? 'var(--p-accent-dark)' : 'var(--p-accent)' }}
                      aria-label={isActive && isPlaying ? 'إيقاف مؤقت' : 'تشغيل التسجيل'}
                    >
                      {isActive && isPlaying ? (
                        <Pause className="w-4.5 h-4.5 fill-current" />
                      ) : (
                        <Play className="w-4.5 h-4.5 fill-current mr-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedId(isExpanded ? null : rec.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-w-0 flex-1 text-right"
                    >
                      <div className="text-[14px] font-semibold truncate">{rec.name}</div>
                      <div
                        className="flex items-center gap-1.5 text-[11px] mt-0.5 flex-wrap"
                        style={{ color: 'var(--p-text-2)' }}
                      >
                        <DirIcon className="w-3 h-3 shrink-0" style={{ color: 'var(--p-accent)' }} />
                        <span>{dirLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDay(rec.timestamp)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-num">{formatDuration(rec.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-num">{rec.quality}</span>
                      </div>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId(isExpanded ? null : rec.id);
                      setConfirmDeleteId(null);
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                    style={{ color: 'var(--p-text-2)' }}
                    aria-label="عرض تفاصيل التسجيل"
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                {/* Detailed Log Metadata & Note Editor */}
                {isExpanded && (
                  <div
                    className="px-4 py-3 space-y-3 border-t"
                    style={{ backgroundColor: 'var(--p-surface-2)', borderColor: 'var(--p-border)' }}
                  >
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>الرقم: </span>
                        <span className="font-num font-semibold" dir="ltr">{rec.phone}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>الخط: </span>
                        <span className="font-semibold" style={{ color: simCfg.color }}>
                          خط {rec.sim} ({simCfg.name})
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>الوقت: </span>
                        <span className="font-num">{formatRelativeDay(rec.timestamp)} · {formatTime(rec.timestamp)}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>الصيغة والحجم: </span>
                        <span className="font-num">{(rec.format ?? 'webm').toUpperCase()} · {formatFileSize(rec.sizeBytes)}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>الجودة: </span>
                        <span className="font-num font-semibold">{rec.quality}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--p-text-3)' }}>المصدر: </span>
                        <span>محفوظ على الجهاز</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--p-text-2)' }}>
                        ملاحظة على التسجيل
                      </label>
                      <input
                        type="text"
                        value={rec.note ?? ''}
                        onChange={(e) => onUpdateRecordingNote(rec.id, e.target.value)}
                        placeholder="أضف ملخصاً أو ملاحظة لهذا التسجيل..."
                        className="w-full min-h-[38px] px-3 rounded-xl text-[13px] outline-none"
                        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rec.source === 'call' && (
                        <button
                          onClick={() => onCall(rec.phone, rec.sim)}
                          className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold text-white flex items-center gap-1.5"
                          style={{ backgroundColor: simCfg.color }}
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>معاودة الاتصال</span>
                        </button>
                      )}
                      <button
                        onClick={() => handleDownload(rec)}
                        className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5"
                        style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-text)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تنزيل</span>
                      </button>

                      {!isConfirming ? (
                        <button
                          onClick={() => setConfirmDeleteId(rec.id)}
                          className="min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 mr-auto"
                          style={{ backgroundColor: 'var(--p-surface)', color: 'var(--p-red)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 mr-auto">
                          <button
                            onClick={() => {
                              stopPlayback();
                              onDeleteRecording(rec.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-3 rounded-xl text-[12px] font-bold text-white"
                            style={{ backgroundColor: 'var(--p-red)' }}
                          >
                            تأكيد
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2.5 rounded-xl text-[12px] font-semibold"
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
          })
        )}
      </div>
    </section>
  );
};
