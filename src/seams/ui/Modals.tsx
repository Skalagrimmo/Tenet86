// === SEAM: UI — MODALS (DIALOGUE, SHOP, HACKING, KPD, SETTINGS) ===
// Усі модальні вікна у стилі українського кіберпанку 80-х–сьогодення (без backdrop-blur над WebGL).

import React, { useEffect, useState } from 'react';
import { Check, Cpu, Download, Shield, Sliders, Terminal, Volume2, X } from 'lucide-react';
import { AudioSeam } from '../audio';
import {
  IMPLANT_CATALOG,
  WEAPON_CATALOG,
  type AttributeKey,
  type DeviceSettings,
} from '../contracts';
import type { DialogueOption, RpgSeam } from '../rpg';

const ATTR_LABELS: Record<AttributeKey, { title: string; desc: string }> = {
  zalizo: { title: 'Залізо', desc: 'Макс. HP та шкода стрілецької зброї' },
  sitka: { title: 'Сітка', desc: 'Енергія костюма та потужність ЕМІ-дуги' },
  reaktsia: { title: 'Реакція', desc: 'Автодоводка прицілу на смартфоні й точність' },
  stalker: { title: 'Сталкер', desc: 'Швидкість руху та швидке перезаряджання' },
};

/* ---------- 1. DIALOGUE MODAL ---------- */
export const DialogueModal: React.FC<{
  rpg: RpgSeam;
  npcId: string;
  onAction: (action: NonNullable<DialogueOption['action']>) => void;
  onClose: () => void;
}> = ({ rpg, npcId, onAction, onClose }) => {
  const tree = rpg.getDialogueTree(npcId);
  const [nodeId, setNodeId] = useState('root');
  const node = tree[nodeId] || tree.root;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-6">
      <div className="w-full max-w-xl rounded-xl border border-[#FFB000]/45 bg-[#0D131B] p-5 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#FFB000]">{node.speaker}</h2>
            <p className="text-xs text-slate-400">{node.role}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
            aria-label="Закрити"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-slate-200 sm:text-base">{node.text}</p>

        <div className="flex flex-col gap-2">
          {node.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                AudioSeam.playUiBeep('click');
                if (opt.nextNodeId) {
                  setNodeId(opt.nextNodeId);
                } else if (opt.action) {
                  onAction(opt.action);
                }
              }}
              className="flex min-h-[46px] w-full items-center justify-between rounded-lg border border-slate-700 bg-[#141C27] px-4 py-2.5 text-left text-sm font-medium text-slate-100 transition-colors hover:border-[#33FF66] hover:bg-[#192432] active:scale-[0.99]"
            >
              <span>{opt.label}</span>
              <span className="font-mono-num ml-3 text-xs text-[#FFB000]">[{idx + 1}]</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------- 2. KARDACHI CYBERWARE SHOP MODAL ---------- */
export const ShopModal: React.FC<{
  rpg: RpgSeam;
  onRefresh: () => void;
  onClose: () => void;
}> = ({ rpg, onRefresh, onClose }) => {
  const [notice, setNotice] = useState<string | null>(null);

  const handleBuyImplant = (id: string) => {
    const res = rpg.buyImplant(id);
    if (res.ok) {
      AudioSeam.playUiBeep('pickup');
      setNotice('Імплант успішно вшито в нейрошину!');
    } else {
      AudioSeam.playUiBeep('error');
      setNotice(res.reason || 'Помилка покупки');
    }
    onRefresh();
  };

  const handleBuySupply = (kind: 'medkit' | 'battery' | 'ammo') => {
    const res = rpg.buySupply(kind);
    if (res.ok) {
      AudioSeam.playUiBeep('pickup');
      setNotice('Придбано! Товар додано до рюкзака.');
    } else {
      AudioSeam.playUiBeep('error');
      setNotice(res.reason || 'Не вистачає КРБ');
    }
    onRefresh();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[#FFB000]/50 bg-[#0D131B] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#FFB000]">
              Радіоринок «Кардачі 24/7»
            </h2>
            <p className="font-mono-num text-xs text-slate-300">
              Баланс: {rpg.player.krb} КРБ · {rpg.player.chips} Мікросхем
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {notice && (
          <div className="mb-3 rounded-lg border border-[#33FF66]/40 bg-[#0A2216] px-3 py-2 text-xs text-[#33FF66]">
            {notice}
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-400">
              КІБЕР-ІМПЛАНТИ (ПАЙКА НА МІСЦІ)
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {IMPLANT_CATALOG.map((imp) => {
                const owned = rpg.player.implants.includes(imp.id);
                return (
                  <div
                    key={imp.id}
                    className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#121923] p-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-100">{imp.name}</div>
                      <div className="mt-0.5 text-[11px] text-[#FFB000]">{imp.origin80s}</div>
                      <p className="mt-1.5 text-xs text-slate-300">{imp.description}</p>
                      <div className="mt-1.5 text-xs font-semibold text-[#33FF66]">
                        {imp.effectNote}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={owned}
                      onClick={() => handleBuyImplant(imp.id)}
                      className={`mt-3 flex min-h-[44px] w-full items-center justify-center rounded-lg text-xs font-bold ${
                        owned
                          ? 'bg-slate-800 text-slate-500'
                          : 'bg-[#FFB000] text-[#090D12] hover:bg-[#ffc333] active:scale-[0.98]'
                      }`}
                    >
                      {owned ? 'Встановлено' : `${imp.costKrb} КРБ · ${imp.costChips} Схем`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-400">
              ВИТРАТНИКИ ТА НАБОЇ
            </h3>
            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleBuySupply('medkit')}
                className="flex min-h-[52px] flex-col items-start justify-center rounded-lg border border-slate-700 bg-[#121923] px-3 py-2 text-left hover:border-[#EF4444]"
              >
                <span className="text-xs font-bold text-slate-100">«Зірочка-Х» (+48 HP)</span>
                <span className="font-mono-num text-[11px] text-[#FFB000]">40 КРБ</span>
              </button>
              <button
                type="button"
                onClick={() => handleBuySupply('battery')}
                className="flex min-h-[52px] flex-col items-start justify-center rounded-lg border border-slate-700 bg-[#121923] px-3 py-2 text-left hover:border-[#22D3EE]"
              >
                <span className="text-xs font-bold text-slate-100">Батарея-373 (+45 ЕНГ)</span>
                <span className="font-mono-num text-[11px] text-[#FFB000]">35 КРБ</span>
              </button>
              <button
                type="button"
                onClick={() => handleBuySupply('ammo')}
                className="flex min-h-[52px] flex-col items-start justify-center rounded-lg border border-slate-700 bg-[#121923] px-3 py-2 text-left hover:border-[#33FF66]"
              >
                <span className="text-xs font-bold text-slate-100">Набір набоїв (Усі стволи)</span>
                <span className="font-mono-num text-[11px] text-[#FFB000]">30 КРБ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------- 3. TERMINAL HACKING MODAL («ЕОМ НИВКА-М») ---------- */
export const HackModal: React.FC<{
  rpg: RpgSeam;
  onSuccess: () => void;
  onClose: () => void;
}> = ({ rpg, onSuccess, onClose }) => {
  const [cursor, setCursor] = useState(10);
  const [stage, setStage] = useState(1);
  const [msg, setMsg] = useState('Влуч у зелений сектор синхронізації (Рівень 1/3)');
  const targetStart = stage === 1 ? 35 : stage === 2 ? 48 : 28;
  const targetWidth = Math.max(14, 24 - rpg.player.attributes.sitka * 1.5 + rpg.player.attributes.sitka * 2.5);

  useEffect(() => {
    let pos = 5;
    let dir = 1;
    const speed = 1.4 + stage * 0.55;
    const id = window.setInterval(() => {
      pos += dir * speed;
      if (pos >= 95) {
        pos = 95;
        dir = -1;
      } else if (pos <= 5) {
        pos = 5;
        dir = 1;
      }
      setCursor(pos);
    }, 22);
    return () => window.clearInterval(id);
  }, [stage]);

  const handleTap = () => {
    if (cursor >= targetStart && cursor <= targetStart + targetWidth) {
      AudioSeam.playUiBeep('pickup');
      if (stage >= 3) {
        onSuccess();
      } else {
        setStage((s) => s + 1);
        setMsg(`Сектор ${stage} відкрито! Злам рівня ${stage + 1}/3...`);
      }
    } else {
      AudioSeam.playUiBeep('error');
      setMsg('Збій фази! Спробуй зловити зелений діапазон.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#33FF66]/60 bg-[#05120A] p-5 text-[#33FF66]">
        <div className="mb-3 flex items-center justify-between border-b border-[#33FF66]/30 pb-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5" />
            <h2 className="font-mono-num text-base font-bold">ЕОМ «НИВКА-М» // АРХІВ-86</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded border border-[#33FF66]/40 hover:bg-[#33FF66]/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 space-y-1.5 rounded border border-[#33FF66]/25 bg-black/50 p-3 font-mono-num text-xs leading-relaxed text-[#86EFAC]">
          <div>[1986-05] Інститут кібернетики, Київ: проєкт балансира «Прометей-89».</div>
          <div>[1994-11] Нелегальне копіювання прошивки на радіоринку Кардачі.</div>
          <div>[2026-12] ТРИВОГА: «Синдикат Тіні» підключився до шин Трипільської ТЕЦ!</div>
        </div>

        <p className="mb-3 text-xs font-semibold text-[#FFB000]">{msg}</p>

        <div className="relative mb-5 h-10 w-full overflow-hidden rounded border border-[#33FF66]/50 bg-[#020804]">
          <div
            className="absolute top-0 bottom-0 bg-[#33FF66]/30"
            style={{ left: `${targetStart}%`, width: `${targetWidth}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-1.5 bg-[#FFB000]"
            style={{ left: `${cursor}%` }}
          />
        </div>

        <button
          type="button"
          onClick={handleTap}
          className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#33FF66] text-sm font-bold text-[#05120A] active:scale-[0.98]"
        >
          ФІКСУВАТИ ЧАСТОТУ (ЕТАП {stage}/3)
        </button>
      </div>
    </div>
  );
};

/* ---------- 4. KPD («ЕЛЕКТРОН») & SETTINGS MODAL ---------- */
export const KpdModal: React.FC<{
  rpg: RpgSeam;
  initialTab?: 'quests' | 'stats' | 'settings';
  onUpdateSettings: (next: Partial<DeviceSettings>) => void;
  onEnableGyro: () => Promise<boolean>;
  onRestartGame: () => void;
  onRefresh: () => void;
  onClose: () => void;
}> = ({
  rpg,
  initialTab = 'quests',
  onUpdateSettings,
  onEnableGyro,
  onRestartGame,
  onRefresh,
  onClose,
}) => {
  const [tab, setTab] = useState<'quests' | 'stats' | 'settings'>(initialTab);
  const [gyroStatus, setGyroStatus] = useState<string>('');

  const handleExportSave = () => {
    const data = JSON.stringify(
      { player: rpg.player, world: rpg.world, settings: rpg.settings },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitka86_kyiv_save.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-700 bg-[#0D131B] p-4 sm:p-5">
        {/* Header */}
        <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-100">
              КПК «Електрон-92»
            </h2>
            <p className="font-mono-num text-xs text-[#FFB000]">
              Рівень {rpg.player.level} · XP {rpg.player.xp}/{rpg.player.xpNext} · {rpg.player.krb} КРБ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-lg bg-[#090D12] p-1">
          <button
            type="button"
            onClick={() => setTab('quests')}
            className={`min-h-[42px] rounded-md text-xs font-bold transition-colors ${
              tab === 'quests' ? 'bg-[#FFB000] text-[#090D12]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Квести
          </button>
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`min-h-[42px] rounded-md text-xs font-bold transition-colors ${
              tab === 'stats' ? 'bg-[#33FF66] text-[#090D12]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Параметри ({rpg.player.skillPoints})
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`min-h-[42px] rounded-md text-xs font-bold transition-colors ${
              tab === 'settings' ? 'bg-[#22D3EE] text-[#090D12]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Android / Система
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto pr-1">
          {tab === 'quests' && (
            <div className="space-y-3">
              {Object.values(rpg.world.quests).map((q) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-800 bg-[#121923] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#FFB000]">{q.title}</h3>
                    <span className="font-mono-num text-xs text-slate-400">
                      {q.status === 'completed'
                        ? 'Виконано'
                        : q.status === 'active'
                          ? 'Активний'
                          : 'Заблоковано'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{q.description}</p>
                  <div className="mt-2.5 space-y-1">
                    {q.objectives.map((o) => (
                      <div
                        key={o.id}
                        className={`flex items-center gap-2 text-xs ${
                          o.done ? 'text-[#33FF66] line-through' : 'text-slate-200'
                        }`}
                      >
                        <Check className={`h-3.5 w-3.5 shrink-0 ${o.done ? 'opacity-100' : 'opacity-25'}`} />
                        <span>{o.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'stats' && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(Object.keys(ATTR_LABELS) as AttributeKey[]).map((key) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#121923] p-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-100">
                        {ATTR_LABELS[key].title}:{' '}
                        <span className="font-mono-num text-[#33FF66]">
                          {rpg.player.attributes[key]}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">{ATTR_LABELS[key].desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={rpg.player.skillPoints <= 0}
                      onClick={() => {
                        rpg.upgradeAttribute(key);
                        AudioSeam.playUiBeep('pickup');
                        onRefresh();
                      }}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                        rpg.player.skillPoints > 0
                          ? 'bg-[#33FF66] text-[#090D12]'
                          : 'bg-slate-800 text-slate-600'
                      }`}
                    >
                      +1
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold text-slate-400">АРСЕНАЛ СТАЛКЕРА</h4>
                <div className="grid gap-2 sm:grid-cols-3">
                  {Object.values(WEAPON_CATALOG).map((w) => (
                    <div key={w.id} className="rounded-lg border border-slate-800 bg-[#121923] p-2.5">
                      <div className="text-xs font-bold" style={{ color: w.color }}>
                        {w.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{w.subtitle}</div>
                      <div className="font-mono-num mt-1 text-xs text-slate-200">
                        Набої: {rpg.player.ammo[w.id].mag} / {rpg.player.ammo[w.id].reserve}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block rounded-lg border border-slate-800 bg-[#121923] p-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Sliders className="h-3.5 w-3.5 text-[#FFB000]" />
                      Чутливість огляду
                    </span>
                    <span className="font-mono-num">{rpg.settings.touchSensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="2.0"
                    step="0.1"
                    value={rpg.settings.touchSensitivity}
                    onChange={(e) => onUpdateSettings({ touchSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#FFB000]"
                  />
                </label>

                <label className="block rounded-lg border border-slate-800 bg-[#121923] p-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5 text-[#33FF66]" />
                      Автодоводка прицілу
                    </span>
                    <span className="font-mono-num">
                      {Math.round(rpg.settings.aimAssistStrength * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={rpg.settings.aimAssistStrength}
                    onChange={(e) => onUpdateSettings({ aimAssistStrength: Number(e.target.value) })}
                    className="w-full accent-[#33FF66]"
                  />
                </label>

                <label className="block rounded-lg border border-slate-800 bg-[#121923] p-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#22D3EE]" />
                      Гучність синтезатора
                    </span>
                    <span className="font-mono-num">
                      {Math.round(rpg.settings.audioVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={rpg.settings.audioVolume}
                    onChange={(e) => onUpdateSettings({ audioVolume: Number(e.target.value) })}
                    className="w-full accent-[#22D3EE]"
                  />
                </label>

                <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#121923] p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <Cpu className="h-3.5 w-3.5 text-[#22D3EE]" />
                      Гіроскоп смартфона
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!rpg.settings.gyroEnabled) {
                          const ok = await onEnableGyro();
                          onUpdateSettings({ gyroEnabled: ok });
                          setGyroStatus(ok ? 'Гіроскоп увімкнено' : 'Датчик недоступний у цьому браузері');
                        } else {
                          onUpdateSettings({ gyroEnabled: false });
                          setGyroStatus('Гіроскоп вимкнено');
                        }
                      }}
                      className={`min-h-[38px] rounded px-3 text-xs font-bold ${
                        rpg.settings.gyroEnabled
                          ? 'bg-[#22D3EE] text-[#090D12]'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {rpg.settings.gyroEnabled ? 'Увімкнено' : 'Увімкнути'}
                    </button>
                  </div>
                  {gyroStatus && <p className="mt-1 text-[11px] text-slate-400">{gyroStatus}</p>}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      crtFilter: rpg.settings.crtFilter === 'high' ? 'eco' : 'high',
                    })
                  }
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#121923] px-3.5 text-xs font-semibold text-slate-200"
                >
                  Режим CRT-шейдера: {rpg.settings.crtFilter === 'high' ? 'Ретро CRT' : 'Еко (Android 60 FPS)'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ forceTouchControls: !rpg.settings.forceTouchControls })
                  }
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#121923] px-3.5 text-xs font-semibold text-slate-200"
                >
                  Екранні стіки: {rpg.settings.forceTouchControls ? 'Завжди' : 'Авто (Touch)'}
                </button>

                <button
                  type="button"
                  onClick={handleExportSave}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121923] px-3.5 text-xs font-semibold text-[#33FF66]"
                >
                  <Download className="h-4 w-4" />
                  Експорт збереження
                </button>

                <button
                  type="button"
                  onClick={onRestartGame}
                  className="min-h-[44px] rounded-lg border border-[#EF4444]/50 bg-[#251014] px-3.5 text-xs font-semibold text-[#FCA5A5]"
                >
                  Почати спочатку
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
