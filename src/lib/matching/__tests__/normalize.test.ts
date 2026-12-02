import { describe, expect, it } from "vitest";
import {
  combinedTextSimilarity,
  normalizeArtistName,
  normalizeTrackTitle,
} from "../normalize";

describe("normalizeTrackTitle", () => {
  it("strips YouTube video noise and remaster tags", () => {
    expect(
      normalizeTrackTitle("Bohemian Rhapsody (Official Video)")
    ).toBe("bohemian rhapsody");
    expect(
      normalizeTrackTitle("Hotel California - Remastered 2013")
    ).toBe("hotel california");
    expect(
      normalizeTrackTitle("Evidências [Clipe Oficial]")
    ).toBe("evidencias");
  });

  it("strips featuring clauses cleanly", () => {
    expect(
      normalizeTrackTitle("Blinding Lights (feat. Rosalía)")
    ).toBe("blinding lights");
    expect(
      normalizeTrackTitle("One Dance ft. Wizkid & Kyla")
    ).toBe("one dance");
  });
});

describe("normalizeArtistName", () => {
  it("removes YouTube Topic and VEVO suffixes and diacritics", () => {
    expect(normalizeArtistName("Daft Punk - Topic")).toBe("daft punk");
    expect(normalizeArtistName("Chitãozinho & Xororó")).toBe(
      "chitaozinho and xororo"
    );
    expect(normalizeArtistName("TaylorSwiftVEVO")).toBe("taylorswift");
  });
});

describe("combinedTextSimilarity", () => {
  it("returns 1 for identical strings and high score for minor variations", () => {
    expect(combinedTextSimilarity("instant crush", "instant crush")).toBe(1);
    expect(
      combinedTextSimilarity("instant crush", "instant crush remix")
    ).toBeGreaterThan(0.7);
    expect(
      combinedTextSimilarity("instant crush", "completely different song")
    ).toBeLessThan(0.3);
  });
});
