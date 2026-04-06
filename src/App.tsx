import React, { useState, useEffect, useRef } from 'react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, updateDoc, collection, query, where } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, ShoppingBag, Play, Users, Package, ChevronLeft, Zap, Shield, Wind, Magnet, Feather, LogIn, Settings, Volume2, VolumeX, RefreshCcw } from 'lucide-react';
import { SHOP_ITEMS, CHARACTERS, TOTAL_LEVELS, generateLevel } from './constants';
import { GameCanvas } from './components/GameCanvas';
import { useGameLoop } from './useGameLoop';
import confetti from 'canvas-confetti';
import { io, Socket } from 'socket.io-client';

const Cloud = ({ className }: { className?: string }) => (
  <div className={`absolute pointer-events-none ${className}`}>
    <div className="relative w-32 h-16">
      <div className="absolute bottom-0 left-0 w-10 h-10 bg-white rounded-full" />
      <div className="absolute bottom-0 left-6 w-16 h-16 bg-white rounded-full" />
      <div className="absolute bottom-0 left-16 w-10 h-10 bg-white rounded-full" />
      <div className="absolute bottom-0 left-4 w-20 h-5 bg-white" />
    </div>
  </div>
);

const BackgroundClouds = () => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
    <Cloud className="top-20 left-[10%] scale-150 opacity-60" />
    <Cloud className="top-40 left-[60%] scale-100 opacity-40" />
    <Cloud className="top-10 left-[80%] scale-75 opacity-50" />
    <Cloud className="top-60 left-[30%] scale-125 opacity-30" />
    <Cloud className="bottom-40 left-[15%] scale-100 opacity-40" />
    <Cloud className="bottom-20 left-[70%] scale-150 opacity-50" />
  </div>
);

interface UserProfile {
  uid: string;
  displayName: string;
  trophies: number;
  coins: number;
  unlockedLevels: number;
  inventory: string[];
  characterId: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<'menu' | 'game' | 'shop' | 'inventory' | 'levels' | 'leaderboard' | 'settings'>('menu');
  const [scores, setScores] = useState<any[]>([]);
  const [currentLevelId, setCurrentLevelId] = useState(1);
  const [loading, setLoading] = useState(true);
  const [volume, setVolume] = useState(0.5);
  const [isMuted, setIsMuted] = useState(false);
  const [otherPlayers, setOtherPlayers] = useState<Record<string, any>>({});
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (isMultiplayer && profile) {
      const socket = io();
      socketRef.current = socket;

      socket.on('connect', () => {
        socket.emit('join', {
          displayName: profile.displayName,
          color: CHARACTERS.find(c => c.id === profile.characterId)?.color || '#ff0000',
          x: 50,
          y: 450
        });
      });

      socket.on('currentPlayers', (players) => {
        const others = { ...players };
        delete others[socket.id!];
        setOtherPlayers(others);
      });

      socket.on('playerJoined', (player) => {
        setOtherPlayers(prev => ({ ...prev, [player.id]: player }));
      });

      socket.on('playerMoved', (player) => {
        setOtherPlayers(prev => ({ ...prev, [player.id]: player }));
      });

      socket.on('playerLeft', (id) => {
        setOtherPlayers(prev => {
          const newPlayers = { ...prev };
          delete newPlayers[id];
          return newPlayers;
        });
      });

      return () => {
        socket.disconnect();
      };
    } else {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setOtherPlayers({});
    }
  }, [isMultiplayer, profile]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const toggleMusic = () => {
    if (audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(console.error);
      } else {
        setIsMuted(!isMuted);
      }
    }
  };

  useEffect(() => {
    if (view === 'leaderboard') {
      const scoresRef = collection(db, 'scores');
      const q = query(scoresRef, where('levelId', '==', currentLevelId));
      onSnapshot(q, (snap) => {
        const s = snap.docs.map(d => d.data());
        setScores(s.sort((a, b) => a.bestTime - b.bestTime).slice(0, 10));
      });
    }
  }, [view, currentLevelId]);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        const userRef = doc(db, 'users', u.uid);
        onSnapshot(userRef, (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          } else {
            const newProfile: UserProfile = {
              uid: u.uid,
              displayName: u.displayName || 'Player',
              trophies: 0,
              coins: 100,
              unlockedLevels: 1,
              inventory: [],
              characterId: 'mario_classic'
            };
            setDoc(userRef, newProfile).catch(e => handleFirestoreError(e, OperationType.CREATE, 'users'));
          }
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });
  }, []);

  const levelData = generateLevel(currentLevelId);
  const { state, reset } = useGameLoop(levelData, profile?.inventory || []);

  // Emit position updates
  useEffect(() => {
    if (isMultiplayer && socketRef.current && view === 'game') {
      socketRef.current.emit('updatePosition', {
        x: state.x,
        y: state.y
      });
    }
  }, [state.x, state.y, isMultiplayer, view]);

  const startTime = useRef(Date.now());
  useEffect(() => {
    if (view === 'game') startTime.current = Date.now();
  }, [view, currentLevelId]);

  useEffect(() => {
    if (state.finished && profile) {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
      
      const timeTaken = (Date.now() - startTime.current) / 1000;
      
      // Trophy calculation based on time
      // 60s or less = 25 trophies
      // 90s or more = 5 trophies
      // Linear scale between 60s and 90s
      let earnedTrophies = 0;
      if (timeTaken <= 60) {
        earnedTrophies = 25;
      } else if (timeTaken >= 90) {
        earnedTrophies = 5;
      } else {
        // Linear interpolation: 25 - ((time - 60) / (90 - 60)) * (25 - 5)
        earnedTrophies = Math.floor(25 - ((timeTaken - 60) / 30) * 20);
      }

      const userRef = doc(db, 'users', profile.uid);
      const nextLevel = Math.max(profile.unlockedLevels, currentLevelId + 1);
      const newTrophies = profile.trophies + earnedTrophies + (state.hasTrophy ? 5 : 0); // Bonus for collecting the trophy object
      
      setDoc(userRef, {
        ...profile,
        unlockedLevels: Math.min(nextLevel, TOTAL_LEVELS),
        trophies: newTrophies,
        coins: profile.coins + 50
      }, { merge: true }).catch(e => handleFirestoreError(e, OperationType.UPDATE, 'users'));

      // Save score
      const scoreId = `${profile.uid}_${currentLevelId}`;
      setDoc(doc(db, 'scores', scoreId), {
        userId: profile.uid,
        displayName: profile.displayName,
        levelId: currentLevelId,
        bestTime: timeTaken,
        collectedTrophies: state.hasTrophy
      }, { merge: true }).catch(e => handleFirestoreError(e, OperationType.WRITE, 'scores'));
      
      setTimeout(() => setView('levels'), 3000);
    }
  }, [state.finished]);

  const handleLogin = () => signInWithPopup(auth, googleProvider);

  if (loading) return <div className="h-screen flex items-center justify-center bg-[#5c94fc] text-white">Cargando...</div>;

  if (!user) return (
    <div className="h-screen flex flex-col items-center justify-center bg-[#5c94fc] text-white p-4 relative overflow-hidden">
      <BackgroundClouds />
      <motion.h1 
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-6xl font-black mb-8 tracking-tighter text-center"
      >
        SUPER DASH <span className="text-red-500">64</span>
      </motion.h1>
      <button 
        onClick={handleLogin}
        className="flex items-center gap-3 bg-white text-black px-8 py-4 rounded-full font-bold text-xl hover:scale-105 transition-transform"
      >
        <LogIn /> Iniciar sesión con Google
      </button>
    </div>
  );

  const progress = Math.min(100, Math.max(0, (state.x / levelData.goalPos.x) * 100));

  return (
    <div className="h-screen bg-[#5c94fc] text-white font-sans overflow-hidden relative">
      {/* Background Image for Menu/UI */}
      <BackgroundClouds />
      {/* Background Music */}
      <audio 
        ref={audioRef}
        loop 
        preload="auto"
        style={{ display: 'none' }}
        onError={(e) => console.error("Audio Load Error:", e)}
      >
        <source src="https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3" type="audio/mpeg" />
      </audio>

      <AnimatePresence mode="wait">
        {view === 'menu' && (
          <motion.div 
            key="menu"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="h-full flex flex-col items-center justify-center gap-8 p-8"
          >
            <div className="absolute top-8 right-8 flex gap-4">
              <button 
                onClick={toggleMusic}
                className="p-3 bg-white/10 rounded-full hover:bg-white/20 transition-colors"
              >
                {isMuted || (audioRef.current?.paused) ? <VolumeX /> : <Volume2 />}
              </button>
              <button 
                onClick={() => setView('settings')}
                className="p-3 bg-white/10 rounded-full hover:bg-white/20 transition-colors"
              >
                <Settings />
              </button>
            </div>

            <div className="text-center">
              <h1 className="text-7xl font-black tracking-tighter mb-2">SUPER DASH <span className="text-red-500">64</span></h1>
              <p className="text-gray-500 font-mono uppercase tracking-widest">Motor de Plataformas Avanzado v1.0</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl">
              <MenuButton icon={<Play />} label="Modo Solitario" onClick={() => { setIsMultiplayer(false); setView('levels'); audioRef.current?.play().catch(() => {}); }} color="bg-red-500" />
              <MenuButton icon={<Users />} label="Multijugador" onClick={() => { setIsMultiplayer(true); setView('levels'); audioRef.current?.play().catch(() => {}); }} color="bg-purple-500" />
              <MenuButton icon={<Trophy />} label="Tabla de Posiciones" onClick={() => setView('leaderboard')} color="bg-blue-500" />
              <MenuButton icon={<Package />} label="Inventario" onClick={() => setView('inventory')} color="bg-green-500" />
              <MenuButton icon={<ShoppingBag />} label="Tienda" onClick={() => setView('shop')} color="bg-yellow-500" />
            </div>

            <div className="flex gap-8 mt-8">
              <Stat icon={<Trophy className="text-yellow-500" />} value={profile?.trophies || 0} label="Trofeos" />
              <Stat icon={<Zap className="text-blue-500" />} value={profile?.coins || 0} label="Monedas" />
            </div>
          </motion.div>
        )}

        {view === 'settings' && (
          <motion.div 
            key="settings"
            initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.1, opacity: 0 }}
            className="h-full p-8 flex flex-col items-center justify-center"
          >
            <div className="w-full max-w-md bg-white/5 p-8 rounded-3xl border border-white/10">
              <button onClick={() => setView('menu')} className="flex items-center gap-2 text-gray-400 hover:text-white mb-8">
                <ChevronLeft /> Volver al Menú
              </button>
              <h2 className="text-4xl font-black mb-8">Configuración</h2>
              
              <div className="space-y-8">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="font-bold flex items-center gap-2">
                      <Volume2 size={20} /> Volumen de la Música
                    </label>
                    <span className="font-mono text-blue-400">{Math.round(volume * 100)}%</span>
                  </div>
                  <input 
                    type="range" min="0" max="1" step="0.01" 
                    value={volume} 
                    onChange={(e) => {
                      setVolume(parseFloat(e.target.value));
                      if (isMuted) setIsMuted(false);
                    }}
                    className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>

                <div className="pt-8 border-t border-white/10">
                  <h3 className="text-red-500 font-bold mb-4 uppercase text-xs tracking-widest">Zona de Peligro</h3>
                  <button 
                    onClick={() => {
                      if (confirm('¿Estás seguro de que quieres reiniciar todo el progreso? Esto no se puede deshacer.')) {
                        const userRef = doc(db, 'users', profile!.uid);
                        setDoc(userRef, {
                          ...profile,
                          trophies: 0,
                          coins: 100,
                          unlockedLevels: 1,
                          inventory: []
                        }).then(() => window.location.reload());
                      }
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-red-500/10 text-red-500 p-4 rounded-xl font-bold hover:bg-red-500 hover:text-white transition-all"
                  >
                    <RefreshCcw size={20} /> Reiniciar Progreso del Juego
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'leaderboard' && (
          <motion.div 
            key="leaderboard"
            initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -50, opacity: 0 }}
            className="h-full p-8 flex flex-col items-center"
          >
            <div className="w-full max-w-2xl">
              <button onClick={() => setView('menu')} className="flex items-center gap-2 text-gray-400 hover:text-white mb-8">
                <ChevronLeft /> Volver al Menú
              </button>
              <h2 className="text-4xl font-black mb-8">Tabla de Posiciones Global</h2>
              <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
                {Array.from({ length: TOTAL_LEVELS }).map((_, i) => (
                  <button 
                    key={i}
                    onClick={() => setCurrentLevelId(i + 1)}
                    className={`px-4 py-2 rounded-lg font-bold ${currentLevelId === i + 1 ? 'bg-blue-500' : 'bg-white/10'}`}
                  >
                    Niv {i + 1}
                  </button>
                ))}
              </div>
              <div className="bg-white/5 rounded-2xl overflow-hidden border border-white/10">
                <table className="w-full text-left">
                  <thead className="bg-white/10">
                    <tr>
                      <th className="p-4">Rango</th>
                      <th className="p-4">Jugador</th>
                      <th className="p-4">Tiempo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scores.map((s, i) => (
                      <tr key={i} className="border-t border-white/5">
                        <td className="p-4 font-mono">#{i + 1}</td>
                        <td className="p-4 font-bold">{s.displayName}</td>
                        <td className="p-4 font-mono text-blue-400">{s.bestTime.toFixed(2)}s</td>
                      </tr>
                    ))}
                    {scores.length === 0 && (
                      <tr>
                        <td colSpan={3} className="p-8 text-center text-gray-500 italic">Aún no hay puntajes para este nivel.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'levels' && (
          <motion.div 
            key="levels"
            initial={{ x: 100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -100, opacity: 0 }}
            className="h-full p-8 flex flex-col"
          >
            <button onClick={() => setView('menu')} className="flex items-center gap-2 text-gray-400 hover:text-white mb-8">
              <ChevronLeft /> Volver al Menú
            </button>
            <h2 className="text-4xl font-black mb-8">Seleccionar Nivel</h2>
            <div className="grid grid-cols-4 md:grid-cols-5 gap-4 overflow-y-auto pr-4">
              {Array.from({ length: TOTAL_LEVELS }).map((_, i) => {
                const id = i + 1;
                const locked = id > (profile?.unlockedLevels || 1);
                return (
                  <button
                    key={id}
                    disabled={locked}
                    onClick={() => { setCurrentLevelId(id); setView('game'); reset(); }}
                    className={`aspect-square rounded-xl flex items-center justify-center text-2xl font-bold transition-all ${
                      locked ? 'bg-white/5 text-white/20 cursor-not-allowed' : 'bg-white/10 hover:bg-white/20 hover:scale-105 border-2 border-white/10'
                    }`}
                  >
                    {id}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {view === 'game' && (
          <motion.div 
            key="game"
            initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.1, opacity: 0 }}
            className="h-full flex flex-col items-center justify-center p-4 relative"
          >
            {/* Progress Bar */}
            <div className="absolute top-8 left-1/2 -translate-x-1/2 w-full max-w-md px-4 z-20">
              <div className="bg-white/10 h-3 rounded-full overflow-hidden border border-white/20">
                <motion.div 
                  className="h-full bg-gradient-to-r from-blue-500 to-cyan-400"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.2 }}
                />
              </div>
              <div className="flex justify-between mt-1 text-[10px] font-mono uppercase tracking-widest text-gray-500">
                <span>Inicio</span>
                <span>Progreso del Nivel</span>
                <span>Meta</span>
              </div>
            </div>

            <div className="absolute top-8 left-8 flex items-center gap-8">
              <button onClick={() => setView('levels')} className="text-gray-400 hover:text-white flex items-center gap-2">
                <ChevronLeft /> Salir
              </button>
              <div className="font-mono text-xl">Nivel {currentLevelId}</div>
            </div>

            <div className="w-full max-w-4xl aspect-[4/3] relative">
              <GameCanvas 
                level={levelData} 
                state={state} 
                characterColor={CHARACTERS.find(c => c.id === profile?.characterId)?.color || '#ff0000'} 
                otherPlayers={otherPlayers}
              />
              
              {state.isDead && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-4 rounded-xl">
                  <h3 className="text-4xl font-black text-red-500">ELIMINADO</h3>
                  <button onClick={reset} className="bg-white text-black px-8 py-3 rounded-full font-bold hover:scale-105 transition-transform">
                    Intentar de Nuevo
                  </button>
                </div>
              )}

              {state.finished && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-4 rounded-xl">
                  <h3 className="text-4xl font-black text-green-500">¡NIVEL COMPLETADO!</h3>
                  <p className="text-xl">Tiempo: {((Date.now() - startTime.current) / 1000).toFixed(2)}s</p>
                  <div className="flex items-center gap-2 text-2xl font-black text-yellow-500">
                    <Trophy /> +{Math.max(5, Math.min(25, 25 - Math.floor((((Date.now() - startTime.current) / 1000) - 60) / 30 * 20)))} Trofeos
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 text-gray-500 font-mono text-sm">
              WASD / Flechas para Moverse • Espacio para Saltar
            </div>
          </motion.div>
        )}

        {view === 'shop' && (
          <ShopView profile={profile} onBack={() => setView('menu')} />
        )}

        {view === 'inventory' && (
          <InventoryView profile={profile} onBack={() => setView('menu')} />
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuButton({ icon, label, onClick, color, disabled = false }: any) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`${color} ${disabled ? 'opacity-50 grayscale' : 'hover:scale-105'} p-6 rounded-2xl flex items-center gap-4 transition-all shadow-lg active:scale-95`}
    >
      <div className="bg-black/20 p-3 rounded-xl">{icon}</div>
      <span className="text-2xl font-black tracking-tight">{label}</span>
    </button>
  );
}

function Stat({ icon, value, label }: any) {
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-2 text-2xl font-black">
        {icon} {value}
      </div>
      <span className="text-xs text-gray-500 uppercase tracking-widest font-mono">{label}</span>
    </div>
  );
}

function ShopView({ profile, onBack }: any) {
  const handlePurchase = async (item: any) => {
    // Simulate Google Pay
    const confirmed = window.confirm(`¿Comprar ${item.name} por $${item.price.toFixed(2)} vía Google Pay?`);
    if (confirmed && profile) {
      const userRef = doc(db, 'users', profile.uid);
      await updateDoc(userRef, {
        inventory: [...profile.inventory, item.id]
      });
      alert('¡Compra exitosa!');
    }
  };

  return (
    <motion.div 
      initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }}
      className="h-full p-8 flex flex-col"
    >
      <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white mb-8">
        <ChevronLeft /> Volver
      </button>
      <h2 className="text-4xl font-black mb-8 flex items-center gap-4">
        <ShoppingBag className="text-yellow-500" /> Tienda de Objetos
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 overflow-y-auto">
        {SHOP_ITEMS.map(item => {
          const owned = profile?.inventory.includes(item.id);
          const Icon = { Zap, Shield, Wind, Magnet, Feather }[item.icon] as any;
          return (
            <div key={item.id} className="bg-white/5 p-6 rounded-3xl border-2 border-white/10 flex flex-col gap-4">
              <div className="flex justify-between items-start">
                <div className="bg-white/10 p-4 rounded-2xl">
                  <Icon className="w-8 h-8 text-yellow-500" />
                </div>
                <span className="text-2xl font-black text-green-500">${item.price.toFixed(2)}</span>
              </div>
              <div>
                <h3 className="text-xl font-bold">{item.name}</h3>
                <p className="text-gray-400 text-sm">{item.description}</p>
              </div>
              <button
                disabled={owned}
                onClick={() => handlePurchase(item)}
                className={`w-full py-3 rounded-xl font-bold transition-all ${
                  owned ? 'bg-green-500/20 text-green-500 cursor-default' : 'bg-white text-black hover:bg-yellow-500'
                }`}
              >
                {owned ? 'OBTENIDO' : 'COMPRAR CON G-PAY'}
              </button>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

function InventoryView({ profile, onBack }: any) {
  const selectCharacter = async (id: string) => {
    if (!profile) return;
    const char = CHARACTERS.find(c => c.id === id);
    if (char && profile.trophies >= char.trophyCost) {
      const userRef = doc(db, 'users', profile.uid);
      await updateDoc(userRef, { characterId: id });
    }
  };

  return (
    <motion.div 
      initial={{ x: -100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -100, opacity: 0 }}
      className="h-full p-8 flex flex-col"
    >
      <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white mb-8">
        <ChevronLeft /> Volver
      </button>
      <h2 className="text-4xl font-black mb-8 flex items-center gap-4">
        <Package className="text-green-500" /> Inventario
      </h2>
      
      <div className="flex flex-col gap-8">
        <section>
          <h3 className="text-xl font-bold mb-4 text-gray-500 uppercase tracking-widest text-sm">Personajes</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {CHARACTERS.map(char => {
              const unlocked = profile?.trophies >= char.trophyCost;
              const active = profile?.characterId === char.id;
              return (
                <button
                  key={char.id}
                  onClick={() => selectCharacter(char.id)}
                  className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-3 ${
                    active ? 'border-blue-500 bg-blue-500/10' : unlocked ? 'border-white/10 bg-white/5 hover:bg-white/10' : 'border-white/5 bg-black opacity-50 grayscale'
                  }`}
                >
                  <div className="w-12 h-12 rounded-lg" style={{ backgroundColor: char.color }} />
                  <span className="font-bold text-sm">{char.name}</span>
                  {!unlocked && (
                    <div className="flex items-center gap-1 text-xs text-yellow-500">
                      <Trophy size={12} /> {char.trophyCost}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="text-xl font-bold mb-4 text-gray-500 uppercase tracking-widest text-sm">Equipamiento Activo</h3>
          <div className="flex gap-4 flex-wrap">
            {profile?.inventory.length === 0 && <p className="text-gray-600 italic">Aún no has comprado equipamiento.</p>}
            {profile?.inventory.map((itemId: string) => {
              const item = SHOP_ITEMS.find(i => i.id === itemId);
              if (!item) return null;
              const Icon = { Zap, Shield, Wind, Magnet, Feather }[item.icon] as any;
              return (
                <div key={itemId} className="bg-white/5 px-4 py-2 rounded-full border border-white/10 flex items-center gap-2">
                  <Icon size={16} className="text-yellow-500" />
                  <span className="text-sm font-bold">{item.name}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </motion.div>
  );
}
