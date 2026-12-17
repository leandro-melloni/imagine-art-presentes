import type { LabelTextPositions } from '../types/app'

const observedNotebookPreviews = new WeakSet<HTMLElement>()

export function fitNotebookPreviewText(preview: HTMLElement) {
  if (!preview.classList.contains('label-preview-notebook')) return
  if (!observedNotebookPreviews.has(preview)) {
    observedNotebookPreviews.add(preview)
    const observer = new ResizeObserver(() => fitNotebookPreviewText(preview))
    observer.observe(preview)
    preview.closest('dialog')?.addEventListener('close', () => observer.disconnect(), { once: true })
    void document.fonts.ready.then(() => fitNotebookPreviewText(preview))
  }
  const print = preview.querySelector<HTMLElement>('.label-print')
  const text = print?.querySelector<HTMLElement>('.label-print-text')
  if (!print || !text || !preview.clientWidth || !print.clientWidth) return
  const configuredSize = Number.parseFloat(print.style.getPropertyValue('--label-font-size')) || 3.5
  const baseSize = preview.clientWidth * configuredSize / 100
  const printBounds = print.getBoundingClientRect()
  for (const [selector, positionKey] of [['.label-preview-line1', '--label-line1-x'], ['.label-preview-line2', '--label-line2-x']] as const) {
    const line = text.querySelector<HTMLElement>(selector)
    if (!line) continue
    const positioned = print.classList.contains('has-custom-text-position')
    const x = Number.parseFloat(print.style.getPropertyValue(positionKey)) || 50
    const availableWidth = positioned
      ? print.clientWidth * Math.max(0.1, Math.min(0.9, 2 * Math.min(x, 100 - x) / 100 - 0.04))
      : text.clientWidth
    line.style.maxWidth = positioned ? `${availableWidth}px` : ''
    let fontSize = baseSize
    line.style.fontSize = `${fontSize}px`
    while (fontSize > 5) {
      const bounds = line.getBoundingClientRect()
      const overflowing = line.scrollWidth > line.clientWidth + 1
        || line.scrollHeight > line.clientHeight + 1
        || bounds.left < printBounds.left - 1 || bounds.right > printBounds.right + 1
        || bounds.top < printBounds.top - 1 || bounds.bottom > printBounds.bottom + 1
      if (!overflowing) break
      fontSize = Math.max(5, fontSize - 0.5)
      line.style.fontSize = `${fontSize}px`
    }
  }
  keepLabelLinesSeparate(print)
}

export function normalizeLabelTextPositions(value: unknown): LabelTextPositions | null {
  if (!value || typeof value !== 'object') return null
  const positions = value as Partial<LabelTextPositions>
  for (const line of [positions.first, positions.second]) {
    if (!line || !Number.isFinite(line.x) || !Number.isFinite(line.y) || line.x < 0 || line.x > 100 || line.y < 0 || line.y > 100) return null
  }
  return positions as LabelTextPositions
}

export function applyLabelTextPositions(print: HTMLElement, positions: LabelTextPositions | null) {
  print.classList.toggle('has-custom-text-position', Boolean(positions))
  for (const [line, key] of [['first', '1'], ['second', '2']] as const) {
    const x = `--label-line${key}-x`
    const y = `--label-line${key}-y`
    if (positions) {
      print.style.setProperty(x, `${positions[line].x}%`)
      print.style.setProperty(y, `${positions[line].y}%`)
    } else {
      print.style.removeProperty(x)
      print.style.removeProperty(y)
    }
  }
}

export function keepLabelLinesSeparate(print: HTMLElement) {
  if (!print.classList.contains('has-custom-text-position')) return
  const first = print.querySelector<HTMLElement>('.label-preview-line1')
  const second = print.querySelector<HTMLElement>('.label-preview-line2')
  if (!first || !second?.textContent?.trim()) return
  const bounds = print.getBoundingClientRect()
  const firstBounds = first.getBoundingClientRect()
  const secondBounds = second.getBoundingClientRect()
  if (!bounds.width || !bounds.height || !firstBounds.height || !secondBounds.height) return
  const gap = Math.max(3, bounds.width * 0.015)
  const overlapsHorizontally = firstBounds.left < secondBounds.right && secondBounds.left < firstBounds.right
  if (!overlapsHorizontally || secondBounds.top >= firstBounds.bottom + gap) return

  const firstHalf = firstBounds.height / 2
  const secondHalf = secondBounds.height / 2
  const firstCenter = firstBounds.top + firstHalf
  const desiredSecondCenter = firstBounds.bottom + gap + secondHalf
  const maxSecondCenter = bounds.bottom - secondHalf
  const shiftFirst = Math.max(0, desiredSecondCenter - maxSecondCenter)
  const adjustedFirstCenter = Math.max(bounds.top + firstHalf, firstCenter - shiftFirst)
  const adjustedSecondCenter = Math.min(maxSecondCenter, adjustedFirstCenter + firstHalf + gap + secondHalf)
  print.style.setProperty('--label-line1-y', `${((adjustedFirstCenter - bounds.top) / bounds.height) * 100}%`)
  print.style.setProperty('--label-line2-y', `${((adjustedSecondCenter - bounds.top) / bounds.height) * 100}%`)
}

export function captureLabelTextPositions(print: HTMLElement): LabelTextPositions {
  const bounds = print.getBoundingClientRect()
  const center = (selector: string, fallbackY: number) => {
    const line = print.querySelector<HTMLElement>(selector)
    const rect = line?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height || !bounds.width || !bounds.height) return { x: 50, y: fallbackY }
    return {
      x: Math.round(((rect.left + rect.width / 2 - bounds.left) / bounds.width) * 1000) / 10,
      y: Math.round(((rect.top + rect.height / 2 - bounds.top) / bounds.height) * 1000) / 10
    }
  }
  return { first: center('.label-preview-line1', 40), second: center('.label-preview-line2', 70) }
}
