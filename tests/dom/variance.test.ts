import { createStatisticalSystem } from "../../src/statistics.js";

describe("variance contributions with real D3", () => {
    const stats = createStatisticalSystem();
    const analyze = (values: number[]) => stats.analyzeVariance(values.map((value, i) => ({ label: String(i), value })));

    test("distributes 100% of squared deviations while preserving sample variance", () => {
        const result = analyze([1, 2, 3]);
        expect(result.totalVariance).toBe(1);
        expect(result.varianceContributions.map(item => item.contribution)).toEqual([50, 0, 50]);

        const { varianceContributions } = analyze([-8, 0, 2, 5, 11]);
        expect(varianceContributions.reduce((sum, item) => sum + item.contribution, 0)).toBeCloseTo(100, 10);
    });

    test("assigns zero contribution when there is no variation", () => {
        expect(analyze([7, 7, 7]).varianceContributions.map(item => item.contribution)).toEqual([0, 0, 0]);
        expect(analyze([0.1, 0.1, 0.1]).varianceContributions.map(item => item.contribution)).toEqual([0, 0, 0]);
        expect(analyze([7]).varianceContributions[0].contribution).toBe(0);
        expect(analyze([]).varianceContributions).toEqual([]);
    });

    // Reference values from scipy.stats.f_oneway for the indicated groups.
    test.each([
        {
            groups: [
                [1, 2],
                [2, 1],
            ],
            f: 0,
            p: 1,
            significance: "not significant",
        },
        {
            groups: [
                [1, 2],
                [3, 4],
            ],
            f: 8,
            p: 0.105572809,
            significance: "not significant",
        },
        {
            groups: [
                [1, 2],
                [4, 5],
            ],
            f: 18,
            p: 0.051316702,
            significance: "moderate",
        },
        {
            groups: [
                [1, 2, 3],
                [2, 3, 4],
                [4, 5, 6],
            ],
            f: 7,
            p: 0.027,
            significance: "significant",
        },
    ])("uses both degrees of freedom for F = $f", ({ groups, f, p, significance }) => {
        const rows = groups.flatMap((values, group) => values.map((value, i) => ({ label: "ABC"[group] + i, value })));
        const result = stats.analyzeVariance(rows);
        expect(result.fStatistic).toBeCloseTo(f, 9);
        expect(result.pValue).toBeCloseTo(p, 9);
        expect(result.significance).toBe(significance);
    });

    test("does not infer significance without replicates or without distinct categories", () => {
        expect(analyze([-3, -1, 10, 11]).pValue).toBeNull();
        expect(
            stats.analyzeVariance([
                { label: "A1", value: 1 },
                { label: "A2", value: 1 },
                { label: "B", value: 3 },
            ]).pValue
        ).toBeNull();
        expect(
            stats.analyzeVariance([
                { label: "A1", value: 5 },
                { label: "A2", value: 7 },
            ]).pValue
        ).toBeNull();
    });
});
