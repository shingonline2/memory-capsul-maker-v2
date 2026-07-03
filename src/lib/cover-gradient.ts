/**
 * Deterministic cover gradient for trips and chapters without a real image.
 * Same id → same gradient. Keeps the UI rich without requiring uploads.
 */
const PALETTES: [string, string, string][] = [
  ["#7C3AED", "#EC4899", "#F59E0B"], // sunset
  ["#4F46E5", "#06B6D4", "#22D3EE"], // ocean
  ["#10B981", "#84CC16", "#FACC15"], // meadow
  ["#F472B6", "#A78BFA", "#60A5FA"], // dusk
  ["#F97316", "#EF4444", "#A855F7"], // ember
  ["#0EA5E9", "#6366F1", "#8B5CF6"], // twilight
  ["#14B8A6", "#22C55E", "#EAB308"], // jade
  ["#DB2777", "#9333EA", "#2563EB"], // berry
];

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function coverGradient(seed: string): string {
  const [a, b, c] = PALETTES[hashString(seed) % PALETTES.length];
  return `linear-gradient(135deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
}
