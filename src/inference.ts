// The F and Student t distributions both use the regularized incomplete beta.
// Only positive integer degrees of freedom are needed for ANOVA and regression.

// Shift small positive arguments before applying Stirling's expansion (DLMF 5.11.1).
function logGamma(x: number): number {
    let correction = 0;
    while (x < 12) {
        correction -= Math.log(x);
        x++;
    }
    const z = 1 / (x * x);
    const series = (1 / 12 - z * (1 / 360 - z * (1 / 1260 - z * (1 / 1680 - z / 1188)))) / x;
    return correction + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + series;
}

// Evaluate the continued fraction on its faster-converging side.
// https://dlmf.nist.gov/8.17#E22 and #E23
function betaFraction(x: number, a: number, b: number): number {
    const logBeta = logGamma(a) + logGamma(b) - logGamma(a + b);
    const prefix = Math.exp(a * Math.log(x) + b * Math.log1p(-x) - logBeta) / a;
    let c = 1;
    let d = 0;
    let denominator = 1;
    for (let k = 1; k <= 10000; k++) {
        const m = Math.floor(k / 2);
        const numerator = k % 2 === 0 ? m * (b - m) : -(a + m) * (a + b + m);
        const coefficient = (numerator * x) / ((a + k - 1) * (a + k));
        // Modified Lentz iteration. Guard zero intermediate denominators.
        c = 1 + coefficient / c || 1e-300;
        d = 1 / (1 + coefficient * d || 1e-300);
        const factor = c * d;
        denominator *= factor;
        if (Math.abs(factor - 1) < 1e-13) return prefix / denominator;
    }
    throw new RangeError("F distribution failed to converge");
}

/** Upper-tail probability of an F statistic with the given degrees of freedom. */
export function fSurvival(f: number, df1: number, df2: number): number {
    const a = df2 / 2;
    const b = df1 / 2;
    const sum = df2 + df1 * f;
    const x = df2 / sum;
    // Compute the complement directly so very small F values retain precision.
    return x < (a + 1) / (a + b + 2) ? betaFraction(x, a, b) : 1 - betaFraction((df1 * f) / sum, b, a);
}

/** Two-sided 95% t critical value. Squared t follows F(1, df). */
export function tCritical95(df: number): number {
    let low = 0;
    let high = 13; // The largest critical value is 12.706... at df = 1.
    for (let i = 0; i < 44; i++) {
        const mid = (low + high) / 2;
        if (fSurvival(mid * mid, 1, df) > 0.05) low = mid;
        else high = mid;
    }
    return (low + high) / 2;
}
