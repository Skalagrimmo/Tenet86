// === SEAM: UI — ANDROID TOUCH CONTROLS ===
// Подвійні сенсорні стіки (лівий: рух/спринт, правий: огляд) + ергономічні кнопки бою ≥48px.

import React, { useRef, useState } from 'react';
import { Crosshair, RefreshCw, ShieldAlert, Zap } from 'lucide-react';
import { EventBus, WEAPON_CATALOG, type WeaponId } from '../contracts';
import type { InputSeam } from '../input';

interface TouchControlsProps {
  input: InputSeam;
  currentWeapon: WeaponId;
  medkits: number;
  batteries: number;
  reloading: boolean;
}

const WEAPON_ORDER: WeaponId[] = ['osa84', 'dniproM', 'tripolX'];

export const TouchControls: React.FC<TouchControlsProps> = ({
  input,
  currentWeapon,
  medkits,
  batteries,
  reloading,
}) => {
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const moveTouchId = useRef<number | null>(null);
  const moveOrigin = useRef({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lookPrev = useRef({ x: 0, y: 0 });

  const maxRadius = 44;

  const handleMoveStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (moveTouchId.current !== null) return;
    const t = e.changedTouches[0];
    moveTouchId.current = t.identifier;
    const rect = e.currentTarget.getBoundingClientRect();
    moveOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(t.clientX, t.clientY);
  };

  const handleMoveDrag = (e: React.TouchEvent<HTMLDivElement>) => {
    if (moveTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === moveTouchId.current) {
        updateStick(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleMoveEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === moveTouchId.current) {
        moveTouchId.current = null;
        setStickOffset({ x: 0, y: 0 });
        input.setMoveStick(0, 0);
        break;
      }
    }
  };

  const updateStick = (cx: number, cy: number) => {
    const dx = cx - moveOrigin.current.x;
    const dy = cy - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setStickOffset({ x: ox, y: oy });
    input.setMoveStick(ox / maxRadius, -oy / maxRadius);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lookPrev.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lookPrev.current.x;
        const dy = t.clientY - lookPrev.current.y;
        lookPrev.current = { x: t.clientX, y: t.clientY };
        input.addTouchLookDelta(dx, dy);
        break;
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
        break;
      }
    }
  };

  const cycleWeapon = () => {
    const idx = WEAPON_ORDER.indexOf(currentWeapon);
    const next = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
    EventBus.emit('weapon:switch', { weapon: next });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right half transparent look pad */}
      <div
        className="touch-pad pointer-events-auto absolute top-14 right-0 bottom-0 left-[38%]"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Left Thumb Zone: Virtual Movement Stick */}
      <div
        className="touch-pad pointer-events-auto absolute bottom-5 left-5 flex h-32 w-32 items-center justify-center rounded-full border border-[#FFB000]/40 bg-[#090D12]/55"
        onTouchStart={handleMoveStart}
        onTouchMove={handleMoveDrag}
        onTouchEnd={handleMoveEnd}
        onTouchCancel={handleMoveEnd}
      >
        <div
          className="h-12 w-12 rounded-full border-2 border-[#FFB000] bg-[#FFB000]/30 shadow-lg"
          style={{
            transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
          }}
        />
      </div>

      {/* Left Quick Consumables */}
      <div className="pointer-events-auto absolute bottom-40 left-5 flex gap-2">
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            EventBus.emit('player:useMedkit');
          }}
          onClick={() => EventBus.emit('player:useMedkit')}
          className="flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-[#EF4444]/60 bg-[#090D12]/80 px-2.5 text-xs font-bold text-[#FCA5A5] active:scale-95"
        >
          +HP ({medkits})
        </button>
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            EventBus.emit('player:useBattery');
          }}
          onClick={() => EventBus.emit('player:useBattery')}
          className="flex min-h-[44px] min-w-[54px] items-center justify-center rounded-lg border border-[#22D3EE]/60 bg-[#090D12]/80 px-2.5 text-xs font-bold text-[#67E8F9] active:scale-95"
        >
          +ЕН ({batteries})
        </button>
      </div>

      {/* Right Thumb Zone: Combat Cluster */}
      <div className="pointer-events-auto absolute right-5 bottom-5 flex items-end gap-3">
        <div className="flex flex-col items-end gap-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                input.queueJump();
              }}
              onClick={() => input.queueJump()}
              className="flex h-12 min-w-[56px] items-center justify-center rounded-lg border border-slate-600 bg-[#090D12]/80 px-2 text-xs font-semibold text-slate-200 active:scale-95"
            >
              Стриб
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                EventBus.emit('player:reload');
              }}
              onClick={() => EventBus.emit('player:reload')}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-600 bg-[#090D12]/80 text-slate-200 active:scale-95"
              aria-label="Перезарядка"
            >
              <RefreshCw className={`h-5 w-5 ${reloading ? 'animate-spin text-[#FFB000]' : ''}`} />
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                cycleWeapon();
              }}
              onClick={cycleWeapon}
              className="flex h-12 min-w-[84px] items-center justify-center rounded-lg border border-[#33FF66]/50 bg-[#090D12]/85 px-2.5 text-xs font-bold text-[#33FF66] active:scale-95"
            >
              {WEAPON_CATALOG[currentWeapon].name.split('«')[1]?.replace('»', '') || 'Зброя'}
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                input.queueEmp();
              }}
              onClick={() => input.queueEmp()}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#22D3EE]/70 bg-[#0B2230]/85 text-[#22D3EE] active:scale-95"
              aria-label="ЕМІ імпульс"
            >
              <Zap className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Primary Fire Button */}
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            input.setTouchFiring(true);
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            input.setTouchFiring(false);
          }}
          onTouchCancel={() => input.setTouchFiring(false)}
          onMouseDown={() => input.setTouchFiring(true)}
          onMouseUp={() => input.setTouchFiring(false)}
          onMouseLeave={() => input.setTouchFiring(false)}
          className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-[#FFB000] bg-[#FFB000]/25 text-[#FFB000] shadow-lg active:scale-95 active:bg-[#FFB000]/45"
          aria-label="Вогонь"
        >
          <Crosshair className="h-7 w-7" />
          <span className="mt-0.5 text-[11px] font-bold">ВОГОНЬ</span>
        </button>
      </div>
    </div>
  );
};

export const AimAssistBadge: React.FC<{ targetName: string; hpRatio: number }> = ({
  targetName,
  hpRatio,
}) => (
  <div className="pointer-events-none flex flex-col items-center gap-1">
    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB000]">
      <ShieldAlert className="h-3.5 w-3.5" />
      <span>{targetName}</span>
    </div>
    <div className="h-1.5 w-28 overflow-hidden rounded-sm bg-slate-800">
      <div
        className="h-full bg-[#EF4444] transition-all duration-100"
        style={{ width: `${Math.max(4, Math.round(hpRatio * 100))}%` }}
      />
    </div>
  </div>
);
