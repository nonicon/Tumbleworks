// Shared constants for Tumbleworks: field size, fixed step, materials.
// All lengths are pixels, all times seconds, y grows downward.
export const STEP = 1 / 60;

export const FIELD = {
  width: 1280,
  height: 800,
  groundY: 648,
  gravity: 1400,
};

// Material table: density (mass per px^2, scaled), friction and restitution.
// A crate's friction is deliberately low (0.2) so it slides and rolls well.
export const MATERIALS = {
  wood:   { density: 0.0010, friction: 0.45, restitution: 0.05, color: '#b07a3e', dark: '#8a5f2c' },
  stone:  { density: 0.0022, friction: 0.60, restitution: 0.02, color: '#8d9299', dark: '#6e737a' },
  rubber: { density: 0.0009, friction: 0.90, restitution: 0.86, color: '#d84a4a', dark: '#a83535' },
  ice:    { density: 0.0009, friction: 0.03, restitution: 0.05, color: '#a8d8e8', dark: '#7fb8cc' },
  glass:  { density: 0.0010, friction: 0.20, restitution: 0.05, color: '#bfe3ea', dark: '#8fc3d1' },
  metal:  { density: 0.0030, friction: 0.35, restitution: 0.25, color: '#7d838d', dark: '#5d626b' },
  balloon:{ density: 0.0001, friction: 0.10, restitution: 0.30, color: '#e86a9c', dark: '#c04d7d' },
  tnt:    { density: 0.0010, friction: 0.40, restitution: 0.05, color: '#c23b2e', dark: '#96291f' },
};

export function materialProps(name) {
  return MATERIALS[name] || MATERIALS.wood;
}
