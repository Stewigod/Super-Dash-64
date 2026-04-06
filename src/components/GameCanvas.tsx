import React, { useEffect, useRef } from 'react';
import { LevelData, PowerUpType } from '../constants';
import { GameState } from '../useGameLoop';

// Generate static clouds for the level
const CLOUDS = Array.from({ length: 40 }).map(() => ({
  x: Math.random() * 10000,
  y: Math.random() * 300 + 20,
  scale: Math.random() * 1 + 0.5,
  speed: Math.random() * 0.3 + 0.1
}));

interface GameCanvasProps {
  level: LevelData;
  state: GameState;
  characterColor: string;
  otherPlayers?: Record<string, { x: number, y: number, color: string, displayName: string }>;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ level, state, characterColor, otherPlayers = {} }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear & Background
    ctx.fillStyle = '#5c94fc'; // Classic Mario Sky Blue
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Camera
    const camX = state.x - canvas.width / 3;

    // Draw Clouds (Parallax)
    CLOUDS.forEach(cloud => {
      let drawX = (cloud.x - camX * cloud.speed) % (canvas.width + 200);
      if (drawX < -100) drawX += canvas.width + 200;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(drawX, cloud.y, 20 * cloud.scale, Math.PI, Math.PI * 2);
      ctx.arc(drawX + 25 * cloud.scale, cloud.y, 30 * cloud.scale, Math.PI, Math.PI * 2);
      ctx.arc(drawX + 55 * cloud.scale, cloud.y, 20 * cloud.scale, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(drawX - 20 * cloud.scale, cloud.y - 2 * cloud.scale, 95 * cloud.scale, 3 * cloud.scale);
    });

    ctx.save();
    ctx.translate(-camX, 0);

    // Platforms
    ctx.fillStyle = level.color;
    level.platforms.forEach(p => {
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.strokeRect(p.x, p.y, p.w, p.h);
    });

    // Bricks
    level.bricks.forEach(b => {
      const isUsed = state.usedBricks.includes(b.id);
      ctx.fillStyle = isUsed ? '#333' : '#a52a2a'; // Brownish brick
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      
      if (!isUsed) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('?', b.x + b.w / 2, b.y + b.h / 2 + 7);
      }
    });

    // Hazards
    ctx.fillStyle = '#ff4444';
    level.hazards.forEach(h => {
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + h.h);
      ctx.lineTo(h.x + h.w / 2, h.y);
      ctx.lineTo(h.x + h.w, h.y + h.h);
      ctx.fill();
    });

    // Trophy
    if (!state.hasTrophy) {
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.arc(level.trophyPos.x + 20, level.trophyPos.y + 20, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }

    // Goal
    ctx.fillStyle = '#44ff44';
    ctx.fillRect(level.goalPos.x, level.goalPos.y, 60, 60);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(level.goalPos.x, level.goalPos.y, 60, 60);

    // Other Players
    Object.values(otherPlayers).forEach(p => {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 30, 30);
      ctx.globalAlpha = 1.0;
      
      ctx.fillStyle = '#fff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.displayName, p.x + 15, p.y - 5);
    });

    // Player
    ctx.fillStyle = characterColor;
    ctx.fillRect(state.x, state.y, 30, 30);
    
    // Shield
    if (state.shieldActive) {
      ctx.strokeStyle = '#00ffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.x + 15, state.y + 15, 25, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Power-up effect
    if (state.activePowerUp !== PowerUpType.NONE) {
      const colors = {
        [PowerUpType.SPEED]: '#ffff00',
        [PowerUpType.JUMP]: '#00ff00',
        [PowerUpType.INVINCIBLE]: '#ffffff',
        [PowerUpType.NONE]: 'transparent'
      };
      ctx.strokeStyle = colors[state.activePowerUp];
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(state.x + 15, state.y + 15, 35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // HUD Timer
      ctx.restore(); // Exit camera space for HUD
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(20, 20, 150, 40);
      ctx.fillStyle = colors[state.activePowerUp];
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'left';
      
      const powerUpNames: Record<string, string> = {
        [PowerUpType.SPEED]: 'VELOCIDAD',
        [PowerUpType.JUMP]: 'SALTO',
        [PowerUpType.INVINCIBLE]: 'INVENCIBLE',
        [PowerUpType.NONE]: ''
      };
      
      ctx.fillText(`${powerUpNames[state.activePowerUp]}: ${(state.powerUpTimer / 60).toFixed(1)}s`, 30, 45);
      ctx.save();
      ctx.translate(-camX, 0);
    }

    ctx.restore();
  }, [level, state, characterColor, otherPlayers]);

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={600}
      className="game-canvas w-full h-full max-w-4xl rounded-xl shadow-2xl border-4 border-white/10"
    />
  );
};
