import Image from 'next/image'
import example from '@/lib/mask-experiment.json'

const model = example.models.resnet50
const original = model.variants.original
const regions = [
  { label: 'Face', region: example.regions.face },
  { label: 'Background', region: example.regions.background },
]

export default function LandingHero() {
  return (
    <section
      id="experiment"
      aria-labelledby="hero-title"
      className="flex min-h-[calc(100svh-4rem)] scroll-mt-16 items-center border-b border-analysis/25 bg-gradient-to-br from-analysis-tint via-surface to-tint px-6 py-12 sm:px-10 sm:py-16 lg:py-20"
    >
      <div className="mx-auto grid w-full max-w-6xl items-center gap-9 md:grid-cols-[1.25fr_1fr] md:gap-12 lg:gap-20">
        <div>
          <h1 id="hero-title" className="max-w-[15ch] text-balance text-4xl font-semibold leading-[1.06] tracking-tight text-ink sm:text-5xl lg:text-7xl">
            See how a neural network reads an image.
          </h1>
          <p className="mt-5 max-w-[45ch] text-base leading-relaxed text-body sm:text-lg">
            Follow a photo through the layers of a vision model. Explore the features it detects and the regions that contribute to its prediction.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="#get-started" className="inline-flex min-h-11 items-center rounded-lg bg-action px-5 py-2.5 font-semibold text-white hover:bg-action-hover">
              Analyze an image
            </a>
            <a href="#features" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent hover:underline">
              Follow this prediction <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
        <figure className="mx-auto w-full max-w-[17rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-lg sm:max-w-[20rem] md:max-w-[23rem]">
          <div className="relative">
            <Image src="/imgs/mask-experiment/original.webp" width={example.imageSize} height={example.imageSize} priority unoptimized alt="A striped kitten with its face and part of the gravel background outlined" className="block h-auto w-full" />
            {regions.map(({ label, region }) => (
              <span key={label} aria-hidden="true" className="pointer-events-none absolute rounded border border-white/95 shadow-[0_0_0_1px_rgba(15,23,42,0.7)]" style={{
                left: `${region.left / example.imageSize * 100}%`,
                top: `${region.top / example.imageSize * 100}%`,
                width: `${example.maskSize / example.imageSize * 100}%`,
                height: `${example.maskSize / example.imageSize * 100}%`,
              }}>
                <span className="absolute bottom-full left-[-1px] mb-px rounded-t bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">{label}</span>
              </span>
            ))}
          </div>
          <figcaption className="flex items-end justify-between gap-3 border-t border-line px-4 py-3">
            <div>
              <span className="block text-xs font-medium text-muted">{model.name} prediction</span>
              <strong className="mt-0.5 block text-lg capitalize text-ink">{original.topClass}</strong>
            </div>
            <span className="font-mono text-lg font-semibold text-analysis">{(100 * original.score).toFixed(1)}%</span>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
