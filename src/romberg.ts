export type Fn = (t: number) => number;

// Same recurrence as the published rombergIntegration(), but returns the full
// lower-triangular tableau and the number of f(t) evaluations it took.
export function rombergTableau(f: Fn, a: number, b: number, steps: number) {
  const R: number[][] = Array(steps).fill(0).map(() => Array(steps).fill(NaN));
  let h = b - a;
  let calls = 2;
  R[0][0] = 0.5 * h * (f(a) + f(b));
  for (let k = 1; k < steps; k++) {
    h /= 2;
    let sum = 0;
    for (let i = 1; i <= Math.pow(2, k - 1); i++) sum += f(a + (2 * i - 1) * h);
    calls += Math.pow(2, k - 1);
    R[k][0] = 0.5 * R[k - 1][0] + h * sum;
    for (let j = 1; j <= k; j++) {
      R[k][j] = R[k][j - 1] + (R[k][j - 1] - R[k - 1][j - 1]) / (Math.pow(4, j) - 1);
    }
  }
  return { R, calls, value: R[steps - 1][steps - 1] };
}

const gauss = (t: number, mu: number, s: number) => Math.exp(-((t - mu) ** 2) / (2 * s * s));

// Mock Bi-LSTM output: expected solar generation (MW), a bell centred at noon.
export const solarRamp: Fn = (t) => 120 * gauss(t, 12, 2.5);
export const SOLAR_WINDOW: [number, number] = [6, 18];

// Evening deficit the BESS must cover (MW) during the solar drop-off, 15h–21h.
// The P95 band widens with OU volatility σ: deficit + 1.645·σ·spread(t).
export const DEFICIT_WINDOW: [number, number] = [15, 21];
export const deficitP95 = (sigma: number): Fn => (t) =>
  110 * gauss(t, 18, 1.4) * (1 + 1.645 * sigma * (0.6 + 0.4 * Math.sin((t - 15) * 1.3)));

export const BESS_CAPACITY_MWH = 600;
export const INITIAL_SOC = 0.95;
export const RESERVE_SOC = 0.1;
