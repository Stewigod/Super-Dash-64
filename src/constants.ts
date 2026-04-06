export const SHOP_ITEMS = [
  {
    id: 'double_jump',
    name: 'Botas de Doble Salto',
    price: 0.75,
    description: 'Permite un salto extra en el aire.',
    icon: 'Zap'
  },
  {
    id: 'shield_aura',
    name: 'Aura Protectora',
    price: 0.90,
    description: 'Protege de un golpe por nivel.',
    icon: 'Shield'
  },
  {
    id: 'speed_booster',
    name: 'Acelerador',
    price: 1.10,
    description: 'Aumenta la velocidad de movimiento base.',
    icon: 'Wind'
  },
  {
    id: 'magnet_glove',
    name: 'Guante Magnético',
    price: 1.25,
    description: 'Atrae las monedas y trofeos cercanos.',
    icon: 'Magnet'
  },
  {
    id: 'golden_wing',
    name: 'Ala Dorada',
    price: 1.50,
    description: 'Reduce significativamente la velocidad de caída.',
    icon: 'Feather'
  }
];

export const CHARACTERS = [
  {
    id: 'mario_classic',
    name: 'Héroe Clásico',
    trophyCost: 0,
    color: '#FF0000'
  },
  {
    id: 'dash_blue',
    name: 'Corredor Azul',
    trophyCost: 5,
    color: '#0000FF'
  },
  {
    id: 'neon_green',
    name: 'Corredor Neón',
    trophyCost: 15,
    color: '#00FF00'
  },
  {
    id: 'shadow_ninja',
    name: 'Ninja Sombra',
    trophyCost: 30,
    color: '#222222'
  },
  {
    id: 'golden_king',
    name: 'Rey Dorado',
    trophyCost: 50,
    color: '#FFD700'
  }
];

export const TOTAL_LEVELS = 20;

export enum PowerUpType {
  NONE = 'none',
  SPEED = 'speed',
  JUMP = 'jump',
  INVINCIBLE = 'invincible'
}

export interface BrickData {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  powerUp: PowerUpType;
  used: boolean;
}

export interface LevelData {
  id: number;
  difficulty: number;
  color: string;
  platforms: { x: number; y: number; w: number; h: number }[];
  hazards: { x: number; y: number; w: number; h: number }[];
  bricks: BrickData[];
  trophyPos: { x: number; y: number };
  goalPos: { x: number; y: number };
}

export const generateLevel = (id: number): LevelData => {
  const difficulty = id / TOTAL_LEVELS;
  const seed = id * 12345;
  const rand = (s: number) => Math.sin(s) * 10000 - Math.floor(Math.sin(s) * 10000);
  
  const platforms = [
    { x: 0, y: 500, w: 400, h: 100 }, // Start
  ];
  
  const hazards = [];
  const bricks: BrickData[] = [];
  
  let currentX = 400;
  let lastY = 500; // Starting platform Y
  for (let i = 0; i < 15 + id; i++) {
    const maxJumpDistance = 180; // Base speed 5 * ~36 frames air time
    const gap = 80 + rand(seed + i) * (maxJumpDistance - 80 + id * 2);
    const width = 150 + rand(seed + i * 2) * 200;
    
    // Ensure the next platform is reachable vertically
    // Max single jump height is ~140px, so we limit vertical change to ~100px up
    // and allow more drop down.
    let verticalChange = (rand(seed + i * 3) - 0.4) * 250; // Range approx -100 to +150
    let height = lastY + verticalChange;
    
    // Clamp to keep platforms on screen
    height = Math.max(150, Math.min(550, height));
    
    platforms.push({ x: currentX + gap, y: height, w: width, h: 50 });
    lastY = height;
    
    if (rand(seed + i * 4) > 0.7 - difficulty * 0.3) {
      hazards.push({ x: currentX + gap + width / 4, y: height - 20, w: width / 2, h: 20 });
    }

    // Add some bricks above platforms
    if (rand(seed + i * 5) > 0.6) {
      const pTypes = [PowerUpType.SPEED, PowerUpType.JUMP, PowerUpType.INVINCIBLE];
      bricks.push({
        id: `brick-${i}`,
        x: currentX + gap + width / 4,
        y: height - 150,
        w: 40,
        h: 40,
        powerUp: pTypes[Math.floor(rand(seed + i * 6) * pTypes.length)],
        used: false
      });
    }
    
    currentX += gap + width;
  }
  
  const goalX = currentX + 200;
  platforms.push({ x: goalX, y: 500, w: 400, h: 100 });
  
  return {
    id,
    difficulty,
    color: `hsl(${id * 18}, 70%, 50%)`,
    platforms,
    hazards,
    bricks,
    trophyPos: { x: goalX - 100, y: 450 },
    goalPos: { x: goalX + 200, y: 450 }
  };
};
