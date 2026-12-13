import { FAMILIES, FAMILY_COLORS, MODELS } from "@/lib/models-data";
import { getFilterOrderAnchor } from "@/lib/convolution-order";

export default function FamilyTables() {
  return (
    <div className="space-y-8">
      {FAMILIES.map((family) => {
        const rows = MODELS
          .filter((m) => m.family === family)
          .sort((a, b) => b.accuracy - a.accuracy);

        return (
          <div
            key={family}
            className="overflow-hidden rounded-xl border border-line bg-surface"
          >
            <div className="flex items-center gap-2 border-b border-line bg-canvas px-5 py-3">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: FAMILY_COLORS[family] }}
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-ink">
                {family}
              </h3>
              <span className="text-xs text-muted">
                ({rows.length} {rows.length === 1 ? "model" : "models"})
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                    <th className="px-5 py-2.5 text-left font-medium">Model</th>
                    <th className="px-5 py-2.5 text-right font-medium">Top-1 acc</th>
                    <th className="px-5 py-2.5 text-right font-medium">CPU latency</th>
                    <th className="px-5 py-2.5 text-right font-medium">Params (M)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-line last:border-b-0 transition-colors hover:bg-canvas"
                    >
                      <td className="px-5 py-2.5 font-medium text-ink">
                        <a href={`#${getFilterOrderAnchor(m.id)}`}
                          className="text-accent underline decoration-accent/50 underline-offset-2 hover:decoration-accent">
                          {m.name}
                        </a>
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-body">
                        {m.accuracy.toFixed(1)}%
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-body">
                        {m.latencyMs == null ? "Unmeasured" : `${m.latencyMs} ms`}
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-body">
                        {m.paramsM.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
