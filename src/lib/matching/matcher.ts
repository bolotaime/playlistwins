import type { NormalizedTrack } from "../providers/types";
import {
  combinedTextSimilarity,
  normalizeArtistName,
  normalizeTrackTitle,
} from "./normalize";

export type MatchConfidence = "exact" | "high" | "medium" | "unmatched";

export interface TrackMatchResult {
  sourceTrack: NormalizedTrack;
  matchedTrack: NormalizedTrack | null;
  confidence: MatchConfidence;
  score: number; // 0..1
  matchedBy: "isrc" | "metadata" | "none";
}

function scoreCandidate(
  source: NormalizedTrack,
  candidate: NormalizedTrack
): { score: number; matchedBy: "isrc" | "metadata" } {
  // 1. Exact ISRC match is gold standard
  if (
    source.isrc &&
    candidate.isrc &&
    source.isrc.trim().toUpperCase() === candidate.isrc.trim().toUpperCase()
  ) {
    return { score: 1, matchedBy: "isrc" };
  }

  const sourceTitle = normalizeTrackTitle(source.title);
  const candidateTitle = normalizeTrackTitle(candidate.title);
  const titleScore = combinedTextSimilarity(sourceTitle, candidateTitle);

  const sourceArtists = source.artists.map(normalizeArtistName).filter(Boolean);
  const candidateArtists = candidate.artists
    .map(normalizeArtistName)
    .filter(Boolean);

  let artistScore = 0;
  if (sourceArtists.length > 0 && candidateArtists.length > 0) {
    // Compare best pair + combined artist string
    const joinedSource = sourceArtists.join(" ");
    const joinedCandidate = candidateArtists.join(" ");
    let best = combinedTextSimilarity(joinedSource, joinedCandidate);

    for (const sa of sourceArtists) {
      for (const ca of candidateArtists) {
        const pairScore = combinedTextSimilarity(sa, ca);
        if (pairScore > best) best = pairScore;
      }
    }
    artistScore = best;
  } else if (sourceArtists.length === 0 || candidateArtists.length === 0) {
    // When one side has no artist metadata (rare YouTube upload), rely slightly more on title
    artistScore = 0.5;
  }

  let score = titleScore * 0.62 + artistScore * 0.38;

  // Duration proximity bonus / penalty when both durations are available
  if (source.durationMs && candidate.durationMs) {
    const diffSec = Math.abs(source.durationMs - candidate.durationMs) / 1000;
    if (diffSec <= 5) {
      score = Math.min(1, score + 0.06);
    } else if (diffSec > 30) {
      score = Math.max(0, score - 0.12);
    }
  }

  return { score: Number(score.toFixed(3)), matchedBy: "metadata" };
}

export function classifyConfidence(
  score: number,
  matchedBy: "isrc" | "metadata" | "none"
): MatchConfidence {
  if (matchedBy === "isrc" || score >= 0.92) return "exact";
  if (score >= 0.75) return "high";
  if (score >= 0.55) return "medium";
  return "unmatched";
}

export function selectBestMatch(
  sourceTrack: NormalizedTrack,
  candidates: NormalizedTrack[]
): TrackMatchResult {
  if (candidates.length === 0) {
    return {
      sourceTrack,
      matchedTrack: null,
      confidence: "unmatched",
      score: 0,
      matchedBy: "none",
    };
  }

  let bestTrack: NormalizedTrack | null = null;
  let bestScore = -1;
  let bestMethod: "isrc" | "metadata" = "metadata";

  for (const candidate of candidates) {
    const { score, matchedBy } = scoreCandidate(sourceTrack, candidate);
    if (score > bestScore) {
      bestScore = score;
      bestTrack = candidate;
      bestMethod = matchedBy;
    }
    if (matchedBy === "isrc") {
      break;
    }
  }

  const confidence = classifyConfidence(bestScore, bestMethod);
  if (confidence === "unmatched" || !bestTrack) {
    return {
      sourceTrack,
      matchedTrack: null,
      confidence: "unmatched",
      score: Math.max(0, bestScore),
      matchedBy: "none",
    };
  }

  return {
    sourceTrack,
    matchedTrack: bestTrack,
    confidence,
    score: bestScore,
    matchedBy: bestMethod,
  };
}
