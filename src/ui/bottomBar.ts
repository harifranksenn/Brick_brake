import type { GameState, PowerUpType } from '../engine/types';
import {
  aimTargetSvg,
  blastAllSvg,
  crackedBrickSvg,
  extraBallsSvg,
  greenCheckSvg,
  laserLineSvg,
  randomSmashSvg,
  recallArrowSvg,
  rubyGemSvg,
  undoArrowSvg,
} from './icons';

export interface BottomBarCallbacks {
  onPowerUp: (type: PowerUpType) => void;
  onRecall: () => void;
  onUndo: () => void;
  onCycleSpeed: () => void;
}

type BarMode = 'aiming' | 'firing';

export class BottomBar {
  private root: HTMLElement;
  private callbacks: BottomBarCallbacks;
  private currentMode: BarMode | null = null;
  private lastSignature = '';

  constructor(root: HTMLElement, callbacks: BottomBarCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
  }

  public update(state: Readonly<GameState>): void {
    const mode: BarMode = state.phase === 'firing' ? 'firing' : 'aiming';

    if (mode !== this.currentMode) {
      this.currentMode = mode;
      this.lastSignature = '';
      if (mode === 'aiming') {
        this.mountAimingBar();
      } else {
        this.mountFiringBar();
      }
    }

    if (mode === 'aiming') {
      this.updateAimingBar(state);
    } else {
      this.updateFiringBar(state);
    }
  }

  private mountAimingBar(): void {
    this.root.innerHTML = `
      <div class="aiming-bar-grid">
        <button type="button" class="powerup-card is-aim-card" data-pu="aim" title="Erweiterte Ziellinie umschalten">
          <span class="powerup-icon-wrap">
            ${aimTargetSvg()}
            <span data-role="aim-check">${greenCheckSvg()}</span>
          </span>
        </button>

        <button type="button" class="powerup-card" data-pu="destroyRow" title="Unterste Reihe zerstören (100 Edelsteine)">
          <span class="powerup-icon-wrap">${crackedBrickSvg()}</span>
          <span class="powerup-label" data-role="destroy-cost">100${rubyGemSvg(12)}</span>
        </button>

        <button type="button" class="powerup-card" data-pu="extraBalls" title="+50 Extra-Kugeln für den nächsten Schuss">
          <span class="powerup-sub-badge" data-role="extra-armed" hidden>+50</span>
          <span class="powerup-icon-wrap">${extraBallsSvg()}</span>
          <span class="powerup-label" data-role="extra-count">x 10</span>
        </button>

        <button type="button" class="powerup-card" data-pu="laserLine" title="Horizontale Laser-Linien abfeuern">
          <span class="powerup-icon-wrap">${laserLineSvg()}</span>
          <span class="powerup-label" data-role="laser-count">x 1</span>
        </button>

        <button type="button" class="powerup-card" data-pu="damageAll" title="Alle Steine beschädigen (100 Edelsteine)">
          <span class="powerup-icon-wrap">${blastAllSvg()}</span>
          <span class="powerup-label" data-role="damage-cost">100${rubyGemSvg(12)}</span>
        </button>

        <button type="button" class="powerup-card" data-pu="shuffle" title="Zufällige Steine zerschmettern">
          <span class="powerup-icon-wrap">${randomSmashSvg()}</span>
          <span class="powerup-label" data-role="shuffle-count">x 2</span>
        </button>
      </div>
    `;

    const buttons = this.root.querySelectorAll<HTMLButtonElement>('[data-pu]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const pu = btn.dataset.pu as PowerUpType;
        if (pu) this.callbacks.onPowerUp(pu);
      });
    });
  }

  private updateAimingBar(state: Readonly<GameState>): void {
    const inv = state.inventory;
    const canAct = state.phase === 'aiming';
    const hasBricks = state.bricks.length > 0;

    const sig = [
      canAct,
      hasBricks,
      inv.extendedAim,
      state.gems,
      inv.destroyRowCost,
      inv.extraBallsCount,
      state.extraBallsNextTurn,
      inv.laserLineCount,
      inv.damageAllCost,
      inv.shuffleCount,
    ].join('|');

    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const aimBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="aim"]')!;
    const aimCheck = this.root.querySelector<HTMLElement>('[data-role="aim-check"]')!;
    aimBtn.classList.toggle('is-aim-active', inv.extendedAim);
    aimBtn.disabled = !canAct;
    aimCheck.hidden = !inv.extendedAim;

    const destroyBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="destroyRow"]')!;
    const destroyCostEl = this.root.querySelector<HTMLElement>('[data-role="destroy-cost"]')!;
    destroyCostEl.innerHTML = `${inv.destroyRowCost}${rubyGemSvg(12)}`;
    destroyBtn.disabled = !canAct || !hasBricks || state.gems < inv.destroyRowCost;

    const extraBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="extraBalls"]')!;
    const extraCountEl = this.root.querySelector<HTMLElement>('[data-role="extra-count"]')!;
    const extraArmed = this.root.querySelector<HTMLElement>('[data-role="extra-armed"]')!;
    extraCountEl.textContent = `x ${inv.extraBallsCount}`;
    extraBtn.disabled = !canAct || inv.extraBallsCount <= 0;
    extraBtn.classList.toggle('is-armed', state.extraBallsNextTurn > 0);
    if (state.extraBallsNextTurn > 0) {
      extraArmed.textContent = `+${state.extraBallsNextTurn}`;
      extraArmed.hidden = false;
    } else {
      extraArmed.hidden = true;
    }

    const laserBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="laserLine"]')!;
    const laserCountEl = this.root.querySelector<HTMLElement>('[data-role="laser-count"]')!;
    laserCountEl.textContent = `x ${inv.laserLineCount}`;
    laserBtn.disabled = !canAct || !hasBricks || inv.laserLineCount <= 0;

    const damageBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="damageAll"]')!;
    const damageCostEl = this.root.querySelector<HTMLElement>('[data-role="damage-cost"]')!;
    damageCostEl.innerHTML = `${inv.damageAllCost}${rubyGemSvg(12)}`;
    damageBtn.disabled = !canAct || !hasBricks || state.gems < inv.damageAllCost;

    const shuffleBtn = this.root.querySelector<HTMLButtonElement>('[data-pu="shuffle"]')!;
    const shuffleCountEl = this.root.querySelector<HTMLElement>('[data-role="shuffle-count"]')!;
    shuffleCountEl.textContent = `x ${inv.shuffleCount}`;
    shuffleBtn.disabled = !canAct || !hasBricks || inv.shuffleCount <= 0;
  }

  private mountFiringBar(): void {
    this.root.innerHTML = `
      <div class="firing-bar-row">
        <button type="button" class="speed-btn" data-role="speed-btn" title="Geschwindigkeit wechseln">
          <span data-role="speed-val">1x</span>
          <span class="speed-sub">Tempo</span>
        </button>

        <button type="button" class="recall-btn" data-role="recall-btn" aria-label="Kugeln zurückrufen" title="Kugeln zurückrufen (Leertaste)">
          ${recallArrowSvg()}
        </button>

        <button type="button" class="undo-btn" data-role="undo-btn" aria-label="Zug rückgängig machen" title="Zug rückgängig (200 Edelsteine)">
          ${undoArrowSvg()}
          <span class="undo-cost-row" data-role="undo-cost">${rubyGemSvg(12)}200</span>
        </button>
      </div>
    `;

    this.root
      .querySelector('[data-role="speed-btn"]')
      ?.addEventListener('click', () => this.callbacks.onCycleSpeed());
    this.root
      .querySelector('[data-role="recall-btn"]')
      ?.addEventListener('click', () => this.callbacks.onRecall());
    this.root
      .querySelector('[data-role="undo-btn"]')
      ?.addEventListener('click', () => this.callbacks.onUndo());
  }

  private updateFiringBar(state: Readonly<GameState>): void {
    const speedDisplay = Math.round(state.speedMultiplier);
    const canUndo = state.canUndo && state.gems >= state.inventory.undoCost;
    const sig = `${speedDisplay}|${canUndo}|${state.inventory.undoCost}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const speedBtn = this.root.querySelector<HTMLButtonElement>('[data-role="speed-btn"]')!;
    const speedVal = this.root.querySelector<HTMLElement>('[data-role="speed-val"]')!;
    speedVal.textContent = `${speedDisplay}x`;
    speedBtn.classList.toggle('is-fast', speedDisplay > 1);

    const undoBtn = this.root.querySelector<HTMLButtonElement>('[data-role="undo-btn"]')!;
    const undoCostEl = this.root.querySelector<HTMLElement>('[data-role="undo-cost"]')!;
    undoCostEl.innerHTML = `${rubyGemSvg(12)}${state.inventory.undoCost}`;
    undoBtn.disabled = !canUndo;
  }
}
