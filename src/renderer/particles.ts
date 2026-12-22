import { WORLD_HEIGHT, WORLD_WIDTH, type GameEvent } from '../engine/types';
import { PLAYFIELD_THEME, getVariantParticleColor } from './themes';

interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'rect' | 'circle' | 'confetti';
  aspect: number;
}

interface PulseRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  glow: string;
  fontSize: number;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 260;
const MAX_RINGS = 40;
const MAX_TEXTS = 36;
const CONFETTI_COLORS = ['#ffd833', '#ff6e14', '#1de982', '#1cd6ff', '#ff477e', '#c084fc'];

export class ParticleSystem {
  private particles: ShardParticle[] = [];
  private rings: PulseRing[] = [];
  private texts: FloatingText[] = [];
  private shakeMagnitude = 0;
  private shakeTime = 0;

  public clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
    this.shakeMagnitude = 0;
  }

  public addShake(amount: number): void {
    this.shakeMagnitude = Math.min(5.5, Math.max(this.shakeMagnitude, amount));
  }

  public getShakeOffset(): { x: number; y: number } {
    if (this.shakeMagnitude < 0.08) {
      return { x: 0, y: 0 };
    }
    const angle = this.shakeTime * 57.3;
    return {
      x: Math.cos(angle) * this.shakeMagnitude,
      y: Math.sin(angle * 1.37) * this.shakeMagnitude,
    };
  }

  public handleEvent(ev: GameEvent): void {
    switch (ev.type) {
      case 'brickHit':
        this.spawnHitSparks(ev.x, ev.y, ev.variant);
        break;

      case 'brickBreak':
        this.spawnBrickShatter(ev.x, ev.y, ev.variant, ev.combo);
        this.addShake(Math.min(2.8, 1.0 + Math.min(ev.combo, 20) * 0.08));
        break;

      case 'plusOne':
        this.spawnRing(ev.x, ev.y, 10, 26, PLAYFIELD_THEME.plusOneHighlight, 2.2, 0.34);
        this.spawnFloatingText(
          ev.x,
          ev.y - 6,
          `+${ev.value || 1}`,
          '#ff9b3d',
          'rgba(240, 110, 20, 0.65)',
          15,
          0.75
        );
        this.spawnRadialBurst(ev.x, ev.y, 6, '#ffa84c', 65, 130, 2.4, 0.35);
        break;

      case 'scatter':
        this.spawnRing(ev.x, ev.y, 9, 32, PLAYFIELD_THEME.scatterRim, 2.6, 0.36);
        this.spawnRadialBurst(ev.x, ev.y, 9, PLAYFIELD_THEME.scatterArrow, 80, 175, 2.6, 0.36);
        break;

      case 'laserFire':
        this.spawnRing(ev.x, ev.y, 10, 42, PLAYFIELD_THEME.laserMid, 3.0, 0.34);
        this.spawnLaserMotes(ev.x, ev.y, ev.orientation);
        this.addShake(3.2);
        break;

      case 'wallBounce':
        if (this.particles.length < MAX_PARTICLES - 40) {
          this.spawnRadialBurst(ev.x, ev.y, 2, 'rgba(202, 215, 232, 0.7)', 30, 75, 1.8, 0.18);
        }
        break;

      case 'powerUp':
        this.handlePowerUpVisual(ev.powerUp, ev.x, ev.y, ev.value);
        break;

      case 'starEarned':
        this.spawnRadialBurst(WORLD_WIDTH * 0.5, 28, 16, '#ffd833', 90, 220, 3.2, 0.65);
        break;

      case 'victory':
        this.spawnVictoryConfetti();
        this.addShake(2.5);
        break;

      case 'gameOver':
        this.addShake(4.2);
        break;

      case 'turnEnd':
        break;
    }
  }

  private handlePowerUpVisual(
    powerUp: Extract<GameEvent, { type: 'powerUp' }>['powerUp'],
    x: number,
    y: number,
    value?: number
  ): void {
    const cx = Number.isFinite(x) && x > 0 ? x : WORLD_WIDTH * 0.5;
    const cy = Number.isFinite(y) && y > 0 ? y : WORLD_HEIGHT * 0.5;

    switch (powerUp) {
      case 'destroyRow':
        this.spawnRing(cx, cy, 16, 110, '#ff6e14', 3.5, 0.42);
        this.spawnFloatingText(cx, cy - 12, 'REIHE WEG!', '#ffb84d', 'rgba(255, 102, 0, 0.6)', 15, 0.9);
        this.addShake(4.5);
        break;
      case 'extraBalls':
        this.spawnRing(cx, cy, 12, 46, '#ffd833', 2.8, 0.4);
        this.spawnRadialBurst(cx, cy, 14, '#ffd833', 70, 180, 3.0, 0.55);
        this.spawnFloatingText(
          cx,
          cy - 22,
          `+${value ?? 50} KUGELN`,
          '#ffe052',
          'rgba(255, 216, 51, 0.55)',
          14,
          0.95
        );
        break;
      case 'laserLine':
        this.spawnRing(cx, cy, 14, 72, PLAYFIELD_THEME.laserOuter, 3.2, 0.38);
        this.addShake(3.8);
        break;
      case 'damageAll':
        this.spawnRing(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.42, 24, 240, '#ff7315', 4.0, 0.48);
        this.spawnRadialBurst(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.42, 24, '#ffb347', 110, 290, 3.2, 0.52);
        this.addShake(4.8);
        break;
      case 'shuffle':
        this.spawnRing(cx, cy, 14, 95, '#64d8ff', 3.0, 0.42);
        this.spawnRadialBurst(cx, cy, 18, '#7ce3ff', 80, 210, 3.0, 0.48);
        this.addShake(3.0);
        break;
      case 'aim':
        break;
    }
  }

  private spawnHitSparks(x: number, y: number, variant: 'slate' | 'armored' | 'gold'): void {
    // Keep hit sparks light during 80-ball chaos so framerate remains silky smooth
    if (this.particles.length >= MAX_PARTICLES - 25) return;

    const count = this.particles.length > 140 ? 1 : 3;
    const baseColor = variant === 'gold' ? '#ffe082' : '#d6e3f4';
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 115;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.8 + Math.random() * 1.6,
        rot: angle,
        vrot: 0,
        color: i === 0 ? '#ffffff' : baseColor,
        life: 0.16 + Math.random() * 0.12,
        maxLife: 0.28,
        gravity: 90,
        shape: 'circle',
        aspect: 1,
      });
    }
  }

  private spawnBrickShatter(
    x: number,
    y: number,
    variant: 'slate' | 'armored' | 'gold',
    combo: number
  ): void {
    const primary = getVariantParticleColor(variant);
    const bright = variant === 'gold' ? '#fff0a8' : '#cad7e8';
    const count = this.particles.length > 180 ? 6 : 11;

    this.spawnRing(x, y, 8, 30, bright, 2.0, 0.24);

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 65 + Math.random() * 165;
      const maxLife = 0.34 + Math.random() * 0.28;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: 3.4 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: i % 3 === 0 ? bright : primary,
        life: maxLife,
        maxLife,
        gravity: 340,
        shape: 'rect',
        aspect: 0.65 + Math.random() * 0.6,
      });
    }

    if (combo >= 15 && combo % 10 === 0) {
      this.spawnFloatingText(
        x,
        y - 4,
        `${combo}x!`,
        '#ffd833',
        'rgba(255, 216, 51, 0.55)',
        13,
        0.65
      );
    }
  }

  private spawnLaserMotes(x: number, y: number, orientation: 'h' | 'v' | 'x'): void {
    const spawnHorizontal = orientation === 'h' || orientation === 'x';
    const spawnVertical = orientation === 'v' || orientation === 'x';

    if (spawnHorizontal) {
      for (let i = 0; i < 12; i++) {
        const px = (WORLD_WIDTH / 12) * (i + Math.random());
        const maxLife = 0.22 + Math.random() * 0.16;
        this.pushParticle({
          x: px,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 45,
          vy: (Math.random() - 0.5) * 85,
          size: 2.0 + Math.random() * 2.0,
          rot: 0,
          vrot: 0,
          color: i % 2 === 0 ? '#ffffff' : PLAYFIELD_THEME.laserMid,
          life: maxLife,
          maxLife,
          gravity: 0,
          shape: 'circle',
          aspect: 1,
        });
      }
    }

    if (spawnVertical) {
      for (let i = 0; i < 12; i++) {
        const py = 44 + ((WORLD_HEIGHT - 60) / 12) * (i + Math.random());
        const maxLife = 0.22 + Math.random() * 0.16;
        this.pushParticle({
          x: x + (Math.random() - 0.5) * 8,
          y: py,
          vx: (Math.random() - 0.5) * 85,
          vy: (Math.random() - 0.5) * 45,
          size: 2.0 + Math.random() * 2.0,
          rot: 0,
          vrot: 0,
          color: i % 2 === 0 ? '#ffffff' : PLAYFIELD_THEME.laserMid,
          life: maxLife,
          maxLife,
          gravity: 0,
          shape: 'circle',
          aspect: 1,
        });
      }
    }
  }

  private spawnVictoryConfetti(): void {
    for (let i = 0; i < 72; i++) {
      const side = i % 2 === 0 ? 0.22 : 0.78;
      const x = WORLD_WIDTH * side + (Math.random() - 0.5) * 80;
      const y = WORLD_HEIGHT * 0.35 + (Math.random() - 0.5) * 80;
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const speed = 120 + Math.random() * 260;
      const maxLife = 1.4 + Math.random() * 1.1;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: maxLife,
        maxLife,
        gravity: 240,
        shape: 'confetti',
        aspect: 0.45,
      });
    }
  }

  private spawnRadialBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    minSpeed: number,
    maxSpeed: number,
    size: number,
    duration: number
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const maxLife = duration * (0.75 + Math.random() * 0.4);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: size * (0.75 + Math.random() * 0.5),
        rot: angle,
        vrot: 0,
        color,
        life: maxLife,
        maxLife,
        gravity: 40,
        shape: 'circle',
        aspect: 1,
      });
    }
  }

  private spawnRing(
    x: number,
    y: number,
    radius: number,
    maxRadius: number,
    color: string,
    lineWidth: number,
    maxLife: number
  ): void {
    if (this.rings.length >= MAX_RINGS) {
      this.rings.shift();
    }
    this.rings.push({
      x,
      y,
      radius,
      maxRadius,
      color,
      lineWidth,
      life: maxLife,
      maxLife,
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    glow: string,
    fontSize: number,
    maxLife: number
  ): void {
    if (this.texts.length >= MAX_TEXTS) {
      this.texts.shift();
    }
    this.texts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      glow,
      fontSize,
      life: maxLife,
      maxLife,
    });
  }

  private pushParticle(p: ShardParticle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  public update(dt: number): void {
    this.shakeTime += dt;
    if (this.shakeMagnitude > 0) {
      this.shakeMagnitude *= Math.exp(-15 * dt);
      if (this.shakeMagnitude < 0.05) {
        this.shakeMagnitude = 0;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.shape === 'confetti') {
        p.vx *= 1 - 1.2 * dt;
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 1 - 1.8 * dt;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    if (this.rings.length === 0 && this.particles.length === 0 && this.texts.length === 0) {
      return;
    }

    ctx.save();

    // Expanding pulse rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 2);
      const curRadius = r.radius + (r.maxRadius - r.radius) * eased;
      const alpha = Math.max(0, 1 - progress);

      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, curRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Shards, sparks & confetti
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.min(1, (p.life / p.maxLife) * 1.25);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const w = p.size;
        const h = p.size * p.aspect;
        if (p.shape === 'confetti') {
          const flutter = 0.4 + 0.6 * Math.abs(Math.cos(p.rot * 1.7));
          ctx.fillRect(-w * 0.5, -h * 0.5 * flutter, w, h * flutter);
        } else {
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        }
      }
      ctx.restore();
    }

    // Floating +1 / combo / power-up text popups
    if (this.texts.length > 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.texts.length; i++) {
        const t = this.texts[i];
        const progress = 1 - t.life / t.maxLife;
        const alpha = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);
        const popScale = progress < 0.16 ? 0.78 + (progress / 0.16) * 0.34 : 1.0 + (1 - progress) * 0.08;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(t.x, t.y);
        ctx.scale(popScale, popScale);
        ctx.font = `700 ${t.fontSize}px 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif`;
        ctx.shadowColor = t.glow;
        ctx.shadowBlur = 8;
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
