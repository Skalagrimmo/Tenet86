// === SEAM: CONTRACTS & EVENT BUS ===
// Ізольований контракт між усіма підсистемами гри «СІТКА-86: Київ / Трипілля».
// Жоден модуль не звертається до внутрішньої реалізації іншого напряму — лише через ці типи й події.

export type ZoneId = 'kyiv_podil' | 'trypillia_tpp';

export type WeaponId = 'osa84' | 'dniproM' | 'tripolX';

export type AttributeKey = 'zalizo' | 'sitka' | 'reaktsia' | 'stalker';

export type GameMode = 'menu' | 'playing' | 'paused' | 'dialogue' | 'shop' | 'hack' | 'kpd' | 'settings' | 'victory';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  subtitle: string;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number;
  range: number;
  energyCost: number;
  isEmp: boolean;
  spread: number;
  color: string;
}

export interface ImplantSpec {
  id: string;
  name: string;
  origin80s: string;
  description: string;
  costKrb: number;
  costChips: number;
  statBoost: Partial<Record<AttributeKey, number>>;
  effectNote: string;
}

export interface QuestObjective {
  id: string;
  text: string;
  done: boolean;
}

export interface QuestState {
  id: string;
  title: string;
  giver: string;
  zone: ZoneId;
  description: string;
  status: 'locked' | 'active' | 'completed';
  objectives: QuestObjective[];
  rewardKrb: number;
  rewardXp: number;
}

export interface PlayerProfile {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  level: number;
  xp: number;
  xpNext: number;
  skillPoints: number;
  krb: number; // Купоно-карбованці
  chips: number; // Мікросхеми «Електрон»
  medkits: number; // Бальзам «Зірочка-Х»
  batteries: number; // Батарея-373
  attributes: Record<AttributeKey, number>;
  implants: string[];
  weaponsUnlocked: WeaponId[];
  currentWeapon: WeaponId;
  ammo: Record<WeaponId, { mag: number; reserve: number }>;
}

export interface WorldProgress {
  zone: ZoneId;
  quests: Record<string, QuestState>;
  flags: Record<string, boolean>;
  kardachiTerminalHacked: boolean;
  tppGateUnlocked: boolean;
  tppCoreResolved: boolean;
  enemiesDefeated: number;
}

export interface DeviceSettings {
  touchSensitivity: number; // 0.4 - 2.0
  aimAssistStrength: number; // 0 - 1.0
  gyroEnabled: boolean;
  gyroSensitivity: number; // 0.3 - 2.0
  crtFilter: 'high' | 'eco'; // 'eco' skips multi-pass CRT on low-end Android
  audioVolume: number; // 0 - 1
  forceTouchControls: boolean; // Show virtual sticks even on desktop for testing
}

export interface SavePayload {
  version: number;
  savedAt: string;
  player: PlayerProfile;
  world: WorldProgress;
  settings: DeviceSettings;
}

export interface InteractablePrompt {
  id: string;
  kind: 'npc' | 'terminal' | 'portal' | 'loot' | 'core';
  title: string;
  actionLabel: string;
  distance: number;
}

export interface FloatingDamage {
  id: number;
  text: string;
  color: string;
  isCrit: boolean;
  timestamp: number;
}

export interface HudSnapshot {
  zone: ZoneId;
  zoneTitle: string;
  zoneSubtitle: string;
  mode: GameMode;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  krb: number;
  chips: number;
  medkits: number;
  batteries: number;
  level: number;
  currentWeapon: WeaponId;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  activeQuestTitle: string;
  activeObjectiveText: string;
  nearbyInteractable: InteractablePrompt | null;
  targetLockedName: string | null;
  targetLockedHpRatio: number;
  radarBlipCount: number;
  fps: number;
  pointerLocked: boolean;
  isTouchDevice: boolean;
  gyroActive: boolean;
}

export type SeamEvents = {
  'hud:update': HudSnapshot;
  'toast:message': { text: string; tone: 'amber' | 'green' | 'cyan' | 'red' };
  'combat:hitMarker': { crit: boolean; emp: boolean; killed: boolean };
  'combat:playerDamaged': { amount: number };
  'interact:trigger': { id: string; kind: InteractablePrompt['kind'] };
  'zone:requestTravel': { targetZone: ZoneId };
  'zone:changed': { zone: ZoneId };
  'weapon:switch': { weapon: WeaponId };
  'player:useMedkit': undefined;
  'player:useBattery': undefined;
  'player:reload': undefined;
  'mode:change': { mode: GameMode };
  'dialogue:open': { npcId: string };
  'hack:open': { terminalId: string };
  'rpg:sync': undefined;
};

type Listener<T> = (payload: T) => void;

class SeamEventBusImpl {
  private listeners = new Map<keyof SeamEvents, Set<Listener<unknown>>>();

  on<K extends keyof SeamEvents>(event: K, fn: Listener<SeamEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<unknown>);
    return () => this.off(event, fn);
  }

  off<K extends keyof SeamEvents>(event: K, fn: Listener<SeamEvents[K]>): void {
    this.listeners.get(event)?.delete(fn as Listener<unknown>);
  }

  emit<K extends keyof SeamEvents>(
    event: K,
    ...args: SeamEvents[K] extends undefined ? [] : [SeamEvents[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as SeamEvents[K];
    set.forEach((fn) => (fn as Listener<SeamEvents[K]>)(payload));
  }
}

export const EventBus = new SeamEventBusImpl();

export const WEAPON_CATALOG: Record<WeaponId, WeaponSpec> = {
  osa84: {
    id: 'osa84',
    name: 'ПМ-Кібер «Оса-84»',
    subtitle: 'Смарт-пістолет · 9мм ПМ-М',
    damage: 24,
    fireRate: 4.5,
    magSize: 12,
    reloadTime: 1.05,
    range: 46,
    energyCost: 0,
    isEmp: false,
    spread: 0.008,
    color: '#FFB000',
  },
  dniproM: {
    id: 'dniproM',
    name: 'Карабін «Дніпро-М»',
    subtitle: 'Мідно-рейковий автомат',
    damage: 19,
    fireRate: 8.5,
    magSize: 28,
    reloadTime: 1.45,
    range: 62,
    energyCost: 1,
    isEmp: false,
    spread: 0.018,
    color: '#33FF66',
  },
  tripolX: {
    id: 'tripolX',
    name: 'Розрядник «Тріполь-Х»',
    subtitle: 'ЕМІ-дуга · Знищує щити',
    damage: 38,
    fireRate: 2.1,
    magSize: 8,
    reloadTime: 1.6,
    range: 38,
    energyCost: 8,
    isEmp: true,
    spread: 0.004,
    color: '#22D3EE',
  },
};

export const IMPLANT_CATALOG: ImplantSpec[] = [
  {
    id: 'oko_kardachi',
    name: 'Кібер-Око «Каштан-2»',
    origin80s: 'ОПЗ «Арсенал», 1988 (перепрошито на Кардачах)',
    description: 'Розширює конус магнітної автодоводки прицілу та підсвічує слабкі вузли техніки.',
    costKrb: 120,
    costChips: 1,
    statBoost: { reaktsia: 2 },
    effectNote: '+2 Реакція · Сильніша автодоводка',
  },
  {
    id: 'kozhuh_dnipro',
    name: 'Термо-Кожух «Славутич»',
    origin80s: 'КБ ім. Антонова, титановий композит 1991',
    description: 'Армована підшкірна сітка, що підвищує максимальне здоров’я та гасить опіки дуги.',
    costKrb: 160,
    costChips: 2,
    statBoost: { zalizo: 2 },
    effectNote: '+2 Залізо · +30 Макс. HP',
  },
  {
    id: 'pamyat_elektron',
    name: 'Співпроцесор «Нивка-64К»',
    origin80s: 'Інститут кібернетики АН УРСР, 1986',
    description: 'Збільшує буфер енергії костюма для розрядника «Тріполь-Х» та полегшує злам ЕОМ.',
    costKrb: 140,
    costChips: 2,
    statBoost: { sitka: 2 },
    effectNote: '+2 Сітка · +25 Макс. Енергії',
  },
  {
    id: 'privid_obukhiv',
    name: 'Сервопривід «Таврія-Спорт»',
    origin80s: 'ЗАЗ-Мелітополь, модифікація 1997',
    description: 'Підсилює гідравліку ніг: вища швидкість бігу, менше часу на перезарядку.',
    costKrb: 180,
    costChips: 2,
    statBoost: { stalker: 2 },
    effectNote: '+2 Сталкер · +15% Швидкість',
  },
];
