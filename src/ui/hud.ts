import type { GameState } from '../engine/types';
import {
  ballSkinIconSvg,
  bonusBadgeSvg,
  bonusBallsIconSvg,
  pauseIconSvg,
  rubyGemSvg,
  soundIconSvg,
  starSvg,
} from './icons';

export interface HudCallbacks {
  onOpenSkins: () => void;
  onGrantBonusBalls: () => void;
  onToggle3D: () => void;
  onOpenPause: () => void;
  onToggleSound: () => void;
}

export class HUD {
  private root: HTMLElement;
  private toastLayer: HTMLElement;
  private callbacks: HudCallbacks;

  private stageBtn!: HTMLButtonElement;
  private gemCountEl!: HTMLElement;
  private soundBtn!: HTMLButtonElement;
  private skinBtn!: HTMLButtonElement;
  private skinNotifDot!: HTMLElement;
  private bonusBtn!: HTMLButtonElement;
  private btn3D!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;

  private progressFill!: HTMLElement;
  private starEls: HTMLElement[] = [];
  private scoreEl!: HTMLElement;

  private lastStarsEarned = -1;
  private lastScore = -1;
  private lastGems = -1;
  private lastStageKey = '';
  private lastIs3D: boolean | null = null;
  private lastMuted: boolean | null = null;
  private skinNotifSeen = false;

  constructor(root: HTMLElement, toastLayer: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.toastLayer = toastLayer;
    this.callbacks = callbacks;
    this.mount();
  }

  private mount(): void {
    this.root.innerHTML = `
      <div class="hud-meta-strip">
        <button type="button" class="hud-stage-pill" data-role="stage-pill" title="Level wechseln">
          <span class="hud-stage-badge" data-role="stage-label">Level 1</span>
          <span data-role="stage-sub"></span>
        </button>
        <div class="hud-meta-right">
          <div class="hud-gem-pill" title="Edelsteine">
            ${rubyGemSvg(13)}
            <span data-role="gem-count">500</span>
          </div>
          <button type="button" class="hud-sound-mini" data-role="sound-btn" aria-label="Ton ein/aus" title="Ton ein/aus">
            ${soundIconSvg(false)}
          </button>
        </div>
      </div>

      <div class="hud-main-row">
        <div class="hud-cluster">
          <button type="button" class="hud-circle-btn" data-role="skin-btn" aria-label="Kugel-Skins" title="Kugel-Skins">
            ${ballSkinIconSvg()}
            <span class="hud-notif-dot" data-role="skin-dot"></span>
          </button>
          <button type="button" class="hud-circle-btn" data-role="bonus-btn" aria-label="+10 Bonus-Kugeln" title="+10 Bonus-Kugeln">
            ${bonusBallsIconSvg()}
            <span class="hud-mini-badge">${bonusBadgeSvg()}</span>
          </button>
        </div>

        <div class="hud-center">
          <div class="star-progress-wrap">
            <div class="star-row">
              <span class="hud-star star-1" data-star="1">${starSvg(false, 18)}</span>
              <span class="hud-star star-2" data-star="2">${starSvg(false, 18)}</span>
              <span class="hud-star star-3" data-star="3">${starSvg(false, 18)}</span>
            </div>
            <div class="progress-trough">
              <div class="progress-fill" data-role="progress-fill"></div>
            </div>
          </div>
          <div class="hud-score" data-role="score">0</div>
        </div>

        <div class="hud-cluster">
          <button type="button" class="hud-circle-btn btn-3d" data-role="btn-3d" aria-label="3D-Ansicht umschalten" aria-pressed="false" title="3D-Modus (Taste 3)">
            3D
          </button>
          <button type="button" class="hud-circle-btn" data-role="pause-btn" aria-label="Pause" title="Pause / Menü (Esc)">
            ${pauseIconSvg()}
          </button>
        </div>
      </div>
    `;

    this.stageBtn = this.root.querySelector('[data-role="stage-pill"]')!;
    this.gemCountEl = this.root.querySelector('[data-role="gem-count"]')!;
    this.soundBtn = this.root.querySelector('[data-role="sound-btn"]')!;
    this.skinBtn = this.root.querySelector('[data-role="skin-btn"]')!;
    this.skinNotifDot = this.root.querySelector('[data-role="skin-dot"]')!;
    this.bonusBtn = this.root.querySelector('[data-role="bonus-btn"]')!;
    this.btn3D = this.root.querySelector('[data-role="btn-3d"]')!;
    this.pauseBtn = this.root.querySelector('[data-role="pause-btn"]')!;
    this.progressFill = this.root.querySelector('[data-role="progress-fill"]')!;
    this.scoreEl = this.root.querySelector('[data-role="score"]')!;
    this.starEls = [
      this.root.querySelector('[data-star="1"]')!,
      this.root.querySelector('[data-star="2"]')!,
      this.root.querySelector('[data-star="3"]')!,
    ];

    this.skinBtn.addEventListener('click', () => {
      this.skinNotifSeen = true;
      this.skinNotifDot.style.display = 'none';
      this.callbacks.onOpenSkins();
    });
    this.bonusBtn.addEventListener('click', () => this.callbacks.onGrantBonusBalls());
    this.btn3D.addEventListener('click', () => this.callbacks.onToggle3D());
    this.pauseBtn.addEventListener('click', () => this.callbacks.onOpenPause());
    this.stageBtn.addEventListener('click', () => this.callbacks.onOpenPause());
    this.soundBtn.addEventListener('click', () => this.callbacks.onToggleSound());
  }

  public update(state: Readonly<GameState>, muted: boolean): void {
    // Stage / mode meta strip
    const stageKey =
      state.mode === 'endless'
        ? `endless:${state.turn}`
        : `stage:${state.stageIndex}:${state.stageName}`;
    if (stageKey !== this.lastStageKey) {
      this.lastStageKey = stageKey;
      const labelEl = this.stageBtn.querySelector('[data-role="stage-label"]')!;
      const subEl = this.stageBtn.querySelector('[data-role="stage-sub"]')!;
      if (state.mode === 'endless') {
        labelEl.textContent = 'Endlos';
        subEl.textContent = `Runde ${state.turn}`;
      } else {
        labelEl.textContent = `Level ${state.stageIndex + 1}`;
        subEl.textContent = state.stageName ? `· ${state.stageName}` : '';
      }
    }

    // Gem balance
    if (state.gems !== this.lastGems) {
      this.lastGems = state.gems;
      this.gemCountEl.textContent = state.gems.toString();
    }

    // Sound icon
    if (muted !== this.lastMuted) {
      this.lastMuted = muted;
      this.soundBtn.innerHTML = soundIconSvg(muted);
      this.soundBtn.classList.toggle('is-muted', muted);
    }

    // 3D button state
    if (state.is3D !== this.lastIs3D) {
      this.lastIs3D = state.is3D;
      this.btn3D.classList.toggle('is-active', state.is3D);
      this.btn3D.setAttribute('aria-pressed', state.is3D ? 'true' : 'false');
    }

    // Score & piecewise star progress bar (aligns visually with 15%, 75%, 100% stars)
    if (state.score !== this.lastScore || state.starsEarned !== this.lastStarsEarned) {
      const prevStars = this.lastStarsEarned;
      this.lastScore = state.score;
      this.scoreEl.textContent = state.score.toString();

      const fillPct = this.computeProgressPercent(state.score, state.starThresholds);
      this.progressFill.style.width = `${fillPct.toFixed(1)}%`;

      if (state.starsEarned !== prevStars) {
        this.lastStarsEarned = state.starsEarned;
        for (let i = 0; i < 3; i++) {
          const starNum = i + 1;
          const lit = state.starsEarned >= starNum;
          const el = this.starEls[i];
          el.innerHTML = starSvg(lit, 18);
          el.classList.toggle('is-lit', lit);
          if (lit && prevStars >= 0 && starNum > prevStars) {
            el.classList.remove('is-popping');
            // Force reflow to restart pop animation cleanly
            void el.offsetWidth;
            el.classList.add('is-popping');
          }
        }
      }
    }

    if (this.skinNotifSeen) {
      this.skinNotifDot.style.display = 'none';
    }
  }

  private computeProgressPercent(
    score: number,
    thresholds: readonly [number, number, number]
  ): number {
    const [t1, t2, t3] = thresholds;
    if (score <= 0 || t3 <= 0) return 0;
    if (score >= t3) return 100;
    if (score <= t1) {
      return t1 > 0 ? (score / t1) * 15 : 15;
    }
    if (score <= t2) {
      const span = Math.max(1, t2 - t1);
      return 15 + ((score - t1) / span) * 60;
    }
    const span = Math.max(1, t3 - t2);
    return 75 + ((score - t2) / span) * 25;
  }

  public showToast(text: string, variant: 'default' | 'gold' | 'warning' = 'default'): void {
    // Limit simultaneous stacked toasts to keep playfield unobstructed
    while (this.toastLayer.children.length >= 2) {
      this.toastLayer.firstElementChild?.remove();
    }

    const toast = document.createElement('div');
    toast.className = `hud-toast${variant === 'gold' ? ' is-gold' : variant === 'warning' ? ' is-warning' : ''}`;
    toast.textContent = text;
    this.toastLayer.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 1750);
  }
}
