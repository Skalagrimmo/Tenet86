// === SEAM: WORLD ===
// Процедурна генерація 3D-світу Києва (Поділ / Кардачі / Набережна Дніпра)
// та Обухівського району (Трипільська ТЕЦ, Блок №3).
// Усі моделі зібрано з 3–12 частин (THREE.Group) із заземленим опорним центром (y = 0).

import * as THREE from 'three';
import type { InteractablePrompt, ZoneId } from './contracts';
import type { TextureLibrary } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldNpcActor {
  id: string;
  name: string;
  actionLabel: string;
  kind: InteractablePrompt['kind'];
  position: THREE.Vector3;
  radius: number;
  group: THREE.Group;
  beaconMesh?: THREE.Mesh;
}

export interface WorldEnemyActor {
  id: string;
  kind: 'drone' | 'raider' | 'golem';
  name: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  attackRange: number;
  fireCooldown: number;
  fireTimer: number;
  stunTimer: number;
  hitFlashTimer: number;
  alive: boolean;
  homePos: THREE.Vector3;
  position: THREE.Vector3;
  heightOffset: number;
  hitRadius: number;
  group: THREE.Group;
  rotorMeshes?: THREE.Object3D[];
}

export interface WorldLootDrop {
  id: string;
  kind: 'krb' | 'chip' | 'medkit' | 'ammo';
  amount: number;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface BuiltWorld {
  zone: ZoneId;
  zoneTitle: string;
  zoneSubtitle: string;
  root: THREE.Group;
  spawnPos: THREE.Vector3;
  spawnYaw: number;
  colliders: ColliderBox[];
  interactables: WorldNpcActor[];
  enemies: WorldEnemyActor[];
  lootDrops: WorldLootDrop[];
  animatedBeacons: THREE.Mesh[];
  waterMesh: THREE.Mesh | null;
  dispose: () => void;
}

function addCollider(colliders: ColliderBox[], cx: number, cz: number, w: number, d: number): void {
  colliders.push({
    minX: cx - w * 0.5,
    maxX: cx + w * 0.5,
    minZ: cz - d * 0.5,
    maxZ: cz + d * 0.5,
  });
}

function createPanelkaBuilding(tex: TextureLibrary, w: number, h: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.92, metalness: 0.08 });
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.panelka, roughness: 0.85, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.2, d + 0.6), baseMat);
  plinth.position.y = 0.6;
  plinth.receiveShadow = true;
  g.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = 1.2 + h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roofRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4), metalMat);
  roofRim.position.y = 1.2 + h + 0.25;
  g.add(roofRim);

  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 1.8, d * 0.36), baseMat);
  penthouse.position.set(w * 0.12, 1.2 + h + 1.4, -d * 0.1);
  g.add(penthouse);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.5, 6), metalMat);
  mast.position.set(-w * 0.2, 1.2 + h + 2.7, d * 0.15);
  g.add(mast);

  return g;
}

function createSovietKiosk(
  tex: TextureLibrary,
  title: string,
  subtitle: string,
  accentHex: string
): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9, metalness: 0.1 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x26323f, roughness: 0.42, metalness: 0.75 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0e2a38,
    emissive: accentHex,
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 4.4), concreteMat);
  base.position.y = 0.15;
  base.receiveShadow = true;
  g.add(base);

  const shell = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.1, 3.8), metalMat);
  shell.position.y = 0.3 + 1.55;
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 4.5), metalMat);
  roof.position.y = 3.55;
  roof.rotation.x = 0.04;
  roof.castShadow = true;
  g.add(roof);

  const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.15), glassMat);
  windowMesh.position.set(0, 2.0, 1.92);
  g.add(windowMesh);

  const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.55), counterMat);
  ledge.position.set(0, 1.35, 2.15);
  g.add(ledge);

  const signTex = tex.createSignTexture(title, subtitle, accentHex);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 0.16), signMat);
  sign.position.set(0, 4.25, 1.85);
  g.add(sign);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.2, 6), counterMat);
  antenna.position.set(2.0, 4.6, -1.2);
  g.add(antenna);

  return g;
}

function createNpcMesh(accentHex: number, role: 'tech' | 'netrunner' | 'boatswain'): THREE.Group {
  const g = new THREE.Group();
  const coatColor = role === 'tech' ? 0x2c332d : role === 'netrunner' ? 0x1e293b : 0x2a2621;
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.82, metalness: 0.12 });
  const rigMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc29b82, roughness: 0.72, metalness: 0.04 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.4), coatMat);
  legs.position.y = 0.425;
  legs.castShadow = true;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.85, 0.46), coatMat);
  torso.position.y = 1.25;
  torso.castShadow = true;
  g.add(torso);

  const cyberPack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 0.24), rigMat);
  cyberPack.position.set(0, 1.32, -0.32);
  g.add(cyberPack);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), skinMat);
  head.position.y = 1.92;
  head.castShadow = true;
  g.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.24), visorMat);
  visor.position.set(0, 1.95, 0.14);
  g.add(visor);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.65, 5), rigMat);
  antenna.position.set(0.22, 1.9, -0.28);
  g.add(antenna);

  // Floating objective marker ring above NPC
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  marker.position.y = 2.65;
  marker.name = 'beacon';
  g.add(marker);

  return g;
}

function createTerminalMesh(tex: TextureLibrary, label: string, accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
  const plasticMat = new THREE.MeshStandardMaterial({ color: 0x4b5349, roughness: 0.8, metalness: 0.1 });
  const crtTex = tex.createSignTexture(label, 'ЕОМ НИВКА-М', accentHex, '#05150c');
  const screenMat = new THREE.MeshStandardMaterial({
    map: crtTex,
    emissiveMap: crtTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.8), metalMat);
  stand.position.y = 0.5;
  stand.castShadow = true;
  g.add(stand);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 1.0), plasticMat);
  desk.position.y = 1.05;
  g.add(desk);

  const crtBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.68), plasticMat);
  crtBody.position.set(0, 1.48, -0.05);
  crtBody.castShadow = true;
  g.add(crtBody);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.52), screenMat);
  screen.position.set(0, 1.5, 0.305);
  g.add(screen);

  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.32), metalMat);
  kb.position.set(0, 1.14, 0.3);
  kb.rotation.x = 0.12;
  g.add(kb);

  return g;
}

function createHydrofoil(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ea, roughness: 0.45, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.5, metalness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.85 });
  const cabinGlass = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 13.5), hullMat);
  hull.position.y = 0.7;
  g.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.6, 4), trimMat);
  bow.rotation.x = Math.PI * 0.5;
  bow.rotation.y = Math.PI * 0.25;
  bow.position.set(0, 0.7, 8.4);
  g.add(bow);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 7.0), cabinGlass);
  cabin.position.set(0, 1.85, 0.5);
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 7.2), hullMat);
  roof.position.set(0, 2.55, 0.5);
  g.add(roof);

  const signTex = tex.createSignTexture('РАКЕТА-87', 'КИЇВ — ТРИПІЛЛЯ', '#22D3EE');
  const sideSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.75),
    new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.65 })
  );
  sideSign.rotation.y = -Math.PI * 0.5;
  sideSign.position.set(-1.72, 1.0, 0.5);
  g.add(sideSign);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.1), steelMat);
  wing.position.set(0, 0.15, 3.2);
  g.add(wing);

  return g;
}

function createDroneMesh(): { group: THREE.Group; rotors: THREE.Object3D[] } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.82 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.3, metalness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 1), bodyMat);
  core.castShadow = true;
  g.add(core);

  const coilRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), copperMat);
  coilRing.rotation.x = Math.PI * 0.5;
  g.add(coilRing);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), eyeMat);
  eye.position.set(0, 0, 0.44);
  g.add(eye);

  const rotors: THREE.Object3D[] = [];
  [-0.82, 0.82].forEach((rx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.14), bodyMat);
    arm.position.set(rx * 0.6, 0.15, 0);
    g.add(arm);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 0.12), copperMat);
    blade.position.set(rx, 0.26, 0);
    g.add(blade);
    rotors.push(blade);
  });

  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.45, 6), bodyMat);
  probe.position.y = -0.52;
  g.add(probe);

  return { group: g, rotors };
}

function createRaiderMesh(): THREE.Group {
  const g = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.72, metalness: 0.35 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.35, metalness: 0.8 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xffb000,
    emissive: 0xffb000,
    emissiveIntensity: 1.8,
  });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.9, 0.42), armorMat);
  legs.position.y = 0.45;
  legs.castShadow = true;
  g.add(legs);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.88, 0.5), armorMat);
  chest.position.y = 1.32;
  chest.castShadow = true;
  g.add(chest);

  const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 0.54), copperMat);
  pauldron.position.y = 1.68;
  g.add(pauldron);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), armorMat);
  head.position.y = 2.02;
  g.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.25), visorMat);
  visor.position.set(0, 2.04, 0.16);
  g.add(visor);

  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.95), copperMat);
  gun.position.set(0.5, 1.35, 0.45);
  g.add(gun);

  return g;
}

function createGolemBossMesh(): { group: THREE.Group; rotors: THREE.Object3D[] } {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.55, metalness: 0.75 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.55 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.1, 1.6), hullMat);
  base.position.y = 0.55;
  base.castShadow = true;
  g.add(base);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.45, 1.4), hullMat);
  torso.position.y = 1.82;
  torso.castShadow = true;
  g.add(torso);

  const turbineCore = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.5, 10), coreMat);
  turbineCore.rotation.z = Math.PI * 0.5;
  turbineCore.position.set(0, 1.85, 0.35);
  g.add(turbineCore);

  [-1.25, 1.25].forEach((ax) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.1, 0.8), hazardMat);
    pylon.position.set(ax, 2.35, 0);
    g.add(pylon);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.4), hullMat);
    arm.position.set(ax, 1.55, 0.55);
    g.add(arm);
  });

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 0.85), hullMat);
  head.position.y = 2.88;
  g.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.3), coreMat);
  visor.position.set(0, 2.9, 0.36);
  g.add(visor);

  return { group: g, rotors: [turbineCore] };
}

function createTrypilskaChimney(
  height: number,
  radiusBottom: number,
  tex: TextureLibrary
): { group: THREE.Group; beacon: THREE.Mesh } {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9, metalness: 0.08 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.78, metalness: 0.1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.8, metalness: 0.05 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radiusBottom * 1.2, radiusBottom * 1.3, 4, 12), concreteMat);
  plinth.position.y = 2;
  g.add(plinth);

  const lower = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusBottom * 0.8, radiusBottom, height * 0.65, 12),
    concreteMat
  );
  lower.position.y = 4 + height * 0.325;
  lower.castShadow = true;
  g.add(lower);

  const stripeRed = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusBottom * 0.68, radiusBottom * 0.8, height * 0.18, 12),
    redMat
  );
  stripeRed.position.y = 4 + height * 0.65 + height * 0.09;
  g.add(stripeRed);

  const stripeWhite = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusBottom * 0.6, radiusBottom * 0.68, height * 0.17, 12),
    whiteMat
  );
  stripeWhite.position.y = 4 + height * 0.83 + height * 0.085;
  g.add(stripeWhite);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2222 })
  );
  beacon.position.y = 4 + height + 0.8;
  g.add(beacon);

  return { group: g, beacon };
}

function createTransformerUnit(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const padMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9, metalness: 0.1 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.75 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.25, metalness: 0.2 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: tex.hazard, roughness: 0.7, metalness: 0.2 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 3.2), padMat);
  pad.position.y = 0.15;
  g.add(pad);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.2), tankMat);
  tank.position.y = 1.4;
  tank.castShadow = true;
  g.add(tank);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.32, 2.24), hazardMat);
  stripe.position.y = 0.7;
  g.add(stripe);

  [-1.0, 0, 1.0].forEach((bx) => {
    const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 8), ceramicMat);
    bushing.position.set(bx, 3.05, 0);
    g.add(bushing);
  });

  return g;
}

function createObukhivTrees(positions: Array<[number, number]>): THREE.InstancedMesh {
  const trunkGeo = new THREE.ConeGeometry(1.7, 7.5, 6);
  trunkGeo.translate(0, 3.75, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b3324, roughness: 0.9, metalness: 0.02 });
  const inst = new THREE.InstancedMesh(trunkGeo, mat, positions.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  positions.forEach(([x, z], i) => {
    const s = 0.85 + ((i * 37) % 30) / 100;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
    dummy.scale.set(s, s * (0.9 + ((i * 17) % 25) / 100), s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.38, 0.35, 0.12 + ((i * 13) % 10) * 0.01);
    inst.setColorAt(i, color);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

export function createLootMesh(kind: WorldLootDrop['kind']): THREE.Group {
  const g = new THREE.Group();
  const color =
    kind === 'krb' ? 0xffb000 : kind === 'chip' ? 0x33ff66 : kind === 'medkit' ? 0xef4444 : 0x22d3ee;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.32, 0.42),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.6 })
  );
  box.position.y = 0.24;
  g.add(box);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.42, 12),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.03;
  g.add(ring);
  return g;
}

export function buildZoneWorld(zone: ZoneId, tex: TextureLibrary, tppCoreResolved: boolean): BuiltWorld {
  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const interactables: WorldNpcActor[] = [];
  const enemies: WorldEnemyActor[] = [];
  const lootDrops: WorldLootDrop[] = [];
  const animatedBeacons: THREE.Mesh[] = [];
  let waterMesh: THREE.Mesh | null = null;

  const disposables: Array<{ dispose: () => void }> = [];

  if (zone === 'kyiv_podil') {
    // Ground: Podil cobblestone & wet asphalt road
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ map: tex.cobble, roughness: 0.88, metalness: 0.08 })
    );
    ground.rotation.x = -Math.PI * 0.5;
    ground.receiveShadow = true;
    root.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 130),
      new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 0.72, metalness: 0.14 })
    );
    road.rotation.x = -Math.PI * 0.5;
    road.position.set(4, 0.02, 0);
    road.receiveShadow = true;
    root.add(road);

    // Dnieper water on East (+X > 26)
    waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 240),
      new THREE.MeshStandardMaterial({ map: tex.water, roughness: 0.25, metalness: 0.65 })
    );
    waterMesh.rotation.x = -Math.PI * 0.5;
    waterMesh.position.set(130, -0.45, 0);
    root.add(waterMesh);

    // Embankment parapet along x = 22
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.1, 130),
      new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.88, metalness: 0.1 })
    );
    parapet.position.set(22, 0.55, 0);
    parapet.castShadow = true;
    root.add(parapet);
    addCollider(colliders, 22, 0, 1.4, 130);

    // Boundary fences North/South/West
    addCollider(colliders, 0, -48, 80, 2);
    addCollider(colliders, 0, 48, 80, 2);
    addCollider(colliders, -34, 0, 2, 110);

    // Panelka skyline buildings on West (-X)
    const buildings: Array<[number, number, number, number, number]> = [
      [-24, -28, 12, 18, 12],
      [-24, -6, 12, 22, 14],
      [-24, 18, 12, 16, 12],
      [-10, -42, 16, 15, 10],
      [10, -42, 14, 19, 10],
      [-10, 42, 18, 14, 10],
    ];
    buildings.forEach(([x, z, w, h, d]) => {
      const b = createPanelkaBuilding(tex, w, h, d);
      b.position.set(x, 0, z);
      root.add(b);
      addCollider(colliders, x, z, w + 0.6, d + 0.6);
    });

    // Soviet Mosaic Memorial Wall
    const mosaicWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 5.2, 10),
      new THREE.MeshStandardMaterial({ map: tex.mosaic, roughness: 0.6, metalness: 0.15 })
    );
    mosaicWall.position.set(-14, 2.6, 4);
    mosaicWall.castShadow = true;
    root.add(mosaicWall);
    addCollider(colliders, -14, 4, 1.2, 10.2);

    // Kiosk 1: Дядя Гриша «Кардачі 24/7»
    const kiosk1 = createSovietKiosk(tex, 'КАРДАЧІ 24/7', 'ІМПЛАНТИ · ПАЙКА', '#FFB000');
    kiosk1.position.set(-9, 0, -14);
    kiosk1.rotation.y = Math.PI * 0.25;
    root.add(kiosk1);
    addCollider(colliders, -9, -14, 5.2, 4.2);

    // Kiosk 2: Пункт Лесі «КИЇВ-РЕЗЕРВ»
    const kiosk2 = createSovietKiosk(tex, 'КИЇВ-РЕЗЕРВ', 'СІТКА-86 · ШТАБ', '#33FF66');
    kiosk2.position.set(-8, 0, 18);
    kiosk2.rotation.y = Math.PI * 0.45;
    root.add(kiosk2);
    addCollider(colliders, -8, 18, 5.2, 4.2);

    // Hydrofoil Pier & Boat ("РАКЕТА-87" to Trypillia)
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(10, 0.5, 7),
      new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.85, metalness: 0.12 })
    );
    pier.position.set(25, 0.05, 14);
    root.add(pier);

    const boat = createHydrofoil(tex);
    boat.position.set(32, -0.35, 14);
    root.add(boat);

    // Sodium Streetlamps along road
    [-24, -4, 16, 32].forEach((lz) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 6.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.4 })
      );
      pole.position.set(11, 3.25, lz);
      root.add(pole);

      const lampHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.25, 0.45),
        new THREE.MeshBasicMaterial({ color: 0xffb000 })
      );
      lampHead.position.set(10.5, 6.4, lz);
      root.add(lampHead);
    });

    const lampLight1 = new THREE.PointLight(0xffb000, 18, 32, 1.7);
    lampLight1.position.set(-6, 5.2, -11);
    root.add(lampLight1);

    const lampLight2 = new THREE.PointLight(0x33ff66, 16, 30, 1.7);
    lampLight2.position.set(-5, 5.2, 17);
    root.add(lampLight2);

    const pierLight = new THREE.PointLight(0x22d3ee, 16, 28, 1.7);
    pierLight.position.set(20, 4.5, 14);
    root.add(pierLight);

    // Interactive Terminal «ЕОМ Нивка-М»
    const term = createTerminalMesh(tex, 'АРХІВ-86', '#33FF66');
    term.position.set(-11, 0, 4);
    term.rotation.y = Math.PI * 0.5;
    root.add(term);
    addCollider(colliders, -11, 4, 1.3, 1.1);
    interactables.push({
      id: 'kyiv_terminal',
      name: 'Термінал «ЕОМ Нивка-М»',
      actionLabel: 'Зламати архів [E]',
      kind: 'terminal',
      position: new THREE.Vector3(-11, 0, 4),
      radius: 3.3,
      group: term,
    });

    // NPC 1: Леся «Іскра»
    const lesya = createNpcMesh(0x33ff66, 'netrunner');
    lesya.position.set(-4.2, 0, 15.5);
    lesya.rotation.y = Math.PI * 0.35;
    root.add(lesya);
    interactables.push({
      id: 'npc_lesya',
      name: 'Леся «Іскра»',
      actionLabel: 'Поговорити [E]',
      kind: 'npc',
      position: new THREE.Vector3(-4.2, 0, 15.5),
      radius: 3.5,
      group: lesya,
      beaconMesh: lesya.getObjectByName('beacon') as THREE.Mesh,
    });

    // NPC 2: Дядя Гриша «Плата»
    const hrysha = createNpcMesh(0xffb000, 'tech');
    hrysha.position.set(-5.8, 0, -10.8);
    hrysha.rotation.y = Math.PI * 0.25;
    root.add(hrysha);
    interactables.push({
      id: 'npc_hrysha',
      name: 'Дядя Гриша «Плата»',
      actionLabel: 'Магазин / Діалог [E]',
      kind: 'npc',
      position: new THREE.Vector3(-5.8, 0, -10.8),
      radius: 3.5,
      group: hrysha,
      beaconMesh: hrysha.getObjectByName('beacon') as THREE.Mesh,
    });

    // NPC 3: Боцман Саня «Дніпро-Бот»
    const sanya = createNpcMesh(0x22d3ee, 'boatswain');
    sanya.position.set(19.2, 0, 14);
    sanya.rotation.y = -Math.PI * 0.5;
    root.add(sanya);
    interactables.push({
      id: 'npc_sanya',
      name: 'Боцман Саня (Катер на Трипілля)',
      actionLabel: 'Рейд на ТЕЦ [E]',
      kind: 'npc',
      position: new THREE.Vector3(19.2, 0, 14),
      radius: 3.8,
      group: sanya,
      beaconMesh: sanya.getObjectByName('beacon') as THREE.Mesh,
    });

    // Bonus pickup crate near mosaic
    const loot = createLootMesh('chip');
    loot.position.set(-12, 0, -2);
    root.add(loot);
    lootDrops.push({
      id: 'kyiv_starter_chip',
      kind: 'chip',
      amount: 1,
      position: new THREE.Vector3(-12, 0, -2),
      mesh: loot,
      collected: false,
    });

    // Obukhiv/Podil slope trees
    const trees = createObukhivTrees([
      [-18, -36], [-16, 30], [-14, 34], [14, -36], [16, 34],
    ]);
    root.add(trees);

    return {
      zone,
      zoneTitle: 'КИЇВ · ПОДІЛ-КАРДАЧІ',
      zoneSubtitle: 'Вузол Сітки-86 · Набережна Дніпра',
      root,
      spawnPos: new THREE.Vector3(4, 1.7, -4),
      spawnYaw: 0.35,
      colliders,
      interactables,
      enemies,
      lootDrops,
      animatedBeacons,
      waterMesh,
      dispose: () => {
        disposables.forEach((d) => d.dispose());
      },
    };
  }

  // === ZONE 2: ОБУХІВСЬКИЙ РАЙОН / ТРИПІЛЬСЬКА ТЕЦ ===
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(210, 210),
    new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9, metalness: 0.08 })
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  root.add(ground);

  const bank = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 210),
    new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.95, metalness: 0.02 })
  );
  bank.rotation.x = -Math.PI * 0.5;
  bank.position.set(-64, 0.02, 0);
  root.add(bank);

  // Dnieper Reservoir on East
  waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 240),
    new THREE.MeshStandardMaterial({ map: tex.water, roughness: 0.22, metalness: 0.7 })
  );
  waterMesh.rotation.x = -Math.PI * 0.5;
  waterMesh.position.set(145, -0.45, 0);
  root.add(waterMesh);

  // Outer industrial bounds
  addCollider(colliders, 38, 0, 2, 140);
  addCollider(colliders, -42, 0, 2, 140);
  addCollider(colliders, 0, -68, 90, 2);
  addCollider(colliders, 0, 62, 90, 2);

  // Iconic Trypilska TPP Twin Chimneys
  [-18, 18].forEach((cx) => {
    const { group, beacon } = createTrypilskaChimney(46, 3.8, tex);
    group.position.set(cx, 0, -48);
    root.add(group);
    animatedBeacons.push(beacon);
    addCollider(colliders, cx, -48, 8.2, 8.2);
  });

  // Main Turbine Hall Building (North)
  const turbineHall = createPanelkaBuilding(tex, 42, 14, 16);
  turbineHall.position.set(0, 0, -56);
  root.add(turbineHall);

  const tppSignTex = tex.createSignTexture('ТРИПІЛЬСЬКА ТЕЦ', 'БЛОК №3 · ПРОМЕТЕЙ-89', '#EF4444');
  const tppSign = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 3.2),
    new THREE.MeshStandardMaterial({
      map: tppSignTex,
      emissiveMap: tppSignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
    })
  );
  tppSign.position.set(0, 11.5, -47.8);
  root.add(tppSign);

  // Transformer Yard Obstacles (Tactical cover!)
  const transformers: Array<[number, number, number]> = [
    [-14, 18, 0],
    [14, 16, Math.PI * 0.5],
    [-12, -6, 0],
    [13, -10, 0],
    [0, -22, Math.PI * 0.5],
  ];
  transformers.forEach(([x, z, rot]) => {
    const tf = createTransformerUnit(tex);
    tf.position.set(x, 0, z);
    tf.rotation.y = rot;
    root.add(tf);
    addCollider(colliders, x, z, rot === 0 ? 4.4 : 3.2, rot === 0 ? 3.2 : 4.4);
  });

  // Overhead Coolant Pipes
  [-18, 18].forEach((px) => {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 68, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.42 })
    );
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(px, 6.2, -12);
    root.add(pipe);
  });

  // Industrial lights
  const tppLight1 = new THREE.PointLight(0xffb000, 22, 42, 1.5);
  tppLight1.position.set(0, 8, 12);
  root.add(tppLight1);

  const tppLight2 = new THREE.PointLight(0x22d3ee, 28, 45, 1.4);
  tppLight2.position.set(0, 8, -36);
  root.add(tppLight2);

  // Extraction Boat Beacon back to Kyiv (South Pier)
  const returnTerm = createTerminalMesh(tex, 'ЕВАКУАЦІЯ', '#22D3EE');
  returnTerm.position.set(22, 0, 44);
  returnTerm.rotation.y = -Math.PI * 0.25;
  root.add(returnTerm);
  addCollider(colliders, 22, 44, 1.3, 1.1);
  interactables.push({
    id: 'portal_kyiv',
    name: 'Катер «Ракета-87» (До Києва)',
    actionLabel: 'Повернутись у Київ [E]',
    kind: 'portal',
    position: new THREE.Vector3(22, 0, 44),
    radius: 3.8,
    group: returnTerm,
  });

  // Main Core «Прометей-89» (North Altar)
  const coreGroup = new THREE.Group();
  const corePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.6, 1.0, 10),
    new THREE.MeshStandardMaterial({ map: tex.hazard, roughness: 0.5, metalness: 0.5 })
  );
  corePedestal.position.y = 0.5;
  coreGroup.add(corePedestal);

  const coreCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: tppCoreResolved ? 0x33ff66 : 0x22d3ee,
      emissive: tppCoreResolved ? 0x33ff66 : 0x22d3ee,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.7,
    })
  );
  coreCrystal.position.y = 2.6;
  coreCrystal.name = 'beacon';
  coreGroup.add(coreCrystal);
  coreGroup.position.set(0, 0, -40);
  root.add(coreGroup);
  addCollider(colliders, 0, -40, 3.6, 3.6);
  interactables.push({
    id: 'tpp_core',
    name: 'Ядро «Прометей-89»',
    actionLabel: tppCoreResolved ? 'Оглянути стабілізоване ядро [E]' : 'Синхронізувати ядро [E]',
    kind: 'core',
    position: new THREE.Vector3(0, 0, -40),
    radius: 4.4,
    group: coreGroup,
    beaconMesh: coreCrystal,
  });

  // Spare part crate for Boatsman Sanya sidequest
  const partsCrate = createLootMesh('chip');
  partsCrate.position.set(-22, 0, 4);
  root.add(partsCrate);
  lootDrops.push({
    id: 'obukhiv_turbine_part',
    kind: 'chip',
    amount: 2,
    position: new THREE.Vector3(-22, 0, 4),
    mesh: partsCrate,
    collected: false,
  });

  // Enemies: Drones, Syndicate Raiders, and Turbine Boss
  const droneSpawns: Array<[string, number, number]> = [
    ['drone_1', -8, 20],
    ['drone_2', 10, 6],
    ['drone_3', -16, -24],
  ];
  droneSpawns.forEach(([id, x, z]) => {
    const { group, rotors } = createDroneMesh();
    group.position.set(x, 2.2, z);
    root.add(group);
    enemies.push({
      id,
      kind: 'drone',
      name: 'Дрон «Коршун-88»',
      hp: 65,
      maxHp: 65,
      shield: 35,
      maxShield: 35,
      speed: 4.2,
      attackRange: 26,
      fireCooldown: 1.55,
      fireTimer: 0.8 + Math.random(),
      stunTimer: 0,
      hitFlashTimer: 0,
      alive: true,
      homePos: new THREE.Vector3(x, 2.2, z),
      position: new THREE.Vector3(x, 2.2, z),
      heightOffset: 2.2,
      hitRadius: 1.05,
      group,
      rotorMeshes: rotors,
    });
  });

  const raiderSpawns: Array<[string, number, number]> = [
    ['raider_1', 6, 22],
    ['raider_2', -6, -8],
    ['raider_3', 14, -22],
  ];
  raiderSpawns.forEach(([id, x, z]) => {
    const group = createRaiderMesh();
    group.position.set(x, 0, z);
    root.add(group);
    enemies.push({
      id,
      kind: 'raider',
      name: 'Рейдер «Синдикату»',
      hp: 95,
      maxHp: 95,
      shield: 0,
      maxShield: 0,
      speed: 3.6,
      attackRange: 28,
      fireCooldown: 1.4,
      fireTimer: 1.0 + Math.random(),
      stunTimer: 0,
      hitFlashTimer: 0,
      alive: true,
      homePos: new THREE.Vector3(x, 0, z),
      position: new THREE.Vector3(x, 0, z),
      heightOffset: 1.35,
      hitRadius: 0.95,
      group,
    });
  });

  if (!tppCoreResolved) {
    const { group, rotors } = createGolemBossMesh();
    group.position.set(0, 0, -32);
    root.add(group);
    enemies.push({
      id: 'boss_golem',
      kind: 'golem',
      name: 'Страж ТЕЦ «Енерго-Голем»',
      hp: 260,
      maxHp: 260,
      shield: 90,
      maxShield: 90,
      speed: 2.8,
      attackRange: 32,
      fireCooldown: 1.25,
      fireTimer: 1.2,
      stunTimer: 0,
      hitFlashTimer: 0,
      alive: true,
      homePos: new THREE.Vector3(0, 0, -32),
      position: new THREE.Vector3(0, 0, -32),
      heightOffset: 1.85,
      hitRadius: 1.65,
      group,
      rotorMeshes: rotors,
    });
  }

  // Obukhiv forest perimeter
  const forestCoords: Array<[number, number]> = [];
  for (let i = -55; i <= 55; i += 11) {
    forestCoords.push([-48, i]);
    forestCoords.push([-56, i + 4]);
  }
  root.add(createObukhivTrees(forestCoords));

  return {
    zone,
    zoneTitle: 'ОБУХІВСЬКИЙ РАЙОН · ТРИПІЛЬСЬКА ТЕЦ',
    zoneSubtitle: 'Промзона Блоку №3 · Сектор «Прометей-89»',
    root,
    spawnPos: new THREE.Vector3(0, 1.7, 46),
    spawnYaw: 0,
    colliders,
    interactables,
    enemies,
    lootDrops,
    animatedBeacons,
    waterMesh,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
