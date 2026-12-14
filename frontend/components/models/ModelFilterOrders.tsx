"use client";

import { useEffect, useState } from "react";
import { getConvolutionOrder, getFilterOrderAnchor } from "@/lib/convolution-order";
import { loadFilterOrderCatalog, type FilterOrderCatalog, type FilterOrderPreview } from "@/lib/filter-order-catalog";
import { FAMILIES, MODELS } from "@/lib/models-data";
import { sampleFilterPreview } from "@/lib/sample-filter-preview";
import { useSampleFilterMeasurement } from "@/lib/sample-filter-measurement";
import { useSampleLayerFindings } from "@/lib/sample-layer-findings";
import ActualFilterOrder, { InitialFilterOrder } from "./ActualFilterOrder";
import FilterOrderExplanation from "./FilterOrderExplanation";
import ReferenceFilterSequence from "./ReferenceFilterSequence";
import styles from "./ModelFilterOrders.module.css";

function ModelCatalog({ modelId, preview }: { modelId: string; preview: FilterOrderPreview }) {
  const [catalog, setCatalog] = useState<FilterOrderCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selection, select] = useState({ layer: 0, filter: 0 });
  const layerEvidence = useSampleLayerFindings(catalog);
  const images = catalog && sampleFilterPreview(modelId, selection.layer, catalog.layers[selection.layer].outputs);
  const measurement = useSampleFilterMeasurement(catalog, selection.layer, selection.filter, images?.outputSize);

  useEffect(() => {
    let active = true;
    loadFilterOrderCatalog(modelId).then(data => {
      if (active) setCatalog(data);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [modelId, attempt]);

  if (catalog) return (
    <ActualFilterOrder catalog={catalog} layerIndex={selection.layer} filterIndex={selection.filter}
      images={images ?? { imageKind: 'example' }} measuredDescription={measurement}
      findings={layerEvidence?.findings} findingsUnavailable={layerEvidence?.unavailable}
      onSelect={(layer, filter) => select({ layer, filter })} />
  );
  return (
    <>
      <InitialFilterOrder preview={preview} />
      {failed
        ? <p role="status" className="mt-2 text-sm text-body">The full filter order could not be loaded.{" "}
          <button className="font-semibold text-accent underline" onClick={() => {
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Retry</button></p>
        : <p role="status" className="sr-only">Loading the full filter order.</p>}
    </>
  );
}

export default function ModelFilterOrders({ previews }: { previews: Record<string, FilterOrderPreview> }) {
  const [selectedModel, setSelectedModel] = useState<string | null>(null);

  useEffect(() => {
    function syncSelection() {
      const model = MODELS.find((entry) => getFilterOrderAnchor(entry.id) === window.location.hash.slice(1));
      setSelectedModel(model?.id ?? MODELS[0].id);
    }
    syncSelection();
    window.addEventListener("hashchange", syncSelection);
    return () => window.removeEventListener("hashchange", syncSelection);
  }, []);

  return (
    <section aria-labelledby="filter-order-heading" className="mb-12 rounded-2xl border border-line bg-canvas p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="filter-order-heading" className="text-xl font-semibold text-ink">Filter order by model</h2>
        <label className="flex items-center gap-2 text-sm font-medium text-body">
          Model
          <select value={selectedModel ?? MODELS[0].id} onChange={(event) => {
            const id = event.target.value;
            setSelectedModel(id);
            window.location.hash = getFilterOrderAnchor(id);
          }} className="rounded-lg border border-outline bg-surface px-2.5 py-2 text-ink">
            {FAMILIES.map((family) => (
              <optgroup key={family} label={family}>
                {MODELS.filter((model) => model.family === family).map((model) => (
                  <option key={model.id} value={model.id}>{model.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.panels}>
        {MODELS.map((model) => {
          const architecture = getConvolutionOrder(model.id);
          if (!architecture) return null;
          const anchor = getFilterOrderAnchor(model.id);
          return (
            <article key={model.id} id={anchor} tabIndex={-1} aria-labelledby={`${anchor}-heading`}
              className={`${styles.panel} mt-3 scroll-mt-40 rounded-xl border border-line bg-surface p-3 text-sm leading-snug text-body sm:scroll-mt-28 sm:p-4`}>
              <h3 id={`${anchor}-heading`} className="text-base font-semibold text-ink">
                {model.name} filter order
              </h3>
              <p className="mb-3 mt-1 text-xs text-muted">Convolutions follow the model’s execution order. Inside each convolution, filters work side by side and are numbered by output channel.</p>
              {selectedModel === model.id
                ? <ModelCatalog modelId={model.id} preview={previews[model.id]} />
                : <InitialFilterOrder preview={previews[model.id]} />}
              <details className="mt-3 border-t border-line pt-2">
                <summary className="w-fit cursor-pointer py-1 font-semibold text-accent">How {model.name} places its convolutions</summary>
                <div className="pt-1"><FilterOrderExplanation architecture={architecture} /></div>
              </details>
            </article>
          );
        })}
      </div>
      <ReferenceFilterSequence />
    </section>
  );
}
