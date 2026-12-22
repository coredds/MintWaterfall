import { analyzeWaterfallStatistics, createStatisticalSystem } from "../../src/statistics.js";

const stats = createStatisticalSystem();

describe("data quality with real D3", () => {
    test("scalar numbers and wrapped observations give the same metrics and outliers", () => {
        const values = [0, 1, 2, 3, 4, 100];
        const quality = stats.assessDataQuality(values, { expectedRange: [0, 5] });
        expect(quality.completeness).toBe(1);
        expect(quality.validity).toBe(1);
        expect(quality.accuracy).toBeCloseTo(5 / 6);
        expect(quality.anomalies.outliers).toMatchObject([{ value: 100, index: 5 }]);
        expect(
            stats.assessDataQuality(
                values.map(value => ({ value })),
                { expectedRange: [0, 5] }
            )
        ).toEqual(quality);
    });

    test("reports valid values, missing fields and duplicates without coercing types", () => {
        const assessment = stats.assessDataQuality([0, null, {}, { value: undefined }, "0", 0, 0]);
        expect(assessment.completeness).toBeCloseTo(4 / 7);
        expect(assessment.validity).toBeCloseTo(3 / 7);
        expect(assessment.duplicates).toBe(2);
        expect(stats.assessDataQuality(["yes", "no"], { allowedTypes: ["string"] }).validity).toBe(1);
    });

    test("consistency is bounded and independent of sign", () => {
        expect(stats.assessDataQuality([1, 2, 3]).consistency).toBeCloseTo(50);
        expect(stats.assessDataQuality([-1, -2, -3]).consistency).toBeCloseTo(50);
        expect(stats.assessDataQuality([0, 0]).consistency).toBe(100);
        expect(stats.assessDataQuality([-1, 1]).consistency).toBe(0);
    });

    test("an empty sample returns finite scores without claiming perfect consistency", () => {
        expect(stats.assessDataQuality([])).toMatchObject({ completeness: 0, accuracy: 0, validity: 0, consistency: 0 });
    });

    test("excludes nonfinite observations from calculations but reports them in quality checks", () => {
        const values = [1, NaN, 2, Infinity, 3, -Infinity];
        const result = analyzeWaterfallStatistics(values.map((value, i) => ({ label: String(i), value })));
        expect(result.summary).toMatchObject({ count: 3, mean: 2, variance: 1 });
        expect(result.quality.validity).toBe(0.5);
        expect(result.quality.anomalies.cleanData.map(item => item.index)).toEqual([0, 2, 4]);
        expect(result.variance.varianceContributions.map(item => item.contribution)).toEqual([50, 0, 50]);
        const trend = stats.analyzeTrend(values.map((y, x) => ({ x, y })));
        expect(trend.slope).toBeCloseTo(0.5);
        expect(trend.forecast[0].value).toBeCloseTo(4);
    });

    test("constant observations have no primary driver of variance", () => {
        const rows = ["A", "B", "C"].map(label => ({ label, value: 3 }));
        const result = analyzeWaterfallStatistics(rows);
        expect(result.quality.completeness).toBe(1);
        expect(result.insights.join(" ")).not.toContain("primary driver");
    });
});
