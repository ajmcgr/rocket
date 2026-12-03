// Pastel colors from Rocket's homepage and category panels.
const palettes = [
  ["#fbe0e4", "#e8d7f7", "#f9dfbd"],
  ["#d3efff", "#a8c7f5", "#e1d8ff"],
  ["#ffe6b9", "#f6b5ad", "#ffd4dd"],
  ["#c5f2eb", "#9dcbe4", "#d8ddff"],
  ["#e0f6a8", "#c0e2a9", "#fff1a1"],
  ["#ffd4dd", "#eab8d7", "#f9dfbd"],
  ["#e1d8ff", "#c0bbf8", "#f4a8ea"],
  ["#d8ddff", "#c4b6e7", "#ffd4a0"],
];

const hash = (value) => {
  let result = 0;
  for (const character of value) result = (result * 31 + character.charCodeAt(0)) >>> 0;
  return result;
};

/** Only a full-bleed gradient is rendered: no text, rules, icons or shapes. */
export function blogCoverSvg({ slug, sequence }) {
  if (!slug || !Number.isInteger(sequence) || sequence < 0) {
    throw new Error("A cover needs a slug and non-negative sequence.");
  }
  const palette = palettes[sequence % palettes.length];
  const seed = hash(slug);
  // A repeated palette still gets a different direction and middle stop.
  // Golden-angle rotation keeps covers visually distinct as the palette cycles.
  const angle = ((sequence * 137.50776405003785 + (seed % 97) / 100) % 180) * Math.PI / 180;
  const x1 = (0.5 - Math.cos(angle) / 2).toFixed(4);
  const y1 = (0.5 - Math.sin(angle) / 2).toFixed(4);
  const x2 = (0.5 + Math.cos(angle) / 2).toFixed(4);
  const y2 = (0.5 + Math.sin(angle) / 2).toFixed(4);
  const middle = ((45 + seed % 15) / 100).toFixed(2);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="wash" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop stop-color="${palette[0]}"/><stop offset="${middle}" stop-color="${palette[1]}"/><stop offset="1" stop-color="${palette[2]}"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#wash)"/>
</svg>
`;
}
