// Server copy of weapon stats. Keep in sync with client/src/config/weapons.js (display only there).
export const WEAPONS = {
  pistol:  { id: 'pistol',  name: 'Pistol',         damage: 25,  headshotMultiplier: 2,   fireRate: 4.5, auto: false, magSize: 8,  reserveMax: -1,  reloadTime: 1.6, spread: 0.006, adsSpreadMultiplier: 0.35, range: 95,  pellets: 1, price: 0,    ammoPrice: 0 },
  smg:     { id: 'smg',     name: 'SMG',            damage: 20,  headshotMultiplier: 2,   fireRate: 14,  auto: true,  magSize: 32, reserveMax: 160, reloadTime: 1.8, spread: 0.018, adsSpreadMultiplier: 0.5,  range: 85,  pellets: 1, price: 600,  ammoPrice: 300 },
  ar:      { id: 'ar',      name: 'Assault Rifle',  damage: 30,  headshotMultiplier: 2,   fireRate: 9,   auto: true,  magSize: 30, reserveMax: 120, reloadTime: 2.0, spread: 0.012, adsSpreadMultiplier: 0.4,  range: 130, pellets: 1, price: 900,  ammoPrice: 450 },
  shotgun: { id: 'shotgun', name: 'Shotgun',        damage: 18,  headshotMultiplier: 1.5, fireRate: 1.3, auto: false, magSize: 6,  reserveMax: 36,  reloadTime: 2.6, spread: 0.05,  adsSpreadMultiplier: 0.7,  range: 32,  pellets: 8, price: 1100, ammoPrice: 550 },
  sniper:  { id: 'sniper',  name: 'Sniper Rifle',   damage: 150, headshotMultiplier: 3,   fireRate: 1.0, auto: false, magSize: 5,  reserveMax: 30,  reloadTime: 3.0, spread: 0.001, adsSpreadMultiplier: 0.1,  range: 200, pellets: 1, price: 1500, ammoPrice: 750 },
};
