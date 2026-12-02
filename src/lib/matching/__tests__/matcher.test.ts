import { describe, expect, it } from "vitest";
import type { NormalizedTrack } from "../../providers/types";
import { selectBestMatch } from "../matcher";

describe("selectBestMatch", () => {
  it("prioritizes exact ISRC match over metadata", () => {
    const source: NormalizedTrack = {
      id: "src-1",
      provider: "spotify",
      title: "Get Lucky",
      artists: ["Daft Punk", "Pharrell Williams"],
      durationMs: 248000,
      isrc: "USQX91300108",
    };

    const candidates: NormalizedTrack[] = [
      {
        id: "cand-wrong",
        provider: "deezer",
        title: "Get Lucky (Cover)",
        artists: ["Cover Band"],
        durationMs: 248000,
        isrc: "XXXX00000001",
      },
      {
        id: "cand-isrc",
        provider: "deezer",
        title: "Get Lucky (Radio Edit)",
        artists: ["Daft Punk"],
        durationMs: 248000,
        isrc: "usqx91300108",
      },
    ];

    const result = selectBestMatch(source, candidates);
    expect(result.matchedTrack?.id).toBe("cand-isrc");
    expect(result.confidence).toBe("exact");
    expect(result.matchedBy).toBe("isrc");
    expect(result.score).toBe(1);
  });

  it("matches YouTube tracks using normalized metadata and duration proximity", () => {
    const source: NormalizedTrack = {
      id: "sp-1",
      provider: "spotify",
      title: "Tempo Perdido",
      artists: ["Legião Urbana"],
      durationMs: 302000,
    };

    const candidates: NormalizedTrack[] = [
      {
        id: "yt-1",
        provider: "youtube",
        title: "Tempo Perdido (Official Audio)",
        artists: ["Legião Urbana - Topic"],
        durationMs: 303000,
      },
      {
        id: "yt-2",
        provider: "youtube",
        title: "Tempo Perdido Cover Acústico",
        artists: ["Canal Aleatório"],
        durationMs: 210000,
      },
    ];

    const result = selectBestMatch(source, candidates);
    expect(result.matchedTrack?.id).toBe("yt-1");
    expect(result.confidence).toBe("exact");
    expect(result.matchedBy).toBe("metadata");
  });

  it("returns unmatched when no candidate is close enough", () => {
    const source: NormalizedTrack = {
      id: "sp-2",
      provider: "spotify",
      title: "Bohemian Rhapsody",
      artists: ["Queen"],
    };

    const candidates: NormalizedTrack[] = [
      {
        id: "yt-unrelated",
        provider: "youtube",
        title: "Lo-fi Hip Hop Beats to Study",
        artists: ["Lofi Girl"],
      },
    ];

    const result = selectBestMatch(source, candidates);
    expect(result.matchedTrack).toBeNull();
    expect(result.confidence).toBe("unmatched");
  });
});
