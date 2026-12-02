// Keep the pastel palette close to the gradient panels on Rocket's homepage.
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

const xml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
}[character]));

const titleLines = (title) => {
  const words = title.split(/\s+/);
  const lines = [""];
  for (const word of words) {
    const current = lines.length - 1;
    const next = lines[current] ? `${lines[current]} ${word}` : word;
    if (next.length > 31 && lines[current]) lines.push(word);
    else lines[current] = next;
  }
  return lines;
};

const motifs = [
  '<circle cx="1390" cy="280" r="180" fill="none" stroke="white" stroke-width="24"/><circle cx="1390" cy="280" r="115" fill="none" stroke="white" stroke-width="18"/>',
  '<rect x="1190" y="90" width="350" height="350" rx="90" fill="none" stroke="white" stroke-width="24" transform="rotate(18 1365 265)"/>',
  '<path d="M1150 125l340 315M1280 85l260 240" fill="none" stroke="white" stroke-width="45" stroke-linecap="round"/>',
  '<circle cx="1380" cy="270" r="160" fill="white"/><circle cx="1380" cy="270" r="85" fill="none" stroke="#1676e3" stroke-width="25"/>',
  '<path d="M1160 220c95-125 195-125 290 0s190 125 285 0M1160 325c95-125 195-125 290 0s190 125 285 0" fill="none" stroke="white" stroke-width="30" stroke-linecap="round"/>',
  '<rect x="1240" y="80" width="95" height="340" rx="47" fill="white" transform="rotate(-24 1287 250)"/><rect x="1360" y="105" width="95" height="340" rx="47" fill="white" transform="rotate(-24 1407 275)"/>',
  '<path d="M1270 95l230 160-230 160z" fill="none" stroke="white" stroke-width="28" stroke-linejoin="round"/>',
  '<circle cx="1330" cy="220" r="125" fill="white"/><circle cx="1500" cy="380" r="75" fill="white"/><circle cx="1160" cy="390" r="38" fill="white"/>',
];

/** A dated, article-specific cover with visibly different color and geometry. */
export function blogCoverSvg({ title, slug, category, date, sequence }) {
  if (!title || !slug || !date || !Number.isInteger(sequence) || sequence < 0) {
    throw new Error("A cover needs a title, slug, date and non-negative sequence.");
  }
  const palette = palettes[sequence % palettes.length];
  const lines = titleLines(title);
  const fontSize = lines.length > 3 ? 60 : lines.length > 2 ? 67 : 80;
  const lineHeight = fontSize * 1.14;
  const startY = 330 - Math.max(0, lines.length - 2) * 34;
  const headline = lines.map((line, index) =>
    `<text x="105" y="${Math.round(startY + index * lineHeight)}" font-size="${fontSize}">${xml(line)}</text>`
  ).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" role="img" aria-labelledby="title desc">
  <title id="title">${xml(title)}</title>
  <desc id="desc">A unique pastel gradient cover for Rocket's ${xml(category || "blog")} article.</desc>
  <defs>
    <linearGradient id="wash" x1="0" y1="1" x2="1" y2="0"><stop stop-color="${palette[0]}"/><stop offset=".53" stop-color="${palette[1]}"/><stop offset="1" stop-color="${palette[2]}"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="white" stop-opacity=".7"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#wash)"/>
  <ellipse cx="1400" cy="80" rx="540" ry="400" fill="url(#glow)"/>
  <g opacity=".42">${motifs[sequence % motifs.length]}</g>
  <g fill="#10131b" font-family="Inter, Arial, sans-serif">
    <text x="105" y="132" font-size="30" font-weight="700" letter-spacing="3">ROCKET / ${xml((category || "JOURNAL").toUpperCase())}</text>
    <g font-weight="700">${headline}</g>
    <text x="105" y="806" font-size="29" font-weight="600" letter-spacing="1">tryrocket.ai/blog</text>
    <text x="1495" y="806" font-size="29" font-weight="600" text-anchor="end">${xml(date)}</text>
  </g>
  <line x1="105" y1="745" x2="1495" y2="745" stroke="#10131b" stroke-opacity=".25" stroke-width="2"/>
  <!-- Article identity is part of the asset, so a future slug cannot silently reuse another cover. -->
  <metadata>${xml(slug)}</metadata>
</svg>
`;
}
