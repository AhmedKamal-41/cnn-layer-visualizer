import Image from 'next/image'
import example from '@/lib/mask-experiment.json'

const model = example.models.resnet50
const result = model.variants.original
const steps = [
  {
    title: 'Read the image',
    file: 'original.webp',
    alt: 'The square crop of the kitten that ResNet-50 receives',
    detail: `ResNet-50 analyzes this ${example.imageSize} × ${example.imageSize} crop. Its highest-scoring class is “${result.topClass}” at ${(100 * result.score).toFixed(1)}%.`,
  },
  {
    title: 'Trace the prediction',
    file: 'heatmap-grid.webp',
    alt: 'A seven-by-seven Grad-CAM grid with warm cells showing stronger contributions',
    detail: 'Each cell shows one location in the model’s final 7 × 7 grid. Warmer cells contributed more strongly to the tabby score.',
  },
  {
    title: 'Locate the evidence',
    file: result.overlay,
    alt: 'The same heatmap blended with the kitten photo',
    detail: 'Lay the heatmap over the original crop to see which parts of the kitten and its surroundings contributed to the score.',
  },
]

export default function PredictionWalkthrough() {
  return (
    <section id="features" aria-labelledby="walkthrough-title" className="scroll-mt-16 bg-surface px-6 py-20 lg:py-28">
      <div className="mx-auto max-w-5xl">
        <h2 id="walkthrough-title" className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">From photo to prediction</h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-3 sm:gap-5 lg:gap-8">
          {steps.map((step, index) => (
            <li key={step.file}>
              <Image src={'/imgs/mask-experiment/' + step.file} width={example.imageSize} height={example.imageSize} unoptimized alt={step.alt} style={step.file === 'heatmap-grid.webp' ? { imageRendering: 'pixelated' } : undefined} className="block h-auto w-full rounded-xl border border-line" />
              <h3 className="mt-4 flex items-baseline gap-2 text-lg font-semibold text-ink">
                <span className="font-mono text-sm text-analysis">{index + 1}.</span>{step.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-body">{step.detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
