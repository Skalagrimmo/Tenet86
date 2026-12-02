/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// === SEAM: UI ORCHESTRATOR (App.tsx) ===
// Зв'язує ізольовані шви (AudioSeam, EngineSeam, InputSeam, RpgSeam) через EventBus.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Maximize,
  MessageSquare,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioSeam } from './seams/audio';
import {
  EventBus,
  WEAPON_CATALOG,
  type DeviceSettings,
  type GameMode,
  type HudSnapshot,
  type WeaponId,
  type ZoneId,
} from './seams/contracts';
import { EngineSeam } from './seams/engine';
import { InputSeam } from './seams/input';
import { RpgSeam, type DialogueOption } from './seams/rpg';
import {
  DialogueModal,
  HackModal,
  KpdModal,
  ShopModal,
} from './seams/ui/Modals';
import { AimAssistBadge, TouchControls } from './seams/ui/TouchControls';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rpgRef = useRef<RpgSeam>(new RpgSeam());
  const engineRef = useRef<EngineSeam | null>(null);
  const inputRef = useRef<InputSeam | null>(null);
  const modeRef = useRef<GameMode>('menu');
  const prevModeRef = useRef<GameMode>('menu');

  const [mode, setModeState] = useState<GameMode>('menu');
  const [activeNpcId, setActiveNpcId] = useState<string>('npc_lesya');
  const [kpdTab, setKpdTab] = useState<'quests' | 'stats' | 'settings'>('quests');
  const [hitFlash, setHitFlash] = useState<'none' | 'hit' | 'crit'>('none');
  const [muted, setMuted] = useState(false);
  const [hasSave, setHasSave] = useState(() => rpgRef.current.hasSavedGame());
  const [toast, setToast] = useState<{ text: string; tone: string } | null>(null);
  const [, setSyncTick] = useState(0);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const r = rpgRef.current;
    const q = r.getActiveQuestSummary();
    return {
      zone: r.world.zone,
      zoneTitle: 'КИЇВ · ПОДІЛ-КАРДАЧІ',
      zoneSubtitle: 'Вузол Сітки-86',
      mode: 'menu',
      hp: r.player.hp,
      maxHp: r.player.maxHp,
      energy: r.player.energy,
      maxEnergy: r.player.maxEnergy,
      krb: r.player.krb,
      chips: r.player.chips,
      medkits: r.player.medkits,
      batteries: r.player.batteries,
      level: r.player.level,
      currentWeapon: r.player.currentWeapon,
      mag: r.player.ammo[r.player.currentWeapon].mag,
      magSize: WEAPON_CATALOG[r.player.currentWeapon].magSize,
      reserve: r.player.ammo[r.player.currentWeapon].reserve,
      reloading: false,
      activeQuestTitle: q.title,
      activeObjectiveText: q.objective,
      nearbyInteractable: null,
      targetLockedName: null,
      targetLockedHpRatio: 0,
      radarBlipCount: 0,
      fps: 60,
      pointerLocked: false,
      isTouchDevice:
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0),
      gyroActive: false,
    };
  });

  const syncHudFromRpg = useCallback(() => {
    const r = rpgRef.current;
    const q = r.getActiveQuestSummary();
    const w = r.player.currentWeapon;
    const zMeta = engineRef.current?.getZoneMeta();
    setHud((prev) => ({
      ...prev,
      zone: r.world.zone,
      zoneTitle: zMeta?.title ?? prev.zoneTitle,
      zoneSubtitle: zMeta?.subtitle ?? prev.zoneSubtitle,
      mode: modeRef.current,
      hp: r.player.hp,
      maxHp: r.player.maxHp,
      energy: r.player.energy,
      maxEnergy: r.player.maxEnergy,
      krb: r.player.krb,
      chips: r.player.chips,
      medkits: r.player.medkits,
      batteries: r.player.batteries,
      level: r.player.level,
      currentWeapon: w,
      mag: r.player.ammo[w].mag,
      magSize: WEAPON_CATALOG[w].magSize,
      reserve: r.player.ammo[w].reserve,
      reloading: r.reloading,
      activeQuestTitle: q.title,
      activeObjectiveText: q.objective,
      gyroActive: inputRef.current?.isGyroActive() ?? false,
    }));
    setSyncTick((n) => n + 1);
  }, []);

  const setMode = useCallback(
    (nextMode: GameMode) => {
      if (nextMode === 'kpd' && (modeRef.current === 'menu' || modeRef.current === 'playing')) {
        prevModeRef.current = modeRef.current;
      }
      modeRef.current = nextMode;
      setModeState(nextMode);
      engineRef.current?.setMode(nextMode);
      if (nextMode !== 'playing') {
        inputRef.current?.releasePointerLock();
      }
      syncHudFromRpg();
    },
    [syncHudFromRpg]
  );

  const handleInteract = useCallback(() => {
    if (modeRef.current !== 'playing') return;
    const nearby = hud.nearbyInteractable;
    if (!nearby) return;
    AudioSeam.playUiBeep('click');

    if (nearby.kind === 'terminal') {
      setMode('hack');
    } else {
      setActiveNpcId(nearby.id);
      setMode('dialogue');
    }
  }, [hud.nearbyInteractable, setMode]);

  const handleInteractRef = useRef(handleInteract);
  handleInteractRef.current = handleInteract;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const rpg = rpgRef.current;
    const input = new InputSeam({
      getMode: () => modeRef.current,
      getSettings: () => rpg.settings,
      onTriggerInteract: () => handleInteractRef.current(),
      onToggleKpd: () => {
        if (modeRef.current === 'playing') {
          setKpdTab('quests');
          setMode('kpd');
        } else if (modeRef.current === 'kpd') {
          setMode('playing');
        }
      },
      onPointerLockChange: (locked) => {
        setHud((prev) => ({ ...prev, pointerLocked: locked }));
      },
    });
    inputRef.current = input;

    const engine = new EngineSeam(
      container,
      {
        getSettings: () => rpg.settings,
        getPlayerStats: () => {
          const d = rpg.getDerivedStats();
          const w = rpg.player.currentWeapon;
          return {
            speedMult: d.speedMult,
            aimAssistBonus: d.aimAssistBonus,
            damageMult: d.damageMult,
            empMult: d.empMult,
            currentWeapon: w,
            mag: rpg.player.ammo[w].mag,
            energy: rpg.player.energy,
            reloading: rpg.reloading,
          };
        },
        onConsumeShot: (weapon, cost) => {
          const ok = rpg.consumeShot(weapon, cost);
          syncHudFromRpg();
          return ok;
        },
        onEnemyHit: () => {
          // Handled via hitMarker event
        },
        onEnemyKilled: (enemy) => {
          rpg.world.enemiesDefeated += 1;
          rpg.player.krb += enemy.kind === 'golem' ? 120 : 35;
          rpg.addXp(enemy.kind === 'golem' ? 120 : 40);
          if (enemy.kind === 'golem') {
            rpg.markObjective('main_black_gate', 'defeat_golem');
            EventBus.emit('toast:message', {
              text: 'СТРАЖА «ЕНЕРГО-ГОЛЕМ» ЗНЕШКОДЖЕНО! Синхронізуйте ядро «Прометей-89»',
              tone: 'cyan',
            });
          }
          rpg.saveToStorage();
          syncHudFromRpg();
        },
        onPlayerDamaged: (amount) => {
          const armorReduction = Math.min(0.4, (rpg.player.attributes.zalizo - 2) * 0.05);
          const dmg = Math.max(2, Math.round(amount * (1 - armorReduction)));
          rpg.player.hp = Math.max(0, rpg.player.hp - dmg);
          if (rpg.player.hp <= 0) {
            // Emergency evac back to Kyiv Podil Hub
            rpg.player.hp = Math.round(rpg.player.maxHp * 0.65);
            rpg.player.energy = Math.round(rpg.player.maxEnergy * 0.6);
            rpg.world.zone = 'kyiv_podil';
            engine.loadZone('kyiv_podil', rpg.world.tppCoreResolved);
            EventBus.emit('toast:message', {
              text: 'ЕКСТРЕНА ЕВАКУАЦІЯ: Дядя Гриша витяг вас назад на Поділ.',
              tone: 'red',
            });
          }
          syncHudFromRpg();
        },
        onLootCollected: (kind, amount, id) => {
          if (kind === 'krb') {
            rpg.player.krb += amount;
            EventBus.emit('toast:message', { text: `+${amount} КРБ`, tone: 'amber' });
          } else if (kind === 'chip') {
            rpg.player.chips += amount;
            if (id === 'obukhiv_turbine_part') {
              rpg.world.flags['picked_obukhiv_part'] = true;
              rpg.markObjective('side_obukhiv_parts', 'collect_parts');
              EventBus.emit('toast:message', {
                text: `Знайдено релейні мікросхеми з Обухова (+${amount} Схеми)!`,
                tone: 'green',
              });
            } else {
              EventBus.emit('toast:message', { text: `+${amount} Мікросхема «Електрон»`, tone: 'green' });
            }
          } else if (kind === 'medkit') {
            rpg.player.medkits += 1;
            EventBus.emit('toast:message', { text: '+1 «Зірочка-Х»', tone: 'green' });
          } else {
            rpg.player.ammo[rpg.player.currentWeapon].reserve += amount;
            EventBus.emit('toast:message', { text: `+${amount} набоїв`, tone: 'cyan' });
          }
          rpg.saveToStorage();
          syncHudFromRpg();
        },
        onHudTick: (data) => {
          setHud((prev) => ({
            ...prev,
            fps: data.fps,
            nearbyInteractable: data.nearbyInteractable,
            targetLockedName: data.targetLockedName,
            targetLockedHpRatio: data.targetLockedHpRatio,
            radarBlipCount: data.radarBlipCount,
          }));
        },
      },
      input.consumeFrame
    );
    engineRef.current = engine;
    input.attachCanvas(engine.getDomElement());
    engine.loadZone(rpg.world.zone, rpg.world.tppCoreResolved);
    engine.start();

    const unsubWeapon = EventBus.on('weapon:switch', ({ weapon }) => {
      if (!rpg.player.weaponsUnlocked.includes(weapon)) return;
      rpg.player.currentWeapon = weapon;
      rpg.reloading = false;
      engine.buildWeaponViewmodel(weapon);
      AudioSeam.playUiBeep('click');
      syncHudFromRpg();
    });

    const unsubReload = EventBus.on('player:reload', () => {
      AudioSeam.playReload();
      rpg.startReload();
      syncHudFromRpg();
    });

    const unsubMedkit = EventBus.on('player:useMedkit', () => {
      if (rpg.useMedkit()) AudioSeam.playUiBeep('pickup');
      syncHudFromRpg();
    });

    const unsubBattery = EventBus.on('player:useBattery', () => {
      if (rpg.useBattery()) AudioSeam.playUiBeep('pickup');
      syncHudFromRpg();
    });

    const unsubRpg = EventBus.on('rpg:sync', () => syncHudFromRpg());

    const unsubHit = EventBus.on('combat:hitMarker', ({ crit }) => {
      setHitFlash(crit ? 'crit' : 'hit');
      window.setTimeout(() => setHitFlash('none'), 130);
    });

    const unsubToast = EventBus.on('toast:message', ({ text, tone }) => {
      setToast({ text, tone });
      window.setTimeout(() => setToast(null), 3200);
    });

    const unsubTravel = EventBus.on('zone:requestTravel', ({ targetZone }) => {
      rpg.world.zone = targetZone;
      if (targetZone === 'trypillia_tpp') {
        rpg.markObjective('main_black_gate', 'reach_tpp');
      }
      engine.loadZone(targetZone, rpg.world.tppCoreResolved);
      rpg.saveToStorage();
      syncHudFromRpg();
    });

    return () => {
      unsubWeapon();
      unsubReload();
      unsubMedkit();
      unsubBattery();
      unsubRpg();
      unsubHit();
      unsubToast();
      unsubTravel();
      input.dispose();
      engine.dispose();
    };
  }, [setMode, syncHudFromRpg]);

  const startNewGame = () => {
    AudioSeam.unlock();
    AudioSeam.playUiBeep('quest');
    rpgRef.current.resetNewGame();
    setHasSave(true);
    engineRef.current?.loadZone('kyiv_podil', false);
    engineRef.current?.buildWeaponViewmodel('osa84');
    setMode('playing');
    EventBus.emit('toast:message', {
      text: 'Завдання: Поговоріть із Лесею «Іскрою» на набережній Подолу',
      tone: 'amber',
    });
  };

  const continueGame = () => {
    AudioSeam.unlock();
    AudioSeam.playUiBeep('click');
    const rpg = rpgRef.current;
    if (rpg.loadFromStorage()) {
      AudioSeam.setVolume(rpg.settings.audioVolume);
      engineRef.current?.loadZone(rpg.world.zone, rpg.world.tppCoreResolved);
      engineRef.current?.buildWeaponViewmodel(rpg.player.currentWeapon);
    }
    setMode('playing');
  };

  const handleDialogueAction = (action: NonNullable<DialogueOption['action']>) => {
    const rpg = rpgRef.current;
    if (action === 'close') {
      setMode('playing');
      return;
    }
    if (action === 'open_shop') {
      setMode('shop');
      return;
    }
    if (action === 'start_main_quest') {
      rpg.markObjective('main_black_gate', 'talk_lesya');
      rpg.world.tppGateUnlocked = true;
      rpg.saveToStorage();
      AudioSeam.playUiBeep('quest');
      EventBus.emit('toast:message', {
        text: 'Маршрут відкрито! Йдіть до Боцмана Сані на пірс біля катера.',
        tone: 'green',
      });
      setMode('playing');
      return;
    }
    if (action === 'start_side_quest') {
      if (rpg.world.quests.side_obukhiv_parts.status === 'locked') {
        rpg.world.quests.side_obukhiv_parts.status = 'active';
      }
      rpg.saveToStorage();
      AudioSeam.playUiBeep('quest');
      EventBus.emit('toast:message', {
        text: 'Побічний квест «Запчастини з Обухова» активовано!',
        tone: 'cyan',
      });
      setMode('playing');
      return;
    }
    if (action === 'finish_side_quest') {
      rpg.completeQuest('side_obukhiv_parts');
      AudioSeam.playUiBeep('quest');
      setMode('playing');
      return;
    }
    if (action === 'travel_tpp') {
      setMode('playing');
      EventBus.emit('zone:requestTravel', { targetZone: 'trypillia_tpp' });
      return;
    }
    if (action === 'travel_kyiv') {
      setMode('playing');
      EventBus.emit('zone:requestTravel', { targetZone: 'kyiv_podil' });
      return;
    }
    if (action === 'core_stabilize' || action === 'core_extract') {
      rpg.world.tppCoreResolved = true;
      rpg.markObjective('main_black_gate', 'resolve_core');
      if (action === 'core_stabilize') {
        rpg.player.krb += 200;
        EventBus.emit('toast:message', {
          text: 'Ядро стабілізовано! Київ і Трипілля під захистом (+200 КРБ). Повертайтесь катером на Поділ.',
          tone: 'green',
        });
      } else {
        rpg.player.chips += 4;
        EventBus.emit('toast:message', {
          text: 'Резервний чип вилучено (+4 Мікросхеми)! Повертайтесь до Лесі на Поділ.',
          tone: 'cyan',
        });
      }
      AudioSeam.playUiBeep('quest');
      rpg.saveToStorage();
      setMode('playing');
      return;
    }
    if (action === 'finish_main_quest') {
      rpg.completeQuest('main_black_gate');
      AudioSeam.playUiBeep('quest');
      setMode('victory');
    }
  };

  const handleHackSuccess = () => {
    const rpg = rpgRef.current;
    if (!rpg.world.kardachiTerminalHacked) {
      rpg.world.kardachiTerminalHacked = true;
      rpg.player.krb += 85;
      rpg.player.chips += 1;
      rpg.markObjective('main_black_gate', 'hack_nivka');
      rpg.addXp(65);
      rpg.saveToStorage();
      EventBus.emit('toast:message', {
        text: 'Архів «ЕОМ Нивка-М» зламано! +85 КРБ, +1 Мікросхема',
        tone: 'green',
      });
    }
    setMode('playing');
  };

  const handleUpdateSettings = (next: Partial<DeviceSettings>) => {
    const rpg = rpgRef.current;
    rpg.settings = { ...rpg.settings, ...next };
    if (next.audioVolume !== undefined) {
      AudioSeam.setVolume(next.audioVolume);
    }
    if (next.gyroEnabled === false) {
      inputRef.current?.disableGyroscope();
    }
    rpg.saveToStorage();
    syncHudFromRpg();
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignored in restricted iframe
    }
  };

  const toggleMute = () => {
    AudioSeam.unlock();
    const next = !muted;
    setMuted(next);
    AudioSeam.setMuted(next);
  };

  const showTouchControls =
    mode === 'playing' && (hud.isTouchDevice || rpgRef.current.settings.forceTouchControls);

  const hpPct = Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100);
  const enPct = Math.round((hud.energy / Math.max(1, hud.maxEnergy)) * 100);
  const weaponColor = WEAPON_CATALOG[hud.currentWeapon].color;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090D12]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="absolute inset-0 z-0 h-full w-full" />

      {/* Subtle CSS CRT scanline finish in High CRT mode */}
      {rpgRef.current.settings.crtFilter === 'high' && (
        <div className="crt-overlay pointer-events-none absolute inset-0 z-10 opacity-45" />
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {mode !== 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
          {/* Compact Top Bar (< 12% Mobile Viewport Height) */}
          <header className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#090D12]/85 px-3 py-1.5">
            {/* HP & Energy */}
            <div className="flex items-center gap-3">
              <div className="w-24 sm:w-28">
                <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#FCA5A5]">
                  <span>HP</span>
                  <span>{hud.hp}</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div className="h-full bg-[#EF4444]" style={{ width: `${hpPct}%` }} />
                </div>
              </div>
              <div className="w-20 sm:w-24">
                <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#67E8F9]">
                  <span>ЕНГ</span>
                  <span>{hud.energy}</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div className="h-full bg-[#22D3EE]" style={{ width: `${enPct}%` }} />
                </div>
              </div>
            </div>

            {/* Zone & Quest Objective (Truncated cleanly) */}
            <div className="hidden min-w-0 flex-1 px-3 text-center md:block">
              <div className="font-display truncate text-xs font-bold tracking-wide text-[#FFB000]">
                {hud.zoneTitle}
              </div>
              <div className="truncate text-[11px] text-slate-300">
                {hud.activeQuestTitle}: {hud.activeObjectiveText}
              </div>
            </div>

            {/* Right Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  AudioSeam.playUiBeep('click');
                  setKpdTab('quests');
                  setMode('kpd');
                }}
                className="flex h-10 min-w-[48px] items-center justify-center rounded-md border border-[#FFB000]/50 bg-[#141C27] px-2.5 text-xs font-bold text-[#FFB000] active:scale-95"
              >
                КПК
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700 bg-[#141C27] text-slate-200 active:scale-95"
                aria-label="Звук"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setKpdTab('settings');
                  setMode('kpd');
                }}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700 bg-[#141C27] text-slate-200 active:scale-95"
                aria-label="Налаштування"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Mobile Compact Objective Strip */}
          <div className="mt-1.5 flex items-center justify-between px-1 md:hidden">
            <span className="truncate text-[11px] font-semibold text-[#FFB000]">
              {hud.zone === 'kyiv_podil' ? 'Поділ' : 'Трипільська ТЕЦ'} · {hud.activeObjectiveText}
            </span>
            <span className="font-mono-num ml-2 shrink-0 text-[11px] text-slate-400">
              {hud.krb} КРБ
            </span>
          </div>

          {/* Center Crosshair & Aim-Assist Target */}
          {mode === 'playing' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              {hud.targetLockedName && (
                <div className="mb-8">
                  <AimAssistBadge
                    targetName={hud.targetLockedName}
                    hpRatio={hud.targetLockedHpRatio}
                  />
                </div>
              )}
              <div className="relative flex items-center justify-center">
                <Crosshair
                  className="h-6 w-6 transition-transform duration-75"
                  style={{
                    color:
                      hitFlash === 'crit'
                        ? '#22D3EE'
                        : hitFlash === 'hit'
                          ? '#EF4444'
                          : hud.targetLockedName
                            ? '#FFB000'
                            : '#94A3B8',
                    transform: hitFlash !== 'none' ? 'scale(1.35)' : 'scale(1)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div className="pointer-events-none mx-auto mb-20 max-w-md rounded-lg border border-slate-700 bg-[#090D12]/90 px-4 py-2 text-center text-xs font-semibold text-[#33FF66] shadow-lg sm:mb-4">
              {toast.text}
            </div>
          )}

          {/* Context Interact Button (Appears near NPCs / Terminals / Boat / Core) */}
          {mode === 'playing' && hud.nearbyInteractable && (
            <div className="pointer-events-auto mb-24 flex justify-center sm:mb-6">
              <button
                type="button"
                onClick={handleInteract}
                className="flex min-h-[48px] items-center gap-2 rounded-lg border border-[#33FF66] bg-[#071A0F]/95 px-5 py-2.5 text-sm font-bold text-[#33FF66] shadow-xl active:scale-95"
              >
                <MessageSquare className="h-4 w-4" />
                <span>
                  {hud.nearbyInteractable.title} — {hud.nearbyInteractable.actionLabel}
                </span>
              </button>
            </div>
          )}

          {/* Desktop Bottom Weapon & Control Bar */}
          {!showTouchControls && (
            <footer className="flex items-end justify-between gap-4">
              <div className="rounded-lg border border-slate-800 bg-[#090D12]/85 px-3 py-2 text-xs text-slate-300">
                <span className="font-mono-num text-[#FFB000]">{hud.krb} КРБ</span>
                <span className="mx-2 text-slate-600">·</span>
                <span className="font-mono-num text-[#33FF66]">{hud.chips} Схем</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>[H] Зірочка ({hud.medkits})</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>[B] Батарея ({hud.batteries})</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>[1-3] Зброя · [Q] ЕМІ · [R] Перезар. · [Tab] КПК</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                {(['osa84', 'dniproM', 'tripolX'] as WeaponId[]).map((wid, i) => (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => EventBus.emit('weapon:switch', { weapon: wid })}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-bold ${
                      hud.currentWeapon === wid
                        ? 'border-[#FFB000] bg-[#1A2330] text-white'
                        : 'border-slate-800 bg-[#090D12]/80 text-slate-400'
                    }`}
                  >
                    [{i + 1}] {WEAPON_CATALOG[wid].name.split('«')[1]?.replace('»', '')}
                  </button>
                ))}

                <div className="rounded-lg border border-slate-800 bg-[#090D12]/90 px-3.5 py-1.5 text-right">
                  <div className="text-[11px] font-bold" style={{ color: weaponColor }}>
                    {WEAPON_CATALOG[hud.currentWeapon].name}
                  </div>
                  <div className="font-mono-num text-base font-bold text-slate-100">
                    {hud.reloading ? 'ПЕРЕЗАРЯДКА...' : `${hud.mag} / ${hud.reserve}`}
                  </div>
                </div>
              </div>
            </footer>
          )}

          {/* Mobile Ammo Badge when Touch Controls are active */}
          {showTouchControls && (
            <div className="pointer-events-none absolute top-20 right-3 text-right">
              <div className="font-mono-num text-sm font-bold" style={{ color: weaponColor }}>
                {hud.reloading ? 'ПЕРЕЗАР...' : `${hud.mag}/${hud.reserve}`}
              </div>
              {hud.radarBlipCount > 0 && (
                <div className="font-mono-num flex items-center justify-end gap-1 text-[11px] text-[#EF4444]">
                  <Compass className="h-3 w-3" />
                  <span>Цілей: {hud.radarBlipCount}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ANDROID TOUCH VIRTUAL STICKS */}
      {showTouchControls && inputRef.current && (
        <TouchControls
          input={inputRef.current}
          currentWeapon={hud.currentWeapon}
          medkits={hud.medkits}
          batteries={hud.batteries}
          reloading={hud.reloading}
        />
      )}

      {/* START / TITLE SCREEN */}
      {mode === 'menu' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#FFB000]/50 bg-[#090D12]/92 p-6 shadow-2xl">
            <div className="text-xs font-semibold tracking-wider text-[#33FF66]">
              КИЇВ · ПОДІЛ · ТРИПІЛЬСЬКА ТЕЦ
            </div>
            <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">
              СІТКА-86: КИЇВ / ТРИПІЛЛЯ
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              Український ретро-кіберпанк 1986–2026: лампові нейроінтерфейси «Електрон», радіоринок на Кардачах, нічний Дніпро та рейд на захоплену ТЕЦ в Обухівському районі.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              {hasSave && (
                <button
                  type="button"
                  onClick={continueGame}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#33FF66] px-5 text-sm font-bold text-[#090D12] hover:bg-[#5cff85] active:scale-[0.99]"
                >
                  Продовжити рейд
                </button>
              )}

              <button
                type="button"
                onClick={startNewGame}
                className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#FFB000] px-5 text-sm font-bold text-[#090D12] hover:bg-[#ffc333] active:scale-[0.99]"
              >
                {hasSave ? 'Новий рейд (Спочатку)' : 'Почати рейд'}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    AudioSeam.unlock();
                    setKpdTab('settings');
                    setMode('kpd');
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#121923] px-3 text-xs font-semibold text-slate-200 hover:border-[#22D3EE]"
                >
                  <Settings className="h-4 w-4 text-[#22D3EE]" />
                  <span>Android / Гіроскоп</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#121923] px-3 text-xs font-semibold text-slate-200 hover:border-[#FFB000]"
                >
                  <Maximize className="h-4 w-4 text-[#FFB000]" />
                  <span>На весь екран</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY OVERLAY */}
      {mode === 'victory' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#33FF66] bg-[#090D12] p-6 text-center">
            <div className="text-xs font-bold tracking-wider text-[#33FF66]">
              МІСІЮ ВИКОНАНО
            </div>
            <h2 className="font-display mt-1 text-2xl font-bold text-slate-100">
              Київська Сітка стабільна
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Трипільська ТЕЦ працює під контролем опору, а ядро «Прометей-89» більше не загрожує столиці. Ви можете вільно досліджувати Поділ і промзону далі.
            </p>
            <div className="font-mono-num mt-4 rounded-lg border border-slate-800 bg-[#121923] p-3 text-xs text-[#FFB000]">
              Рівень: {hud.level} · Карбованці: {hud.krb} КРБ · Знищено ворогів:{' '}
              {rpgRef.current.world.enemiesDefeated}
            </div>
            <button
              type="button"
              onClick={() => setMode('playing')}
              className="mt-5 flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#33FF66] text-sm font-bold text-[#090D12]"
            >
              Продовжити вільне дослідження
            </button>
          </div>
        </div>
      )}

      {/* MODALS */}
      {mode === 'dialogue' && (
        <DialogueModal
          rpg={rpgRef.current}
          npcId={activeNpcId}
          onAction={handleDialogueAction}
          onClose={() => setMode('playing')}
        />
      )}

      {mode === 'shop' && (
        <ShopModal
          rpg={rpgRef.current}
          onRefresh={syncHudFromRpg}
          onClose={() => setMode('playing')}
        />
      )}

      {mode === 'hack' && (
        <HackModal
          rpg={rpgRef.current}
          onSuccess={handleHackSuccess}
          onClose={() => setMode('playing')}
        />
      )}

      {mode === 'kpd' && (
        <KpdModal
          rpg={rpgRef.current}
          initialTab={kpdTab}
          onUpdateSettings={handleUpdateSettings}
          onEnableGyro={() => inputRef.current?.enableGyroscope() ?? Promise.resolve(false)}
          onRestartGame={startNewGame}
          onRefresh={syncHudFromRpg}
          onClose={() => setMode(prevModeRef.current === 'menu' ? 'menu' : 'playing')}
        />
      )}
    </div>
  );
}
