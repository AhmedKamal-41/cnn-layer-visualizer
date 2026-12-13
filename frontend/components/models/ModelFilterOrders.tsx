"use client";

import { useEffect, useState } from "react";
import { getConvolutionOrder, getFilterOrderAnchor } from "@/lib/convolution-order";
import { FAMILIES, MODELS } from "@/lib/models-data";
import FilterOrderExplanation from "./FilterOrderExplanation";
import ReferenceFilterSequence from "./ReferenceFilterSequence";
import styles from "./ModelFilterOrders.module.css";

export default function ModelFilterOrders() {
  const [selectedModel, setSelectedModel] = useState(MODELS[0].id);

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
        <h2 id="filter-order-heading" className="text-xl font-semibold text-ink">
          Why are the filters in this order?
        </h2>
        <label className="flex items-center gap-2 text-sm font-medium text-body">
          Model
          <select value={selectedModel} onChange={(event) => {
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
              className={`${styles.panel} mt-4 scroll-mt-44 rounded-xl border border-line bg-surface p-4 text-sm leading-relaxed text-body sm:scroll-mt-36`}>
              <h3 id={`${anchor}-heading`} className="mb-2 text-base font-semibold text-ink">
                How {model.name} uses its filters
              </h3>
              <div className="max-w-prose space-y-2">
                <FilterOrderExplanation architecture={architecture} />
              </div>
            </article>
          );
        })}
      </div>
      <ReferenceFilterSequence />
    </section>
  );
}
