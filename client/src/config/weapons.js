// Every weapon is data. Phase 5 adds the rest; the server will own damage in later phases.
export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Pistol',
    damage: 20, headshotMultiplier: 2,
    fireRate: 4.5,            // shots per second
    auto: false,
    magSize: 8, reserve: Infinity,
    reloadTime: 1.6,
    recoil: 0.012,            // radians of pitch kick per shot
    spread: 0.006,            // radians of cone at hip
    adsSpreadMultiplier: 0.35,
    range: 60,
    price: 0,
  },
};
