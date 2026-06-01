import { describe, it, expect } from "vitest";
import {
  scoreOverall,
  engagementBonus,
  blendedRank,
  daysSince,
  ENGAGEMENT_BONUS_CAP,
} from "./ranking";

describe("scoreOverall", () => {
  it("averages the five components × 10", () => {
    expect(
      scoreOverall({
        market_pull: 5,
        effort: 5,
        distribution_fit: 5,
        founder_fit: 5,
        conviction: 5,
      }),
    ).toBe(50);
    expect(
      scoreOverall({
        market_pull: 10,
        effort: 10,
        distribution_fit: 10,
        founder_fit: 10,
        conviction: 10,
      }),
    ).toBe(100);
    expect(
      scoreOverall({
        market_pull: 1,
        effort: 1,
        distribution_fit: 1,
        founder_fit: 1,
        conviction: 1,
      }),
    ).toBe(10);
  });

  it("rounds to the nearest integer (mean 6.6 → 66)", () => {
    expect(
      scoreOverall({
        market_pull: 7,
        effort: 8,
        distribution_fit: 5,
        founder_fit: 6,
        conviction: 7,
      }),
    ).toBe(66);
  });

  it("clamps out-of-range and non-finite components", () => {
    expect(
      scoreOverall({
        market_pull: 99,
        effort: 10,
        distribution_fit: 10,
        founder_fit: 10,
        conviction: 10,
      }),
    ).toBe(100);
    expect(
      scoreOverall({
        market_pull: -5,
        effort: 0,
        distribution_fit: 0,
        founder_fit: 0,
        conviction: 0,
      }),
    ).toBe(0);
    // NaN treated as 0: (0+10+10+10+10)/5 = 8 → 80
    expect(
      scoreOverall({
        market_pull: NaN,
        effort: 10,
        distribution_fit: 10,
        founder_fit: 10,
        conviction: 10,
      }),
    ).toBe(80);
  });
});

describe("engagementBonus", () => {
  it("is 0 with no engagement", () => {
    expect(engagementBonus({ qaCount: 0, notesLength: 0, daysInStage: 0 })).toBe(0);
  });

  it("rewards fresh Q&A", () => {
    // qa = min(14, 4*3.5)=14, notes 0, fresh factor 1 → 14
    expect(engagementBonus({ qaCount: 4, notesLength: 0, daysInStage: 1 })).toBe(14);
  });

  it("never exceeds the cap", () => {
    expect(
      engagementBonus({ qaCount: 100, notesLength: 100000, daysInStage: 0 }),
    ).toBeLessThanOrEqual(ENGAGEMENT_BONUS_CAP);
  });

  it("decays with staleness", () => {
    const fresh = engagementBonus({ qaCount: 4, notesLength: 0, daysInStage: 1 });
    const mid = engagementBonus({ qaCount: 4, notesLength: 0, daysInStage: 14 });
    const stale = engagementBonus({ qaCount: 4, notesLength: 0, daysInStage: 60 });
    expect(fresh).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(stale);
  });
});

describe("blendedRank", () => {
  it("adds the engagement bonus to the merit score", () => {
    expect(blendedRank(70, { qaCount: 4, notesLength: 0, daysInStage: 1 })).toBe(84);
  });

  it("handles an unscored idea (null) — bonus only", () => {
    expect(blendedRank(null, { qaCount: 4, notesLength: 0, daysInStage: 1 })).toBe(14);
    expect(blendedRank(null, { qaCount: 0, notesLength: 0, daysInStage: 0 })).toBe(0);
  });

  it("orders a strong-but-ignored idea above a weak-but-poked one within reason", () => {
    const strong = blendedRank(80, { qaCount: 0, notesLength: 0, daysInStage: 30 });
    const pokedWeak = blendedRank(40, { qaCount: 10, notesLength: 2000, daysInStage: 0 });
    expect(strong).toBeGreaterThan(pokedWeak);
  });
});

describe("daysSince", () => {
  it("computes whole days", () => {
    const now = Date.parse("2026-06-01T00:00:00Z");
    expect(daysSince("2026-05-30T00:00:00Z", now)).toBe(2);
    expect(daysSince("2026-06-01T00:00:00Z", now)).toBe(0);
  });

  it("never returns negative for a future timestamp", () => {
    const now = Date.parse("2026-06-01T00:00:00Z");
    expect(daysSince("2026-06-05T00:00:00Z", now)).toBe(0);
  });
});
