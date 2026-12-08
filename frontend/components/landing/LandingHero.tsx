import Image from 'next/image'
import Link from 'next/link'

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
            <Link href="/models#model-evidence" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent hover:underline">
              Explore an example <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[14rem] rounded-2xl border border-line bg-surface p-2 shadow-lg sm:max-w-[18rem] md:max-w-[22rem]">
          <Image src="/imgs/cat.png" width={241} height={325} priority unoptimized alt="A striped kitten sitting on pale gravel" className="block h-auto w-full rounded-xl" />
        </div>
      </div>
    </section>
  )
}
