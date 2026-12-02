import { useMemo, useState, type ReactNode } from "react";
import {
  rombergTableau, solarRamp, SOLAR_WINDOW, deficitP95, DEFICIT_WINDOW,
  BESS_CAPACITY_MWH, INITIAL_SOC, RESERVE_SOC, type Fn,
} from "./romberg";

const ALGORITHM = `export function rombergIntegration(f: (t: number) => number, a: number, b: number, steps: number = 5) {
  const R: number[][] = Array(steps).fill(0).map(() => Array(steps).fill(0));
  let h = b - a;
  R[0][0] = 0.5 * h * (f(a) + f(b));
  for (let k = 1; k < steps; k++) {
    h /= 2;
    let sum = 0;
    for (let i = 1; i <= Math.pow(2, k - 1); i++) sum += f(a + (2 * i - 1) * h);
    R[k][0] = 0.5 * R[k - 1][0] + h * sum;
    for (let j = 1; j <= k; j++) {
      R[k][j] = R[k][j - 1] + (R[k][j - 1] - R[k - 1][j - 1]) / (Math.pow(4, j) - 1);
    }
  }
  return R[steps - 1][steps - 1];
}`;

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const ICONS = {
  bolt: "M13 2 3 14h9l-1 8 10-12h-9l1-8z",
  brain: "M12 5a3 3 0 1 0-6 0 3 3 0 0 0-3 3 3 3 0 0 0 1 5 3 3 0 0 0 3 4 3 3 0 0 0 5 1V5zm0 0a3 3 0 1 1 6 0 3 3 0 0 1 3 3 3 3 0 0 1-1 5 3 3 0 0 1-3 4 3 3 0 0 1-5 1",
  grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  battery: "M2 7h16v10H2zM22 11v2M6 10v4M10 10v4",
  code: "m16 18 6-6-6-6M8 6l-6 6 6 6",
};

function Section({ n, icon, title, children }: { n: number; icon: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5 sm:p-7">
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-slate-100 sm:text-xl">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400"><Icon d={icon} /></span>
        <span className="text-slate-500">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

// SVG curve with the shaded integral and the 2^k trapezoid panels Romberg samples.
function CurveChart({ f, a, b, k, yMax, unit }: { f: Fn; a: number; b: number; k: number; yMax: number; unit: string }) {
  const W = 640, H = 220, P = 32;
  const x = (t: number) => P + ((t - a) / (b - a)) * (W - 2 * P);
  const y = (v: number) => H - P - (v / yMax) * (H - 2 * P);
  const N = 120;
  const pts = Array.from({ length: N + 1 }, (_, i) => a + ((b - a) * i) / N);
  const line = pts.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(f(t)).toFixed(1)}`).join("");
  const area = `${line}L${x(b)},${y(0)}L${x(a)},${y(0)}Z`;
  const panels = 2 ** k;
  const nodes = Array.from({ length: panels + 1 }, (_, i) => a + ((b - a) * i) / panels);
  const trap = nodes.map((t, i) => `${i ? "L" : "M"}${x(t)},${y(f(t))}`).join("");
  const ticks = Array.from({ length: 7 }, (_, i) => a + ((b - a) * i) / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Integrated power curve">
      <defs>
        <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0.35" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line x1={P} x2={W - P} y1={y(0)} y2={y(0)} stroke="#475569" />
      {ticks.map((t) => (
        <text key={t} x={x(t)} y={H - 10} textAnchor="middle" fontSize="11" fill="#94a3b8">{t.toFixed(0)}h</text>
      ))}
      <text x={P} y={16} fontSize="11" fill="#94a3b8">{unit}</text>
      <path d={area} fill="url(#fill)" />
      <path d={`${trap}L${x(b)},${y(0)}L${x(a)},${y(0)}Z`} fill="none" stroke="#34d399" strokeDasharray="4 3" strokeWidth={1.2} />
      {nodes.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(f(t))} stroke="#34d399" strokeOpacity={0.35} />
          <circle cx={x(t)} cy={y(f(t))} r={3} fill="#34d399" />
        </g>
      ))}
      <path d={line} fill="none" stroke="#22d3ee" strokeWidth={2.2} />
    </svg>
  );
}

const fmt = (v: number, d = 6) => (Number.isFinite(v) ? v.toFixed(d) : "");

function Hero() {
  const metrics = [
    ["$237B+", "Projected utility savings from AI-driven grid balancing"],
    ["O(h^2k)", "Romberg error order after k Richardson extrapolations"],
    ["17 vs 256", "f(t) calls for 10⁻⁷ error: Romberg vs Trapezoidal"],
  ];
  return (
    <header className="space-y-6">
      <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
        <Icon d={ICONS.bolt} /> BESS dispatch · numerical methods demo
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-5xl">
        StochastiGrid: <span className="bg-gradient-to-r from-cyan-400 to-emerald-400 bg-clip-text text-transparent">AI &amp; Romberg Quadrature</span>
      </h1>
      <p className="text-lg text-slate-400">Precision Grid Balancing for Renewable Intermittency.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {metrics.map(([v, l]) => (
          <div key={v} className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-4">
            <div className="font-mono text-2xl font-semibold text-emerald-400">{v}</div>
            <div className="mt-1 text-sm text-slate-400">{l}</div>
          </div>
        ))}
      </div>
      <p className="rounded-xl border-l-4 border-amber-400/70 bg-amber-400/5 p-4 text-sm text-slate-300">
        <strong className="text-amber-300">The problem:</strong> discrete hourly forecasts miss rapid solar drop-offs.
        AI now produces <em>continuous</em> probability curves of net power, and turning those curves into a safe battery
        dispatch requires integrating them exactly, in real time.
      </p>
    </header>
  );
}

function StochasticLayer() {
  const models = [
    ["Ornstein-Uhlenbeck SDE", "dX = θ(μ − X)dt + σ dW", "Models mean-reverting wind output and price volatility: shocks happen, but they decay back toward a long-run mean μ at rate θ. σ sets how wide the uncertainty band grows."],
    ["Bi-LSTM", "p(P_net | t, weather, history)", "A bidirectional recurrent network that reads the weather sequence forwards and backwards and emits a continuous Probability Density Function of net power flow for every instant t."],
  ];
  return (
    <Section n={2} icon={ICONS.brain} title="Stochastic AI Layer">
      <div className="grid gap-4 md:grid-cols-2">
        {models.map(([name, eq, text]) => (
          <div key={name} className="rounded-xl bg-slate-900/60 p-4">
            <h3 className="font-semibold text-cyan-300">{name}</h3>
            <code className="mt-2 block font-mono text-sm text-emerald-300">{eq}</code>
            <p className="mt-2 text-sm text-slate-400">{text}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-400">
        Output of this layer is a smooth function of time, not a table of numbers. The energy the battery must hold is
        its integral, <span className="font-mono text-slate-200">E = ∫ P(t) dt</span>, which is where Romberg comes in.
      </p>
    </Section>
  );
}

function RombergEngine() {
  const [k, setK] = useState(4);
  const [a, b] = SOLAR_WINDOW;
  const { R } = useMemo(() => rombergTableau(solarRamp, a, b, 5), [a, b]);
  const exact = useMemo(() => rombergTableau(solarRamp, a, b, 12).value, [a, b]);
  const comparison = [
    ["Trapezoidal", "O(h²)", 256, "bg-rose-400"],
    ["Simpson", "O(h⁴)", 64, "bg-amber-400"],
    ["Romberg", "O(h^2k)", 17, "bg-emerald-400"],
  ] as const;

  return (
    <Section n={3} icon={ICONS.grid} title="Romberg Integration Engine">
      <div className="mb-5 space-y-2 text-sm text-slate-300">
        <p>
          <strong className="text-cyan-300">Why Romberg?</strong> The trapezoidal rule's error shrinks only as O(h²):
          halving the step cuts error by 4×, so hitting grid-grade precision needs thousands of samples. Romberg reuses
          every trapezoidal estimate and applies <strong>Richardson extrapolation</strong>, cancelling the h², h⁴, h⁶…
          error terms one column at a time. Convergence becomes exponential while each new row costs only the new
          midpoints.
        </p>
        <p className="font-mono text-xs text-emerald-300">
          R(k,0) = ½R(k−1,0) + h·Σ f(a+(2i−1)h) &nbsp;·&nbsp; R(k,j) = R(k,j−1) + [R(k,j−1) − R(k−1,j−1)] / (4ʲ − 1)
        </p>
      </div>

      <div className="rounded-xl bg-slate-900/60 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-slate-400">
            f(t) = 120·exp(−(t−12)²/(2·2.5²)) MW, solar ramp over [{a}h, {b}h]
          </span>
          <label className="flex items-center gap-2 text-slate-300">
            Highlight row k = <span className="font-mono text-cyan-300">{k}</span>
            <input type="range" min={0} max={4} value={k} onChange={(e) => setK(+e.target.value)} className="accent-cyan-400" />
          </label>
        </div>
        <CurveChart f={solarRamp} a={a} b={b} k={k} yMax={130} unit="MW" />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse font-mono text-xs sm:text-sm">
            <thead>
              <tr className="text-slate-400">
                <th className="p-2 text-left">k</th>
                <th className="p-2 text-left">h</th>
                {[0, 1, 2, 3, 4].map((j) => <th key={j} className="p-2 text-right">R(k,{j})</th>)}
              </tr>
            </thead>
            <tbody>
              {R.map((row, i) => (
                <tr key={i} className={`border-t border-slate-700/60 transition-colors ${i === k ? "bg-cyan-500/10" : ""} ${i > k ? "opacity-30" : ""}`}>
                  <td className="p-2 text-slate-400">{i}</td>
                  <td className="p-2 text-slate-500">{((b - a) / 2 ** i).toFixed(3)}</td>
                  {row.map((v, j) => (
                    <td key={j} className={`p-2 text-right ${i === k && j === k ? "font-bold text-emerald-300" : "text-slate-200"}`}>
                      {fmt(v, 4)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div className="text-slate-400">Reference (k=11): <span className="font-mono text-slate-200">{fmt(exact, 6)} MWh</span></div>
          <div className="text-slate-400">R({k},{k}) error: <span className="font-mono text-emerald-300">{Math.abs(R[k][k] - exact).toExponential(2)}</span></div>
          <div className="text-slate-400">Trapezoid R({k},0) error: <span className="font-mono text-rose-300">{Math.abs(R[k][0] - exact).toExponential(2)}</span></div>
        </div>
      </div>

      <h3 className="mb-3 mt-6 font-semibold text-slate-200">Function calls needed for 10⁻⁷ error</h3>
      <div className="space-y-3">
        {comparison.map(([name, order, calls, color]) => (
          <div key={name} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
            <span className="text-slate-300">{name} <span className="font-mono text-xs text-slate-500">{order}</span></span>
            <div className="h-3 rounded-full bg-slate-700/50">
              <div className={`h-3 rounded-full ${color}`} style={{ width: `${(calls / 256) * 100}%` }} />
            </div>
            <span className="text-right font-mono text-slate-200">{calls}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Simulator() {
  const [sigma, setSigma] = useState(0.25);
  const [k, setK] = useState(3);
  const [a, b] = DEFICIT_WINDOW;
  const f = useMemo(() => deficitP95(sigma), [sigma]);
  const { value: mwh, calls } = rombergTableau(f, a, b, k + 1);
  const reference = rombergTableau(f, a, b, 12).value;
  const soc = (INITIAL_SOC * BESS_CAPACITY_MWH - mwh) / BESS_CAPACITY_MWH;
  const breach = soc < RESERVE_SOC;
  const socPct = Math.max(0, soc) * 100;

  return (
    <Section n={4} icon={ICONS.battery} title="Interactive BESS Dispatch Simulator">
      <p className="mb-4 text-sm text-slate-400">
        Evening peak, {a}h–{b}h: solar drops off and the battery must cover the P95 net-load deficit. Higher OU
        volatility widens the band; a higher Romberg order integrates it more precisely.
        Battery: {BESS_CAPACITY_MWH} MWh, starting at {INITIAL_SOC * 100}% SoC, {RESERVE_SOC * 100}% reserve floor.
      </p>
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className="space-y-5">
          <label className="block text-sm text-slate-300">
            <div className="mb-1 flex justify-between">Volatility (σ)<span className="font-mono text-cyan-300">{sigma.toFixed(2)}</span></div>
            <input type="range" min={0.1} max={0.5} step={0.01} value={sigma} onChange={(e) => setSigma(+e.target.value)} className="w-full accent-cyan-400" />
          </label>
          <label className="block text-sm text-slate-300">
            <div className="mb-1 flex justify-between">Romberg extrapolation order (k)<span className="font-mono text-cyan-300">{k}</span></div>
            <input type="range" min={1} max={4} step={1} value={k} onChange={(e) => setK(+e.target.value)} className="w-full accent-cyan-400" />
          </label>
          <div className="rounded-xl bg-slate-900/60 p-4 text-sm">
            <div className="text-slate-400">Integrated deficit</div>
            <div className="font-mono text-3xl font-semibold text-cyan-300">{mwh.toFixed(2)} <span className="text-base text-slate-400">MWh</span></div>
            <div className="mt-2 text-xs text-slate-500">
              {calls} f(t) calls · error vs reference {Math.abs(mwh - reference).toExponential(1)} MWh
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/60 p-4 text-sm">
            <div className="mb-2 flex justify-between text-slate-400">
              State of Charge after dispatch
              <span className={`font-mono font-semibold ${breach ? "text-rose-400" : "text-emerald-400"}`}>{(soc * 100).toFixed(1)}%</span>
            </div>
            <div className="relative h-5 rounded-md border border-slate-600 bg-slate-800">
              <div className={`h-full rounded-[5px] transition-all ${breach ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${socPct}%` }} />
              <div className="absolute inset-y-0 border-l-2 border-dashed border-amber-300" style={{ left: `${RESERVE_SOC * 100}%` }} />
            </div>
            <div className={`mt-2 text-xs ${breach ? "text-rose-300" : "text-emerald-300"}`}>
              {breach ? "Reserve breached: schedule peaker or demand response." : "Dispatch safe: reserve floor maintained."}
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/60 p-4">
          <div className="mb-1 text-sm text-slate-400">P95 deficit curve with {2 ** k} trapezoid panels (base row of the tableau)</div>
          <CurveChart f={f} a={a} b={b} k={k} yMax={210} unit="MW deficit" />
        </div>
      </div>
    </Section>
  );
}

function Algorithm() {
  return (
    <Section n={5} icon={ICONS.code} title="The Algorithm (TypeScript)">
      <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-emerald-200 sm:text-sm">
        <code>{ALGORITHM}</code>
      </pre>
    </Section>
  );
}

export default function App() {
  return (
    <div className="min-h-screen bg-slate-900 text-slate-200">
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:py-14">
        <Hero />
        <StochasticLayer />
        <RombergEngine />
        <Simulator />
        <Algorithm />
        <footer className="pb-4 text-center text-xs text-slate-500">
          StochastiGrid · illustrative mock data · Romberg quadrature demo
        </footer>
      </main>
    </div>
  );
}
