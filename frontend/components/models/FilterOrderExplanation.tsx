import type { ConvolutionOrder } from '@/lib/convolution-order'

export default function FilterOrderExplanation({ architecture }: { architecture?: ConvolutionOrder }) {
  return (
    <div className="max-w-prose space-y-2 text-sm leading-snug text-body">
      {architecture && <p><strong className="text-ink">{architecture.title}.</strong> {architecture.design}</p>}
      <p><strong className="text-ink">Layer order.</strong> The architecture sets the sequence of operations.
        ConvLens numbers convolutions as they run, starting at Conv 1. Neighboring rows can belong to different branches of the network.</p>
      <p><strong className="text-ink">Filter numbers.</strong> Inside a convolution, filters work side by side.
        Filter 1 produces output channel 1, filter 2 produces channel 2, and so on.
        During training, prediction errors guide changes to these weights so the model gets better at recognizing image categories.
        A separate training run could learn a similar pattern in a different slot.
        A name like “Sobel-like” comes from comparing those weights with a known pattern.
        A different image can change the response while the filter keeps its number.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-accent">
        {architecture && <a className="underline" href={architecture.sourceUrl} target="_blank" rel="noreferrer">{architecture.sourceLabel}</a>}
        {architecture && <a className="underline" href={`https://docs.pytorch.org/vision/stable/_modules/torchvision/models/${architecture.module}.html`} target="_blank" rel="noreferrer">TorchVision model code</a>}
        <a className="underline" href="https://docs.pytorch.org/docs/stable/generated/torch.nn.Conv2d.html" target="_blank" rel="noreferrer">How PyTorch computes a filter</a>
      </div>
    </div>
  )
}
