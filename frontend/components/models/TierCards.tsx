import {
  FAMILY_COLORS,
  getBestBalanced,
  getFastest,
  getMostAccurate,
  getMostEfficient,
  ModelInfo,
} from "@/lib/models-data";

type Tier = {
  icon: string;
  label: string;
  description: string;
  model: ModelInfo;
};

const TIERS: Tier[] = [
  {
    icon: "⚡",
    label: "Fastest",
    description: "Lowest CPU latency for real-time demos and mobile use.",
    model: getFastest(),
  },
  {
    icon: "⚖",
    label: "Best balanced",
    description: "Strongest accuracy-per-millisecond tradeoff.",
    model: getBestBalanced(),
  },
  {
    icon: "🔬",
    label: "Most accurate",
    description: "Highest ImageNet top-1 accuracy in the registry.",
    model: getMostAccurate(),
  },
  {
    icon: "📦",
    label: "Most efficient",
    description: "Highest accuracy per million parameters.",
    model: getMostEfficient(),
  },
];

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted">
        {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
        {value}
      </div>
    </div>
  );
}

export default function TierCards() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {TIERS.map((tier) => (
        <div
          key={tier.label}
          className="rounded-xl border border-line bg-surface p-5 transition-colors hover:border-outline"
        >
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-base">
              {tier.icon}
            </span>
            <span className="text-xs font-medium uppercase tracking-wider text-muted">
              {tier.label}
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className="h-2 w-2 flex-shrink-0 rounded-full"
              style={{ backgroundColor: FAMILY_COLORS[tier.model.family] }}
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-ink">
              {tier.model.name}
            </h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            {tier.description}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3">
            <Stat label="Accuracy" value={`${tier.model.accuracy.toFixed(1)}%`} />
            <Stat label="Speed" value={tier.model.latencyMs === null ? "Unmeasured" : `${tier.model.latencyMs} ms`} />
            <Stat label="Size" value={`${tier.model.paramsM.toFixed(1)}M`} />
          </div>
        </div>
      ))}
    </div>
  );
}
