import { readFile } from "node:fs/promises";
import path from "node:path";
import ModelEvidenceComparison from "@/components/ModelEvidenceComparison";
import FamilyTables from "@/components/models/FamilyTables";
import ModelFilterOrders from "@/components/models/ModelFilterOrders";
import ModelScatterChart from "@/components/models/ModelScatterChart";
import TierCards from "@/components/models/TierCards";
import { FAMILIES, MODELS } from "@/lib/models-data";
import { filtersPerPage, type FilterOrderCatalog, type FilterOrderPreview } from "@/lib/filter-order-catalog";

export const metadata = {
  title: "Model Comparison · ConvLens",
  description:
    "Explore how each model uses its convolution filters and compare accuracy, speed, and size.",
};

export default async function ModelsPage() {
  const previews: Record<string, FilterOrderPreview> = Object.fromEntries(await Promise.all(
    MODELS.map(async model => {
      const file = path.join(process.cwd(), "public", "filter-orders", model.id + ".json");
      const catalog: FilterOrderCatalog = JSON.parse(await readFile(file, "utf8"));
      const first = catalog.layers[0];
      return [model.id, {
        layerName: first.name,
        layerCount: catalog.layers.length,
        outputs: first.outputs,
        names: first.filterPatterns.slice(0, filtersPerPage).map(id => catalog.patterns[id].label),
      }];
    })
  ));
  return (
    <div className="min-h-screen bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <header className="mb-12">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-canvas px-3 py-1 text-xs font-medium text-body">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            {MODELS.length} models · {FAMILIES.length} architecture families
          </div>
          <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            Model comparison
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            Explore how each model uses its filters, compare accuracy and speed,
            and see how two models respond to the same image.
          </p>
        </header>

        <ModelFilterOrders previews={previews} />

        <div className="mb-12"><ModelEvidenceComparison /></div>

        <section className="mb-16">
          <h2 className="mb-5 text-xl font-semibold text-ink">
            Best in each tier
          </h2>
          <TierCards />
        </section>

        <section className="mb-16">
          <h2 className="mb-1 text-xl font-semibold text-ink">
            Accuracy vs speed
          </h2>
          <p className="mb-6 text-sm text-muted">
            Each bubble shows a model with measured CPU latency. Bubble size represents parameter count. Models toward the upper-left offer
            the best tradeoff.
          </p>
          <div className="rounded-2xl border border-line bg-surface p-4 text-body sm:p-6">
            <ModelScatterChart />
          </div>
        </section>

        <section className="mb-16">
          <h2 className="mb-6 text-xl font-semibold text-ink">
            Full registry, grouped by family
          </h2>
          <FamilyTables />
        </section>

        <section>
          <div className="rounded-xl border border-line bg-canvas p-6 text-sm leading-relaxed text-muted">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-body">
              Methodology
            </h3>
            <p>
              Top-1 ImageNet accuracy figures are reproduced from the{" "}
              <a
                href="https://pytorch.org/vision/stable/models.html"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-outline underline-offset-2 hover:text-ink"
              >
                torchvision model zoo
              </a>{" "}
              using the default pretrained weights. CPU inference latency is an
              approximate measurement taken on the ConvLens backend container
              (single-thread, 224×224 input, warm cache) and will vary with hardware.
              Parameter counts are reported by torchvision and rounded to one decimal.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
