import { describe, expect, it } from "vitest";
import { extractDeezerPlaylistId } from "../deezer";

describe("extractDeezerPlaylistId", () => {
  it("extracts numeric ID from standard Deezer URLs", () => {
    expect(
      extractDeezerPlaylistId("https://www.deezer.com/br/playlist/908622995")
    ).toBe("908622995");
    expect(
      extractDeezerPlaylistId(
        "https://deezer.com/playlist/123456789?utm_source=share"
      )
    ).toBe("123456789");
  });

  it("accepts raw numeric playlist IDs", () => {
    expect(extractDeezerPlaylistId("908622995")).toBe("908622995");
  });

  it("returns null for invalid URLs or non-Deezer domains", () => {
    expect(
      extractDeezerPlaylistId("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M")
    ).toBeNull();
    expect(extractDeezerPlaylistId("not-a-valid-id")).toBeNull();
  });
});
