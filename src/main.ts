import { SoundManager } from './audio/sound';
import { GameEngine } from './engine/gameState';
import type { BallSkinId, GameEvent, PowerUpType } from './engine/types';
import { GameCanvasRenderer } from './renderer/canvasRenderer';
import { BottomBar } from './ui/bottomBar';
import { HUD } from './ui/hud';
import { InputController } from './ui/input';
import { Modals } from './ui/modals';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const playfieldStage = document.getElementById('playfield-stage');
  const hudRoot = document.getElementById('hud-root');
  const bottomBarRoot = document.getElementById('bottom-bar-root');
  const modalRoot = document.getElementById('modal-root');
  const toastLayer = document.getElementById('toast-layer');
  const cancelHintEl = document.getElementById('aim-cancel-hint');

  if (
    !canvas ||
    !playfieldStage ||
    !hudRoot ||
    !bottomBarRoot ||
    !modalRoot ||
    !toastLayer ||
    !cancelHintEl
  ) {
    throw new Error('Missing required DOM elements for Bricks & Balls');
  }

  const engine = new GameEngine();
  const renderer = new GameCanvasRenderer(canvas);
  const sound = new SoundManager();

  let modalTimerId: number | null = null;
  const clearPendingModalTimer = (): void => {
    if (modalTimerId !== null) {
      window.clearTimeout(modalTimerId);
      modalTimerId = null;
    }
  };

  let hud!: HUD;
  let bottomBar!: BottomBar;
  let modals!: Modals;
  let input!: InputController;

  const syncUI = (): void => {
    const state = engine.getState();
    hud.update(state, sound.isMuted());
    bottomBar.update(state);
  };

  const resetRunEffects = (): void => {
    clearPendingModalTimer();
    input?.cancelActiveAim();
    renderer.resetEffects();
    syncUI();
  };

  hud = new HUD(hudRoot, toastLayer, {
    onOpenSkins: () => {
      sound.unlock();
      sound.playClick();
      input.cancelActiveAim();
      modals.openSkins(engine.getState());
    },
    onGrantBonusBalls: () => {
      sound.unlock();
      engine.grantBonusBalls(10);
      hud.showToast('+10 Kugeln erhalten!', 'gold');
      syncUI();
    },
    onToggle3D: () => {
      sound.unlock();
      sound.playClick();
      engine.toggle3D();
      hud.showToast(engine.getState().is3D ? '3D-Ansicht aktiv' : '2D-Ansicht aktiv');
      syncUI();
    },
    onOpenPause: () => {
      sound.unlock();
      sound.playClick();
      input.cancelActiveAim();
      modals.openPause(engine.getState(), engine.getStages(), sound.isMuted());
    },
    onToggleSound: () => {
      const muted = sound.toggleMute();
      hud.showToast(muted ? 'Ton aus' : 'Ton ein');
      syncUI();
    },
  });

  bottomBar = new BottomBar(bottomBarRoot, {
    onPowerUp: (type: PowerUpType) => {
      sound.unlock();
      const ok = engine.usePowerUp(type);
      if (!ok) {
        hud.showToast('Nicht verfügbar', 'warning');
        return;
      }
      const st = engine.getState();
      switch (type) {
        case 'aim':
          hud.showToast(
            st.inventory.extendedAim ? 'Erweitertes Zielen: Ein' : 'Erweitertes Zielen: Aus'
          );
          break;
        case 'destroyRow':
          hud.showToast('Unterste Reihe zerstört!', 'gold');
          break;
        case 'extraBalls':
          hud.showToast(`+50 Kugeln für nächsten Schuss!`, 'gold');
          break;
        case 'laserLine':
          hud.showToast('Laser-Salve abgefeuert!', 'gold');
          break;
        case 'damageAll':
          hud.showToast('Alle Steine getroffen!', 'gold');
          break;
        case 'shuffle':
          hud.showToast('Zufällige Steine zerschmettert!', 'gold');
          break;
      }
      syncUI();
    },
    onRecall: () => {
      sound.unlock();
      sound.playRecall();
      engine.recallBalls();
      syncUI();
    },
    onUndo: () => {
      sound.unlock();
      if (engine.undoTurn()) {
        sound.playPowerUp();
        renderer.resetEffects();
        hud.showToast('Zug rückgängig gemacht!', 'gold');
      } else {
        hud.showToast('Nicht genug Edelsteine (200)', 'warning');
      }
      syncUI();
    },
    onCycleSpeed: () => {
      sound.unlock();
      sound.playClick();
      const speed = engine.cycleSpeed();
      hud.showToast(`Tempo ${speed}x`);
      syncUI();
    },
  });

  modals = new Modals(modalRoot, {
    onResume: () => {
      sound.playClick();
      // If called from Game Over "Level-Auswahl" button, open Pause menu instead
      if (engine.getState().phase === 'gameover') {
        modals.openPause(engine.getState(), engine.getStages(), sound.isMuted());
      }
      syncUI();
    },
    onRestart: () => {
      sound.playClick();
      engine.restart();
      resetRunEffects();
    },
    onToggleSound: () => {
      sound.toggleMute();
      if (modals.getActiveModal() === 'pause') {
        modals.openPause(engine.getState(), engine.getStages(), sound.isMuted());
      }
      syncUI();
    },
    onSelectStage: (stageIndex: number) => {
      sound.playClick();
      engine.loadStage(stageIndex);
      resetRunEffects();
    },
    onStartEndless: () => {
      sound.playClick();
      engine.startEndless();
      resetRunEffects();
      hud.showToast('Endlos-Modus gestartet!', 'gold');
    },
    onSelectSkin: (skin: BallSkinId) => {
      sound.playClick();
      engine.setSkin(skin);
      syncUI();
    },
    onNextStage: () => {
      sound.playClick();
      const nextIndex = engine.getState().stageIndex + 1;
      engine.loadStage(nextIndex);
      resetRunEffects();
    },
    onUndoLastTurn: () => {
      sound.unlock();
      if (engine.undoTurn()) {
        sound.playPowerUp();
        renderer.resetEffects();
        hud.showToast('Zug rückgängig gemacht!', 'gold');
      } else {
        hud.showToast('Rückgängig nicht möglich', 'warning');
        engine.restart();
        resetRunEffects();
      }
      syncUI();
    },
  });

  input = new InputController(canvas, cancelHintEl, {
    getPhase: () => engine.getState().phase,
    isModalOpen: () => modals.isOpen(),
    clientToWorld: (clientX, clientY) => renderer.clientToWorld(clientX, clientY),
    onUnlockAudio: () => sound.unlock(),
    onAimMove: (worldX, worldY) => {
      const preview = engine.updateAimFromPoint(worldX, worldY);
      return preview.valid;
    },
    onAimCancel: () => {
      engine.clearAim();
    },
    onFire: () => {
      if (engine.fire()) {
        sound.playClick();
        syncUI();
      }
    },
    onRecall: () => {
      sound.playRecall();
      engine.recallBalls();
      syncUI();
    },
    onTogglePause: () => {
      const active = modals.getActiveModal();
      if (active === 'pause' || active === 'skins') {
        modals.close();
        sound.playClick();
      } else if (!modals.isOpen()) {
        sound.playClick();
        modals.openPause(engine.getState(), engine.getStages(), sound.isMuted());
      }
    },
    onToggle3D: () => {
      sound.playClick();
      engine.toggle3D();
      hud.showToast(engine.getState().is3D ? '3D-Ansicht aktiv' : '2D-Ansicht aktiv');
      syncUI();
    },
  });

  // Route every engine event once to renderer + audio + overlays
  engine.onEvent((ev: GameEvent) => {
    renderer.handleEvent(ev);

    switch (ev.type) {
      case 'brickHit':
        sound.playBrickHit(ev.combo);
        break;
      case 'brickBreak':
        sound.playBrickBreak();
        break;
      case 'wallBounce':
        sound.playWallBounce();
        break;
      case 'plusOne':
        sound.playPlusOne();
        break;
      case 'scatter':
        sound.playScatter();
        break;
      case 'laserFire':
        sound.playLaser();
        break;
      case 'powerUp':
        if (ev.powerUp === 'aim') {
          sound.playClick();
        } else {
          sound.playPowerUp();
        }
        break;
      case 'starEarned':
        sound.playStar();
        hud.showToast(`★ Stern ${ev.stars}! +${ev.gemsAwarded} Edelsteine`, 'gold');
        break;
      case 'victory':
        sound.playVictory();
        clearPendingModalTimer();
        modalTimerId = window.setTimeout(() => {
          modalTimerId = null;
          if (engine.getState().phase === 'won') {
            modals.openVictory(engine.getState(), engine.getStages().length, ev.gemsAwarded);
          }
        }, 420);
        break;
      case 'gameOver':
        sound.playGameOver();
        clearPendingModalTimer();
        modalTimerId = window.setTimeout(() => {
          modalTimerId = null;
          if (engine.getState().phase === 'gameover') {
            modals.openGameOver(engine.getState());
          }
        }, 260);
        break;
      case 'turnEnd':
        break;
    }
  });

  // Keep canvas crisp across window & container resizes
  const handleResize = (): void => {
    renderer.resize();
  };
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(handleResize);
    observer.observe(playfieldStage);
  }

  // Initial sync & render
  renderer.resize();
  syncUI();

  // Main animation loop (clamped dt <= 0.05, pauses simulation when modal is open)
  let lastTime = performance.now();
  const frame = (now: number): void => {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.max(0, Math.min(rawDt, 0.05));

    if (!modals.isOpen()) {
      engine.step(dt);
      syncUI();
      renderer.render(engine.getState(), dt);
    } else {
      renderer.render(engine.getState(), 0);
    }

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
