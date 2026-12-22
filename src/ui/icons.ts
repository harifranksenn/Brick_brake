/**
 * Crisp inline SVGs faithfully replicating the reference screenshots.
 */

export function rubyGemSvg(size = 13): string {
  return `<svg class="ruby-gem-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="12,1.5 20.5,7.5 20.5,16.5 12,22.5 3.5,16.5 3.5,7.5" fill="#e61e3c"/>
    <polygon points="12,1.5 20.5,7.5 16.5,9.2 12,5.6 7.5,9.2 3.5,7.5" fill="#ff6b86"/>
    <polygon points="12,5.6 16.5,9.2 16.5,14.8 12,18.4 7.5,14.8 7.5,9.2" fill="#ff2a4d"/>
    <polygon points="16.5,9.2 20.5,7.5 20.5,16.5 16.5,14.8" fill="#b8102a"/>
    <polygon points="12,18.4 16.5,14.8 20.5,16.5 12,22.5" fill="#8f0a20"/>
    <polygon points="7.5,9.2 12,5.6 12,11.8 7.5,14.8" fill="#ff92a6" opacity="0.55"/>
  </svg>`;
}

export function starSvg(lit: boolean, size = 18, extraClass = ''): string {
  const fill = lit ? '#f6cc36' : '#43332d';
  const stroke = lit ? '#ffe780' : '#2d221e';
  return `<svg class="${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
      fill="${fill}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`;
}

/** Top-left #1: Ball Skin button icon (orange/cream ball with diagonal motion lines) */
export function ballSkinIconSvg(): string {
  return `<svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <line x1="6.5" y1="21.5" x2="11.5" y2="16.5" stroke="#c8cedf" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
    <line x1="10.2" y1="23.5" x2="14.2" y2="19.5" stroke="#c8cedf" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>
    <line x1="4.8" y1="17.8" x2="8.8" y2="13.8" stroke="#c8cedf" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>
    <circle cx="16.2" cy="11.8" r="6.4" fill="url(#hudBallGrad)"/>
    <circle cx="14.2" cy="9.6" r="2" fill="#fff4df" opacity="0.65"/>
    <defs>
      <radialGradient id="hudBallGrad" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ffe0b5"/>
        <stop offset="55%" stop-color="#f2b580"/>
        <stop offset="100%" stop-color="#d97b42"/>
      </radialGradient>
    </defs>
  </svg>`;
}

/** Top-left #2: Bonus Balls (+●) icon */
export function bonusBallsIconSvg(): string {
  return `<svg width="26" height="24" viewBox="0 0 30 26" fill="none" aria-hidden="true">
    <path d="M8.5 9.5v8M4.5 13.5h8" stroke="#c9d0e3" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="19.8" cy="14" r="6" fill="#e6cbb0"/>
    <circle cx="18" cy="12" r="1.8" fill="#fff5e8" opacity="0.7"/>
  </svg>`;
}

/** Small badge above bonus balls icon matching screenshot */
export function bonusBadgeSvg(): string {
  return `<svg width="14" height="11" viewBox="0 0 16 12" fill="none" aria-hidden="true">
    <rect x="0.8" y="0.8" width="14.4" height="10.4" rx="2.2" fill="#3a4361" stroke="#b9c2da" stroke-width="1.3"/>
    <polygon points="6.5,3.5 11.2,6 6.5,8.5" fill="#d8dfef"/>
  </svg>`;
}

/** Top-right #2: Pause || icon */
export function pauseIconSvg(): string {
  return `<svg width="16" height="18" viewBox="0 0 18 20" fill="none" aria-hidden="true">
    <rect x="2.5" y="2" width="4.4" height="16" rx="2.2" fill="#f4d6b4"/>
    <rect x="11.1" y="2" width="4.4" height="16" rx="2.2" fill="#f4d6b4"/>
  </svg>`;
}

export function soundIconSvg(muted: boolean): string {
  if (muted) {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/>
      <path d="M22 9l-6 6M16 9l6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/>
    <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

/** Power-up #1: Target crosshair + green checkmark */
export function aimTargetSvg(): string {
  return `<svg width="34" height="34" viewBox="0 0 38 38" fill="none" aria-hidden="true">
    <circle cx="19" cy="18" r="11" stroke="#f7e28b" stroke-width="2.4" fill="rgba(246, 204, 54, 0.14)"/>
    <circle cx="19" cy="18" r="6" stroke="#f7e28b" stroke-width="2" fill="none"/>
    <circle cx="19" cy="18" r="2" fill="#ffe985"/>
    <line x1="19" y1="3.5" x2="19" y2="9" stroke="#f7e28b" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="19" y1="27" x2="19" y2="32.5" stroke="#f7e28b" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="4.5" y1="18" x2="10" y2="18" stroke="#f7e28b" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="28" y1="18" x2="33.5" y2="18" stroke="#f7e28b" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

export function greenCheckSvg(): string {
  return `<svg class="aim-check-overlay" width="32" height="28" viewBox="0 0 34 30" fill="none" aria-hidden="true">
    <path d="M5 15.5L13 23.5L29 6.5" stroke="#113310" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5 15.5L13 23.5L29 6.5" stroke="#2fe628" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/** Power-up #2: Cracked brick (Destroy Bottom Row) */
export function crackedBrickSvg(): string {
  return `<svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M3 4.5C3 3.67 3.67 3 4.5 3H12.8L10.5 11.2L14.4 15.2L11.2 25H4.5C3.67 25 3 24.33 3 23.5V4.5Z" fill="#f4d4b0"/>
    <path d="M16.2 3H23.5C24.33 3 25 3.67 25 4.5V23.5C25 24.33 24.33 25 23.5 25H14.6L18.2 14.6L14.2 10.6L16.2 3Z" fill="#e9c198"/>
  </svg>`;
}

/** Power-up #3: Overlapping balls (+50 Extra Balls) */
export function extraBallsSvg(): string {
  return `<svg width="32" height="26" viewBox="0 0 36 28" fill="none" aria-hidden="true">
    <circle cx="24" cy="9.5" r="7.2" fill="#4f4341"/>
    <circle cx="18.2" cy="14" r="7.4" fill="#c79e7c"/>
    <circle cx="12.2" cy="18.5" r="7.4" fill="#f6d8b6"/>
  </svg>`;
}

/** Power-up #4: Horizontal laser line (← ● →) */
export function laserLineSvg(): string {
  return `<svg width="36" height="24" viewBox="0 0 40 24" fill="none" aria-hidden="true">
    <path d="M13 12H4M4 12L8.5 7.8M4 12L8.5 16.2" stroke="#f4d4b0" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="20" cy="12" r="4.2" fill="#f4d4b0"/>
    <path d="M27 12H36M36 12L31.5 7.8M36 12L31.5 16.2" stroke="#f4d4b0" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/** Power-up #5: Blast all bricks (< > chevrons) */
export function blastAllSvg(): string {
  return `<svg width="34" height="24" viewBox="0 0 38 24" fill="none" aria-hidden="true">
    <polygon points="4,12 16.5,5.5 13.5,12 16.5,18.5" fill="#f4d4b0"/>
    <polygon points="34,12 21.5,5.5 24.5,12 21.5,18.5" fill="#f4d4b0"/>
  </svg>`;
}

/** Power-up #6: 4-dot dice / random smash block */
export function randomSmashSvg(): string {
  return `<svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="3" y="3" width="22" height="22" rx="3.2" fill="#f4d4b0"/>
    <circle cx="8.6" cy="8.6" r="2.1" fill="#465073"/>
    <circle cx="19.4" cy="8.6" r="2.1" fill="#465073"/>
    <circle cx="8.6" cy="19.4" r="2.1" fill="#465073"/>
    <circle cx="19.4" cy="19.4" r="2.1" fill="#465073"/>
  </svg>`;
}

/** Firing bar center: Vertical dots + downward arrow (Recall) */
export function recallArrowSvg(): string {
  return `<svg width="24" height="34" viewBox="0 0 24 34" fill="none" aria-hidden="true">
    <circle cx="12" cy="4.2" r="2.2" fill="#f4d4b0"/>
    <circle cx="12" cy="11.2" r="2.2" fill="#f4d4b0"/>
    <path d="M12 16V28.5" stroke="#f4d4b0" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M6.2 23.2L12 29.8L17.8 23.2" stroke="#f4d4b0" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/** Firing bar right: Curved Undo arrow ↩ */
export function undoArrowSvg(): string {
  return `<svg width="28" height="22" viewBox="0 0 32 24" fill="none" aria-hidden="true">
    <path d="M10.5 7.5H20.5C24.3 7.5 27 10.1 27 13.5C27 16.9 24.3 19.5 20.5 19.5H12.5"
      stroke="#f4d4b0" stroke-width="3.6" stroke-linecap="round"/>
    <polygon points="4.5,7.5 12.2,2.4 12.2,12.6" fill="#f4d4b0"/>
  </svg>`;
}
