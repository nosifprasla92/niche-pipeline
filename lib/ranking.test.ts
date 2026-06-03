import { describe, it, expect } from "vitest";
import {
  scoreOverall,
  engagementBonus,
  blendedRank,
  crowdingPenalty,
  daysSince,
  ENGAGEMENT_BONUS_CAP,
  CROWDING_PENALTY_CAP,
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

describe("crowdingPenalty", () => {
  it("is 0 below the minimum same-shape count", () => {
    expect(crowdingPenalty(2, 10)).toBe(0);
  });

  it("is 0 for a shape within the free share of the pool", () => {
    // 3 of 10 = 0.30 share, under the ~0.34 free threshold
    expect(crowdingPenalty(3, 10)).toBe(0);
  });

  it("penalizes an over-represented shape and ramps toward the cap", () => {
    const some = crowdingPenalty(6, 10); // 0.6 share
    const lots = crowdingPenalty(12, 15); // 0.8 share
    const total = crowdingPenalty(15, 15); // 1.0 share → cap
    expect(some).toBeGreaterThan(0);
    expect(lots).toBeGreaterThan(some);
    expect(total).toBe(CROWDING_PENALTY_CAP);
  });

  it("never exceeds the cap and handles an empty pool", () => {
    expect(crowdingPenalty(100, 100)).toBeLessThanOrEqual(CROWDING_PENALTY_CAP);
    expect(crowdingPenalty(0, 0)).toBe(0);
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

  it("subtracts the crowding penalty so a unique idea floats above a crowded clone of equal merit", () => {
    const crowded = blendedRank(60, { qaCount: 0, notesLength: 0, daysInStage: 1 }, 17);
    const unique = blendedRank(60, { qaCount: 0, notesLength: 0, daysInStage: 1 }, 0);
    expect(unique).toBeGreaterThan(crowded);
    expect(crowded).toBe(43);
  });

  it("lets merit still win — a strong crowded idea beats a weak unique one", () => {
    const strongCrowded = blendedRank(80, { qaCount: 0, notesLength: 0, daysInStage: 1 }, CROWDING_PENALTY_CAP);
    const weakUnique = blendedRank(40, { qaCount: 0, notesLength: 0, daysInStage: 1 }, 0);
    expect(strongCrowded).toBeGreaterThan(weakUnique);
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
