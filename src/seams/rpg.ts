// === SEAM: RPG & NARRATIVE ===
// Стан гравця, система квестів, гіллясті діалоги 80–90-х, магазин Кардачі,
// імпланти, міні-гра зламу «ЕОМ Нивка-М» та збереження в localStorage.

import {
  EventBus,
  IMPLANT_CATALOG,
  WEAPON_CATALOG,
  type AttributeKey,
  type DeviceSettings,
  type PlayerProfile,
  type QuestState,
  type SavePayload,
  type WeaponId,
  type WorldProgress,
} from './contracts';

const STORAGE_KEY = 'sitka86_kyiv_save_v1';

export interface DialogueOption {
  label: string;
  nextNodeId?: string;
  action?:
    | 'close'
    | 'open_shop'
    | 'travel_tpp'
    | 'travel_kyiv'
    | 'start_main_quest'
    | 'start_side_quest'
    | 'finish_side_quest'
    | 'finish_main_quest'
    | 'core_stabilize'
    | 'core_extract';
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  options: DialogueOption[];
}

export function createInitialPlayer(): PlayerProfile {
  return {
    hp: 100,
    maxHp: 100,
    energy: 80,
    maxEnergy: 80,
    level: 1,
    xp: 0,
    xpNext: 120,
    skillPoints: 1,
    krb: 140,
    chips: 1,
    medkits: 2,
    batteries: 2,
    attributes: {
      zalizo: 2,
      sitka: 2,
      reaktsia: 2,
      stalker: 2,
    },
    implants: [],
    weaponsUnlocked: ['osa84', 'dniproM', 'tripolX'],
    currentWeapon: 'osa84',
    ammo: {
      osa84: { mag: 12, reserve: 60 },
      dniproM: { mag: 28, reserve: 112 },
      tripolX: { mag: 8, reserve: 32 },
    },
  };
}

export function createInitialWorld(): WorldProgress {
  const quests: Record<string, QuestState> = {
    main_black_gate: {
      id: 'main_black_gate',
      title: 'Чорна Заслінка',
      giver: 'Леся «Іскра»',
      zone: 'kyiv_podil',
      description:
        '«Синдикат Тіні» глушить фідер Трипільської ТЕЦ та хоче вирвати нейроядро 1989 року «Прометей-89». Поговори з Лесею, підготуйся на Кардачах та рушай катером до Обухова.',
      status: 'active',
      objectives: [
        { id: 'talk_lesya', text: 'Отримати координати у Лесі «Іскри» на Подолі', done: false },
        { id: 'hack_nivka', text: 'Зламати архів «ЕОМ Нивка-М» або взяти наказ напряму', done: false },
        { id: 'reach_tpp', text: 'Дістатись катером Боцмана Сані до Трипільської ТЕЦ', done: false },
        { id: 'defeat_golem', text: 'Знешкодити «Енерго-Голема» біля Блоку №3', done: false },
        { id: 'resolve_core', text: 'Синхронізувати ядро «Прометей-89»', done: false },
      ],
      rewardKrb: 350,
      rewardXp: 250,
    },
    side_obukhiv_parts: {
      id: 'side_obukhiv_parts',
      title: 'Запчастини з Обухова',
      giver: 'Боцман Саня',
      zone: 'trypillia_tpp',
      description:
        'Для катера «Ракета-87» треба мідні релейні мікросхеми з промзони Трипільської ТЕЦ (біля західних трансформаторів).',
      status: 'locked',
      objectives: [
        { id: 'collect_parts', text: 'Знайти контейнер із мікросхемами на ТЕЦ', done: false },
        { id: 'return_parts', text: 'Доповісти Боцману Сані на набережній', done: false },
      ],
      rewardKrb: 160,
      rewardXp: 120,
    },
  };

  return {
    zone: 'kyiv_podil',
    quests,
    flags: {},
    kardachiTerminalHacked: false,
    tppGateUnlocked: false,
    tppCoreResolved: false,
    enemiesDefeated: 0,
  };
}

export function createDefaultSettings(): DeviceSettings {
  return {
    touchSensitivity: 1.0,
    aimAssistStrength: 0.85,
    gyroEnabled: false,
    gyroSensitivity: 1.0,
    crtFilter: 'high',
    audioVolume: 0.65,
    forceTouchControls: false,
  };
}

export class RpgSeam {
  public player: PlayerProfile;
  public world: WorldProgress;
  public settings: DeviceSettings;
  public reloading = false;
  private reloadTimer: number | null = null;

  constructor() {
    this.player = createInitialPlayer();
    this.world = createInitialWorld();
    this.settings = createDefaultSettings();
  }

  hasSavedGame(): boolean {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  }

  saveToStorage(): void {
    try {
      const payload: SavePayload = {
        version: 1,
        savedAt: new Date().toISOString(),
        player: this.player,
        world: this.world,
        settings: this.settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadFromStorage(): boolean {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as SavePayload;
      if (!parsed.player || !parsed.world) return false;
      this.player = parsed.player;
      this.world = parsed.world;
      this.settings = { ...createDefaultSettings(), ...parsed.settings };
      return true;
    } catch {
      return false;
    }
  }

  resetNewGame(): void {
    this.player = createInitialPlayer();
    this.world = createInitialWorld();
    this.reloading = false;
    this.saveToStorage();
  }

  getDerivedStats() {
    const { zalizo, sitka, reaktsia, stalker } = this.player.attributes;
    return {
      maxHp: 80 + zalizo * 12,
      maxEnergy: 60 + sitka * 12,
      damageMult: 1 + (zalizo - 2) * 0.08 + (reaktsia - 2) * 0.06,
      empMult: 1 + (sitka - 2) * 0.14,
      aimAssistBonus: Math.max(0, reaktsia - 1),
      speedMult: 1 + (stalker - 2) * 0.07,
    };
  }

  upgradeAttribute(attr: AttributeKey): boolean {
    if (this.player.skillPoints <= 0) return false;
    this.player.skillPoints -= 1;
    this.player.attributes[attr] += 1;
    const derived = this.getDerivedStats();
    this.player.maxHp = derived.maxHp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 12);
    this.player.maxEnergy = derived.maxEnergy;
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 12);
    this.saveToStorage();
    EventBus.emit('rpg:sync');
    return true;
  }

  buyImplant(implantId: string): { ok: boolean; reason?: string } {
    if (this.player.implants.includes(implantId)) {
      return { ok: false, reason: 'Імплант уже вшитий.' };
    }
    const spec = IMPLANT_CATALOG.find((i) => i.id === implantId);
    if (!spec) return { ok: false, reason: 'Невідома деталь.' };
    if (this.player.krb < spec.costKrb || this.player.chips < spec.costChips) {
      return { ok: false, reason: 'Малувато карбованців або мікросхем.' };
    }

    this.player.krb -= spec.costKrb;
    this.player.chips -= spec.costChips;
    this.player.implants.push(implantId);
    (Object.keys(spec.statBoost) as AttributeKey[]).forEach((k) => {
      this.player.attributes[k] += spec.statBoost[k] ?? 0;
    });
    const derived = this.getDerivedStats();
    this.player.maxHp = derived.maxHp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
    this.player.maxEnergy = derived.maxEnergy;
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 25);

    this.saveToStorage();
    EventBus.emit('rpg:sync');
    return { ok: true };
  }

  buySupply(kind: 'medkit' | 'battery' | 'ammo'): { ok: boolean; reason?: string } {
    const price = kind === 'medkit' ? 40 : kind === 'battery' ? 35 : 30;
    if (this.player.krb < price) {
      return { ok: false, reason: 'Бракує купоно-карбованців.' };
    }
    this.player.krb -= price;
    if (kind === 'medkit') this.player.medkits += 1;
    if (kind === 'battery') this.player.batteries += 1;
    if (kind === 'ammo') {
      this.player.ammo.osa84.reserve += 24;
      this.player.ammo.dniproM.reserve += 42;
      this.player.ammo.tripolX.reserve += 8;
    }
    this.saveToStorage();
    EventBus.emit('rpg:sync');
    return { ok: true };
  }

  useMedkit(): boolean {
    if (this.player.medkits <= 0 || this.player.hp >= this.player.maxHp) return false;
    this.player.medkits -= 1;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 48);
    EventBus.emit('toast:message', { text: 'Застосовано «Зірочка-Х»: +48 HP', tone: 'green' });
    EventBus.emit('rpg:sync');
    return true;
  }

  useBattery(): boolean {
    if (this.player.batteries <= 0 || this.player.energy >= this.player.maxEnergy) return false;
    this.player.batteries -= 1;
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 45);
    EventBus.emit('toast:message', { text: 'Батарея-373: +45 Енергії костюма', tone: 'cyan' });
    EventBus.emit('rpg:sync');
    return true;
  }

  consumeShot(weapon: WeaponId, energyCost: number): boolean {
    const ammo = this.player.ammo[weapon];
    if (this.reloading) return false;
    if (ammo.mag <= 0) {
      this.startReload();
      return false;
    }
    if (this.player.energy < energyCost) {
      EventBus.emit('toast:message', { text: 'Розряджена батарея! Натисніть [Батарея] або змініть ствол', tone: 'amber' });
      return false;
    }
    ammo.mag -= 1;
    this.player.energy -= energyCost;
    if (ammo.mag === 0 && ammo.reserve > 0) {
      this.startReload();
    }
    return true;
  }

  startReload(): void {
    if (this.reloading) return;
    const w = this.player.currentWeapon;
    const spec = WEAPON_CATALOG[w];
    const ammo = this.player.ammo[w];
    if (ammo.mag >= spec.magSize || ammo.reserve <= 0) return;

    this.reloading = true;
    const speedFactor = Math.max(0.6, 1 - (this.player.attributes.stalker - 2) * 0.08);
    const delayMs = Math.round(spec.reloadTime * speedFactor * 1000);

    if (this.reloadTimer) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      const needed = spec.magSize - ammo.mag;
      const take = Math.min(needed, ammo.reserve);
      ammo.mag += take;
      ammo.reserve -= take;
      this.reloading = false;
      EventBus.emit('rpg:sync');
    }, delayMs);
  }

  addXp(amount: number): void {
    this.player.xp += amount;
    while (this.player.xp >= this.player.xpNext) {
      this.player.xp -= this.player.xpNext;
      this.player.level += 1;
      this.player.skillPoints += 1;
      this.player.xpNext = Math.round(this.player.xpNext * 1.35);
      this.player.hp = this.player.maxHp;
      EventBus.emit('toast:message', {
        text: `НОВИЙ РІВЕНЬ ${this.player.level}! +1 Очко параметрів у КПК`,
        tone: 'green',
      });
    }
  }

  markObjective(questId: string, objId: string): void {
    const q = this.world.quests[questId];
    if (!q) return;
    const obj = q.objectives.find((o) => o.id === objId);
    if (obj && !obj.done) {
      obj.done = true;
      this.saveToStorage();
      EventBus.emit('rpg:sync');
    }
  }

  completeQuest(questId: string): void {
    const q = this.world.quests[questId];
    if (!q || q.status === 'completed') return;
    q.status = 'completed';
    q.objectives.forEach((o) => {
      o.done = true;
    });
    this.player.krb += q.rewardKrb;
    this.addXp(q.rewardXp);
    this.saveToStorage();
    EventBus.emit('toast:message', {
      text: `КВЕСТ ВИКОНАНО: «${q.title}» (+${q.rewardKrb} КРБ, +${q.rewardXp} XP)`,
      tone: 'green',
    });
    EventBus.emit('rpg:sync');
  }

  getActiveQuestSummary(): { title: string; objective: string } {
    const q =
      Object.values(this.world.quests).find((item) => item.status === 'active') ||
      this.world.quests.main_black_gate;
    const nextObj = q.objectives.find((o) => !o.done);
    return {
      title: q.title,
      objective: nextObj ? nextObj.text : 'Усі цілі виконано — перевірте КПК',
    };
  }

  getDialogueTree(npcId: string): Record<string, DialogueNode> {
    if (npcId === 'npc_lesya') {
      const doneCore = this.world.tppCoreResolved;
      return {
        root: {
          id: 'root',
          speaker: 'Леся «Іскра»',
          role: 'Нетраннерка Інституту кібернетики',
          text: doneCore
            ? 'Сигнал із Трипілля чистий, наче осцилограф після калібрування! Київ тримається, мережа стабільна. Ти зробив те, що не вдалося навіть операм у 96-му.'
            : 'Здоров був, сталкере. Сітка на Подолі мерехтить, як старий кінескоп «Електрона». Люди з «Синдикату Тіні» захопили Блок №3 на Трипільській ТЕЦ і тягнуть руки до ядра «Прометей-89».',
          options: doneCore
            ? [
                {
                  label: 'Забрати гонорар за рейд на Трипілля',
                  action: 'finish_main_quest',
                },
                { label: 'Тримаємо зв’язок, Лесю.', action: 'close' },
              ]
            : [
                {
                  label: 'Що це за «Прометей-89» і яка плата?',
                  nextNodeId: 'lore',
                },
                {
                  label: 'Я готовий. Відкривай маршрут на Трипільську ТЕЦ.',
                  action: 'start_main_quest',
                },
                { label: 'Ще зазирну до Дяді Гриші на Кардачі.', action: 'close' },
              ],
        },
        lore: {
          id: 'lore',
          speaker: 'Леся «Іскра»',
          role: 'Нетраннерка Інституту кібернетики',
          text: 'У 89-му наші кібернетики зашили під турбінами ТЕЦ автономний балансир енергомережі на базі ЕОМ «Нивка». Якщо Синдикат зніме обмежувач, Київ і весь Обухівський район ляжуть у блекаут. За роботу — 350 карбованців і повний доступ до архіву.',
          options: [
            {
              label: 'Беру замовлення. Боцман Саня чекає на пірсі?',
              action: 'start_main_quest',
            },
            { label: 'Зрозумів, готуюсь.', action: 'close' },
          ],
        },
      };
    }

    if (npcId === 'npc_hrysha') {
      return {
        root: {
          id: 'root',
          speaker: 'Дядя Гриша «Плата»',
          role: 'Майстер радіоринку · Кардачі 24/7',
          text: 'О, заходь, земляче! Каніфоль гріється, мідні шлейфи свіжі. Можу вшити оптику з «Арсеналу», підкинути «Зірочки-Х» або підбити патронів на «Осу». Шо беремо?',
          options: [
            { label: 'Відкрий прилавок імплантів і спорядження', action: 'open_shop' },
            { label: 'Як там справи на правому березі?', nextNodeId: 'gossip' },
            { label: 'Бувай, Дядя Гриша.', action: 'close' },
          ],
        },
        gossip: {
          id: 'gossip',
          speaker: 'Дядя Гриша «Плата»',
          role: 'Майстер радіоринку · Кардачі 24/7',
          text: 'На Подолі ще тихо, а от за Обухівською трасою дрони «Коршун» літають табунами. Візьми з собою ЕМІ-розрядник «Тріполь-Х» — він їм щити здуває, як вітром з Дніпра!',
          options: [
            { label: 'Покажи прилавок, затарюсь.', action: 'open_shop' },
            { label: 'Поняв, пішов.', action: 'close' },
          ],
        },
      };
    }

    if (npcId === 'npc_sanya') {
      const hasPart = Boolean(this.world.flags['picked_obukhiv_part']);
      const sideDone = this.world.quests.side_obukhiv_parts.status === 'completed';
      return {
        root: {
          id: 'root',
          speaker: 'Боцман Саня «Дніпро-Бот»',
          role: 'Капітан крилатого катера «Ракета-87»',
          text: this.world.tppGateUnlocked
            ? 'Турбіни на «Ракеті» прогріті, йдемо вниз за течією повз Конча-Заспу прямо до Трипільської ТЕЦ. До речі, якщо побачиш на промзоні ящик із релейними платами — прихопи для движка.'
            : 'Куди зібрався по воді? Без відмашки Лесі «Іскри» в Обухівський сектор я катер не жену — там патрулі Синдикату.',
          options: [
            ...(this.world.tppGateUnlocked
              ? [{ label: 'Погнали на Трипільську ТЕЦ!', action: 'travel_tpp' as const }]
              : []),
            ...(!sideDone && this.world.tppGateUnlocked
              ? [
                  hasPart
                    ? { label: 'Тримай релейні мікросхеми з ТЕЦ!', action: 'finish_side_quest' as const }
                    : { label: 'Які саме запчастини тобі треба на ТЕЦ?', action: 'start_side_quest' as const },
                ]
              : []),
            { label: 'Ще хвилинку, перевірю спорядження.', action: 'close' },
          ],
        },
      };
    }

    if (npcId === 'tpp_core') {
      return {
        root: {
          id: 'root',
          speaker: 'Ядро «Прометей-89»',
          role: 'Центральний вузол Трипільської ТЕЦ · Блок №3',
          text: this.world.tppCoreResolved
            ? 'Нейро-балансир 1989 року працює в штатному режимі. Всі лінії на Обухів та Київ синхронізовані.'
            : 'Лампово-квантова матриця «Прометей-89» перевантажена перемичками «Синдикату Тіні». Система чекає команди оператора:',
          options: this.world.tppCoreResolved
            ? [{ label: 'Відійти від пульта', action: 'close' }]
            : [
                {
                  label: 'Стабілізувати мережу для Києва й Обухова (+200 КРБ)',
                  action: 'core_stabilize',
                },
                {
                  label: 'Зняти резервний чип-архів і ввімкнути аварійний байпас (+4 Мікросхеми)',
                  action: 'core_extract',
                },
              ],
        },
      };
    }

    return {
      root: {
        id: 'root',
        speaker: 'Радіомаяк',
        role: 'Транспортний канал',
        text: 'Катер «Ракета-87» готовий до відходу на Київ-Поділ.',
        options: [
          { label: 'Повернутися на Поділ у Київ', action: 'travel_kyiv' },
          { label: 'Залишитися на ТЕЦ', action: 'close' },
        ],
      },
    };
  }
}
