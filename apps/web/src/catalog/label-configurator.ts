import type { KitComponentPreview, Product } from '../types/app'
import { escapeHtml } from '../shared/utils'
import { applyLabelTextPositions, fitNotebookPreviewText, keepLabelLinesSeparate, normalizeLabelTextPositions } from '../shared/label-preview-position'
import { getKitThemePairs } from './label-theme-pairs'
import type { LabelTheme, LabelThemePair } from './label-theme-pairs'
import './label-configurator.css'

function getThemes(product: Pick<Product, 'label_themes'>) {
  return (Array.isArray(product.label_themes) ? product.label_themes : [])
    .filter((theme) => theme && typeof theme.name === 'string' && theme.name.trim() && typeof theme.image_url === 'string' && theme.image_url.trim())
}

interface LabelGroup {
  product: Product | KitComponentPreview
  quantity: number
}

function getLabelGroups(product: Product, products: (Product | KitComponentPreview)[]): LabelGroup[] {
  if (product.is_kit) {
    const components = (product.kit_items || []).flatMap((item) => {
      const component = products.find((entry) => entry.id === item.product_id)
      return component && getThemes(component).length ? [{ product: component, quantity: item.quantity }] : []
    })
    if (components.length) return components
    return getThemes(product).length ? [{ product, quantity: 1 }] : []
  }
  return getThemes(product).length || /etiqueta/i.test(`${product.name} ${product.category || ''}`) ? [{ product, quantity: 1 }] : []
}

export function isLabelProduct(product: Product, products: (Product | KitComponentPreview)[] = []) {
  return getKitThemePairs(product).length > 0 || getLabelGroups(product, products).length > 0
}

function getThemeTextColor(theme: NonNullable<Product['label_themes']>[number] | undefined): string {
  const color = theme?.text_color || theme?.colors?.[0] || '#093E70'
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toUpperCase() : '#093E70'
}

function getThemeOutlineColor(theme: NonNullable<Product['label_themes']>[number] | undefined): string {
  const color = theme?.outline_color || '#FFFFFF'
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toUpperCase() : '#FFFFFF'
}

function getThemeBackgroundColor(theme: NonNullable<Product['label_themes']>[number] | undefined): string {
  const color = theme?.background_color || theme?.second_line_background_color || ''
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toUpperCase() : ''
}

function getThemeType(theme: NonNullable<Product['label_themes']>[number] | undefined): 'camiseta' | 'caderno' {
  return theme?.type === 'caderno' ? 'caderno' : 'camiseta'
}

function getThemeFontSize(theme: NonNullable<Product['label_themes']>[number] | undefined): number {
  const size = theme?.font_size
  return typeof size === 'number' && Number.isFinite(size) && size >= 1.5 && size <= 12 ? size : getThemeType(theme) === 'caderno' ? 3.5 : 3
}

function renderLabelGroup(group: LabelGroup, index: number, isKit: boolean) {
  const product = group.product
  const themes = getThemes(product)
  return `
    <div class="label-configurator" data-label-group="${index}">
      ${isKit ? `<button class="label-group-toggle" type="button" data-toggle-label-group aria-expanded="true"><strong>Etiqueta: ${escapeHtml(product.name)}${group.quantity > 1 ? ` (${group.quantity} unidades)` : ''}</strong><span data-label-summary>Escolha o tema e confirme os textos</span><span aria-hidden="true">⌄</span></button>` : '<h2>Monte sua etiqueta</h2>'}
      <div class="label-group-content">
        <p class="label-preview-description">Escolha o tema e veja como a etiqueta ficará na camiseta.</p>
        <div class="label-configurator-layout">
        <div class="label-preview" aria-label="Prévia de uma etiqueta aplicada na parte interna da gola da camiseta">
          <div class="label-print"><span class="label-print-text"><strong class="label-preview-line1">Nome da<br>criança</strong><small class="label-preview-line2"></small></span></div>
        </div>
        <div class="label-configurator-controls">
          <fieldset class="label-step"><legend><span>1</span> Tema</legend>
            ${themes.length ? `<div class="label-options" role="group" aria-label="Tema da etiqueta">${themes.map((theme, index) => `<button type="button" class="label-theme ${index === 0 ? 'selected' : ''}" data-label-theme="${index}" aria-pressed="${index === 0}"><img src="${escapeHtml(theme.image_url)}" alt=""><span>${escapeHtml(theme.name)}</span></button>`).join('')}</div>` : '<p class="label-unavailable">Nenhum tema disponível para esta etiqueta.</p>'}
          </fieldset>
          <fieldset class="label-step"><legend><span>2</span> Texto</legend>
            <label for="labelLine1-${index}" data-label-line1-label>1ª linha *</label><input class="input" id="labelLine1-${index}" data-label-line1 maxlength="24" placeholder="Nome da criança" required>
            <label for="labelLine2-${index}" data-label-line2-label>2ª linha (opcional)</label><input class="input" id="labelLine2-${index}" data-label-line2 maxlength="24" placeholder="Turma, escola ou telefone">
          </fieldset>
          <fieldset class="label-step"><legend><span>3</span> Confirmação</legend>
            <label class="label-confirm"><input type="checkbox" data-label-confirmed> Conferi o texto e confirmo a impressão como aparece na prévia.</label>
          </fieldset>
          <p class="label-error" data-label-error role="alert" hidden></p>
        </div>
        </div>
      </div>
    </div>`
}

function renderPairConfigurator(container: HTMLElement, pairs: LabelThemePair[]) {
  container.innerHTML = `
    <div class="label-configurator label-configurator-pair" data-label-pair>
      <button class="label-group-toggle" type="button" data-toggle-label-group aria-expanded="true"><strong>Par de etiquetas</strong><span data-label-summary>Escolha o par e confirme os textos</span><span aria-hidden="true">⌄</span></button>
      <div class="label-group-content">
        <div class="label-configurator-layout">
          <div class="label-pair-preview-grid" hidden>
            <div><strong>1ª etiqueta</strong><div class="label-preview" data-pair-preview="camiseta"><div class="label-print"><span class="label-print-text"><strong class="label-preview-line1"></strong><small class="label-preview-line2"></small></span></div></div></div>
            <div><strong>2ª etiqueta</strong><div class="label-preview" data-pair-preview="caderno"><div class="label-print"><span class="label-print-text"><strong class="label-preview-line1"></strong><small class="label-preview-line2"></small></span></div></div></div>
          </div>
          <div class="label-configurator-controls">
            <fieldset class="label-step"><legend><span>1</span> Escolha o par de etiquetas</legend>
              <div class="label-options" role="group" aria-label="Par de etiquetas">${pairs.map((pair, index) => `<button type="button" class="label-theme label-pair-option" data-label-pair-option="${index}" aria-pressed="false"><span class="label-pair-option-images"><img src="${escapeHtml(pair.small.image_url)}" alt="1ª etiqueta"><img src="${escapeHtml(pair.large.image_url)}" alt="2ª etiqueta"></span><span>${escapeHtml(pair.name)}</span></button>`).join('')}</div>
            </fieldset>
            <fieldset class="label-step" data-pair-small-text-step hidden><legend><span>2</span> Texto da 1ª etiqueta</legend>
              <label for="pairSmallLine1">1ª linha *</label><input class="input" id="pairSmallLine1" data-pair-small-line1 maxlength="24" placeholder="Nome da criança" required>
              <label for="pairSmallLine2" data-pair-first-line2-label>2ª linha (opcional)</label><input class="input" id="pairSmallLine2" data-pair-small-line2 maxlength="24" placeholder="Turma, escola ou telefone">
            </fieldset>
            <fieldset class="label-step" data-pair-large-text-step hidden><legend><span>3</span> Texto da 2ª etiqueta</legend>
              <label for="pairLargeLine1">Nome da criança *</label><input class="input" id="pairLargeLine1" data-pair-large-line1 maxlength="24" placeholder="Nome da criança" required>
              <label for="pairLargeLine2" data-pair-second-line2-label>Turma ou segunda linha *</label><input class="input" id="pairLargeLine2" data-pair-large-line2 maxlength="24" placeholder="Turma" required>
            </fieldset>
            <fieldset class="label-step" data-pair-confirm-step hidden><legend><span>4</span> Confirmação</legend>
              <label class="label-confirm"><input type="checkbox" data-label-confirmed> Conferi os textos nas duas etiquetas e confirmo a impressão.</label>
            </fieldset>
            <p class="label-error" data-label-error role="alert" hidden></p>
          </div>
        </div>
      </div>
    </div>`
  const element = container.querySelector<HTMLElement>('[data-label-pair]')!
  element.onclick = (event) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-toggle-label-group]')) {
      setGroupCollapsed(element, !element.classList.contains('is-collapsed'))
      return
    }
    const option = target.closest<HTMLButtonElement>('[data-label-pair-option]')
    if (!option) return
    const changed = !option.classList.contains('selected')
    element.querySelectorAll<HTMLButtonElement>('[data-label-pair-option]').forEach((button) => {
      button.classList.toggle('selected', button === option)
      button.setAttribute('aria-pressed', String(button === option))
    })
    if (changed) element.querySelector<HTMLInputElement>('[data-label-confirmed]')!.checked = false
    updatePairSteps(element, pairs)
    updatePairPreview(element, pairs)
    updatePairSummary(element, pairs)
  }
  element.oninput = (event) => {
    if ((event.target as HTMLElement).matches('[data-pair-small-line1], [data-pair-small-line2], [data-pair-large-line1], [data-pair-large-line2]')) {
      element.querySelector<HTMLInputElement>('[data-label-confirmed]')!.checked = false
    }
    updatePairSteps(element, pairs)
    updatePairPreview(element, pairs)
    updatePairSummary(element, pairs)
  }
  element.onchange = (event) => {
    const checkbox = event.target as HTMLInputElement
    if (!checkbox.matches('[data-label-confirmed]')) return
    if (checkbox.checked && getPairPersonalization(element, pairs) === null) checkbox.checked = false
    else if (checkbox.checked) {
      setGroupCollapsed(element, true)
      element.querySelector<HTMLButtonElement>('[data-toggle-label-group]')?.focus()
    }
    updatePairSummary(element, pairs)
  }
  updatePairSteps(element, pairs)
  updatePairPreview(element, pairs)
  updatePairSummary(element, pairs)
}

function setGroupCollapsed(element: HTMLElement, collapsed: boolean) {
  element.classList.toggle('is-collapsed', collapsed)
  element.querySelector<HTMLButtonElement>('[data-toggle-label-group]')?.setAttribute('aria-expanded', String(!collapsed))
}

function updateGroupSummary(element: HTMLElement, product: Product | KitComponentPreview) {
  const summary = element.querySelector<HTMLElement>('[data-label-summary]')
  if (!summary) return
  const selected = element.querySelector<HTMLButtonElement>('[data-label-theme].selected')
  const theme = getThemes(product)[Number(selected?.dataset.labelTheme ?? -1)]
  const line1 = element.querySelector<HTMLInputElement>('[data-label-line1]')?.value.trim() || ''
  const line2 = element.querySelector<HTMLInputElement>('[data-label-line2]')?.value.trim() || ''
  const confirmed = element.querySelector<HTMLInputElement>('[data-label-confirmed]')?.checked
  summary.textContent = confirmed && theme && line1
    ? `Confirmada · ${theme.name} · ${line1}${line2 ? ` · ${line2}` : ''}`
    : 'Escolha o tema e confirme os textos'
}

function getSelectedPair(element: HTMLElement, pairs: LabelThemePair[]) {
  const index = Number(element.querySelector<HTMLButtonElement>('[data-label-pair-option].selected')?.dataset.labelPairOption ?? -1)
  return pairs[index]
}

function getPairTexts(element: HTMLElement) {
  const smallLine1 = element.querySelector<HTMLInputElement>('[data-pair-small-line1]')?.value.trim() || ''
  const smallLine2 = element.querySelector<HTMLInputElement>('[data-pair-small-line2]')?.value.trim() || ''
  const largeLine1 = element.querySelector<HTMLInputElement>('[data-pair-large-line1]')?.value.trim() || ''
  const largeLine2 = element.querySelector<HTMLInputElement>('[data-pair-large-line2]')?.value.trim() || ''
  return { smallLine1, smallLine2, largeLine1, largeLine2 }
}

function updatePairSteps(element: HTMLElement, pairs: LabelThemePair[]) {
  const pair = getSelectedPair(element, pairs)
  const hasPair = Boolean(pair)
  element.classList.toggle('has-selected-pair', hasPair)
  const { smallLine1, largeLine1, largeLine2 } = getPairTexts(element)
  const previews = element.querySelector<HTMLElement>('.label-pair-preview-grid')
  const smallTextStep = element.querySelector<HTMLElement>('[data-pair-small-text-step]')
  const largeTextStep = element.querySelector<HTMLElement>('[data-pair-large-text-step]')
  const confirmStep = element.querySelector<HTMLElement>('[data-pair-confirm-step]')
  if (previews) previews.hidden = !hasPair
  if (smallTextStep) smallTextStep.hidden = !hasPair
  if (largeTextStep) largeTextStep.hidden = !hasPair
  if (confirmStep) confirmStep.hidden = !hasPair || !smallLine1 || (pair?.small.type === 'caderno' && !getPairTexts(element).smallLine2) || !largeLine1 || (pair?.large.type === 'caderno' && !largeLine2)
}

function updatePairPreview(element: HTMLElement, pairs: LabelThemePair[]) {
  const pair = getSelectedPair(element, pairs)
  const { smallLine1, smallLine2, largeLine1, largeLine2 } = getPairTexts(element)
  const small = element.querySelector<HTMLElement>('[data-pair-preview="camiseta"]')
  const large = element.querySelector<HTMLElement>('[data-pair-preview="caderno"]')
  small?.classList.toggle('label-preview-notebook', pair?.small.type === 'caderno' && (pair.small.placement || pair.small.type) === 'caderno')
  small?.classList.toggle('label-preview-notebook-small', pair?.small.type === 'camiseta' && pair.small.placement === 'caderno')
  large?.classList.toggle('label-preview-notebook', pair?.large.type === 'caderno' && (pair.large.placement || pair.large.type) === 'caderno')
  large?.classList.toggle('label-preview-notebook-small', pair?.large.type === 'camiseta' && pair.large.placement === 'caderno')
  if (small) small.setAttribute('aria-label', `1ª etiqueta aplicada ${(pair?.small.placement || pair?.small.type) === 'caderno' ? 'no caderno' : 'na camiseta'}`)
  if (large) large.setAttribute('aria-label', `2ª etiqueta aplicada ${(pair?.large.placement || pair?.large.type) === 'caderno' ? 'no caderno' : 'na camiseta'}`)
  const secondLine = element.querySelector<HTMLInputElement>('[data-pair-large-line2]')
  if (secondLine) secondLine.required = pair?.large.type === 'caderno'
  const firstLine = element.querySelector<HTMLInputElement>('[data-pair-small-line2]')
  if (firstLine) firstLine.required = pair?.small.type === 'caderno'
  const firstLineLabel = element.querySelector<HTMLElement>('[data-pair-first-line2-label]')
  const secondLineLabel = element.querySelector<HTMLElement>('[data-pair-second-line2-label]')
  if (firstLineLabel) firstLineLabel.textContent = pair?.small.type === 'caderno' ? 'Turma ou segunda linha *' : '2ª linha (opcional)'
  if (secondLineLabel) secondLineLabel.textContent = pair?.large.type === 'caderno' ? 'Turma ou segunda linha *' : '2ª linha (opcional)'
  if (small) paintThemePreview(small, pair?.small, smallLine1 || 'Nome da criança', smallLine2)
  if (large) paintThemePreview(large, pair?.large, largeLine1 || 'Nome da criança', largeLine2)
  const error = element.querySelector<HTMLElement>('[data-label-error]')
  if (error) error.hidden = true
}

function updatePairSummary(element: HTMLElement, pairs: LabelThemePair[]) {
  const summary = element.querySelector<HTMLElement>('[data-label-summary]')
  if (!summary) return
  const pair = getSelectedPair(element, pairs)
  const { smallLine1, smallLine2, largeLine1, largeLine2 } = getPairTexts(element)
  const confirmed = element.querySelector<HTMLInputElement>('[data-label-confirmed]')?.checked
  summary.textContent = confirmed && pair && smallLine1 && (pair.small.type !== 'caderno' || smallLine2) && largeLine1 && (pair.large.type !== 'caderno' || largeLine2)
    ? `Confirmado · ${pair.name} · 1ª: ${smallLine1}${smallLine2 ? ` / ${smallLine2}` : ''} · 2ª: ${largeLine1}${largeLine2 ? ` / ${largeLine2}` : ''}`
    : 'Escolha o par e confirme os textos'
}

function getPairPersonalization(element: HTMLElement, pairs: LabelThemePair[]): string | null {
  const pair = getSelectedPair(element, pairs)
  const { smallLine1, smallLine2, largeLine1, largeLine2 } = getPairTexts(element)
  const confirmed = element.querySelector<HTMLInputElement>('[data-label-confirmed]')?.checked
  if (!pair || !smallLine1 || (pair.small.type === 'caderno' && !smallLine2) || !largeLine1 || (pair.large.type === 'caderno' && !largeLine2) || !confirmed) {
    const error = element.querySelector<HTMLElement>('[data-label-error]')
    if (error) {
      error.textContent = !pair ? 'Escolha um par de etiquetas.' : !smallLine1 ? 'Digite a primeira linha da 1ª etiqueta.' : pair.small.type === 'caderno' && !smallLine2 ? 'Digite a turma ou segunda linha da 1ª etiqueta.' : !largeLine1 ? 'Digite o nome na 2ª etiqueta.' : pair.large.type === 'caderno' && !largeLine2 ? 'Digite a turma ou segunda linha da 2ª etiqueta.' : 'Confirme os textos das duas etiquetas.'
      error.hidden = false
    }
    if (!pair) element.querySelector<HTMLButtonElement>('[data-label-pair-option]')?.focus()
    else if (!smallLine1) element.querySelector<HTMLInputElement>('[data-pair-small-line1]')?.focus()
    else if (pair.small.type === 'caderno' && !smallLine2) element.querySelector<HTMLInputElement>('[data-pair-small-line2]')?.focus()
    else if (!largeLine1) element.querySelector<HTMLInputElement>('[data-pair-large-line1]')?.focus()
    else if (pair.large.type === 'caderno' && !largeLine2) element.querySelector<HTMLInputElement>('[data-pair-large-line2]')?.focus()
    else element.querySelector<HTMLInputElement>('[data-label-confirmed]')?.focus()
    return null
  }
  return `Tema: ${pair.name} | Código do par: ${pair.id} | 1ª etiqueta (${pair.small.type === 'camiseta' ? 'pequena' : 'grande'} no ${pair.small.placement || pair.small.type}) — 1ª linha: ${smallLine1}${smallLine2 ? ` | 2ª linha: ${smallLine2}` : ''} | 2ª etiqueta (${pair.large.type === 'camiseta' ? 'pequena' : 'grande'} no ${pair.large.placement || pair.large.type}) — 1ª linha: ${largeLine1}${largeLine2 ? ` | 2ª linha: ${largeLine2}` : ''}`
}

export function renderLabelConfigurator(container: HTMLElement, product: Product, products: (Product | KitComponentPreview)[] = []) {
  const pairs = getKitThemePairs(product)
  if (pairs.length) {
    renderPairConfigurator(container, pairs)
    return
  }
  const groups = getLabelGroups(product, products)
  container.innerHTML = groups.map((group, index) => renderLabelGroup(group, index, product.is_kit === true)).join('')
  container.querySelectorAll<HTMLElement>('[data-label-group]').forEach((element, index) => {
    element.onclick = (event) => {
      const target = event.target as HTMLElement
      const toggle = target.closest<HTMLButtonElement>('[data-toggle-label-group]')
      if (toggle) {
        setGroupCollapsed(element, !element.classList.contains('is-collapsed'))
        return
      }
      const option = target.closest<HTMLButtonElement>('[data-label-theme]')
      if (!option) return
      const changed = !option.classList.contains('selected')
      element.querySelectorAll<HTMLButtonElement>('[data-label-theme]').forEach((button) => {
        const selected = button === option
        button.classList.toggle('selected', selected)
        button.setAttribute('aria-pressed', String(selected))
      })
      if (product.is_kit && changed) {
        const confirmed = element.querySelector<HTMLInputElement>('[data-label-confirmed]')
        if (confirmed) confirmed.checked = false
      }
      updateLabelPreview(element, groups[index].product)
      updateGroupSummary(element, groups[index].product)
    }
    element.oninput = (event) => {
      if (product.is_kit && (event.target as HTMLElement).matches('[data-label-line1], [data-label-line2]')) {
        const confirmed = element.querySelector<HTMLInputElement>('[data-label-confirmed]')
        if (confirmed) confirmed.checked = false
      }
      updateLabelPreview(element, groups[index].product)
      updateGroupSummary(element, groups[index].product)
    }
    element.onchange = (event) => {
      const checkbox = event.target as HTMLInputElement
      if (!product.is_kit || !checkbox.matches('[data-label-confirmed]')) return
      if (checkbox.checked) {
        if (getGroupPersonalization(element, groups[index].product) === null) checkbox.checked = false
        else {
          setGroupCollapsed(element, true)
          element.querySelector<HTMLButtonElement>('[data-toggle-label-group]')?.focus()
        }
      }
      updateGroupSummary(element, groups[index].product)
    }
    updateLabelPreview(element, groups[index].product)
    updateGroupSummary(element, groups[index].product)
  })
}

function updateLabelPreview(container: HTMLElement, product: Product | KitComponentPreview) {
  const themeIndex = Number(container.querySelector<HTMLButtonElement>('[data-label-theme].selected')?.dataset.labelTheme ?? 0)
  const theme = getThemes(product)[themeIndex]
  const type = getThemeType(theme)
  const preview = container.querySelector<HTMLElement>('.label-preview')
  preview?.classList.toggle('label-preview-notebook', type === 'caderno')
  preview?.setAttribute('aria-label', type === 'caderno' ? 'Prévia de uma etiqueta grande aplicada no caderno' : 'Prévia de uma etiqueta aplicada na parte interna da gola da camiseta')
  const description = container.querySelector<HTMLElement>('.label-preview-description')
  if (description) description.textContent = `Escolha o tema e veja como a etiqueta ficará ${type === 'caderno' ? 'no caderno' : 'na camiseta'}.`
  const line1Label = container.querySelector<HTMLElement>('[data-label-line1-label]')
  const line2Label = container.querySelector<HTMLElement>('[data-label-line2-label]')
  if (line1Label) line1Label.textContent = type === 'caderno' ? 'Nome da criança *' : '1ª linha *'
  if (line2Label) line2Label.textContent = type === 'caderno' ? 'Turma *' : '2ª linha (opcional)'
  const line2Input = container.querySelector<HTMLInputElement>('[data-label-line2]')
  if (line2Input) {
    line2Input.required = type === 'caderno'
    line2Input.placeholder = type === 'caderno' ? 'Turma' : 'Turma, escola ou telefone'
  }
  const line1 = container.querySelector<HTMLInputElement>('[data-label-line1]')?.value.trim() || (type === 'caderno' ? 'Nome da criança' : 'NOME DA CRIANÇA')
  const line2 = line2Input?.value.trim() || (type === 'caderno' ? 'Turma' : '')
  if (preview) paintThemePreview(preview, theme, line1, line2)
  const error = container.querySelector<HTMLElement>('[data-label-error]')
  if (error) error.hidden = true
}

function paintThemePreview(preview: HTMLElement, theme: LabelTheme | undefined, line1: string, line2: string) {
  const color = getThemeTextColor(theme)
  const outlineColor = getThemeOutlineColor(theme)
  const backgroundColor = getThemeBackgroundColor(theme)
  const print = preview.querySelector<HTMLElement>('.label-print')
  if (print) {
    print.style.backgroundImage = theme ? `url(${JSON.stringify(theme.image_url)})` : ''
    applyLabelTextPositions(print, normalizeLabelTextPositions(theme?.text_positions))
    print.style.setProperty('--label-outline-color', outlineColor)
    print.style.setProperty('--label-font-size', `${getThemeFontSize(theme)}cqw`)
    const first = print.querySelector<HTMLElement>('.label-preview-line1')
    const second = print.querySelector<HTMLElement>('.label-preview-line2')
    if (first) {
      first.style.color = color
      first.style.backgroundColor = backgroundColor
      first.classList.toggle('has-background', Boolean(backgroundColor))
      const showPlaceholder = line1.toLocaleLowerCase('pt-BR') === 'nome da criança'
      first.classList.toggle('label-name-placeholder', showPlaceholder)
      if (showPlaceholder) first.innerHTML = '<span>NOME DA</span><span>CRIANÇA</span>'
      else first.textContent = line1
    }
    if (second) {
      second.textContent = line2
      second.style.color = color
      second.style.backgroundColor = line2 ? backgroundColor : ''
      second.classList.toggle('has-background', Boolean(backgroundColor && line2))
    }
    keepLabelLinesSeparate(print)
    fitNotebookPreviewText(preview)
  }
}

function getGroupPersonalization(container: HTMLElement, product: Product | KitComponentPreview): string | null {
  const line1Input = container.querySelector<HTMLInputElement>('[data-label-line1]')
  const line1 = line1Input?.value.trim() || ''
  const line2 = container.querySelector<HTMLInputElement>('[data-label-line2]')?.value.trim() || ''
  const confirmed = container.querySelector<HTMLInputElement>('[data-label-confirmed]')?.checked
  const selected = container.querySelector<HTMLButtonElement>('[data-label-theme].selected')
  const theme = getThemes(product)[Number(selected?.dataset.labelTheme ?? -1)]
  const color = getThemeTextColor(theme)
  const outlineColor = getThemeOutlineColor(theme)
  const backgroundColor = getThemeBackgroundColor(theme)
  const isNotebook = getThemeType(theme) === 'caderno'
  const error = container.querySelector<HTMLElement>('[data-label-error]')
  if (!theme || !line1 || (isNotebook && !line2) || !confirmed) {
    if (error) {
      error.textContent = !theme ? 'Nenhum tema disponível para esta etiqueta.' : !line1 ? 'Digite o nome da criança.' : isNotebook && !line2 ? 'Digite a turma.' : 'Confirme o texto da etiqueta antes de continuar.'
      error.hidden = false
    }
    if (theme && !line1) line1Input?.focus()
    else if (theme && isNotebook && !line2) container.querySelector<HTMLInputElement>('[data-label-line2]')?.focus()
    else if (theme) container.querySelector<HTMLInputElement>('[data-label-confirmed]')?.focus()
    return null
  }
  return `Tema: ${theme.name} | Tipo: ${isNotebook ? 'Caderno (grande)' : 'Camiseta'} | Cor do texto: ${color} | Cor do contorno: ${outlineColor}${backgroundColor ? ` | Cor do fundo: ${backgroundColor}` : ''} | ${isNotebook ? `Nome da criança: ${line1} | Turma: ${line2}` : `1ª linha: ${line1}${line2 ? ` | 2ª linha: ${line2}` : ''}`}`
}

export function getLabelPersonalization(container: HTMLElement, product: Product, products: (Product | KitComponentPreview)[] = []): string | null {
  const pairs = getKitThemePairs(product)
  if (pairs.length) {
    const element = container.querySelector<HTMLElement>('[data-label-pair]')
    if (!element) return null
    const personalization = getPairPersonalization(element, pairs)
    if (personalization === null) setGroupCollapsed(element, false)
    return personalization
  }
  const groups = getLabelGroups(product, products)
  const parts: string[] = []
  for (const [index, group] of groups.entries()) {
    const element = container.querySelector<HTMLElement>(`[data-label-group="${index}"]`)
    if (!element) return null
    if (product.is_kit && !element.querySelector<HTMLInputElement>('[data-label-confirmed]')?.checked) setGroupCollapsed(element, false)
    const personalization = getGroupPersonalization(element, group.product)
    if (personalization === null) {
      if (product.is_kit && element.classList.contains('is-collapsed')) {
        setGroupCollapsed(element, false)
        getGroupPersonalization(element, group.product)
      }
      return null
    }
    parts.push(product.is_kit ? `${group.quantity}× ${group.product.name}: ${personalization}` : personalization)
  }
  return parts.join(' ; ')
}
