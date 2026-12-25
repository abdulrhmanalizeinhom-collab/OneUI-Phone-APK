import React, { useRef, useState } from 'react';
import { MessageSquare, Phone } from 'lucide-react';
import { triggerHaptic } from '../utils/audio';

interface SwipeableRowProps {
  onSwipeRight: () => void;
  onSwipeLeft: () => void;
  rightLabel?: string;
  leftLabel?: string;
  rightColor?: string;
  leftColor?: string;
  enabled?: boolean;
  haptics?: boolean;
  children: React.ReactNode;
}

const THRESHOLD = 74;
const MAX_OFFSET = 114;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  onSwipeRight,
  onSwipeLeft,
  rightLabel = 'اتصال',
  leftLabel = 'رسالة',
  rightColor = '#10B981',
  leftColor = '#0072DE',
  enabled = true,
  haptics = true,
  children,
}) => {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lockedRef = useRef<'none' | 'h' | 'v'>('none');
  const didSwipeRef = useRef(false);
  const hapticFiredRef = useRef(false);
  const activePointerRef = useRef<number | null>(null);

  const reset = () => {
    setDragging(false);
    setOffset(0);
    lockedRef.current = 'none';
    hapticFiredRef.current = false;
    activePointerRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lockedRef.current = 'none';
    didSwipeRef.current = false;
    hapticFiredRef.current = false;
    activePointerRef.current = e.pointerId;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || activePointerRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (lockedRef.current === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        lockedRef.current = 'h';
        didSwipeRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        lockedRef.current = 'v';
        return;
      }
    }

    if (lockedRef.current !== 'h') return;

    // Subtle resistance beyond threshold
    const abs = Math.abs(dx);
    const clamped =
      abs <= MAX_OFFSET
        ? dx
        : Math.sign(dx) * (MAX_OFFSET + (abs - MAX_OFFSET) * 0.22);

    setOffset(clamped);

    if (abs >= THRESHOLD && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      if (haptics) triggerHaptic(16);
    } else if (abs < THRESHOLD && hapticFiredRef.current) {
      hapticFiredRef.current = false;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || activePointerRef.current !== e.pointerId) return;

    const finalOffset = offset;
    const wasHorizontal = lockedRef.current === 'h';

    reset();

    if (wasHorizontal) {
      if (finalOffset >= THRESHOLD) {
        onSwipeRight();
      } else if (finalOffset <= -THRESHOLD) {
        onSwipeLeft();
      }
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didSwipeRef.current = false;
    }
  };

  const isRightActive = offset > 0;
  const isLeftActive = offset < 0;
  const progress = Math.min(1, Math.abs(offset) / THRESHOLD);
  const reached = Math.abs(offset) >= THRESHOLD;

  return (
    <div
      className="relative overflow-hidden select-none"
      data-no-tab-swipe="true"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Revealed Samsung One UI Swipe Backdrop */}
      {offset !== 0 && (
        <div
          className="absolute inset-0 flex items-center pointer-events-none"
          style={{
            backgroundColor: isRightActive ? rightColor : leftColor,
            opacity: Math.max(0.25, progress),
          }}
          aria-hidden="true"
        >
          {isRightActive && (
            <div
              className="absolute left-0 inset-y-0 flex items-center gap-2 pl-5 text-white font-bold text-[14px]"
              style={{
                transform: `scale(${reached ? 1.08 : 0.92 + progress * 0.1})`,
                transition: 'transform 120ms ease',
              }}
            >
              <Phone className="w-5 h-5" fill="currentColor" />
              <span>{rightLabel}</span>
            </div>
          )}
          {isLeftActive && (
            <div
              className="absolute right-0 inset-y-0 flex items-center gap-2 pr-5 text-white font-bold text-[14px]"
              style={{
                transform: `scale(${reached ? 1.08 : 0.92 + progress * 0.1})`,
                transition: 'transform 120ms ease',
              }}
            >
              <span>{leftLabel}</span>
              <MessageSquare className="w-5 h-5" fill="currentColor" />
            </div>
          )}
        </div>
      )}

      {/* Draggable Foreground Row */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClickCapture={handleClickCapture}
        className="relative"
        style={{
          backgroundColor: 'var(--p-surface)',
          transform: `translateX(${offset}px)`,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
};
