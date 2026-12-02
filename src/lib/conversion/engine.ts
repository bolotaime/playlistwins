import { selectBestMatch, type TrackMatchResult } from "../matching/matcher";
import { getProvider } from "../providers";
import { ProviderApiError } from "../providers/http";
import type {
  NormalizedPlaylist,
  NormalizedTrack,
  ProviderId,
} from "../providers/types";

export interface PreviewMatchResponse {
  sourcePlaylist: NormalizedPlaylist;
  targetProvider: ProviderId;
  matches: TrackMatchResult[];
  summary: {
    total: number;
    exact: number;
    high: number;
    medium: number;
    unmatched: number;
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker()
  );
  await Promise.all(workers);
  return results;
}

export async function previewPlaylistConversion(params: {
  sourceProvider: ProviderId;
  targetProvider: ProviderId;
  sourceAccessToken: string | null;
  targetAccessToken: string | null;
  playlistIdOrUrl: string;
}): Promise<PreviewMatchResponse> {
  const source = getProvider(params.sourceProvider);
  const target = getProvider(params.targetProvider);

  const { playlist, tracks } = await source.getPlaylistTracks(
    params.sourceAccessToken,
    params.playlistIdOrUrl
  );

  // Use lower concurrency for YouTube to stay friendly with rate limits
  const concurrency = params.targetProvider === "youtube" ? 2 : 4;
  let fatalError: ProviderApiError | null = null;

  const matches = await mapWithConcurrency<NormalizedTrack, TrackMatchResult>(
    tracks,
    concurrency,
    async (track) => {
      if (fatalError) {
        return {
          sourceTrack: track,
          matchedTrack: null,
          confidence: "unmatched",
          score: 0,
          matchedBy: "none",
        };
      }

      try {
        const candidates = await target.searchTrack(params.targetAccessToken, {
          title: track.title,
          artists: track.artists,
          isrc: track.isrc,
        });
        return selectBestMatch(track, candidates);
      } catch (err) {
        if (
          err instanceof ProviderApiError &&
          (err.status === 401 || err.status === 403)
        ) {
          fatalError = err;
        }
        return {
          sourceTrack: track,
          matchedTrack: null,
          confidence: "unmatched",
          score: 0,
          matchedBy: "none",
        };
      }
    }
  );

  if (fatalError) {
    throw fatalError;
  }

  const summary = {
    total: matches.length,
    exact: matches.filter((m) => m.confidence === "exact").length,
    high: matches.filter((m) => m.confidence === "high").length,
    medium: matches.filter((m) => m.confidence === "medium").length,
    unmatched: matches.filter((m) => m.confidence === "unmatched").length,
  };

  return {
    sourcePlaylist: playlist,
    targetProvider: params.targetProvider,
    matches,
    summary,
  };
}
