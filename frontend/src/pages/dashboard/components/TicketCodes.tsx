/** A repeatable pseudo-random sequence from a string, so a pass always draws the same code. */
function seededBits(seed: string, count: number): boolean[] {
  let state = [...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 2166136261)
  return Array.from({ length: count }, () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) % 2 === 0
  })
}

const QR_SIZE = 25

/** Square corner markers, as on a real QR code. */
const isFinder = (x: number, y: number) => {
  const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7
  return inBox(0, 0) || inBox(QR_SIZE - 7, 0) || inBox(0, QR_SIZE - 7)
}

const finderCell = (x: number, y: number) => {
  const local = (v: number) => (v >= QR_SIZE - 7 ? v - (QR_SIZE - 7) : v)
  const lx = local(x)
  const ly = local(y)
  const ring = lx === 0 || lx === 6 || ly === 0 || ly === 6
  const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4
  return ring || core
}

/**
 * The look of a QR code for a pass. A placeholder: real ticket codes come from the bookings API.
 */
export function PassQrCode({ code, className = 'h-24 w-24' }: { code: string; className?: string }) {
  const bits = seededBits(code, QR_SIZE * QR_SIZE)
  const cells: { x: number; y: number }[] = []
  for (let y = 0; y < QR_SIZE; y++) {
    for (let x = 0; x < QR_SIZE; x++) {
      const on = isFinder(x, y) ? finderCell(x, y) : bits[y * QR_SIZE + x]
      if (on) cells.push({ x, y })
    }
  }
  return (
    <svg viewBox={`-2 -2 ${QR_SIZE + 4} ${QR_SIZE + 4}`} className={`rounded-md bg-white ${className}`} role="img" aria-label={`Ticket code ${code}`}>
      {cells.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill="#0b0b0f" />
      ))}
    </svg>
  )
}

/** Bar positions for a code: alternating bars and gaps, each one or two units wide. */
function barcodeBars(code: string) {
  const bars: { x: number; width: number }[] = []
  let x = 0
  seededBits(`${code}-bar`, 48).forEach((wide, index) => {
    const width = wide ? 2 : 1
    if (index % 2 === 0) bars.push({ x, width })
    x += width
  })
  return { bars, length: x }
}

/** A barcode strip for a pass (decorative; the QR code carries the label). */
export function PassBarcode({ code, className = 'h-10 w-28' }: { code: string; className?: string }) {
  const { bars, length } = barcodeBars(code)
  return (
    <svg viewBox={`0 0 ${length} 20`} preserveAspectRatio="none" className={`rounded-sm bg-white p-1 ${className}`} aria-hidden="true">
      {bars.map(({ x, width }) => (
        <rect key={x} x={x} y={0} width={width} height={20} fill="#0b0b0f" />
      ))}
    </svg>
  )
}
