import type { BallSkinId, GameState, StageMeta } from '../engine/types';
import { BALL_SKINS } from '../renderer/themes';
import { rubyGemSvg, starSvg } from './icons';

export type ModalKind = 'pause' | 'skins' | 'victory' | 'gameover' | null;

export interface ModalCallbacks {
  onResume: () => void;
  onRestart: () => void;
  onToggleSound: () => void;
  onSelectStage: (stageIndex: number) => void;
  onStartEndless: () => void;
  onSelectSkin: (skin: BallSkinId) => void;
  onNextStage: () => void;
  onUndoLastTurn: () => void;
}

export class Modals {
  private root: HTMLElement;
  private callbacks: ModalCallbacks;
  private activeModal: ModalKind = null;
  private lastVictoryGems = 0;

  constructor(root: HTMLElement, callbacks: ModalCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root && (this.activeModal === 'pause' || this.activeModal === 'skins')) {
        this.close();
        this.callbacks.onResume();
      }
    });
  }

  public isOpen(): boolean {
    return this.activeModal !== null;
  }

  public getActiveModal(): ModalKind {
    return this.activeModal;
  }

  public close(): void {
    this.activeModal = null;
    this.root.hidden = true;
    this.root.innerHTML = '';
  }

  public openPause(state: Readonly<GameState>, stages: readonly StageMeta[], muted: boolean): void {
    this.activeModal = 'pause';
    this.root.hidden = false;

    const subtitle =
      state.mode === 'endless'
        ? `Endlos-Modus · Runde ${state.turn}`
        : `Level ${state.stageIndex + 1} · ${state.stageName}`;

    const stageTilesHtml = stages
      .map((stage) => {
        const earned = state.stageStars[stage.index] ?? 0;
        const isCurrent = state.mode === 'stage' && state.stageIndex === stage.index;
        const starsHtml = [1, 2, 3]
          .map((n) => starSvg(earned >= n, 11))
          .join('');
        return `
          <button
            type="button"
            class="stage-tile${isCurrent ? ' is-current' : ''}"
            data-stage="${stage.index}"
            title="Level ${stage.index + 1}: ${stage.name}"
          >
            <span class="stage-tile-num">${stage.index + 1}</span>
            <span class="stage-tile-stars">${starsHtml}</span>
          </button>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Pause">
        <div class="modal-header">
          <div>
            <div class="modal-title">Pause</div>
            <div class="modal-subtitle">${subtitle}</div>
          </div>
          <button type="button" class="modal-close-btn" data-action="resume" aria-label="Schließen">×</button>
        </div>

        <div class="modal-actions-grid">
          <button type="button" class="modal-btn is-primary is-full" data-action="resume">
            Weiter
          </button>
          <button type="button" class="modal-btn" data-action="restart">
            Neustart
          </button>
          <button type="button" class="modal-btn" data-action="sound">
            Ton: ${muted ? 'Aus' : 'Ein'}
          </button>
          <button type="button" class="modal-btn" data-action="skins">
            Kugeln
          </button>
          <button type="button" class="modal-btn" data-action="endless">
            Endlos
          </button>
        </div>

        <div class="modal-section-label">Level-Auswahl</div>
        <div class="stage-grid">
          ${stageTilesHtml}
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLElement>('[data-action="resume"]').forEach((el) => {
      el.addEventListener('click', () => {
        this.close();
        this.callbacks.onResume();
      });
    });

    this.root.querySelector('[data-action="restart"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onRestart();
    });

    this.root.querySelector('[data-action="sound"]')?.addEventListener('click', () => {
      this.callbacks.onToggleSound();
    });

    this.root.querySelector('[data-action="skins"]')?.addEventListener('click', () => {
      this.openSkins(state);
    });

    this.root.querySelector('[data-action="endless"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onStartEndless();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stage);
        if (Number.isFinite(idx)) {
          this.close();
          this.callbacks.onSelectStage(idx);
        }
      });
    });
  }

  public openSkins(state: Readonly<GameState>): void {
    this.activeModal = 'skins';
    this.root.hidden = false;

    const cardsHtml = BALL_SKINS.map((skin) => {
      const selected = state.skin === skin.id;
      return `
        <button
          type="button"
          class="skin-card${selected ? ' is-selected' : ''}"
          data-skin="${skin.id}"
        >
          ${selected ? '<span class="skin-check-badge">✓</span>' : ''}
          <span class="skin-orb-preview" style="background: ${skin.previewGradient}; box-shadow: 0 0 14px ${skin.glow};"></span>
          <span class="skin-name">${skin.name}</span>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Kugel-Skins">
        <div class="modal-header">
          <div>
            <div class="modal-title">Kugeln</div>
            <div class="modal-subtitle">Wähle deinen Kugel-Skin</div>
          </div>
          <button type="button" class="modal-close-btn" data-action="close" aria-label="Schließen">×</button>
        </div>

        <div class="skin-grid">
          ${cardsHtml}
        </div>

        <div style="margin-top: 14px;">
          <button type="button" class="modal-btn is-primary" style="width: 100%;" data-action="close">
            Fertig
          </button>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLElement>('[data-action="close"]').forEach((el) => {
      el.addEventListener('click', () => {
        this.close();
        this.callbacks.onResume();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const skinId = btn.dataset.skin as BallSkinId;
        if (skinId) {
          this.callbacks.onSelectSkin(skinId);
          // Re-render cards with updated checkmark
          this.openSkins({ ...state, skin: skinId });
        }
      });
    });
  }

  public openVictory(
    state: Readonly<GameState>,
    totalStages: number,
    gemsAwarded: number
  ): void {
    this.activeModal = 'victory';
    this.lastVictoryGems = gemsAwarded;
    this.root.hidden = false;

    const hasNext = state.stageIndex + 1 < totalStages;
    const stars = Math.max(1, state.starsEarned);
    const starsHtml = [1, 2, 3]
      .map((n) => {
        const lit = stars >= n;
        return starSvg(lit, 42, `result-star-svg${lit ? ` is-lit delay-${n}` : ''}`);
      })
      .join('');

    this.root.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Gewonnen">
        <div class="result-hero">
          <div class="modal-title">Gewonnen!</div>
          <div class="modal-subtitle">Level ${state.stageIndex + 1} · ${state.stageName}</div>
          <div class="result-stars">${starsHtml}</div>
        </div>

        <div class="result-stats-row">
          <div class="result-stat-box">
            <span class="result-stat-label">Punkte</span>
            <span class="result-stat-value">${state.score}</span>
          </div>
          <div class="result-stat-box">
            <span class="result-stat-label">Belohnung</span>
            <span class="result-stat-value">+${this.lastVictoryGems} ${rubyGemSvg(17)}</span>
          </div>
        </div>

        <div class="result-actions-stack">
          ${
            hasNext
              ? '<button type="button" class="modal-btn is-primary" data-action="next">Nächstes Level</button>'
              : '<button type="button" class="modal-btn is-gold" data-action="endless">Endlos-Modus starten</button>'
          }
          <button type="button" class="modal-btn" data-action="replay">Nochmal spielen</button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onNextStage();
    });
    this.root.querySelector('[data-action="endless"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onStartEndless();
    });
    this.root.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onRestart();
    });
  }

  public openGameOver(state: Readonly<GameState>): void {
    this.activeModal = 'gameover';
    this.root.hidden = false;

    const canUndo = state.canUndo && state.gems >= state.inventory.undoCost;

    this.root.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Game Over">
        <div class="result-hero">
          <div class="modal-title">Game Over</div>
          <div class="modal-subtitle">
            ${
              state.mode === 'endless'
                ? `Endlos-Modus · Runde ${state.turn}`
                : `Level ${state.stageIndex + 1} · ${state.stageName}`
            }
          </div>
        </div>

        <div class="result-stats-row">
          <div class="result-stat-box">
            <span class="result-stat-label">Punkte</span>
            <span class="result-stat-value">${state.score}</span>
          </div>
          <div class="result-stat-box">
            <span class="result-stat-label">Rekord</span>
            <span class="result-stat-value">${state.highScore}</span>
          </div>
        </div>

        <div class="result-actions-stack">
          ${
            canUndo
              ? `<button type="button" class="modal-btn is-gold" data-action="undo">
                   Zug rückgängig (${state.inventory.undoCost} ${rubyGemSvg(14)})
                 </button>`
              : ''
          }
          <button type="button" class="modal-btn is-primary" data-action="retry">
            Nochmal
          </button>
          <button type="button" class="modal-btn" data-action="menu">
            Level-Auswahl
          </button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onUndoLastTurn();
    });
    this.root.querySelector('[data-action="retry"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onRestart();
    });
    this.root.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.callbacks.onResume();
    });
  }
}
