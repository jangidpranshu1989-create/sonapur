// Global game state shared between systems
export const G = {
  scene: null, camera: null, renderer: null,
  mode: 'title', // title | play | dialogue | dead
  quality: 'medium',
  q: null, // quality preset
  time: 0, paused: false, cine: false,
  clock: 8 * 60, day: 1, timeScale: 1, // minutes of day; 1 real sec = 1 game min
  money: 5000,
  wanted: 0, heat: 0, lastSeen: 0,
  player: null,
  vehicles: [], actors: [],
  pickups: [],
  waypoint: null,
  hunger: 100, stamina: 100,
  skills: { driving: 10, shooting: 10, stamina: 10, strength: 15 },
  respect: 0,
  bonds: { maa: 60, riya: 70, kabir: 55, meera: 0 },
  stats: { kills: 0, copKills: 0, distDriven: 0, distWalked: 0, carsStolen: 0, shots: 0, hits: 0, missions: 0, busted: 0, wasted: 0, spent: 0, earned: 0 },
  weapons: { fists: true, pistol: false, smg: false, shotgun: false, rifle: false },
  ammo: { pistol: 0, smg: 0, shotgun: 0, rifle: 0 },
  armor: 0,
  settings: { fpsCap: 60, autoRes: true, music: true, sfx: true, fps: true, sens: 1, steer: 'buttons', assist: true, cam: 0 },
  flags: {},
};
export const QUALITY = {
  // lite: for entry-level phones (Mali-G52 / Adreno 6xx / 3-4 GB RAM) — direct render, no shadows
  lite: { tier: 'lite', vlod: 28, pr: 0.85, shadows: false, shadowMap: 512, shadowR: 40, peds: 7, traffic: 6, fogFar: 380, outlineDist: 25, clouds: 6, prMax: 0.9, bloomScale: 0.3, post: false, leafCards: 7, aniso: 1, pedDist: 70, envThr: 0.15, envMinT: 30, shadowEvery: 0, lodDist: 45, cheapMats: true },
  low: { tier: 'low', vlod: 35, pr: 1, shadows: true, shadowMap: 1024, shadowR: 45, peds: 9, traffic: 8, fogFar: 520, outlineDist: 35, clouds: 10, prMax: 1, bloomScale: 0.35, post: true, leafCards: 10, aniso: 2, pedDist: 95, envThr: 0.1, envMinT: 20, shadowEvery: 2, lodDist: 60, cheapMats: true },
  medium: { tier: 'medium', vlod: 45, pedDist: 130, envThr: 0.07, envMinT: 10, shadowEvery: 1, lodDist: 90, pr: 1.5, shadows: true, shadowMap: 2048, shadowR: 70, peds: 15, traffic: 13, fogFar: 760, outlineDist: 60, clouds: 18, prMax: 1.5, bloomScale: 0.5, post: true, leafCards: 14, aniso: 4 },
  ultra: { tier: 'ultra', vlod: 80, pedDist: 170, envThr: 0.035, envMinT: 0, shadowEvery: 1, lodDist: 160, pr: 2, shadows: true, shadowMap: 4096, shadowR: 120, peds: 28, traffic: 24, fogFar: 1300, outlineDist: 140, clouds: 30, prMax: 2.5, bloomScale: 0.6, post: true, leafCards: 22, aniso: 16 },
  high: { tier: 'high', vlod: 60, pedDist: 160, envThr: 0.05, envMinT: 5, shadowEvery: 1, lodDist: 120, pr: 2, shadows: true, shadowMap: 2048, shadowR: 90, peds: 22, traffic: 18, fogFar: 980, outlineDist: 110, clouds: 26, prMax: 2, bloomScale: 0.5, post: true, leafCards: 18, aniso: 8 },
};
