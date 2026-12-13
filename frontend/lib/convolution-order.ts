export type ConvolutionOrder = {
  title: string
  first: string
  next: string
  reason: string
  overview: string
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

function efficientNet(title: string, crop: number, maps: number, overview: string): ConvolutionOrder {
  const grid = crop / 2
  return {
    title,
    module: 'efficientnet',
    overview,
    first: `The opening convolution turns a ${crop} × ${crop} color crop into ${maps} maps, each ${grid} × ${grid}. In the first block, a 3 × 3 filter scans each map separately.`,
    next: 'The block averages each activated map. It uses those averages to calculate a multiplier for each map, then mixes the adjusted maps with a 1 × 1 convolution.',
    reason: 'A response in one part of the image can influence how strongly a whole map is passed on. Taking the averages before the scan would measure the incoming maps instead of the patterns the scan found.',
    sourceLabel: 'EfficientNet paper, Sections 3 and 4',
    sourceUrl: 'https://proceedings.mlr.press/v97/tan19a.html',
  }
}

const orders: Record<string, ConvolutionOrder> = {
  resnet18: {
    title: 'ResNet-18',
    first: 'The opening 7 × 7 convolution reads the red, green and blue channels. Its 64 filters produce 64 maps showing where each learned pattern responds.',
    next: 'After normalization and activation, pooling keeps the strongest nearby values. A 3 × 3 convolution in the first residual block combines neighborhoods across those 64 maps.',
    reason: 'The second convolution expects 64 feature maps. The original photo supplies only three color channels, so it cannot go first.',
    overview: 'ResNet-18 has four stages with two residual blocks each. A shortcut carries the input around each pair of convolutions. When the grid shrinks, a 1 × 1 convolution on the shortcut matches the shapes for addition.',
    ...resnetPaper,
  },
  resnet34: {
    title: 'ResNet-34',
    first: 'At the start of stage 2 (layer2.0.conv1), a 3 × 3 convolution reads 64 maps and produces 128 on a smaller grid.',
    next: 'After normalization and activation, the next 3 × 3 convolution reads those 128 maps. A shortcut (layer2.0.downsample.0) separately resizes the block input so the two branches can be added.',
    reason: 'The second convolution needs the 128 maps from the first. The shortcut reads the original block input, even though its row appears later in the explorer.',
    overview: 'The four stages contain 3, 4, 6 and 3 residual blocks. Each combines two 3 × 3 convolutions with a shortcut, letting later blocks build on what earlier blocks passed forward.',
    ...resnetPaper,
  },
  resnet50: {
    title: 'ResNet-50',
    first: 'The second block of stage 1 receives 256 maps. A 1 × 1 convolution mixes the 256 values at each position into 64.',
    next: 'A 3 × 3 convolution looks for spatial patterns across those 64 maps. Another 1 × 1 convolution expands the result to 256 maps for addition to the shortcut.',
    reason: 'Scanning 64 maps costs less than scanning 256. The trained 3 × 3 filters also expect exactly 64 input channels.',
    overview: 'ResNet-50 uses three convolutions per residual block. A shortcut carries the original block input forward and, when necessary, adjusts its shape before addition.',
    ...resnetPaper,
  },
  mobilenet_v2: {
    title: 'MobileNet V2',
    module: 'mobilenetv2',
    first: 'The second bottleneck block mixes its 16 input maps into 96 maps with a 1 × 1 convolution. Each new value combines evidence at a single position.',
    next: 'A 3 × 3 filter scans each of those 96 maps separately. A final 1 × 1 convolution combines the spatial responses into 24 output maps.',
    reason: 'The scan has a different learned filter for each of the 96 expanded maps. Before expansion, only 16 maps exist.',
    overview: 'The first bottleneck skips expansion. Later blocks usually expand and compress the channel count. When input and output have the same shape and the grid size stays fixed, a shortcut adds the input back.',
    sourceLabel: 'MobileNetV2 paper, Figure 3 and Table 2',
    sourceUrl: 'https://arxiv.org/abs/1801.04381',
  },
  mobilenet_v3_small: {
    title: 'MobileNet V3 Small',
    first: 'In the first bottleneck block, each 3 × 3 filter scans one of 16 input maps. A stride of two gives a smaller grid of responses for each map.',
    next: 'The block averages each activated response map, uses the averages to calculate 16 weights, then multiplies each map by its weight.',
    reason: 'The weights depend on what this scan found in this image. Calculating them earlier would summarize the inputs to the scan.',
    overview: 'The Small model starts shrinking the grid in its first bottleneck to reduce later work. Some later blocks expand the channel count for scanning, then mix the channels down again.',
    ...mobileV3Paper,
  },
  mobilenet_v3_large: {
    title: 'MobileNet V3 Large',
    first: 'The first bottleneck keeps the grid size. In the second, a 1 × 1 convolution mixes its 16 input maps into 64.',
    next: 'Each of the 64 maps gets its own 3 × 3 filter. The scan samples every second position, then a 1 × 1 convolution mixes the results into 24 maps.',
    reason: 'The second block can look for a different spatial pattern in each of the 64 mixtures before keeping a smaller set of responses. Its scan needs all 64 mixtures as input.',
    overview: 'Some later blocks use the average of each map to calculate how much of it to pass onward. A channel can get a different multiplier on two different images even though its learned filters stay fixed.',
    ...mobileV3Paper,
  },
  efficientnet_b0: efficientNet('EfficientNet-B0', 224, 32, 'B0 is the baseline. Most of its later blocks temporarily expand the channel count so each expanded map can be scanned separately before the maps are mixed back together.'),
  efficientnet_b2: efficientNet('EfficientNet-B2', 260, 32, 'B2 scales up the B0 design with more blocks, wider stages and a larger input crop. At its higher resolution the model starts with more image positions to examine.'),
  efficientnet_b3: efficientNet('EfficientNet-B3', 300, 40, 'B3 scales the same design further than B2, with more blocks, wider stages and a larger input crop. Its early layers retain a finer grid before later stages shrink it.'),
  densenet121: {
    title: 'DenseNet-121',
    module: 'densenet',
    first: 'In the first dense block, a 1 × 1 convolution mixes the 64 incoming maps into 128. A 3 × 3 convolution uses them to create 32 new maps.',
    next: 'The model keeps the original 64 and appends the 32 new maps. The next dense layer receives all 96.',
    reason: 'The next layer can reuse earlier patterns alongside the new ones. Running it first would leave 32 of its input channels missing.',
    overview: 'Between dense blocks, a 1 × 1 convolution reduces the channel count and average pooling shrinks the grid. This limits the size of the growing collection of maps.',
    sourceLabel: 'DenseNet paper, Figure 1 and Table 1',
    sourceUrl: 'https://arxiv.org/abs/1608.06993',
  },
  convnext_tiny: {
    title: 'ConvNeXt Tiny',
    module: 'convnext',
    first: 'The first convolution reads nonoverlapping 4 × 4 color patches. Each patch becomes 96 values, one in each of 96 maps.',
    next: 'The first block scans a 7 × 7 neighborhood of patches in each map separately. Linear layers then mix the channels at each position.',
    reason: 'Each 7 × 7 filter is trained on one of the 96 patch maps. Running that step on the photo would supply only three color channels.',
    overview: 'The model processes four stages. Between stages, a stride-two convolution combines neighboring patches into a smaller grid. Within a stage, shortcuts carry each block input forward.',
    sourceLabel: 'ConvNeXt paper, Section 2',
    sourceUrl: 'https://arxiv.org/abs/2201.03545',
  },
  shufflenet_v2_x1_0: {
    title: 'ShuffleNet V2 1.0×',
    module: 'shufflenetv2',
    first: 'In the second block of stage 2, 58 of the 116 incoming maps pass through unchanged. The other 58 go through convolutions that mix channels and scan nearby positions.',
    next: 'The block joins the two halves and interleaves their channels. The next block then receives a mixture from both paths in each half.',
    reason: 'The shuffle places new and carried-over responses in the channel positions expected by the next block. Shuffling before the split would change which maps get processed.',
    overview: 'When the model shrinks the grid, both branches use convolutions to reach the new size. At that point their output channels can be joined and shuffled together.',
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
