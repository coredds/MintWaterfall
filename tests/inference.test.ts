import { fSurvival, tCritical95 } from "../src/inference.js";

// Reference probabilities and quantiles from scipy.stats.f.sf and scipy.stats.t.ppf.
test.each([
    [1e-12, 1, 1_000_000, 0.9999992021156386],
    [1, 100, 100, 0.5],
    [100, 2, 10, 2.448519270213934e-7],
])("upper tail for F = %d and degrees of freedom (%d, %d)", (f, df1, df2, p) => {
    expect(fSurvival(f, df1, df2)).toBeCloseTo(p, 11);
});

test.each([
    [1, 12.7062047364],
    [10, 2.228138852],
    [1000, 1.962339081],
])("95%% t critical value for %d residual degrees of freedom", (df, expected) => {
    expect(tCritical95(df)).toBeCloseTo(expected, 8);
});
