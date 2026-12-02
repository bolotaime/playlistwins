const NOISE_BRACKET_PATTERNS = [
  /\((?:official\s*(?:music\s*)?video|official\s*audio|lyric\s*video|lyrics?|audio|hd|4k|hq|visualizer|video\s*clip|clipe\s*oficial|ao\s*vivo|live|remaster(?:ed)?(?:\s*\d{4})?|radio\s*edit|explicit|clean|deluxe|bonus\s*track)\)/gi,
  /\[(?:official\s*(?:music\s*)?video|official\s*audio|lyric\s*video|lyrics?|audio|hd|4k|hq|visualizer|video\s*clip|clipe\s*oficial|ao\s*vivo|live|remaster(?:ed)?(?:\s*\d{4})?|radio\s*edit|explicit|clean|deluxe|bonus\s*track)\]/gi,
  /\s*[-–—]\s*(?:remaster(?:ed)?(?:\s*\d{4})?|radio\s*edit|single\s*version|album\s*version|official\s*(?:music\s*)?video|official\s*audio|lyric\s*video)$/gi,
  /\((?:feat\.?|ft\.?|featuring)\s+[^)]+\)/gi,
  /\[(?:feat\.?|ft\.?|featuring)\s+[^\]]+\]/gi,
  /\s+(?:feat\.?|ft\.?|featuring)\s+.+$/gi,
];

export function stripDiacritics(input: string): string {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeTrackTitle(rawTitle: string): string {
  let cleaned = stripDiacritics(rawTitle).toLowerCase();
  for (const pattern of NOISE_BRACKET_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  return cleaned
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeArtistName(rawArtist: string): string {
  return stripDiacritics(rawArtist)
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, "")
    .replace(/\s*vevo$/i, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getBigrams(text: string): Map<string, number> {
  const bigrams = new Map<string, number>();
  if (text.length < 2) {
    if (text.length === 1) bigrams.set(text, 1);
    return bigrams;
  }
  for (let i = 0; i < text.length - 1; i++) {
    const gram = text.slice(i, i + 2);
    bigrams.set(gram, (bigrams.get(gram) ?? 0) + 1);
  }
  return bigrams;
}

/**
 * Sørensen–Dice coefficient on character bigrams (0..1).
 */
export function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);

  let intersection = 0;
  for (const [gram, countA] of bigramsA.entries()) {
    const countB = bigramsB.get(gram);
    if (countB) {
      intersection += Math.min(countA, countB);
    }
  }

  const totalA = Math.max(a.length - 1, 1);
  const totalB = Math.max(b.length - 1, 1);
  return (2 * intersection) / (totalA + totalB);
}

/**
 * Token overlap score (0..1) — handles extra words or reordered artist lists gracefully.
 */
export function tokenOverlapSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(" ").filter(Boolean));
  const tokensB = new Set(b.split(" ").filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let matches = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) matches += 1;
  }

  return (2 * matches) / (tokensA.size + tokensB.size);
}

export function combinedTextSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dice = diceSimilarity(a, b);
  const token = tokenOverlapSimilarity(a, b);
  return dice * 0.65 + token * 0.35;
}
