export type ConvolutionOrder = {
  title: string
  design: string
  module: string
  sourceLabel: string
  sourceUrl: string
}

const resnetPaper = {
  module: 'resnet',
  sourceLabel: 'ResNet paper, Table 1 and Figure 5',
  sourceUrl: 'https://arxiv.org/abs/1512.03385',
}

const mobileV3Paper = {
  module: 'mobilenetv3',
  sourceLabel: 'MobileNetV3 paper, Tables 1 and 2',
  sourceUrl: 'https://arxiv.org/abs/1905.02244',
}

function efficientNet(title: string, scale: string): ConvolutionOrder {
  return {
    title,
    module: 'efficientnet',
    design: `${scale} Most blocks first expand the channels. They scan each channel separately, use an average over each map to adjust its strength, then mix the channels into a narrower output. Scanning one channel at a time reduces the cost of looking at neighboring positions.`,
    sourceLabel: 'EfficientNet paper, Sections 3 and 4',
    sourceUrl: 'https://proceedings.mlr.press/v97/tan19a.html',
  }
}

const orders: Record<string, ConvolutionOrder> = {
  resnet18: {
    title: 'ResNet-18',
    design: 'After the first 7 × 7 convolution, each stage has two blocks. Each block adds the result of two 3 × 3 convolutions to a shortcut. At layer2.0.downsample.0, a 1 × 1 shortcut convolution reads the original block input and matches its shape to the main branch for addition.',
    ...resnetPaper,
  },
  resnet34: {
    title: 'ResNet-34',
    design: 'The four stages contain 3, 4, 6 and 3 blocks. Each block adds the result of two 3 × 3 convolutions to a shortcut. At layer2.0.downsample.0, a 1 × 1 convolution takes the original block input to the new grid size and channel count so the two branches can be added.',
    ...resnetPaper,
  },
  resnet50: {
    title: 'ResNet-50',
    design: 'Most of the work is organized into three-convolution blocks. A 1 × 1 convolution sets a smaller working width, a 3 × 3 convolution scans that grid, and another 1 × 1 expands the channels for addition to the shortcut. The middle step has fewer channels to process.',
    ...resnetPaper,
  },
  mobilenet_v2: {
    title: 'MobileNet V2',
    module: 'mobilenetv2',
    design: 'Most blocks first mix the input into more channels with a 1 × 1 convolution. A 3 × 3 filter scans each expanded channel separately. A final 1 × 1 convolution mixes them back into a compact output, keeping the information passed between blocks small.',
    sourceLabel: 'MobileNetV2 paper, Figure 3 and Table 2',
    sourceUrl: 'https://arxiv.org/abs/1801.04381',
  },
  mobilenet_v3_small: {
    title: 'MobileNet V3 Small',
    design: 'The first block already reduces the grid and scans each channel separately, keeping later work small. It then uses an average over each map to decide how strongly to pass that channel onward. The 1 × 1 convolutions on these tiny summaries help set those channel weights.',
    ...mobileV3Paper,
  },
  mobilenet_v3_large: {
    title: 'MobileNet V3 Large',
    design: 'The first block keeps the grid size, giving the model an extra step at that resolution. Later blocks scan each channel separately before mixing channels with a 1 × 1 convolution. Some insert a pair of small convolutions that use image-wide averages to adjust channel strengths.',
    ...mobileV3Paper,
  },
  efficientnet_b0: efficientNet('EfficientNet-B0', 'B0 is the baseline sequence, starting with a 224 × 224 crop.'),
  efficientnet_b2: efficientNet('EfficientNet-B2', 'B2 scales up the B0 sequence with more blocks, more channels and a 260 × 260 crop.'),
  efficientnet_b3: efficientNet('EfficientNet-B3', 'B3 scales the same sequence further, using more blocks and channels than B2 and a 300 × 300 crop.'),
  densenet121: {
    title: 'DenseNet-121',
    module: 'densenet',
    design: 'Inside a dense block, each layer receives all the feature maps built so far in that block. A 1 × 1 convolution combines them, then a 3 × 3 convolution produces new maps to append. Keeping earlier maps available lets later layers reuse them. Between blocks, the model compresses the channels and shrinks the grid.',
    sourceLabel: 'DenseNet paper, Figure 1 and Table 1',
    sourceUrl: 'https://arxiv.org/abs/1608.06993',
  },
  convnext_tiny: {
    title: 'ConvNeXt Tiny',
    module: 'convnext',
    design: 'A 4 × 4 convolution reads nonoverlapping patches first. Within each stage, a 7 × 7 filter looks across nearby patches in each channel. Linear layers then mix channels at each position. These steps separate spatial and channel mixing, and a shortcut carries the block input forward.',
    sourceLabel: 'ConvNeXt paper, Section 2',
    sourceUrl: 'https://arxiv.org/abs/2201.03545',
  },
  shufflenet_v2_x1_0: {
    title: 'ShuffleNet V2 1.0×',
    module: 'shufflenetv2',
    design: 'At a fixed grid size, each block sends half its channels through unchanged and applies convolutions to the other half. It rejoins and shuffles them so the next block processes a new mix. When the grid shrinks, both branches use convolutions to reach the new size.',
    sourceLabel: 'ShuffleNet V2 paper, Figure 3',
    sourceUrl: 'https://arxiv.org/abs/1807.11164',
  },
}

export function getConvolutionOrder(modelId?: string): ConvolutionOrder | undefined {
  return modelId && Object.hasOwn(orders, modelId) ? orders[modelId] : undefined
}

export function getFilterOrderAnchor(modelId: string) {
  return `filter-order-${modelId}`
}

export function getFilterOrderHref(modelId: string) {
  return `/models#${getFilterOrderAnchor(modelId)}`
}
