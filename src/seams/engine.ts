// === SEAM: ENGINE ===
// Three.js FPS-рушій з перевіркою isSoftwareGl, RoomEnvironment, ретро-CRT шейдером,
// пулом пострілів, фізикою зіткнень, автодоводкою прицілу й анімацією зброї від першої особи.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AudioSeam } from './audio';
import {
  EventBus,
  WEAPON_CATALOG,
  type DeviceSettings,
  type GameMode,
  type WeaponId,
  type ZoneId,
} from './contracts';
import { buildTextureLibrary, type TextureLibrary } from './textures';
import { buildZoneWorld, createLootMesh, type BuiltWorld, type WorldEnemyActor } from './world';

const RetroCrtShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(360, 240) },
    uDamageFlash: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uDamageFlash;
    varying vec2 vUv;

    void main() {
      // Subtle PS1 pixel snap
      vec2 grid = max(uResolution, vec2(240.0, 160.0));
      vec2 snappedUv = floor(vUv * grid) / grid;
      vec3 col = texture2D(tDiffuse, snappedUv).rgb;

      // Subtle CRT scanlines
      float scan = sin(vUv.y * uResolution.y * 3.14159) * 0.045;
      col -= scan;

      // Slight phosphor warmth & vignette
      float dist = length(vUv - 0.5);
      col *= smoothstep(0.95, 0.25, dist * 0.85);

      // Damage red pulse
      col = mix(col, vec3(0.85, 0.08, 0.08), uDamageFlash * 0.45);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface InputFrame {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  lookDeltaX: number; // radians
  lookDeltaY: number; // radians
  firing: boolean;
  empTrigger: boolean;
  jump: boolean;
  sprint: boolean;
}

export interface EngineCallbacks {
  getSettings: () => DeviceSettings;
  getPlayerStats: () => {
    speedMult: number;
    aimAssistBonus: number;
    damageMult: number;
    empMult: number;
    currentWeapon: WeaponId;
    mag: number;
    energy: number;
    reloading: boolean;
  };
  onConsumeShot: (weapon: WeaponId, energyCost: number) => boolean;
  onEnemyHit: (enemy: WorldEnemyActor, damage: number, isEmp: boolean) => void;
  onEnemyKilled: (enemy: WorldEnemyActor) => void;
  onPlayerDamaged: (amount: number) => void;
  onLootCollected: (kind: 'krb' | 'chip' | 'medkit' | 'ammo', amount: number, id: string) => void;
  onHudTick: (data: {
    fps: number;
    nearbyInteractable: { id: string; kind: 'npc' | 'terminal' | 'portal' | 'loot' | 'core'; title: string; actionLabel: string; distance: number } | null;
    targetLockedName: string | null;
    targetLockedHpRatio: number;
    radarBlipCount: number;
  }) => void;
}

interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  fromPlayer: boolean;
  isEmp: boolean;
}

const _vec3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class EngineSeam {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private readInput: () => InputFrame;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private crtPass: ShaderPass | null = null;
  private texLib: TextureLibrary;
  private world: BuiltWorld | null = null;

  private weaponGroup = new THREE.Group();
  private muzzleFlash: THREE.PointLight;
  private muzzleTimer = 0;
  private recoilOffset = 0;

  private yaw = 0;
  private pitch = 0;
  private velY = 0;
  private onGround = true;
  private bobTime = 0;
  private fireCooldown = 0;
  private damageFlash = 0;

  private projectiles: Projectile[] = [];
  private mode: GameMode = 'menu';
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudTimer = 0;
  private contextLost = false;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    readInput: () => InputFrame
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.readInput = readInput;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090d12);
    this.scene.fog = new THREE.FogExp2(0x090d12, 0.017);

    // Mandatory studio environment map for PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Three-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0x4f7ca8, 0x1e1912, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffcb80, 1.35);
    keyLight.position.set(28, 42, 24);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -45;
      keyLight.shadow.camera.right = 45;
      keyLight.shadow.camera.top = 45;
      keyLight.shadow.camera.bottom = -45;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.45);
    rimLight.position.set(-25, 18, -30);
    this.scene.add(rimLight);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 180);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // First-person weapon viewmodel attached to camera
    this.muzzleFlash = new THREE.PointLight(0xffb000, 0, 8);
    this.muzzleFlash.position.set(0.26, -0.2, -0.9);
    this.camera.add(this.muzzleFlash);
    this.camera.add(this.weaponGroup);
    this.buildWeaponViewmodel('osa84');

    this.texLib = buildTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.crtPass = new ShaderPass(RetroCrtShader);
      this.crtPass.uniforms.uResolution.value.set(Math.floor(w * 0.55), Math.floor(h * 0.55));
      this.composer.addPass(this.crtPass);
    }

    window.addEventListener('resize', this.onResize);
  }

  getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
  }

  getZoneMeta(): { title: string; subtitle: string } {
    return {
      title: this.world?.zoneTitle ?? 'КИЇВ · ПОДІЛ-КАРДАЧІ',
      subtitle: this.world?.zoneSubtitle ?? '',
    };
  }

  loadZone(zone: ZoneId, tppCoreResolved: boolean): void {
    if (this.world) {
      this.scene.remove(this.world.root);
      this.world.dispose();
    }
    this.clearProjectiles();

    this.world = buildZoneWorld(zone, this.texLib, tppCoreResolved);
    this.scene.add(this.world.root);
    this.camera.position.copy(this.world.spawnPos);
    this.yaw = this.world.spawnYaw;
    this.pitch = 0;
    this.velY = 0;
    this.onGround = true;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    AudioSeam.setZoneAmbience(zone);
    EventBus.emit('zone:changed', { zone });
  }

  buildWeaponViewmodel(weaponId: WeaponId): void {
    while (this.weaponGroup.children.length > 0) {
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }

    const accent = weaponId === 'osa84' ? 0xffb000 : weaponId === 'dniproM' ? 0x33ff66 : 0x22d3ee;
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x27303b, roughness: 0.35, metalness: 0.85 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.85, metalness: 0.08 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    const bodyLen = weaponId === 'osa84' ? 0.38 : weaponId === 'dniproM' ? 0.65 : 0.56;
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, bodyLen), gunMetal);
    this.weaponGroup.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, bodyLen * 0.7, 8), gunMetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.025, -bodyLen * 0.55);
    this.weaponGroup.add(barrel);

    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.04, bodyLen * 0.45), glowMat);
    coil.position.set(0, 0.055, -0.05);
    this.weaponGroup.add(coil);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.09), gripMat);
    grip.position.set(0, -0.1, 0.1);
    grip.rotation.x = 0.25;
    this.weaponGroup.add(grip);

    this.weaponGroup.position.set(0.28, -0.24, -0.45);
  }

  start(): void {
    this.clock.start();
    this.tick();
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.06);
    const elapsed = this.clock.elapsedTime;

    this.fpsAccum += rawDelta;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.contextLost && this.world) {
      if (this.mode === 'menu') {
        // Cinematic slow pan over Kyiv night skyline on title screen
        this.camera.position.set(
          Math.sin(elapsed * 0.16) * 8 + 2,
          5.2,
          Math.cos(elapsed * 0.16) * 8 + 4
        );
        this.camera.lookAt(-6, 2.2, 4);
        this.weaponGroup.visible = false;
      } else if (this.mode === 'playing') {
        this.weaponGroup.visible = true;
        this.updatePlaying(delta, elapsed);
      } else {
        this.weaponGroup.visible = true;
      }

      this.animateWorldProps(delta, elapsed);
      this.renderFrame(elapsed);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private renderFrame(elapsed: number): void {
    const settings = this.callbacks.getSettings();
    const useCrt = !this.isSoftwareGl && settings.crtFilter === 'high' && this.composer && this.crtPass;

    if (useCrt && this.crtPass && this.composer) {
      this.crtPass.uniforms.uTime.value = elapsed;
      this.crtPass.uniforms.uDamageFlash.value = this.damageFlash;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private updatePlaying(delta: number, elapsed: number): void {
    if (!this.world) return;
    const input = this.readInput();
    const stats = this.callbacks.getPlayerStats();
    const settings = this.callbacks.getSettings();

    // 1. Camera Look + Mobile Magnetic Aim Assist
    this.yaw -= input.lookDeltaX;
    this.pitch = THREE.MathUtils.clamp(this.pitch - input.lookDeltaY, -1.25, 1.25);

    // Subtle smart aim assist when firing or looking near enemies
    const lockedEnemy = this.findBestAimTarget(stats.aimAssistBonus, settings.aimAssistStrength);
    if (lockedEnemy && (input.firing || input.empTrigger) && settings.aimAssistStrength > 0.05) {
      _toEnemy.copy(lockedEnemy.position).setY(lockedEnemy.heightOffset);
      _toEnemy.sub(this.camera.position).normalize();
      const desiredYaw = Math.atan2(-_toEnemy.x, -_toEnemy.z);
      const desiredPitch = Math.asin(THREE.MathUtils.clamp(_toEnemy.y, -0.95, 0.95));

      let yawDiff = desiredYaw - this.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      const assistRate = 7.5 * settings.aimAssistStrength * (1 + stats.aimAssistBonus * 0.25);
      this.yaw += yawDiff * Math.min(1, assistRate * delta);
      this.pitch += (desiredPitch - this.pitch) * Math.min(1, assistRate * delta);
    }

    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    // 2. Movement + Wall-Sliding Collisions
    const baseSpeed = (input.sprint ? 9.6 : 6.4) * stats.speedMult;
    _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const moveVecX = (_dir.x * input.moveY + _right.x * input.moveX) * baseSpeed * delta;
    const moveVecZ = (_dir.z * input.moveY + _right.z * input.moveX) * baseSpeed * delta;

    this.tryMoveAxis(moveVecX, 0);
    this.tryMoveAxis(0, moveVecZ);

    // Jump & gravity
    if (input.jump && this.onGround) {
      this.velY = 6.2;
      this.onGround = false;
    }
    this.velY -= 17.5 * delta;
    this.camera.position.y += this.velY * delta;
    if (this.camera.position.y <= 1.7) {
      this.camera.position.y = 1.7;
      this.velY = 0;
      this.onGround = true;
    }

    // 3. Weapon Bobbing & Recoil
    const speedMag = Math.hypot(input.moveX, input.moveY);
    if (speedMag > 0.1 && this.onGround) {
      this.bobTime += delta * (input.sprint ? 12 : 8);
    }
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, delta);
    const bobX = Math.cos(this.bobTime) * 0.012 * speedMag;
    const bobY = Math.abs(Math.sin(this.bobTime)) * 0.014 * speedMag;
    this.weaponGroup.position.set(0.28 + bobX, -0.24 - bobY, -0.45 + this.recoilOffset);
    this.weaponGroup.rotation.x = this.recoilOffset * 1.4;

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= delta;
      this.muzzleFlash.intensity = Math.max(0, this.muzzleTimer * 40);
    }
    this.damageFlash = THREE.MathUtils.damp(this.damageFlash, 0, 8, delta);

    // 4. Firing Weapons / EMP Pulse
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    if (input.empTrigger && this.fireCooldown <= 0) {
      this.fireWeapon('tripolX', stats.damageMult, stats.empMult, lockedEnemy);
    } else if (input.firing && this.fireCooldown <= 0 && !stats.reloading) {
      this.fireWeapon(stats.currentWeapon, stats.damageMult, stats.empMult, lockedEnemy);
    }

    // 5. Update Projectiles & Enemies
    this.updateProjectiles(delta);
    this.updateEnemies(delta, elapsed);
    this.updateLootDrops(delta, elapsed);

    // 6. Periodic HUD Telemetry Push (~15 Hz)
    this.hudTimer += delta;
    if (this.hudTimer >= 0.065) {
      this.hudTimer = 0;
      const nearby = this.findNearbyInteractable();
      const radarBlips = this.world.enemies.filter((e) => e.alive).length;
      this.callbacks.onHudTick({
        fps: this.currentFps,
        nearbyInteractable: nearby,
        targetLockedName: lockedEnemy ? lockedEnemy.name : null,
        targetLockedHpRatio: lockedEnemy
          ? (lockedEnemy.hp + lockedEnemy.shield) / (lockedEnemy.maxHp + lockedEnemy.maxShield)
          : 0,
        radarBlipCount: radarBlips,
      });
    }
  }

  private tryMoveAxis(dx: number, dz: number): void {
    if (!this.world) return;
    const r = 0.55;
    const nx = this.camera.position.x + dx;
    const nz = this.camera.position.z + dz;
    for (const c of this.world.colliders) {
      if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
        return;
      }
    }
    this.camera.position.x = nx;
    this.camera.position.z = nz;
  }

  private fireWeapon(
    weaponId: WeaponId,
    damageMult: number,
    empMult: number,
    lockedEnemy: WorldEnemyActor | null
  ): void {
    const spec = WEAPON_CATALOG[weaponId];
    if (!this.callbacks.onConsumeShot(weaponId, spec.energyCost)) {
      return;
    }

    this.fireCooldown = 1 / spec.fireRate;
    this.recoilOffset = 0.085;
    this.muzzleTimer = 0.06;
    this.muzzleFlash.color.set(spec.color);
    AudioSeam.playShot(weaponId);

    // Compute shot direction (with slight spread, or snapped toward locked enemy on mobile assist)
    _dir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    if (lockedEnemy && this.callbacks.getSettings().aimAssistStrength > 0.25) {
      _toEnemy.copy(lockedEnemy.position).setY(lockedEnemy.heightOffset);
      _toEnemy.sub(this.camera.position).normalize();
      _dir.lerp(_toEnemy, 0.55).normalize();
    } else {
      _dir.x += (Math.random() - 0.5) * spec.spread;
      _dir.y += (Math.random() - 0.5) * spec.spread;
      _dir.normalize();
    }

    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(spec.isEmp ? 0.14 : 0.075, 6, 6),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    bolt.position.copy(this.camera.position).addScaledVector(_dir, 0.7);
    this.scene.add(bolt);

    const dmg = Math.round(spec.damage * damageMult * (spec.isEmp ? empMult : 1));
    this.projectiles.push({
      mesh: bolt,
      vel: _dir.clone().multiplyScalar(spec.isEmp ? 46 : 68),
      life: spec.range / (spec.isEmp ? 46 : 68),
      damage: dmg,
      fromPlayer: true,
      isEmp: spec.isEmp,
    });
  }

  private updateProjectiles(delta: number): void {
    if (!this.world) return;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= delta;
      p.mesh.position.addScaledVector(p.vel, delta);

      let remove = p.life <= 0;

      // World wall check
      if (!remove) {
        for (const c of this.world.colliders) {
          if (
            p.mesh.position.x > c.minX &&
            p.mesh.position.x < c.maxX &&
            p.mesh.position.z > c.minZ &&
            p.mesh.position.z < c.maxZ &&
            p.mesh.position.y < 4.5
          ) {
            remove = true;
            break;
          }
        }
      }

      // Hit enemies
      if (!remove && p.fromPlayer) {
        for (const e of this.world.enemies) {
          if (!e.alive) continue;
          const dx = p.mesh.position.x - e.position.x;
          const dy = p.mesh.position.y - e.heightOffset;
          const dz = p.mesh.position.z - e.position.z;
          if (dx * dx + dy * dy + dz * dz <= e.hitRadius * e.hitRadius) {
            this.damageEnemy(e, p.damage, p.isEmp);
            remove = true;
            break;
          }
        }
      } else if (!remove && !p.fromPlayer) {
        const distSq = p.mesh.position.distanceToSquared(this.camera.position);
        if (distSq <= 0.72) {
          this.damageFlash = 1.0;
          AudioSeam.playPlayerHurt();
          this.callbacks.onPlayerDamaged(p.damage);
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(enemy: WorldEnemyActor, amount: number, isEmp: boolean): void {
    if (!enemy.alive || !this.world) return;

    let remaining = amount;
    if (enemy.shield > 0) {
      const shieldDmg = isEmp ? remaining * 2.2 : remaining * 0.75;
      enemy.shield = Math.max(0, enemy.shield - shieldDmg);
      remaining = Math.max(0, remaining - shieldDmg * 0.6);
    }
    if (isEmp) {
      enemy.stunTimer = Math.max(enemy.stunTimer, 2.2);
    }

    enemy.hp = Math.max(0, enemy.hp - Math.round(remaining));
    enemy.hitFlashTimer = 0.14;

    const killed = enemy.hp <= 0;
    AudioSeam.playHit(killed);
    EventBus.emit('combat:hitMarker', { crit: isEmp, emp: isEmp, killed });
    this.callbacks.onEnemyHit(enemy, amount, isEmp);

    if (killed) {
      enemy.alive = false;
      this.world.root.remove(enemy.group);
      this.callbacks.onEnemyKilled(enemy);

      // Spawn loot drop
      const dropKind = enemy.kind === 'golem' ? 'chip' : Math.random() > 0.45 ? 'krb' : 'ammo';
      const dropMesh = createLootMesh(dropKind);
      dropMesh.position.set(enemy.position.x, 0, enemy.position.z);
      this.world.root.add(dropMesh);
      this.world.lootDrops.push({
        id: `drop_${enemy.id}_${Date.now()}`,
        kind: dropKind,
        amount: enemy.kind === 'golem' ? 3 : dropKind === 'krb' ? 45 : 12,
        position: new THREE.Vector3(enemy.position.x, 0, enemy.position.z),
        mesh: dropMesh,
        collected: false,
      });
    }
  }

  private updateEnemies(delta: number, elapsed: number): void {
    if (!this.world) return;

    for (const e of this.world.enemies) {
      if (!e.alive) continue;

      // Spin rotors / turbine cores
      if (e.rotorMeshes) {
        e.rotorMeshes.forEach((r) => {
          r.rotation.y += delta * (e.kind === 'drone' ? 18 : 4);
        });
      }

      // Hit flash feedback
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= delta;
        e.group.scale.setScalar(1.06);
      } else {
        e.group.scale.setScalar(1.0);
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= delta;
        e.group.position.x = e.position.x + Math.sin(elapsed * 45) * 0.06;
        continue;
      }

      const dist = e.position.distanceTo(this.camera.position);
      if (dist < 40) {
        _toEnemy.copy(this.camera.position).sub(e.position);
        _toEnemy.y = 0;
        const flatDist = _toEnemy.length();
        if (flatDist > 0.01) {
          _toEnemy.divideScalar(flatDist);
          e.group.rotation.y = Math.atan2(_toEnemy.x, _toEnemy.z);
        }

        // Move closer if outside preferred engagement distance
        const preferredDist = e.kind === 'golem' ? 11 : 9;
        if (flatDist > preferredDist) {
          const stepX = _toEnemy.x * e.speed * delta;
          const stepZ = _toEnemy.z * e.speed * delta;
          e.position.x += stepX;
          e.position.z += stepZ;
        }

        // Fire plasma bolt at player
        e.fireTimer -= delta;
        if (e.fireTimer <= 0 && dist <= e.attackRange) {
          e.fireTimer = e.fireCooldown;
          _vec3.copy(this.camera.position).sub(
            _dir.set(e.position.x, e.heightOffset, e.position.z)
          ).normalize();

          const bolt = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 6, 6),
            new THREE.MeshBasicMaterial({ color: e.kind === 'golem' ? 0x22d3ee : 0xef4444 })
          );
          bolt.position.set(e.position.x, e.heightOffset, e.position.z).addScaledVector(_vec3, 0.9);
          this.scene.add(bolt);

          this.projectiles.push({
            mesh: bolt,
            vel: _vec3.clone().multiplyScalar(e.kind === 'golem' ? 24 : 19),
            life: 2.5,
            damage: e.kind === 'golem' ? 16 : e.kind === 'raider' ? 10 : 7,
            fromPlayer: false,
            isEmp: false,
          });
        }
      }

      const hover = e.kind === 'drone' ? Math.sin(elapsed * 3.5 + e.homePos.x) * 0.25 : 0;
      e.group.position.set(e.position.x, (e.kind === 'drone' ? e.heightOffset : 0) + hover, e.position.z);
    }
  }

  private updateLootDrops(delta: number, elapsed: number): void {
    if (!this.world) return;
    for (const drop of this.world.lootDrops) {
      if (drop.collected) continue;
      drop.mesh.rotation.y += delta * 2.2;
      drop.mesh.position.y = Math.sin(elapsed * 3) * 0.08;

      const dx = drop.position.x - this.camera.position.x;
      const dz = drop.position.z - this.camera.position.z;
      if (dx * dx + dz * dz <= 4.2) {
        drop.collected = true;
        this.world.root.remove(drop.mesh);
        AudioSeam.playUiBeep('pickup');
        this.callbacks.onLootCollected(drop.kind, drop.amount, drop.id);
      }
    }
  }

  private animateWorldProps(delta: number, elapsed: number): void {
    if (!this.world) return;
    for (const item of this.world.interactables) {
      if (item.beaconMesh) {
        item.beaconMesh.rotation.y += delta * 1.8;
        item.beaconMesh.position.y += Math.sin(elapsed * 3) * 0.002;
      }
    }
    for (const b of this.world.animatedBeacons) {
      b.visible = Math.sin(elapsed * 4) > 0;
    }
  }

  private findBestAimTarget(assistBonus: number, assistStrength: number): WorldEnemyActor | null {
    if (!this.world) return null;
    _dir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    const maxConeDot = Math.cos(
      THREE.MathUtils.degToRad(6 + assistBonus * 2.5 + assistStrength * 7)
    );
    let best: WorldEnemyActor | null = null;
    let bestScore = -1;

    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      _toEnemy.set(e.position.x, e.heightOffset, e.position.z).sub(this.camera.position);
      const dist = _toEnemy.length();
      if (dist > 48 || dist < 0.8) continue;
      _toEnemy.divideScalar(dist);
      const dot = _dir.dot(_toEnemy);
      if (dot >= maxConeDot && dot > bestScore) {
        bestScore = dot;
        best = e;
      }
    }
    return best;
  }

  private findNearbyInteractable() {
    if (!this.world) return null;
    let best = null;
    let bestDist = Infinity;
    for (const item of this.world.interactables) {
      const dx = item.position.x - this.camera.position.x;
      const dz = item.position.z - this.camera.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= item.radius && dist < bestDist) {
        bestDist = dist;
        best = {
          id: item.id,
          kind: item.kind,
          title: item.name,
          actionLabel: item.actionLabel,
          distance: dist,
        };
      }
    }
    return best;
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer && this.crtPass) {
      this.composer.setSize(w, h);
      this.crtPass.uniforms.uResolution.value.set(Math.floor(w * 0.55), Math.floor(h * 0.55));
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.clearProjectiles();
    if (this.world) {
      this.scene.remove(this.world.root);
      this.world.dispose();
    }
    this.texLib.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
