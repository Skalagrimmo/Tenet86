// === SEAM: INPUT ===
// Пріоритетна система керування для Android (подвійні екранні стіки + гіроскоп)
// з безшовним резервуванням для ПК (WASD + PointerLock / Drag-to-look).

import { EventBus, type DeviceSettings, type GameMode } from './contracts';
import type { EngineCallbacks, InputFrame } from './engine';

export class InputSeam {
  private keys = new Set<string>();
  private pointerLocked = false;
  private mouseDragging = false;
  private mouseFiring = false;
  private touchFiring = false;
  private empQueued = false;
  private jumpQueued = false;

  private stickMoveX = 0;
  private stickMoveY = 0;
  private accumLookX = 0;
  private accumLookY = 0;

  private lastGyroAlpha: number | null = null;
  private lastGyroBeta: number | null = null;
  private gyroListening = false;

  private canvas: HTMLCanvasElement | null = null;
  private getMode: () => GameMode;
  private getSettings: () => DeviceSettings;
  private onTriggerInteract: () => void;
  private onToggleKpd: () => void;
  private onPointerLockChange: (locked: boolean) => void;

  public readonly isTouchCapable: boolean;

  constructor(opts: {
    getMode: () => GameMode;
    getSettings: () => DeviceSettings;
    onTriggerInteract: () => void;
    onToggleKpd: () => void;
    onPointerLockChange: (locked: boolean) => void;
  }) {
    this.getMode = opts.getMode;
    this.getSettings = opts.getSettings;
    this.onTriggerInteract = opts.onTriggerInteract;
    this.onToggleKpd = opts.onToggleKpd;
    this.onPointerLockChange = opts.onPointerLockChange;

    this.isTouchCapable =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockEvent);

    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  setMoveStick(x: number, y: number): void {
    this.stickMoveX = Math.max(-1, Math.min(1, x));
    this.stickMoveY = Math.max(-1, Math.min(1, y));
  }

  addTouchLookDelta(dxPixels: number, dyPixels: number): void {
    const sens = 0.0055 * this.getSettings().touchSensitivity;
    this.accumLookX += dxPixels * sens;
    this.accumLookY += dyPixels * sens;
  }

  setTouchFiring(firing: boolean): void {
    this.touchFiring = firing;
  }

  queueEmp(): void {
    this.empQueued = true;
  }

  queueJump(): void {
    this.jumpQueued = true;
  }

  async enableGyroscope(): Promise<boolean> {
    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DevOrient && typeof DevOrient.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }

    if (!this.gyroListening && 'DeviceOrientationEvent' in window) {
      this.lastGyroAlpha = null;
      this.lastGyroBeta = null;
      window.addEventListener('deviceorientation', this.onDeviceOrientation);
      this.gyroListening = true;
    }
    return this.gyroListening;
  }

  disableGyroscope(): void {
    if (this.gyroListening) {
      window.removeEventListener('deviceorientation', this.onDeviceOrientation);
      this.gyroListening = false;
    }
    this.lastGyroAlpha = null;
    this.lastGyroBeta = null;
  }

  isGyroActive(): boolean {
    return this.gyroListening && this.getSettings().gyroEnabled;
  }

  requestPointerLockIfDesktop(): void {
    if (this.isTouchCapable || this.getSettings().forceTouchControls) return;
    if (this.canvas && document.pointerLockElement !== this.canvas) {
      try {
        void this.canvas.requestPointerLock?.();
      } catch {
        // Drag-to-look fallback remains active in restricted iframes
      }
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.mouseDragging = false;
    this.stickMoveX = 0;
    this.stickMoveY = 0;
  }

  consumeFrame = (): InputFrame => {
    let moveX = this.stickMoveX;
    let moveY = this.stickMoveY;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const sprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      Math.hypot(this.stickMoveX, this.stickMoveY) > 0.88;

    const frame: InputFrame = {
      moveX,
      moveY,
      lookDeltaX: this.accumLookX,
      lookDeltaY: this.accumLookY,
      firing: this.mouseFiring || this.touchFiring,
      empTrigger: this.empQueued,
      jump: this.jumpQueued || this.keys.has('Space'),
      sprint,
    };

    this.accumLookX = 0;
    this.accumLookY = 0;
    this.empQueued = false;
    this.jumpQueued = false;
    return frame;
  };

  private onDeviceOrientation = (ev: DeviceOrientationEvent): void => {
    if (this.getMode() !== 'playing' || !this.getSettings().gyroEnabled) {
      this.lastGyroAlpha = ev.alpha;
      this.lastGyroBeta = ev.beta;
      return;
    }
    if (ev.alpha === null || ev.beta === null) return;

    if (this.lastGyroAlpha !== null && this.lastGyroBeta !== null) {
      let dAlpha = ev.alpha - this.lastGyroAlpha;
      if (dAlpha > 180) dAlpha -= 360;
      if (dAlpha < -180) dAlpha += 360;
      const dBeta = ev.beta - this.lastGyroBeta;

      // Ignore sudden sensor spikes
      if (Math.abs(dAlpha) < 15 && Math.abs(dBeta) < 15) {
        const sens = (Math.PI / 180) * 0.75 * this.getSettings().gyroSensitivity;
        this.accumLookX -= dAlpha * sens;
        this.accumLookY -= dBeta * sens;
      }
    }
    this.lastGyroAlpha = ev.alpha;
    this.lastGyroBeta = ev.beta;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const mode = this.getMode();
    if (e.code === 'Tab' || e.code === 'KeyM') {
      if (mode === 'playing' || mode === 'kpd') {
        e.preventDefault();
        this.onToggleKpd();
      }
      return;
    }

    if (mode !== 'playing') return;

    this.keys.add(e.code);
    if (e.code === 'KeyE') this.onTriggerInteract();
    if (e.code === 'KeyR') EventBus.emit('player:reload');
    if (e.code === 'KeyQ') this.empQueued = true;
    if (e.code === 'Digit1') EventBus.emit('weapon:switch', { weapon: 'osa84' });
    if (e.code === 'Digit2') EventBus.emit('weapon:switch', { weapon: 'dniproM' });
    if (e.code === 'Digit3') EventBus.emit('weapon:switch', { weapon: 'tripolX' });
    if (e.code === 'KeyH') EventBus.emit('player:useMedkit');
    if (e.code === 'KeyB') EventBus.emit('player:useBattery');
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerLockEvent = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.onPointerLockChange(this.pointerLocked);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.getMode() !== 'playing') return;
    if (this.isTouchCapable && this.getSettings().forceTouchControls) return;

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestPointerLockIfDesktop();
        this.mouseDragging = true;
      }
      this.mouseFiring = true;
    } else if (e.button === 2) {
      this.empQueued = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseFiring = false;
      this.mouseDragging = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.getMode() !== 'playing') return;
    if (this.pointerLocked || this.mouseDragging) {
      const sens = 0.0022 * this.getSettings().touchSensitivity;
      this.accumLookX += e.movementX * sens;
      this.accumLookY += e.movementY * sens;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.getMode() === 'playing') {
      e.preventDefault();
    }
  };

  dispose(): void {
    this.disableGyroscope();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockEvent);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}

export type { EngineCallbacks };
