import { LAUNCH_Y } from '../engine/types';
import type { GamePhase, Vec2 } from '../engine/types';

export interface InputCallbacks {
  getPhase: () => GamePhase;
  isModalOpen: () => boolean;
  clientToWorld: (clientX: number, clientY: number) => Vec2;
  onUnlockAudio: () => void;
  onAimMove: (worldX: number, worldY: number) => boolean;
  onAimCancel: () => void;
  onFire: () => void;
  onRecall: () => void;
  onTogglePause: () => void;
  onToggle3D: () => void;
}

/**
 * Unified Pointer Events (mouse + touch) & Keyboard controller.
 * - Direct-aims toward cursor/finger on canvas.
 * - Dragging below the launch floor cancels gracefully without firing.
 */
export class InputController {
  private canvas: HTMLCanvasElement;
  private cancelHintEl: HTMLElement;
  private callbacks: InputCallbacks;

  private activePointerId: number | null = null;
  private lastAimValid = false;

  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handlePointerCancelBound: (e: PointerEvent) => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    cancelHintEl: HTMLElement,
    callbacks: InputCallbacks
  ) {
    this.canvas = canvas;
    this.cancelHintEl = cancelHintEl;
    this.callbacks = callbacks;

    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handlePointerCancelBound = this.onPointerCancel.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);

    this.attach();
  }

  private attach(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerCancelBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
  }

  public destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerCancelBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
  }

  public cancelActiveAim(): void {
    if (this.activePointerId !== null) {
      try {
        this.canvas.releasePointerCapture(this.activePointerId);
      } catch {
        // Ignore if capture already released
      }
      this.activePointerId = null;
    }
    this.lastAimValid = false;
    this.cancelHintEl.hidden = true;
    this.callbacks.onAimCancel();
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.callbacks.onUnlockAudio();

    if (this.callbacks.isModalOpen()) return;
    if (this.callbacks.getPhase() !== 'aiming') return;

    e.preventDefault();
    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events or unsupported environments
    }

    this.updateAimFromEvent(e);
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    if (this.callbacks.isModalOpen() || this.callbacks.getPhase() !== 'aiming') {
      this.cancelActiveAim();
      return;
    }

    e.preventDefault();
    this.updateAimFromEvent(e);
  }

  private onPointerUp(e: PointerEvent): void {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    e.preventDefault();

    this.updateAimFromEvent(e);

    const shouldFire =
      this.lastAimValid &&
      !this.callbacks.isModalOpen() &&
      this.callbacks.getPhase() === 'aiming';

    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    this.activePointerId = null;
    this.cancelHintEl.hidden = true;

    if (shouldFire) {
      this.callbacks.onFire();
    } else {
      this.callbacks.onAimCancel();
    }
    this.lastAimValid = false;
  }

  private onPointerCancel(e: PointerEvent): void {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    this.cancelActiveAim();
  }

  private updateAimFromEvent(e: PointerEvent): void {
    const world = this.callbacks.clientToWorld(e.clientX, e.clientY);

    // Dragging at or below launch floor cancels gracefully
    if (world.y >= LAUNCH_Y - 6) {
      this.lastAimValid = false;
      this.callbacks.onAimCancel();
      this.cancelHintEl.hidden = false;
      return;
    }

    const valid = this.callbacks.onAimMove(world.x, world.y);
    this.lastAimValid = valid;
    this.cancelHintEl.hidden = valid;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    this.callbacks.onUnlockAudio();

    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      this.cancelActiveAim();
      this.callbacks.onTogglePause();
      return;
    }

    if (this.callbacks.isModalOpen()) return;

    if (e.key === '3') {
      e.preventDefault();
      this.callbacks.onToggle3D();
      return;
    }

    if ((e.key === ' ' || e.key === 'ArrowDown') && this.callbacks.getPhase() === 'firing') {
      e.preventDefault();
      this.callbacks.onRecall();
    }
  }
}
