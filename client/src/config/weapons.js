// Display and feel data. Damage, ammo and prices are enforced by the server (server/src/game/WeaponDefs.js).
export const WEAPONS = {
  pistol:  { id: 'pistol',  name: 'Pistol',        auto: false, fireRate: 4.5, magSize: 8,  reserveMax: -1,  reloadTime: 1.6, recoil: 0.012, spread: 0.006, adsFov: 55, price: 0,    ammoPrice: 0,   sound: 'pistol' },
  smg:     { id: 'smg',     name: 'SMG',           auto: true,  fireRate: 14,  magSize: 32, reserveMax: 160, reloadTime: 1.8, recoil: 0.007, spread: 0.018, adsFov: 58, price: 600,  ammoPrice: 300, sound: 'smg' },
  ar:      { id: 'ar',      name: 'Assault Rifle', auto: true,  fireRate: 9,   magSize: 30, reserveMax: 120, reloadTime: 2.0, recoil: 0.009, spread: 0.012, adsFov: 52, price: 900,  ammoPrice: 450, sound: 'ar' },
  shotgun: { id: 'shotgun', name: 'Shotgun',       auto: false, fireRate: 1.3, magSize: 6,  reserveMax: 36,  reloadTime: 2.6, recoil: 0.04,  spread: 0.05,  adsFov: 62, price: 1100, ammoPrice: 550, sound: 'shotgun' },
  sniper:  { id: 'sniper',  name: 'Sniper Rifle',  auto: false, fireRate: 1.0, magSize: 5,  reserveMax: 30,  reloadTime: 3.0, recoil: 0.05,  spread: 0.001, adsFov: 18, price: 1500, ammoPrice: 750, sound: 'sniper', scope: true },
};
