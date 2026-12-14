// Unpack one static PNG per convolution. The browser requests just the selected layer.
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const index = require('../lib/sample-filter-preview-index.json')

const frontend = path.resolve(__dirname, '..')
for (const [modelId, model] of Object.entries(index)) {
  const packed = readFileSync(path.join(frontend, 'filter-preview-packs', modelId + '.pack'))
  const dest = path.join(frontend, 'public', 'filter-previews', 'sheets', modelId)
  mkdirSync(dest, { recursive: true })
  let offset = 0
  for (let layer = 0; layer < model.outputSizes.length; layer++) {
    const length = packed.readUInt32BE(offset)
    const start = offset + 4
    offset = start + length
    if (!length || offset > packed.length) throw new Error(`Invalid preview for ${modelId} at layer ${layer}`)
    writeFileSync(path.join(dest, layer + '.png'), packed.subarray(start, offset))
  }
  if (offset !== packed.length) throw new Error(`Unexpected preview data for ${modelId}`)
}
