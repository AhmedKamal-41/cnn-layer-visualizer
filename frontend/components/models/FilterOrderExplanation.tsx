import type { ConvolutionOrder } from '@/lib/convolution-order'

export default function FilterOrderExplanation({ architecture }: { architecture?: ConvolutionOrder }) {
  return (
    <div className="max-w-prose space-y-3 text-sm leading-snug text-body">
      <div>
        <h4 className="font-semibold text-ink">If Sobel appears first</h4>
        <p className="mt-1">Imagine a dark window frame against a bright wall. In the first convolution,
          a vertical Sobel-like filter can respond strongly along the frame’s left and right edges. A Gaussian-like
          filter can blend nearby values, giving a smoother transition from frame to wall.</p>
        <p className="mt-1">If both appear in one convolution, each makes its own map. ConvLens lists the lower
          output channel first. Opening the Gaussian-like filter first shows you its map first. The model still
          computes both maps and gives the same prediction. During training, prediction errors adjust
          each filter’s weights to improve classification. ConvLens names close matches to familiar patterns.</p>
      </div>
      {architecture && <div>
        <h4 className="font-semibold text-ink">Why these layers run in sequence in {architecture.title}</h4>
        <ol className="mt-1 space-y-1" aria-label={`Two connected steps in ${architecture.title}`}>
          <li><strong className="text-ink">First.</strong> {architecture.first}</li>
          <li><strong className="text-ink">Next.</strong> {architecture.next}</li>
        </ol>
        <p className="mt-1"><strong className="text-ink">Why this order?</strong> {architecture.reason}</p>
        <details className="mt-2">
          <summary className="w-fit cursor-pointer font-medium text-accent">More about this architecture</summary>
          <p className="mt-1">{architecture.overview}</p>
        </details>
      </div>}
      <p className="text-xs text-muted">ConvLens numbers convolutions as they run. Adjacent rows can belong to different branches.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-accent">
        {architecture && <a className="underline" href={architecture.sourceUrl} target="_blank" rel="noreferrer">{architecture.sourceLabel}</a>}
        {architecture && <a className="underline" href={`https://docs.pytorch.org/vision/stable/_modules/torchvision/models/${architecture.module}.html`} target="_blank" rel="noreferrer">TorchVision model code</a>}
        <a className="underline" href="https://docs.pytorch.org/docs/stable/generated/torch.nn.Conv2d.html" target="_blank" rel="noreferrer">How PyTorch computes a filter</a>
      </div>
    </div>
  )
}
