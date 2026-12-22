import { createStatisticalSystem } from "../../src/statistics.js";

describe("linear trend projections", () => {
    const stats = createStatisticalSystem();
    const trend = (ys: number[], step = 1) => stats.analyzeTrend(ys.map((y, i) => ({ x: (i + 1) * step, y })));

    test("prediction limits use residual variance and widen with forecast distance", () => {
        // Simple linear regression and Student's t reference values checked against SciPy.
        const result = trend([10, 12, 11, 13, 15]);
        expect(result.slope).toBeCloseTo(1.1);
        expect(result.confidence).toBe(95);
        expect(result.forecast).toHaveLength(3);
        expect(result.forecast[0].value).toBeCloseTo(15.5);
        expect(result.forecast[0].confidence.lower).toBeCloseTo(11.124859673, 8);
        expect(result.forecast[0].confidence.upper).toBeCloseTo(19.875140327, 8);
        expect(result.forecast[2].confidence.upper).toBeCloseTo(23.507419542, 8);
    });

    test("a perfect fit has zero residual uncertainty", () => {
        const result = trend([2, 4, 6]);
        expect(result.forecast[0].confidence).toEqual({ lower: 8, upper: 8 });
    });

    test("using milliseconds instead of days preserves direction, forecast values and intervals", () => {
        const rows = [10, 12, 11, 13, 15];
        const daily = trend(rows);
        const millis = trend(rows, 86_400_000);
        expect(millis.direction).toBe("increasing");
        expect(millis.forecast[0].period).toBe(6 * 86_400_000);
        expect(millis.forecast[0].value).toBeCloseTo(daily.forecast[0].value, 9);
        expect(millis.forecast[0].confidence.upper).toBeCloseTo(daily.forecast[0].confidence.upper, 9);
    });

    test("returns the fitted line without inventing prediction limits for two points or constant x", () => {
        const two = trend([4, 8]);
        expect(two.slope).toBe(4);
        expect(two.confidence).toBe(0);
        expect(two.forecast).toEqual([]);
        expect(trend([1, 3, 5], 0).forecast).toEqual([]);
        const decimals = stats.analyzeTrend([1, 3, 5].map(y => ({ x: 0.1, y })));
        expect(decimals.forecast).toEqual([]);
        expect(decimals.confidence).toBe(0);
    });

    test("correlation is stable when the squared sums are large but individually finite", () => {
        const result = trend([1e90, 2e90, 3e90], 1e90);
        expect(result.correlation).toBeCloseTo(1);
    });
});
