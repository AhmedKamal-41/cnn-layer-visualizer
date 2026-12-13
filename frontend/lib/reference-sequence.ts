export const referenceFilters = {
  gaussian: 'Gaussian blur',
  sobelX: 'Sobel X (vertical edges)',
  sobelY: 'Sobel Y (horizontal edges)',
  magnitude: 'Sobel edge strength',
}

export type ReferenceFilter = keyof typeof referenceFilters

export interface PixelMap {
  width: number
  height: number
  values: Float64Array
}

// A valid 3 x 3 operation uses measured pixels at every position. Keeping the
// signed responses also lets the next filter operate on the actual result.
export function applyReferenceFilter(input: PixelMap, filter: ReferenceFilter): PixelMap {
  const width = input.width - 2
  const height = input.height - 2
  const output = new Float64Array(width * height)
  const pixels = input.values
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const top = y * input.width + x
      const middle = top + input.width
      const bottom = middle + input.width
      const a = pixels[top], b = pixels[top + 1], c = pixels[top + 2]
      const d = pixels[middle], e = pixels[middle + 1], f = pixels[middle + 2]
      const g = pixels[bottom], h = pixels[bottom + 1], i = pixels[bottom + 2]
      let value: number
      if (filter === 'gaussian') {
        value = (a + 2 * b + c + 2 * d + 4 * e + 2 * f + g + 2 * h + i) / 16
      } else {
        const horizontalChange = (c + 2 * f + i - a - 2 * d - g) / 4
        const verticalChange = (g + 2 * h + i - a - 2 * b - c) / 4
        if (filter === 'sobelX') value = horizontalChange
        else if (filter === 'sobelY') value = verticalChange
        else value = Math.hypot(horizontalChange, verticalChange)
      }
      output[y * width + x] = value
    }
  }
  return { width, height, values: output }
}

export function calculateSequence(input: PixelMap, first: ReferenceFilter, second: ReferenceFilter) {
  const middle = applyReferenceFilter(input, first)
  const final = applyReferenceFilter(middle, second)
  const otherMiddle = first === second ? middle : applyReferenceFilter(input, second)
  const otherFinal = first === second ? final : applyReferenceFilter(otherMiddle, first)
  let scale = 0
  for (const map of [middle, final, otherMiddle, otherFinal]) {
    for (const value of map.values) scale = Math.max(scale, Math.abs(value))
  }
  let changed = 0
  // Count changes visible at the shared 8-bit display scale, while retaining
  // full precision for filtering. Dark and light edge directions use |value|.
  const gain = scale ? 255 / scale : 0
  for (let p = 0; p < final.values.length; p++) {
    if (Math.round(Math.abs(final.values[p]) * gain) !== Math.round(Math.abs(otherFinal.values[p]) * gain)) changed++
  }
  return { middle, final, scale, changed }
}
