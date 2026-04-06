import { useState, useEffect, useRef } from 'react';
import { LevelData, SHOP_ITEMS, PowerUpType } from './constants';

export interface GameState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  jumps: number;
  isDead: boolean;
  hasTrophy: boolean;
  finished: boolean;
  shieldActive: boolean;
  deathCount: number;
  usedBricks: string[];
  activePowerUp: PowerUpType;
  powerUpTimer: number;
}

export const useGameLoop = (level: LevelData, inventory: string[]) => {
  const [state, setState] = useState<GameState>({
    x: 50,
    y: 450,
    vx: 0,
    vy: 0,
    onGround: false,
    jumps: 0,
    isDead: false,
    hasTrophy: false,
    finished: false,
    shieldActive: inventory.includes('shield_aura'),
    deathCount: 0,
    usedBricks: [],
    activePowerUp: PowerUpType.NONE,
    powerUpTimer: 0
  });

  const keys = useRef<{ [key: string]: boolean }>({});
  const requestRef = useRef<number>(null);

  const GRAVITY = 0.8;
  const JUMP_FORCE = -15;
  const BASE_SPEED = inventory.includes('speed_booster') ? 7 : 5;
  const BASE_MAX_JUMPS = inventory.includes('double_jump') ? 2 : 1;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keys.current[e.code] = true;
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        setState(s => {
          const maxJumps = s.activePowerUp === PowerUpType.JUMP ? BASE_MAX_JUMPS + 1 : BASE_MAX_JUMPS;
          if (s.jumps < maxJumps && !s.isDead && !s.finished) {
            return { ...s, vy: JUMP_FORCE, jumps: s.jumps + 1, onGround: false };
          }
          return s;
        });
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => keys.current[e.code] = false;

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [BASE_MAX_JUMPS]);

  const update = () => {
    setState(s => {
      if (s.isDead || s.finished) return s;

      let { x, y, vx, vy, onGround, jumps, hasTrophy, finished, shieldActive, usedBricks, activePowerUp, powerUpTimer } = s;

      // Power-up timer
      if (powerUpTimer > 0) {
        powerUpTimer -= 1;
        if (powerUpTimer <= 0) {
          activePowerUp = PowerUpType.NONE;
        }
      }

      const currentSpeed = activePowerUp === PowerUpType.SPEED ? BASE_SPEED * 1.5 : BASE_SPEED;

      // Horizontal movement
      vx = 0;
      if (keys.current['ArrowLeft'] || keys.current['KeyA']) vx = -currentSpeed;
      if (keys.current['ArrowRight'] || keys.current['KeyD']) vx = currentSpeed;

      // Gravity
      const fallSpeed = inventory.includes('golden_wing') ? GRAVITY * 0.5 : GRAVITY;
      vy += fallSpeed;
      x += vx;
      y += vy;

      onGround = false;
      // Collision detection - Platforms
      for (const p of level.platforms) {
        if (x + 30 > p.x && x < p.x + p.w && y + 30 > p.y && y < p.y + p.h) {
          if (vy > 0 && y + 30 - vy <= p.y) {
            y = p.y - 30;
            vy = 0;
            onGround = true;
            jumps = 0;
          } else if (vy < 0 && y - vy >= p.y + p.h) {
            y = p.y + p.h;
            vy = 0;
          }
        }
      }

      // Magnet Glove effect
      if (inventory.includes('magnet_glove')) {
        const dist = Math.sqrt(Math.pow(x - level.trophyPos.x, 2) + Math.pow(y - level.trophyPos.y, 2));
        if (dist < 200 && !hasTrophy) {
          const angle = Math.atan2(level.trophyPos.y - y, level.trophyPos.x - x);
          // We don't move the trophy, we just make it easier to collect by increasing detection range
        }
      }

      // Collision detection - Bricks
      for (const b of level.bricks) {
        if (x + 30 > b.x && x < b.x + b.w && y + 30 > b.y && y < b.y + b.h) {
          // Hit from below
          if (vy < 0 && y - vy >= b.y + b.h) {
            y = b.y + b.h;
            vy = 0;
            if (!usedBricks.includes(b.id)) {
              usedBricks = [...usedBricks, b.id];
              activePowerUp = b.powerUp;
              powerUpTimer = 300; // ~5 seconds at 60fps
            }
          } else if (vy > 0 && y + 30 - vy <= b.y) {
            y = b.y - 30;
            vy = 0;
            onGround = true;
            jumps = 0;
          } else {
            // Side collision
            x -= vx;
          }
        }
      }

      // Hazard detection
      for (const h of level.hazards) {
        if (x + 30 > h.x && x < h.x + h.w && y + 30 > h.y && y < h.y + h.h) {
          if (activePowerUp === PowerUpType.INVINCIBLE) {
            // Do nothing
          } else if (shieldActive) {
            shieldActive = false;
            vy = -10; // Bounce up
          } else {
            return { ...s, isDead: true, deathCount: s.deathCount + 1 };
          }
        }
      }

      // Trophy detection (Increased range if magnet glove)
      const magnetRange = inventory.includes('magnet_glove') ? 80 : 40;
      if (!hasTrophy && x + 30 > level.trophyPos.x - magnetRange/2 && x < level.trophyPos.x + magnetRange && y + 30 > level.trophyPos.y - magnetRange/2 && y < level.trophyPos.y + magnetRange) {
        hasTrophy = true;
      }

      // Goal detection
      if (x + 30 > level.goalPos.x && x < level.goalPos.x + 60 && y + 30 > level.goalPos.y && y < level.goalPos.y + 60) {
        finished = true;
      }

      // Fall off
      if (y > 1000) return { ...s, isDead: true, deathCount: s.deathCount + 1 };

      return { ...s, x, y, vx, vy, onGround, jumps, hasTrophy, finished, shieldActive, usedBricks, activePowerUp, powerUpTimer };
    });
    requestRef.current = requestAnimationFrame(update);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(update);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [level]);

  const reset = () => {
    setState(s => ({
      ...s,
      x: 50,
      y: 450,
      vx: 0,
      vy: 0,
      onGround: false,
      jumps: 0,
      isDead: false,
      hasTrophy: false,
      finished: false,
      shieldActive: inventory.includes('shield_aura'),
      usedBricks: [],
      activePowerUp: PowerUpType.NONE,
      powerUpTimer: 0
    }));
  };

  return { state, reset };
};
