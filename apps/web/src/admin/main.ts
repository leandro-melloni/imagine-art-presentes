import './admin.css'
import '../catalog/label-configurator.css'
import { inject } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'
import { AdminService } from '../services/admin.service'
import { StorageService } from '../services/storage.service'
import { providersView } from './providers'
import { getMarketplaceRole, openCatalogEntry } from '../shared/role-routing'
import { currency, escapeHtml, normalizeText, today, uuid, formatDateBR, formatDateRangeLabel } from '../shared/utils'
import { applyLabelTextPositions, captureLabelTextPositions, fitNotebookPreviewText, keepLabelLinesSeparate, normalizeLabelTextPositions } from '../shared/label-preview-position'

import type { LabelTextPositions, Order, OrderItem, PaymentMethod, Product, School, StoreConfig } from '../types/app'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { unzip } from 'fflate'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

interface ProductImageDraft {
  id: string
  kind: 'saved' | 'new'
  url: string
  file?: File
}

interface LabelThemeDraft {
  id: string
  pairId: string | null
  pairSlot?: 1 | 2
  placement?: 'camiseta' | 'caderno'
  name: string
  url: string
  type: 'camiseta' | 'caderno'
  textColor: string
  outlineColor: string
  backgroundColor: string
  fontSize: number
  textPositions: LabelTextPositions | null
  file?: File
}

interface AdminState {
  products: Product[]
  schools: School[]
  paymentMethods: PaymentMethod[]
  orders: Order[]
  config: StoreConfig
  currentProductImagesFiles: File[]
  currentProductImageDrafts: ProductImageDraft[]
  labelThemeDrafts: LabelThemeDraft[]
  productImagesToRemove: Set<string>
  editingProductId: string | null
  editingSchoolId: string | null
  editingPaymentMethodId: string | null
  currentLogoFile: File | null
  currentFaviconFile: File | null
  currentHeroBannerFile: File | null
  currentBannerFiles: File[]
  bannerImagesToRemove: Set<string>
  removeLogo: boolean
  removeFavicon: boolean
  removeHeroBanner: boolean
  manualOrderRowCounter: number
  editingManualOrderId: string | null
  knownOrderIds: Set<string>
  orderPollingTimer: number | null
  originalTitle: string
  deferredInstallPrompt: BeforeInstallPromptEvent | null
  ordersViewMode: 'active' | 'history'
}

const state: AdminState = {
  products: [],
  schools: [],
  paymentMethods: [],
  orders: [],
  config: { id: 1, loja: 'Imagine Art', whatsapp: '', mensagem: 'Olá! Gostaria de fazer este pedido:', moeda: 'BRL', banner: '', banner_images: [], delivery_lead_days: 5, logo_url: null, favicon_url: null, nav_buttons: [], hero_banner_url: null },
  currentProductImagesFiles: [],
  currentProductImageDrafts: [],
  labelThemeDrafts: [],
  productImagesToRemove: new Set<string>(),
  editingProductId: null,
  editingSchoolId: null,
  editingPaymentMethodId: null,
  currentLogoFile: null,
  currentFaviconFile: null,
  currentHeroBannerFile: null,
  currentBannerFiles: [],
  bannerImagesToRemove: new Set<string>(),
  removeLogo: false,
  removeFavicon: false,
  removeHeroBanner: false,
  manualOrderRowCounter: 0,
  editingManualOrderId: null,
  knownOrderIds: new Set<string>(),
  orderPollingTimer: null,
  originalTitle: document.title,
  deferredInstallPrompt: null,
  ordersViewMode: 'active'
}

const app = document.querySelector<HTMLDivElement>('#app')!
const qs = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

function renderShell() {
  app.innerHTML = `
    <div id="admin-root">
      <header class="admin-topbar">
        <div class="admin-brand">
          <div id="brandLogoAdmin">
            ${state.config.logo_url ? `<img src="${escapeHtml(state.config.logo_url)}" alt="Logo" class="brand-logo-image" style="width:44px; height:44px; object-fit:cover; border-radius:50%; border:1px solid #e3b9bc">` : ''}
          </div>
          <div>
            <div id="brandNameAdmin" style="font: 20px Georgia; color: var(--ink);">${escapeHtml(state.config.loja)}</div>
            <small style="display:block; font-size:8px; letter-spacing:1.4px; color:#a48f91; text-transform:uppercase">Admin</small>
          </div>
        </div>
        <nav class="admin-nav" id="navBar">
          <button class="btn small active" data-view="dashboard">Dashboard</button>
          <button class="btn small" data-view="produtos">Produtos</button>
          <button class="btn small" data-view="escolas">Escolas</button>
          <button class="btn small" data-view="provedores">Provedores</button>
          <button class="btn small" data-view="pedidos">Pedidos</button>
          <button class="btn small" data-view="configuracoes">Configurações</button>
        </nav>
        <div class="toolbar">
          <button class="btn small" id="btnPreviewCliente">Abrir catálogo</button>
          <button class="btn small" id="btnEnableNotifications">Ativar notificações</button>
          <button class="btn primary small hidden" id="btnInstallAdminApp">Instalar app</button>
          <button class="btn small" id="btnRefresh">Atualizar</button>
          <button class="btn danger small hidden" id="btnLogout">Sair</button>
        </div>
      </header>

      <div class="container admin-panel">
        <section id="authView" class="view">
          <div class="grid grid-2">
            <div class="card">
              <h2 style="margin-top:0">Entrar no painel</h2>
              <div class="grid grid-2">
                <div><label>E-mail</label><input class="input" id="authEmail"></div>
                <div><label>Senha</label><input class="input" id="authPassword" type="password"></div>
              </div>
              <div class="toolbar" style="margin-top:14px">
                <button class="btn primary" id="btnLogin">Entrar</button>
              </div>
              <div id="authStatus" class="status hidden"></div>
            </div>
            <div class="card">
              <h2 style="margin-top:0">Projeto pronto para Supabase</h2>
              <div class="status warn">O painel diferencia perfis pela tabela <code>user_roles</code>. Faça login apenas com uma conta administrativa autorizada.</div>
            </div>
          </div>
        </section>

        <section id="appView" class="hidden">
        <section id="dashboard" class="view">
          <div class="admin-hero">
            <div class="admin-hero-content">
              <div>
                <div class="smallcaps" style="color:#ddd">Gestão profissional</div>
                <h1>Painel Administrativo</h1>
                <p>Gerencie produtos, acompanhe pedidos em tempo real e analise o desempenho financeiro da sua loja Imagine Art.</p>
              </div>
              <div class="admin-hero-panel">
                <div class="smallcaps" style="color:#e9d5ff">Resumo rápido</div>
                <div class="grid grid-2" style="margin-top:10px">
                  <div class="card hero-stat"><div class="smallcaps hero-stat-label">Produtos</div><div class="value" id="heroProdutos">0</div></div>
                  <div class="card hero-stat"><div class="smallcaps hero-stat-label">Pedidos</div><div class="value" id="heroPedidos">0</div></div>
                  <div class="card hero-stat"><div class="smallcaps hero-stat-label">Receita</div><div class="value" id="heroReceita">R$ 0,00</div></div>
                  <div class="card hero-stat"><div class="smallcaps hero-stat-label">Lucro</div><div class="value" id="heroLucro">R$ 0,00</div></div>
                </div>
              </div>
            </div>
          </div>
          <div class="dashboard-toolbar" style="margin-top:18px">
            <div>
              <h2 style="margin:0">Visão gerencial</h2>
              <div class="mini" id="dashboardPeriodLabel">Indicadores atualizados com base nos pedidos cadastrados.</div>
            </div>
            <span class="spacer"></span>
            <span class="dashboard-badge" id="dashboardUpdatedAt">Atualizado agora</span>
          </div>

          <div class="dashboard-kpis" style="margin-top:18px">
            <div class="card kpi dashboard-kpi-card"><div class="smallcaps">Faturamento</div><div class="value" id="kpiReceita">R$ 0,00</div><div class="mini" id="kpiReceitaSub">Total vendido</div></div>
            <div class="card kpi dashboard-kpi-card profit"><div class="smallcaps">Lucro líquido</div><div class="value" id="kpiLucro">R$ 0,00</div><div class="mini" id="kpiLucroSub">Venda - custo - repasse</div></div>
            <div class="card kpi dashboard-kpi-card"><div class="smallcaps">Ticket médio</div><div class="value" id="kpiTicket">R$ 0,00</div><div class="mini" id="kpiTicketSub">Média por pedido</div></div>
            <div class="card kpi dashboard-kpi-card"><div class="smallcaps">Margem média</div><div class="value" id="kpiMargem">0%</div><div class="mini" id="kpiMargemSub">Lucro sobre faturamento</div></div>
            <div class="card kpi dashboard-kpi-card warning"><div class="smallcaps">Pedidos ativos</div><div class="value" id="kpiPedidosAtivos">0</div><div class="mini" id="kpiPedidosAtivosSub">Pendentes ou recentes</div></div>
            <div class="card kpi dashboard-kpi-card danger"><div class="smallcaps">Atrasados</div><div class="value" id="kpiPedidosAtrasados">0</div><div class="mini" id="kpiPedidosAtrasadosSub">Fora do prazo</div></div>
          </div>

          <div class="dashboard-grid-main" style="margin-top:18px">
            <div class="card dashboard-chart-card">
              <div class="toolbar"><div><h3 style="margin:0">Faturamento x Lucro</h3><div class="mini">Últimos 6 meses</div></div><span class="spacer"></span><span class="dashboard-badge" id="dashboardRepasseBadge">Repasse: R$ 0,00</span></div>
              <div id="dashboardTrendChart" class="dashboard-chart"></div>
              <div class="dashboard-legend"><span><i class="legend-dot revenue"></i>Faturamento</span><span><i class="legend-dot profit"></i>Lucro</span></div>
            </div>
            <div class="card">
              <div class="toolbar"><div><h3 style="margin:0">Operacional</h3><div class="mini">Pendências que precisam de atenção</div></div></div>
              <div id="dashboardOperationalList" class="dashboard-alert-list"></div>
            </div>
          </div>

          <div class="dashboard-grid-secondary" style="margin-top:18px">
            <div class="card"><h3 style="margin-top:0">Produtos mais vendidos</h3><div id="dashboardProductRanking" class="dashboard-ranking"></div></div>
            <div class="card"><h3 style="margin-top:0">Ranking de escolas</h3><div id="dashboardSchoolRanking" class="dashboard-ranking"></div></div>
            <div class="card"><h3 style="margin-top:0">Formas de pagamento</h3><div id="dashboardPaymentBreakdown" class="dashboard-ranking"></div></div>
          </div>
        </section>

        <section id="produtos" class="view hidden">
          <div class="products-admin-layout">
            <div class="card product-form-card">
              <div class="toolbar"><h2 style="margin:0">Cadastro de produto</h2><span class="spacer"></span><button class="btn small hidden" id="duplicateProduto" type="button">Duplicar</button><button class="btn small" id="resetProduto">Limpar</button></div>
              <div class="form-grid" style="margin-top:12px">
                <div><label>Nome</label><input class="input" id="pNome"></div>
                <div><label>Tipo</label><select class="input" id="pIsKit"><option value="false">Produto</option><option value="true">Kit</option></select></div>
                <div><label>Categoria</label><input class="input" id="pCategoria"></div>
                <div><label>Coleção</label><input class="input" id="pCollection" placeholder="Ex: Enxoval do bebê"></div>
                <div><label>Preço de venda</label><input class="input" id="pPreco" type="number" step="0.01"></div>
                <div><label>Custo</label><input class="input" id="pCusto" type="number" step="0.01"></div>
                <div><label>Tempo de produção</label><input class="input" id="pTempo" type="number" step="1"></div>
                <div><label>SKU</label><input class="input" id="pSku"></div>
                <div><label>Ativo</label><select class="input" id="pActive"><option value="true">Sim</option><option value="false">Não</option></select></div>
                <div><label>Tem tamanhos P/M/G?</label><select class="input" id="pHasSizes"><option value="false">Não</option><option value="true">Sim</option></select></div>
                <div><label>Controlar estoque?</label><select class="input" id="pTrackStock"><option value="false">Não (ilimitado)</option><option value="true">Sim</option></select></div>
                <div id="pStockQuantityWrapper" class="hidden"><label>Quantidade disponível</label><input class="input" id="pStockQuantity" type="number" min="0" step="1" value="0"></div>
                <div><label>Produto escolar?</label><select class="input" id="pRequiresSchool"><option value="false">Não</option><option value="true">Sim</option></select></div>
                <div id="pHasSchoolRepasseWrapper" class="hidden"><label>Tem repasse para escola?</label><select class="input" id="pHasSchoolRepasse"><option value="false">Não</option><option value="true">Sim</option></select></div>
                <div>
                  <label>Fotos do produto (Múltiplas)</label>
                  <input class="input" id="pFoto" type="file" accept="image/*" multiple>
                  <div class="mini" style="margin-top:2px">Você pode selecionar várias fotos de uma vez.</div>
                </div>
              </div>
              <div style="margin-top:12px"><label>Descrição</label><textarea class="input" id="pDescricao" rows="3"></textarea></div>
              <div style="margin-top:12px"><label>Campos de personalização (separados por vírgula)</label><input class="input" id="pCampos" placeholder="Nome, Tamanho"></div>
              <div class="card" style="box-shadow:none; padding:12px; margin-top:12px; background:var(--soft);">
                <label>Temas da etiqueta</label>
                <div class="mini" id="labelThemesHelp">Exporte as páginas do Canva como PNG ou JPG e importe o ZIP gerado. Use imagens sem texto pronto; o contorno é configurado apenas na etiqueta grande.</div>
                <div id="labelThemesAdmin" class="label-themes-admin"></div>
                <div class="toolbar" style="margin-top:8px; gap:8px">
                  <button class="btn small" id="addLabelThemeBtn" type="button">Adicionar imagens</button>
                  <button class="btn small" id="importLabelThemeZipBtn" type="button">Importar ZIP do Canva</button>
                  <button class="btn small hidden" id="addLabelPairBtn" type="button">Adicionar par de etiquetas</button>
                </div>
              </div>
              
              <div class="card" style="box-shadow:none; padding:12px; margin-top:12px; background:var(--soft);">
                <label>Galeria de Imagens do Produto</label>
                <div id="productImagesPreviewContainer" class="banner-admin-preview" style="margin-top:8px"></div>
                <div class="toolbar" style="margin-top:8px">
                  <button class="btn small danger" id="clearNewProductImagesBtn" type="button">Limpar novas seleções</button>
                </div>
              </div>

              <div class="status warn" style="margin-top:12px"><strong>Dica:</strong> para venda escolar, marque “Produto escolar?” e use campos como Nome da criança e Turma/Sala. Para venda comum, deixe como “Não” e informe apenas os campos de personalização necessários.</div>
              <div class="toolbar" style="margin-top:14px"><span class="spacer"></span><button class="btn primary" id="saveProdutoBtn">Salvar produto</button></div>
              <div id="produtoStatus" class="status">Preencha os dados e clique em salvar.</div>
            </div>
            <div class="card">
              <div class="toolbar"><h2 style="margin:0">Produtos cadastrados</h2><span class="spacer"></span><input class="input" id="buscaProduto" placeholder="Buscar produto" style="max-width:260px"></div>
              <div class="table-wrap products-list-wrap" style="margin-top:14px"><table><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th>Coleção</th><th>Preço</th><th>Custo</th><th>Margem</th><th>Tipo</th><th>Tamanhos</th><th>Estoque</th><th>Repasse escola</th><th>Ativo</th><th>Ações</th></tr></thead><tbody id="productsTable"></tbody></table></div>
            </div>
            <div class="card" style="margin-top: 18px;">
              <div class="toolbar"><h2 style="margin:0">Atualização de Preços em Massa por Categoria</h2></div>
              <p class="mini" style="margin-top:4px">Aplique reajustes percentuais ou fixos em lote em todos os produtos da categoria selecionada.</p>
              <div class="form-grid" style="margin-top:12px">
                <div>
                  <label>Categoria de Produto</label>
                  <select class="input" id="bulkCategorySelect">
                    <option value="">Selecione uma categoria</option>
                  </select>
                </div>
                <div>
                  <label>Tipo de Reajuste</label>
                  <select class="input" id="bulkAdjustmentType">
                    <option value="percent_increase">Aumento Percentual (%)</option>
                    <option value="percent_decrease">Desconto Percentual (%)</option>
                    <option value="fixed_increase">Aumento Fixo (R$)</option>
                    <option value="fixed_decrease">Desconto Fixo (R$)</option>
                    <option value="exact">Valor Exato (R$)</option>
                  </select>
                </div>
                <div>
                  <label>Valor</label>
                  <input class="input" id="bulkAdjustmentValue" type="number" step="0.01" placeholder="Ex: 10 para 10%">
                </div>
                <div>
                  <label>Arredondamento</label>
                  <select class="input" id="bulkRoundingMode">
                    <option value="normal">Sem arredondamento especial (ex: 15.50)</option>
                    <option value="99">Terminar em .99 (ex: 19.99)</option>
                    <option value="90">Terminar em .90 (ex: 19.90)</option>
                    <option value="integer">Inteiro mais próximo (ex: 20.00)</option>
                  </select>
                </div>
              </div>
              <div class="toolbar" style="margin-top:14px">
                <span class="spacer"></span>
                <button class="btn primary" id="applyBulkPriceBtn">Aplicar reajuste em massa</button>
              </div>
              <div id="bulkPriceStatus" class="status">Selecione a categoria, o tipo de reajuste e clique em aplicar.</div>
            </div>
          </div>
        </section>

        <section id="escolas" class="view hidden">
          <div class="grid grid-2">
            <div class="card">
              <div class="toolbar"><h2 style="margin:0">Cadastro de escola</h2><span class="spacer"></span><button class="btn small" id="resetEscola">Limpar</button></div>
              <div class="grid grid-3" style="margin-top:12px">
                <div><label>Nome</label><input class="input" id="schoolName"></div>
                <div><label>% de repasse</label><input class="input" id="schoolPercentage" type="number" step="0.01"></div>
                <div><label>Ativa</label><select class="input" id="schoolActive"><option value="true">Sim</option><option value="false">Não</option></select></div>
              </div>
              <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="saveSchoolBtn">Salvar escola</button></div>
              <div id="schoolStatus" class="status">Cadastre aqui as escolas e o percentual de repasse.</div>
            </div>
            <div class="card"><h2 style="margin-top:0">Escolas cadastradas</h2><div class="table-wrap"><table><thead><tr><th>Nome</th><th>% repasse</th><th>Ativa</th><th>Ações</th></tr></thead><tbody id="schoolsTable"></tbody></table></div></div>
          </div>
        </section>

        <section id="pagamentos" class="view hidden">
          <div class="grid grid-2">
            <div class="card">
              <div class="toolbar"><h2 style="margin:0">Cadastro de forma de pagamento</h2><span class="spacer"></span><button class="btn small" id="resetPaymentMethod">Limpar</button></div>
              <div class="grid grid-2" style="margin-top:12px">
                <div><label>Nome</label><input class="input" id="paymentMethodName"></div>
                <div><label>Ativa</label><select class="input" id="paymentMethodActive"><option value="true">Sim</option><option value="false">Não</option></select></div>
                <div><label>Taxa fixa (não aplicada ao Pix)</label><input class="input" id="paymentMethodFee" type="number" min="0" step="0.01" value="0"></div>
                <div><label>Descrição</label><input class="input" id="paymentMethodDescription"></div>
              </div>
              <div class="toolbar" style="margin-top:14px; gap:10px; flex-wrap:wrap;">
                <button class="btn primary" id="savePaymentMethodBtn">Salvar forma de pagamento</button>
                <button class="btn danger hidden" id="deletePaymentMethodBtn" type="button">Excluir forma de pagamento</button>
              </div>
              <div id="paymentMethodStatus" class="status">Cadastre aqui as formas de pagamento.</div>
            </div>
            <div class="card"><h2 style="margin-top:0">Formas de pagamento cadastradas</h2><div class="table-wrap"><table><thead><tr><th>Nome</th><th>Taxa fixa</th><th>Ativa</th><th>Ações</th></tr></thead><tbody id="paymentMethodsTable"></tbody></table></div></div>
          </div>
        </section>

        <section id="provedores" class="view hidden">
          <div id="providersRoot"></div>
        </section>

        <section id="pedidos" class="view hidden">
          <div class="card">
            <div class="toolbar">
              <h2 style="margin:0">Pedidos recebidos</h2>
              <span class="spacer"></span>
              <button class="btn primary small" id="toggleManualOrderBtn">Novo pedido manual</button>
              <span class="pill" id="ordersCount">0 pedidos</span>
              <span class="pill" id="reportRepasseTotal">Repasse: R$ 0,00</span>
              <span class="pill" id="ordersDeliveredCount">Entregues: 0</span>
            </div>
            <div class="orders-viewbar" style="margin-top:14px">
              <div class="orders-view-toggle">
                <button class="btn small active" id="ordersActiveViewBtn" type="button">Pedidos ativos</button>
                <button class="btn small" id="ordersHistoryViewBtn" type="button">Histórico</button>
              </div>
              <div class="orders-history-filter hidden" id="ordersHistoryFilterBox">
                <label style="margin:0">Mês do histórico</label>
                <input class="input" id="ordersHistoryMonth" type="month">
                <button class="btn small" id="clearHistoryMonthBtn" type="button">Todos os meses</button>
              </div>
              <div class="mini" id="ordersViewHint">Mostrando pendências e pedidos concluídos nos últimos 30 dias.</div>
            </div>
            <div id="manualOrderCard" class="card hidden" style="margin-top:14px; box-shadow:none; border-style:dashed">
              <div class="toolbar">
                <div>
                  <h3 id="manualOrderTitle" style="margin:0">Inserção manual de pedido</h3>
                  <div class="mini" style="margin-top:6px">Use este formulário para cadastrar pedidos recebidos por WhatsApp.</div>
                </div>
                <span class="spacer"></span>
                <button class="btn small" id="addManualOrderItemBtn" type="button">Adicionar item</button>
                <button class="btn small" id="cancelManualOrderBtn" type="button">Cancelar</button>
              </div>
              <div class="form-grid" style="margin-top:14px">
                <div><label>Cliente</label><input class="input" id="manualClientName"></div>
                <div><label>Telefone</label><input class="input" id="manualPhone"></div>
                <div><label>E-mail</label><input class="input" id="manualEmail"></div>
                <div><label>Data do pedido</label><input class="input" id="manualOrderDate" type="date"></div>
                <div class="status warn" style="grid-column: span 2">Pedidos manuais não usam mais escolha de forma de pagamento. O total é o subtotal dos itens.</div>
                <div style="grid-column: span 2"><label>Observações</label><input class="input" id="manualNotes"></div>
              </div>
              <div class="table-wrap" style="margin-top:14px">
                <table>
                  <thead><tr><th>Produto</th><th>Tamanho</th><th>Qtd</th><th>Venda un.</th><th>Escola</th><th>Criança</th><th>Turma/Sala</th><th>Personalização</th><th>Ação</th></tr></thead>
                  <tbody id="manualOrderItemsTable"></tbody>
                </table>
              </div>
              <div class="toolbar" style="margin-top:14px">
                <span class="pill" id="manualSubtotalPill">Subtotal: R$ 0,00</span>
                <span class="pill" id="manualTotalPill">Total: R$ 0,00</span>
                <span class="spacer"></span>
                <button class="btn success" id="saveManualOrderBtn" type="button">Salvar pedido manual</button>
              </div>
              <div id="manualOrderStatus" class="status">Preencha os dados do cliente e adicione os itens do pedido.</div>
            </div>
            <div class="grid grid-5" style="margin-top:14px;align-items:end">
              <div>
                <label>Status</label>
                <div id="reportStatusFilter" class="status-filter-group">
                  <label class="status-filter-option"><input type="checkbox" value="delivered_yes"> <span>Entregue ✓</span></label>
                  <label class="status-filter-option"><input type="checkbox" value="delivered_no"> <span>Entregue ✗</span></label>
                  <label class="status-filter-option"><input type="checkbox" value="paid_yes"> <span>Pago ✓</span></label>
                  <label class="status-filter-option"><input type="checkbox" value="paid_no"> <span>Pago ✗</span></label>
                </div>
              </div>
              <div><label>Início</label><input class="input" id="reportStartDate" type="date"></div>
              <div><label>Fim</label><input class="input" id="reportEndDate" type="date"></div>
              <div>
                <label>Escola</label>
                <select class="input" id="reportSchoolFilter"><option value="">Todas as escolas</option></select>
              </div>
              <div class="toolbar" style="align-items:end">
                <button class="btn small" id="applyReportFilter">Filtrar</button>
                <button class="btn small" id="clearReportFilter">Limpar</button>
                <button class="btn success small" id="exportReportExcel">Excel</button>
                <button class="btn primary small" id="exportReportPdf">PDF</button>
              </div>
            </div>
            <div class="table-wrap orders-table-wrap" style="margin-top:14px">
              <table class="orders-table">
                <thead><tr><th>Cliente / prioridade</th><th>Contato</th><th>Data</th><th>Pagamento</th><th>Produtos e personalização</th><th>Total</th><th>Entrega</th><th>Pago</th><th>Ações</th></tr></thead>
                <tbody id="ordersTable"></tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="configuracoes" class="view hidden">
          <div class="grid grid-2" style="align-items: start;">
            <!-- Coluna 1: Identidade e Navegação -->
            <div class="grid" style="gap: 20px;">
              <!-- Card 1: Informações Gerais -->
              <div class="card">
                <h2 style="margin-top:0">Identidade & Contato</h2>
                <div class="mini" style="margin-bottom:12px">Dados fundamentais exibidos no cabeçalho e rodapé do catálogo.</div>
                <div class="grid grid-2">
                  <div><label>Nome da loja</label><input class="input" id="cfgLoja"></div>
                  <div><label>WhatsApp principal</label><input class="input" id="cfgWhatsapp"></div>
                  <div><label>Mensagem inicial</label><input class="input" id="cfgMsg"></div>
                  <div><label>Moeda</label><input class="input" id="cfgMoeda"></div>
                </div>
                <div style="margin-top:12px"><label>Texto do banner no topo</label><textarea class="input" id="cfgBanner" rows="2"></textarea></div>

                <div class="grid grid-2" style="margin-top:14px; align-items:stretch">
                  <div class="card" style="box-shadow:none; padding:12px; background: var(--soft); display:flex; flex-direction:column; justify-content:space-between">
                    <div>
                      <label>Logo da empresa</label>
                      <input class="input" id="cfgLogoFile" type="file" accept="image/*">
                      <div class="mini" style="margin-top:4px">Logo exibida no cabeçalho.</div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px">
                      <div class="brand-preview">
                        <img id="cfgLogoPreview" class="brand-preview-image hidden" alt="Prévia da logo">
                        <div id="cfgLogoEmpty" class="brand-preview-empty">Sem logo</div>
                      </div>
                      <button class="btn small danger" id="removeLogoBtn" type="button">Remover</button>
                    </div>
                  </div>
                  <div class="card" style="box-shadow:none; padding:12px; background: var(--soft); display:flex; flex-direction:column; justify-content:space-between">
                    <div>
                      <label>Favicon (ícone da aba)</label>
                      <input class="input" id="cfgFaviconFile" type="file" accept="image/png,image/x-icon,image/svg+xml,image/*">
                      <div class="mini" style="margin-top:4px">Ícone compacto do navegador (32x32px).</div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px">
                      <div class="brand-preview">
                        <img id="cfgFaviconPreview" class="brand-preview-icon hidden" alt="Prévia do ícone">
                        <div id="cfgFaviconEmpty" class="brand-preview-empty">Sem ícone</div>
                      </div>
                      <button class="btn small danger" id="removeFaviconBtn" type="button">Remover</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Card 2: Botões de Navegação -->
              <div class="card">
                <h2 style="margin-top:0">Botões Dinâmicos do Cabeçalho</h2>
                <div class="mini" style="margin-bottom:12px">Configure os botões do topo do catálogo. É possível selecionar <strong>múltiplas categorias</strong> para cada botão (use Ctrl/Cmd para selecionar várias ou marque "Todas as categorias").</div>
                <div id="navButtonsContainer" style="display:flex; flex-direction:column; gap:12px"></div>
                <div class="toolbar" style="margin-top:14px">
                  <button class="btn small primary" id="addNavButtonBtn" type="button">+ Adicionar Botão de Navegação</button>
                </div>
              </div>
            </div>

            <!-- Coluna 2: Visual, Textos e Prazos -->
            <div class="grid" style="gap: 20px;">
              <!-- Card 3: Banner Destaque e Imagens -->
              <div class="card">
                <h2 style="margin-top:0">Banners & Carrossel</h2>
                <div style="margin-top:10px">
                  <label><strong>Banner Principal ("Feito especialmente para você")</strong></label>
                  <input class="input" id="cfgHeroBannerFile" type="file" accept="image/*" style="margin-top:4px">
                  <div class="mini" style="margin-top:4px">Substitui o bloco ilustrativo "Helena" no topo da Home.</div>
                  <div class="brand-preview" style="margin-top:8px">
                    <img id="cfgHeroBannerPreview" class="brand-preview-image hidden" alt="Prévia do banner hero" style="width:100%; max-height:140px; object-fit:cover; border-radius:10px;">
                    <div id="cfgHeroBannerEmpty" class="brand-preview-empty">Bloco ilustrativo padrão ativo ("Helena")</div>
                  </div>
                  <div class="toolbar" style="margin-top:8px"><button class="btn small danger" id="removeHeroBannerBtn" type="button">Restaurar Ilustração Padrão</button></div>
                </div>

                <hr style="border:0; border-top:1px solid var(--line); margin:16px 0">

                <div>
                  <label><strong>Carrossel de Banners / Promoções</strong></label>
                  <input class="input" id="cfgBannerImagesFile" type="file" accept="image/*" multiple style="margin-top:4px">
                  <div class="mini" style="margin-top:4px">Imagens horizontais para avisos e ofertas do catálogo.</div>
                  <div id="cfgBannerImagesPreview" class="banner-admin-preview" style="margin-top:8px"></div>
                  <div class="toolbar" style="margin-top:8px">
                    <button class="btn small" id="clearNewBannerImagesBtn" type="button">Limpar novas imagens</button>
                  </div>
                </div>
              </div>

              <!-- Card 4: Textos Customizáveis da Página Inicial -->
              <div class="card">
                <h2 style="margin-top:0">Textos da Página Inicial (Topo & Queridinhos)</h2>
                <div class="mini" style="margin-bottom:14px">Altere os títulos, subtítulos e chamadas que aparecem no topo da loja e na seção de destaques.</div>
                
                <div style="font-weight:bold; font-size:13px; color:var(--ink); margin-bottom:8px; border-bottom:1px solid var(--line); padding-bottom:4px;">1. Banner de Entrada (Topo da Loja)</div>
                <div class="grid grid-2" style="margin-bottom:16px;">
                  <div>
                    <label>Selo / Pré-título (Caixa Alta)</label>
                    <input class="input" id="cfgHeroTitleEyebrow" placeholder="Ex: FEITO ESPECIALMENTE PARA VOCÊ">
                    <div class="mini" style="margin-top:2px; font-size:10px">Texto pequeno em rosa acima do título principal.</div>
                  </div>
                  <div>
                    <label>Título Principal (Linha 1)</label>
                    <input class="input" id="cfgHeroTitleMain" placeholder="Ex: Pequenos detalhes.">
                    <div class="mini" style="margin-top:2px; font-size:10px">Primeira parte em destaque Georgia escuro.</div>
                  </div>
                  <div>
                    <label>Título em Destaque (Linha 2 - Rosa)</label>
                    <input class="input" id="cfgHeroTitleHighlight" placeholder="Ex: Grandes memórias.">
                    <div class="mini" style="margin-top:2px; font-size:10px">Palavras em itálico com a cor tema rosa.</div>
                  </div>
                  <div>
                    <label>Descrição / Parágrafo do Topo</label>
                    <input class="input" id="cfgHeroSubtitle" placeholder="Ex: Enxoval de bebê e artigos para volta às aulas...">
                    <div class="mini" style="margin-top:2px; font-size:10px">Texto explicativo abaixo do título do topo.</div>
                  </div>
                </div>

                <div style="font-weight:bold; font-size:13px; color:var(--ink); margin-bottom:8px; border-bottom:1px solid var(--line); padding-bottom:4px;">2. Seção "Os Queridinhos" (Produtos em Destaque)</div>
                <div class="grid grid-2">
                  <div>
                    <label>Selo da Seção (Caixa Alta)</label>
                    <input class="input" id="cfgFeaturedEyebrow" placeholder="Ex: OS QUERIDINHOS">
                    <div class="mini" style="margin-top:2px; font-size:10px">Texto em caixa alta acima do título dos produtos.</div>
                  </div>
                  <div>
                    <label>Título da Seção de Produtos</label>
                    <input class="input" id="cfgFeaturedTitle" placeholder="Ex: Feitos para a rotina real">
                    <div class="mini" style="margin-top:2px; font-size:10px">Título principal exibido logo acima da grade de produtos.</div>
                  </div>
                </div>
              </div>

              <!-- Card 5: Prazo de Entrega & Ação de Salvar -->
              <div class="card">
                <h2 style="margin-top:0">Prazo de Entrega</h2>
                <div class="mini" style="margin-bottom:10px">Configure o prazo padrão em <strong>dias úteis</strong> ignorando fins de semana.</div>
                <div style="display:flex; gap:10px; align-items:center">
                  <input class="input" id="deliveryLeadDays" type="number" min="1" step="1" style="max-width:140px">
                  <button class="btn primary small" id="saveDeliveryLeadDaysBtn">Salvar apenas prazo</button>
                </div>
                <div id="deliveryStatus" class="status mini" style="margin-top:6px">Prazo padrão atualizado.</div>
              </div>

              <!-- Botão Principal de Salvar Configurações -->
              <div class="card" style="background: var(--soft); text-align:center;">
                <button class="btn success" id="saveConfigBtn" style="width:100%; padding:14px; font-size:16px; font-weight:bold;">💾 Salvar Todas as Configurações</button>
                <div id="configStatus" class="status" style="margin-top:10px">Altere as configurações acima e clique em salvar.</div>
              </div>
            </div>
          </div>
        </section>
      </section>
    </div>
  </div>
  `
}

function setStatus(elementId: string, message: string, type: 'ok' | 'warn' | 'error' | '' = '') {
  const el = qs<HTMLDivElement>(elementId)
  el.textContent = message
  el.className = `status ${type}`.trim()
}

function showApp() {
  qs('authView').classList.add('hidden')
  qs('appView').classList.remove('hidden')
  qs('btnLogout').classList.remove('hidden')
}

function showAuth() {
  if (state.orderPollingTimer !== null) {
    window.clearInterval(state.orderPollingTimer)
    state.orderPollingTimer = null
  }
  qs('authView').classList.remove('hidden')
  qs('appView').classList.add('hidden')
  qs('btnLogout').classList.add('hidden')
}

function setView(view: string) {
  document.querySelectorAll<HTMLElement>('#appView .view').forEach((section) => section.classList.add('hidden'))
  qs(view).classList.remove('hidden')
  document.querySelectorAll<HTMLElement>('#navBar button').forEach((button) => button.classList.toggle('active', button.dataset.view === view))
}

function roundUpToNextTen(value: number) {
  const n = Number(value || 0)
  if (n <= 0) return 0
  return Math.ceil(n / 10) * 10
}

function parsePercent(value: number | string | null | undefined) {
  if (typeof value === 'string') return Number(value.replace('%', '').replace(',', '.').trim()) || 0
  return Number(value || 0)
}

function extractSchoolName(item: OrderItem, order?: Order) {
  const direct = String(item.school_name || '').trim()
  if (direct) return direct
  const fromOrder = String(order?.school_name || '').trim()
  if (fromOrder && !fromOrder.includes(',')) return fromOrder
  const personalization = String(item.personalizacao || '')
  const match = personalization.match(/Escola:\s*([^|]+)/i)
  return match ? match[1].trim() : ''
}

function findSchoolByName(name: string) {
  const target = normalizeText(name)
  if (!target) return null
  return state.schools.find((school) => {
    const schoolName = normalizeText(school.name)
    return schoolName === target || schoolName.includes(target) || target.includes(schoolName)
  }) || null
}

function getSchoolRepasseForItem(item: OrderItem, order?: Order) {
  const schoolName = extractSchoolName(item, order)
  const school = findSchoolByName(schoolName)
  const percentage = parsePercent(school?.percentage)
  const qty = Number(item.qtd || 0)
  const unitSale = Number(item.sale_price || 0)
  const roundedSalePrice = roundUpToNextTen(unitSale)
  const repasseUnit = roundedSalePrice * (percentage / 100)
  const repasseTotal = repasseUnit * qty
  return { schoolName, school, percentage, unitSale, roundedSalePrice, repasseUnit, repasseTotal, appliesRepasse: Boolean(school && percentage > 0) }
}

function formatCaptureMethodLabel(value?: string | null) {
  const method = String(value || '').trim().toLowerCase()
  if (!method) return 'Não informado'
  const labels: Record<string, string> = {
    credit_card: 'Cartão de Crédito',
    creditcard: 'Cartão de Crédito',
    card: 'Cartão de Crédito',
    debit_card: 'Cartão de Débito',
    debitcard: 'Cartão de Débito',
    pix: 'Pix',
    boleto: 'Boleto',
    bank_transfer: 'Transferência Bancária',
    transfer: 'Transferência Bancária',
    cash: 'Dinheiro',
    wallet: 'Carteira Digital'
  }
  return labels[method] || method.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

function getSelectedStatusFilters() {
  return Array.from(document.querySelectorAll<HTMLInputElement>('#reportStatusFilter input:checked')).map((input) => input.value)
}

function getStatusFilterGroups() {
  const selected = getSelectedStatusFilters()
  return {
    delivered: selected.filter((status) => status.startsWith('delivered_')),
    paid: selected.filter((status) => status.startsWith('paid_')),
  }
}

function orderMatchesStatusFilters(order: Order) {
  const groups = getStatusFilterGroups()
  const delivered = Boolean(order.delivered_at)
  const paid = Number(order.total_amount || 0) - Number(order.amount_paid || 0) <= 0.0001

  const deliveredOk = !groups.delivered.length || groups.delivered.some((status) => {
    if (status === 'delivered_yes') return delivered
    if (status === 'delivered_no') return !delivered
    return false
  })

  const paidOk = !groups.paid.length || groups.paid.some((status) => {
    if (status === 'paid_yes') return paid
    if (status === 'paid_no') return !paid
    return false
  })

  return deliveredOk && paidOk
}

function getFilteredOrders() {
  const start = qs<HTMLInputElement>('reportStartDate')?.value || ''
  const end = qs<HTMLInputElement>('reportEndDate')?.value || ''
  const schoolFilter = (qs<HTMLSelectElement>('reportSchoolFilter')?.value || '').trim().toLowerCase()

  return state.orders.filter((order) => {
    const orderDate = order.order_date || ''
    const items = Array.isArray(order.items) ? order.items : []
    const schoolNames = [order.school_name || '', ...items.map((item) => item.school_name || '')].join(' | ').toLowerCase()
    const dateOk = (!start || orderDate >= start) && (!end || orderDate <= end)
    const schoolOk = !schoolFilter || schoolNames.includes(schoolFilter)
    const statusOk = orderMatchesStatusFilters(order)
    const viewOk = orderMatchesViewMode(order)
    return dateOk && schoolOk && statusOk && viewOk
  })
}

function getVisibleItemsForOrder(order: Order) {
  const schoolFilter = (qs<HTMLSelectElement>('reportSchoolFilter')?.value || '').trim().toLowerCase()
  const items = Array.isArray(order.items) ? order.items : []
  if (!schoolFilter) return items
  return items.filter((item) => String(item.school_name || order.school_name || '').trim().toLowerCase() === schoolFilter)
}

function getProductCostForItem(item: OrderItem) {
  const byId = state.products.find((product) => String(product.id) === String(item.productId))
  if (byId) return Number(byId.cost || 0)
  const byName = state.products.find((product) => normalizeText(product.name) === normalizeText(item.nome || ''))
  if (byName) return Number(byName.cost || 0)
  return 0
}

function getProductRepasseFlagForItem(item: OrderItem) {
  const byId = state.products.find((product) => String(product.id) === String(item.productId))
  if (byId) return byId.has_school_repasse !== false
  const byName = state.products.find((product) => normalizeText(product.name) === normalizeText(item.nome || ''))
  if (byName) return byName.has_school_repasse !== false
  return true
}

function getRepasseEligibleItems(order: Order) {
  return getVisibleItemsForOrder(order).filter((item) => getProductRepasseFlagForItem(item))
}

function getVisibleRepasseForOrder(order: Order) {
  return getRepasseEligibleItems(order).reduce((sum, item) => sum + getSchoolRepasseForItem(item, order).repasseTotal, 0)
}

function getVisibleCostForOrder(order: Order) {
  return getVisibleItemsForOrder(order).reduce((sum, item) => sum + getProductCostForItem(item) * Number(item.qtd || 0), 0)
}

function getVisibleSubtotalForOrder(order: Order) {
  return getVisibleItemsForOrder(order).reduce((sum, item) => sum + Number(item.sale_price || 0) * Number(item.qtd || 0), 0)
}

function getBalanceDue(order: Order) {
  return Number(order.total_amount || 0) - Number(order.amount_paid || 0)
}

function isDelivered(order: Order) { return Boolean(order.delivered_at) }
function isPaid(order: Order) { return getBalanceDue(order) <= 0.0001 }
function isCancelled(order: Order) {
  return String(order.payment_status || order.fulfillment_status || '').toLowerCase() === 'cancelled'
}

function getArchiveReferenceDate(order: Order) {
  return order.delivered_at || order.order_date || order.created_at?.slice(0, 10) || ''
}

function daysBetweenDates(startDate: string, endDate: string) {
  if (!startDate || !endDate) return 0
  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${endDate}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0
  return Math.floor((end.getTime() - start.getTime()) / 86400000)
}

function isArchivedOrder(order: Order) {
  if (!isDelivered(order) || !isPaid(order)) return false
  const referenceDate = getArchiveReferenceDate(order)
  return referenceDate ? daysBetweenDates(referenceDate, today()) > 30 : false
}

function getHistoryMonthFilter() {
  return qs<HTMLInputElement>('ordersHistoryMonth')?.value || ''
}

function orderMatchesViewMode(order: Order) {
  const archived = isArchivedOrder(order)
  if (state.ordersViewMode === 'active') return !archived
  if (!archived) return false
  const month = getHistoryMonthFilter()
  if (!month) return true
  return getArchiveReferenceDate(order).slice(0, 7) === month
}

function updateOrdersViewControls() {
  const activeBtn = document.getElementById('ordersActiveViewBtn')
  const historyBtn = document.getElementById('ordersHistoryViewBtn')
  const historyBox = document.getElementById('ordersHistoryFilterBox')
  const hint = document.getElementById('ordersViewHint')
  activeBtn?.classList.toggle('active', state.ordersViewMode === 'active')
  historyBtn?.classList.toggle('active', state.ordersViewMode === 'history')
  historyBox?.classList.toggle('hidden', state.ordersViewMode !== 'history')
  if (hint) {
    hint.textContent = state.ordersViewMode === 'active'
      ? 'Mostrando pendências e pedidos concluídos nos últimos 30 dias. Pedidos pagos e entregues há mais de 30 dias ficam no histórico.'
      : 'Mostrando apenas pedidos pagos e entregues há mais de 30 dias. Use o mês para consultar históricos anteriores.'
  }
}

function addBusinessDays(startDateStr: string, businessDays: number) {
  const date = new Date(`${startDateStr}T12:00:00`)
  let added = 0
  while (added < businessDays) {
    date.setDate(date.getDate() + 1)
    const day = date.getDay()
    if (day !== 0 && day !== 6) added++
  }
  return date.toISOString().slice(0, 10)
}

function getDeliveryLeadDays() {
  const value = Number(state.config.delivery_lead_days || 5)
  return value > 0 ? value : 5
}

function getOrderDueDate(order: Order) {
  const baseDate = order.order_date || order.created_at?.slice(0, 10)
  if (!baseDate) return ''
  return addBusinessDays(baseDate, getDeliveryLeadDays())
}

function isOrderOverdue(order: Order) {
  if (isDelivered(order)) return false
  const dueDate = getOrderDueDate(order)
  if (!dueDate) return false
  return dueDate < today()
}

async function saveDeliveryLeadDaysSetting() {
  const input = qs<HTMLInputElement>('deliveryLeadDays')
  const value = Math.max(1, Number(input.value || state.config.delivery_lead_days || 5))
  await AdminService.invoke('save-store-config', {
    id: 1,
    loja: state.config.loja,
    whatsapp: state.config.whatsapp,
    mensagem: state.config.mensagem,
    moeda: state.config.moeda,
    banner: state.config.banner,
    delivery_lead_days: value,
    updated_at: new Date().toISOString()
  })
  await loadData()
  input.value = String(getDeliveryLeadDays())
  setStatus('deliveryStatus', 'Prazo de entrega salvo com sucesso.', 'ok')
}

function populateReportSchoolFilter() {
  const select = qs<HTMLSelectElement>('reportSchoolFilter')
  if (!select) return
  const current = select.value
  select.innerHTML = '<option value="">Todas as escolas</option>' + state.schools.map((school) => `<option value="${escapeHtml(school.name)}">${escapeHtml(school.name)}</option>`).join('')
  if ([...select.options].some((option) => option.value === current)) select.value = current
}

function getReportRows(filteredOrders: Order[]) {
  const rows: Record<string, string | number>[] = []
  filteredOrders.forEach((order) => {
    getRepasseEligibleItems(order).forEach((item) => {
      const rep = getSchoolRepasseForItem(item, order)
      const subtotal = Number(item.sale_price || 0) * Number(item.qtd || 0)
      rows.push({
        Data: formatDateBR(order.order_date),
        Cliente: order.client_name || '',
        Telefone: order.phone || '',
        Email: order.email || '',
        Pagamento: order.payment_method || '',
        Produto: item.nome || '',
        Qtd: Number(item.qtd || 0),
        Escola: item.school_name || order.school_name || '',
        Criança: item.child_name || '',
        'Turma/Sala': item.classroom || '',
        'Venda original': Number(rep.unitSale || 0),
        'Venda un. considerada': Number(rep.roundedSalePrice || 0),
        'Subtotal item': subtotal,
        'Repasse %': Number(rep.percentage || 0),
        'Repasse item': Number(rep.repasseTotal || 0),
        'Tem repasse': rep.appliesRepasse ? 'Sim' : 'Não',
        'Total filtrado': Number(subtotal || 0),
        Obs: order.notes || ''
      })
    })
  })
  return rows
}

function exportFilteredOrdersExcel() {
  const filtered = getFilteredOrders()
  const rows = getReportRows(filtered)
  if (!rows.length) return window.alert('Não há pedidos no filtro selecionado.')
  const headers = Object.keys(rows[0])
  const csvCell = (value: string | number) => {
    const raw = String(value ?? '')
    // Prevent spreadsheet formula injection when opening an exported CSV.
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
    return `"${safe.replace(/"/g, '""')}"`
  }
  const csv = [headers.map(csvCell).join(';'), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(';'))].join('\r\n')
  const school = qs<HTMLSelectElement>('reportSchoolFilter')?.value?.trim() || 'todas-escolas'
  const start = qs<HTMLInputElement>('reportStartDate')?.value || 'inicio'
  const end = qs<HTMLInputElement>('reportEndDate')?.value || 'fim'
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `relatorio-pedidos-${school}-${start}-${end}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

function exportFilteredOrdersPdf() {
  const filtered = getFilteredOrders()
  const rows = getReportRows(filtered)
  if (!rows.length) return window.alert('Não há pedidos no filtro selecionado.')

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const school = qs<HTMLSelectElement>('reportSchoolFilter')?.value?.trim() || 'Todas as escolas'
  const start = formatDateRangeLabel(qs<HTMLInputElement>('reportStartDate')?.value, 'Início')
  const end = formatDateRangeLabel(qs<HTMLInputElement>('reportEndDate')?.value, 'Fim')
  const totalRepasse = filtered.reduce((sum, order) => sum + getVisibleRepasseForOrder(order), 0)

  doc.setFontSize(14)
  doc.text('Relatório de pedidos', 14, 14)
  doc.setFontSize(10)
  doc.text(`Período: ${start} até ${end}`, 14, 21)
  doc.text(`Escola: ${school}`, 14, 27)
  doc.text(`Repasse total: ${currency(totalRepasse, state.config.moeda)}`, 14, 33)

  const body = rows.map((row) => [
    String(row.Data || ''),
    String(row.Cliente || ''),
    String(row.Produto || ''),
    String(row.Qtd || ''),
    String(row.Escola || ''),
    String(row.Criança || ''),
    String(row['Turma/Sala'] || ''),
    currency(Number(row['Venda un. considerada'] || 0), state.config.moeda),
    currency(Number(row['Subtotal item'] || 0), state.config.moeda),
    `${Number(row['Repasse %'] || 0)}%`,
    currency(Number(row['Repasse item'] || 0), state.config.moeda),
    String(row.Pagamento || '')
  ])

  autoTable(doc, {
    startY: 38,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak', valign: 'middle', lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: [52, 132, 189], textColor: 255, fontStyle: 'bold', halign: 'left' },
    alternateRowStyles: { fillColor: [245, 245, 245] },
    head: [['Data','Cliente','Produto','Qtd','Escola','Criança','Turma/Sala','Venda un.','Subtotal','Repasse %','Repasse','Pagamento']],
    body,
    margin: { left: 8, right: 8 },
    didDrawPage(data) {
      const pageCount = doc.getNumberOfPages()
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      doc.setFontSize(8)
      doc.text(`Página ${data.pageNumber} de ${pageCount}`, pageWidth - 28, pageHeight - 6)
    }
  })

  const safeSchool = school.toLowerCase().replace(/[^a-z0-9]+/gi, '-')
  const safeStart = start.replace(/\//g, '-')
  const safeEnd = end.replace(/\//g, '-')
  doc.save(`relatorio-pedidos-${safeSchool}-${safeStart}-${safeEnd}.pdf`)
}

function getOrderFinancials(order: Order) {
  const items = Array.isArray(order.items) ? order.items : []
  const subtotal = Number(order.total_amount || 0) || items.reduce((sum, item) => sum + Number(item.sale_price || 0) * Number(item.qtd || 0), 0)
  const cost = items.reduce((sum, item) => sum + getProductCostForItem(item) * Number(item.qtd || 0), 0)
  const repasse = items
    .filter((item) => getProductRepasseFlagForItem(item))
    .reduce((sum, item) => sum + getSchoolRepasseForItem(item, order).repasseTotal, 0)
  const profit = subtotal - cost - repasse
  return { subtotal, cost, repasse, profit }
}

function getMonthKey(value?: string | null) {
  const raw = value || ''
  if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7)
  const date = raw ? new Date(raw) : new Date()
  if (Number.isNaN(date.getTime())) return today().slice(0, 7)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function getMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  return new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' }).format(new Date(year, month - 1, 1)).replace('.', '')
}

function getLastMonthKeys(count = 6) {
  const now = new Date()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}

function renderTrendChart(months: { label: string; revenue: number; profit: number }[]) {
  const max = Math.max(1, ...months.flatMap((item) => [item.revenue, Math.max(0, item.profit)]))
  const bars = months.map((item) => {
    const revenueHeight = Math.max(4, Math.round((item.revenue / max) * 180))
    const profitHeight = Math.max(4, Math.round((Math.max(0, item.profit) / max) * 180))
    return `
      <div class="dashboard-bar-group" title="${escapeHtml(item.label)}">
        <div class="dashboard-bars">
          <span class="dashboard-bar revenue" style="height:${revenueHeight}px"></span>
          <span class="dashboard-bar profit" style="height:${profitHeight}px"></span>
        </div>
        <div class="dashboard-bar-label">${escapeHtml(item.label)}</div>
        <div class="dashboard-bar-value">${currency(item.revenue, state.config.moeda)}</div>
      </div>
    `
  }).join('')
  qs('dashboardTrendChart').innerHTML = bars || '<div class="mini">Sem dados para montar o gráfico.</div>'
}

function renderRanking(containerId: string, rows: { label: string; value: number; detail?: string; amount?: number }[], emptyMessage: string) {
  const container = qs(containerId)
  if (!rows.length) {
    container.innerHTML = `<div class="mini">${emptyMessage}</div>`
    return
  }
  const max = Math.max(1, ...rows.map((row) => row.value))
  container.innerHTML = rows.slice(0, 6).map((row, index) => `
    <div class="dashboard-rank-row">
      <div class="dashboard-rank-head">
        <strong>${index + 1}. ${escapeHtml(row.label)}</strong>
        <span>${row.amount != null ? currency(row.amount, state.config.moeda) : String(row.value)}</span>
      </div>
      <div class="dashboard-rank-track"><span style="width:${Math.max(5, (row.value / max) * 100)}%"></span></div>
      ${row.detail ? `<div class="mini">${escapeHtml(row.detail)}</div>` : ''}
    </div>
  `).join('')
}

function renderOperationalAlerts(activeOrders: Order[], overdueOrders: Order[], unpaidOrders: Order[], openDeliveryOrders: Order[]) {
  const rows = [
    { label: 'Pedidos atrasados', value: overdueOrders.length, tone: 'danger', detail: 'Entregas fora do prazo configurado' },
    { label: 'Aguardando pagamento', value: unpaidOrders.length, tone: 'warning', detail: 'Pedidos ainda não quitados' },
    { label: 'Aguardando entrega', value: openDeliveryOrders.length, tone: 'info', detail: 'Pedidos pagos ou em produção' },
    { label: 'Pedidos ativos', value: activeOrders.length, tone: 'success', detail: 'Fila operacional atual' },
  ]
  qs('dashboardOperationalList').innerHTML = rows.map((row) => `
    <div class="dashboard-alert ${row.tone}">
      <div><strong>${escapeHtml(row.label)}</strong><div class="mini">${escapeHtml(row.detail)}</div></div>
      <span>${row.value}</span>
    </div>
  `).join('')
}

function renderDashboard() {
  const orders = state.orders
  const financials = orders.map((order) => ({ order, ...getOrderFinancials(order) }))
  const revenue = financials.reduce((sum, item) => sum + item.subtotal, 0)
  const cost = financials.reduce((sum, item) => sum + item.cost, 0)
  const schoolRepasse = financials.reduce((sum, item) => sum + item.repasse, 0)
  const profit = financials.reduce((sum, item) => sum + item.profit, 0)
  const ticket = orders.length ? revenue / orders.length : 0
  const margin = revenue > 0 ? profit / revenue : 0

  const activeOrders = orders.filter((order) => !isArchivedOrder(order))
  const overdueOrders = orders.filter(isOrderOverdue)
  const unpaidOrders = orders.filter((order) => !isPaid(order))
  const openDeliveryOrders = orders.filter((order) => !isDelivered(order))

  qs('heroProdutos').textContent = String(state.products.length)
  qs('heroPedidos').textContent = String(orders.length)
  qs('heroReceita').textContent = currency(revenue, state.config.moeda)
  qs('heroLucro').textContent = currency(profit, state.config.moeda)
  qs('kpiReceita').textContent = currency(revenue, state.config.moeda)
  qs('kpiLucro').textContent = currency(profit, state.config.moeda)
  qs('kpiTicket').textContent = currency(ticket, state.config.moeda)
  qs('kpiMargem').textContent = `${(margin * 100).toFixed(1)}%`
  qs('kpiPedidosAtivos').textContent = String(activeOrders.length)
  qs('kpiPedidosAtrasados').textContent = String(overdueOrders.length)
  qs('dashboardRepasseBadge').textContent = `Repasse: ${currency(schoolRepasse, state.config.moeda)}`
  qs('dashboardUpdatedAt').textContent = `Atualizado em ${new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date())}`

  const monthKeys = getLastMonthKeys(6)
  const monthly = monthKeys.map((month) => {
    const monthOrders = financials.filter(({ order }) => getMonthKey(order.order_date || order.created_at) === month)
    return {
      label: getMonthLabel(month),
      revenue: monthOrders.reduce((sum, item) => sum + item.subtotal, 0),
      profit: monthOrders.reduce((sum, item) => sum + item.profit, 0),
    }
  })
  renderTrendChart(monthly)

  const productMap = new Map<string, { label: string; qty: number; amount: number; profit: number }>()
  orders.forEach((order) => {
    order.items.forEach((item) => {
      const key = normalizeText(item.nome || item.productId || 'Produto') || String(item.productId || 'produto')
      const current = productMap.get(key) || { label: item.nome || 'Produto', qty: 0, amount: 0, profit: 0 }
      const subtotal = Number(item.sale_price || 0) * Number(item.qtd || 0)
      const itemCost = getProductCostForItem(item) * Number(item.qtd || 0)
      const itemRepasse = getProductRepasseFlagForItem(item) ? getSchoolRepasseForItem(item, order).repasseTotal : 0
      current.qty += Number(item.qtd || 0)
      current.amount += subtotal
      current.profit += subtotal - itemCost - itemRepasse
      productMap.set(key, current)
    })
  })
  renderRanking('dashboardProductRanking', Array.from(productMap.values()).sort((a, b) => b.qty - a.qty).map((row) => ({ label: row.label, value: row.qty, amount: row.amount, detail: `${row.qty} un. vendidas • lucro ${currency(row.profit, state.config.moeda)}` })), 'Nenhum produto vendido ainda.')

  const schoolMap = new Map<string, { label: string; revenue: number; repasse: number; profit: number }>()
  orders.forEach((order) => {
    order.items.forEach((item) => {
      const schoolName = extractSchoolName(item, order) || 'Sem escola'
      const current = schoolMap.get(schoolName) || { label: schoolName, revenue: 0, repasse: 0, profit: 0 }
      const subtotal = Number(item.sale_price || 0) * Number(item.qtd || 0)
      const repasse = getProductRepasseFlagForItem(item) ? getSchoolRepasseForItem(item, order).repasseTotal : 0
      const itemCost = getProductCostForItem(item) * Number(item.qtd || 0)
      current.revenue += subtotal
      current.repasse += repasse
      current.profit += subtotal - itemCost - repasse
      schoolMap.set(schoolName, current)
    })
  })
  renderRanking('dashboardSchoolRanking', Array.from(schoolMap.values()).sort((a, b) => b.revenue - a.revenue).map((row) => ({ label: row.label, value: row.revenue, amount: row.revenue, detail: `Repasse ${currency(row.repasse, state.config.moeda)} • lucro ${currency(row.profit, state.config.moeda)}` })), 'Nenhuma escola com venda ainda.')

  const paymentMap = new Map<string, { label: string; count: number; amount: number }>()
  orders.forEach((order) => {
    const name = order.payment_method || 'Não informado'
    const current = paymentMap.get(name) || { label: name, count: 0, amount: 0 }
    current.count += 1
    current.amount += Number(order.total_amount || 0)
    paymentMap.set(name, current)
  })
  renderRanking('dashboardPaymentBreakdown', Array.from(paymentMap.values()).sort((a, b) => b.amount - a.amount).map((row) => ({ label: row.label, value: row.amount, amount: row.amount, detail: `${row.count} pedido(s)` })), 'Nenhuma forma de pagamento usada ainda.')

  renderOperationalAlerts(activeOrders, overdueOrders, unpaidOrders, openDeliveryOrders)
}

function updateBulkCategoryOptions() {
  const select = qs<HTMLSelectElement>('bulkCategorySelect')
  if (!select) return
  const current = select.value
  const categories = Array.from(new Set(state.products.map((p) => p.category?.trim()).filter(Boolean))).sort()
  const hasUncategorized = state.products.some((p) => !p.category || !p.category.trim())

  let html = '<option value="">Selecione uma categoria</option>'
  html += '<option value="__ALL__">-- TODAS AS CATEGORIAS --</option>'
  if (hasUncategorized) {
    html += '<option value="__NONE__">-- Sem categoria definida --</option>'
  }
  categories.forEach((cat) => {
    html += `<option value="${escapeHtml(cat || '')}">${escapeHtml(cat || '')}</option>`
  })
  select.innerHTML = html
  if ([...select.options].some((opt) => opt.value === current)) select.value = current
}

function getKitAdminDescription(product: Product) {
  if (!product.is_kit) return escapeHtml(product.sku || '')
  if (product.kit_items?.length) return `Kit · ${product.kit_items.map((item) => `${item.quantity}× ${escapeHtml(state.products.find((part) => part.id === item.product_id)?.name || 'Produto indisponível')}`).join(', ')}`
  const count = new Set((product.label_themes || []).map((theme) => theme.pair_id).filter(Boolean)).size
  return `Kit de etiquetas · ${count} ${count === 1 ? 'par' : 'pares'}`
}

function renderProducts() {
  updateBulkCategoryOptions()
  const search = qs<HTMLInputElement>('buscaProduto').value.trim().toLowerCase()
  const rows = state.products.filter((product) => [product.name, product.category || '', product.collection || '', product.sku || ''].join(' ').toLowerCase().includes(search))
  qs('productsTable').innerHTML = rows.length ? rows.map((product) => {
    const margin = product.sale_price ? (Number(product.sale_price) - Number(product.cost || 0)) / Number(product.sale_price) : 0
    return `
      <tr>
        <td>${product.image_url ? `<img class="thumb" src="${product.image_url}" alt="${escapeHtml(product.name)}">` : '—'}</td>
        <td><strong>${escapeHtml(product.name)}</strong><div class="mini">${getKitAdminDescription(product)}</div></td>
        <td>${escapeHtml(product.category || '')}</td>
        <td>${escapeHtml(product.collection || '')}</td>
        <td>${currency(product.sale_price, state.config.moeda)}</td>
        <td>${currency(product.cost, state.config.moeda)}</td>
        <td>${(margin * 100).toFixed(1)}%</td>
        <td>${product.requires_school !== false ? 'Escolar' : 'Venda comum'}</td>
        <td>${product.has_sizes ? 'P / M / G' : 'Não'}</td>
        <td>${product.is_kit ? product.kit_items?.length ? 'Componentes' : 'Pares de etiquetas' : product.track_stock ? `${Math.max(0, Number(product.stock_quantity || 0))} un.` : 'Ilimitado'}</td>
        <td>${product.requires_school !== false ? (product.has_school_repasse !== false ? 'Sim' : 'Não') : 'Não se aplica'}</td>
        <td>${product.active ? 'Sim' : 'Não'}</td>
        <td><div class="toolbar"><button class="btn small" data-role="edit-product" data-id="${product.id}">Editar</button><button class="btn small" data-role="duplicate-product" data-id="${product.id}">Duplicar</button><button class="btn danger small" data-role="delete-product" data-id="${product.id}">Excluir</button></div></td>
      </tr>
    `
  }).join('') : '<tr><td colspan="13">Nenhum produto cadastrado.</td></tr>'
}

async function applyBulkPriceAdjustment() {
  const categorySelect = qs<HTMLSelectElement>('bulkCategorySelect')
  const typeSelect = qs<HTMLSelectElement>('bulkAdjustmentType')
  const valueInput = qs<HTMLInputElement>('bulkAdjustmentValue')
  const roundingSelect = qs<HTMLSelectElement>('bulkRoundingMode')

  const category = categorySelect.value
  const type = typeSelect.value
  const rawValue = valueInput.value
  const roundMode = roundingSelect.value

  if (!category) {
    setStatus('bulkPriceStatus', 'Por favor, selecione uma categoria.', 'error')
    return
  }

  const numericValue = Number(rawValue)
  if (isNaN(numericValue) || numericValue <= 0) {
    setStatus('bulkPriceStatus', 'Informe um valor maior que zero para o reajuste.', 'error')
    return
  }

  const catLabel = category === '__ALL__' ? 'TODOS OS PRODUTOS' : category === '__NONE__' ? 'Sem categoria' : `categoria "${category}"`
  const confirmMsg = `Deseja realmente aplicar a alteração de preços em massa em ${catLabel}? Essa ação atualizará os preços imediatamente.`
  if (!window.confirm(confirmMsg)) return

  setStatus('bulkPriceStatus', 'Aplicando reajuste de preços em massa...', 'warn')

  try {
    const result = await AdminService.invoke<{ updated: number; message: string }>('bulk-update-category-prices', {
      category,
      type,
      value: numericValue,
      round_mode: roundMode
    })

    await loadData()
    valueInput.value = ''
    setStatus('bulkPriceStatus', result.message || 'Preços atualizados com sucesso!', 'ok')
  } catch (error) {
    setStatus('bulkPriceStatus', error instanceof Error ? error.message : 'Erro ao aplicar reajuste de preços em massa.', 'error')
  }
}

function renderSchools() {
  qs('schoolsTable').innerHTML = state.schools.length ? state.schools.map((school) => `
    <tr>
      <td>${escapeHtml(school.name)}</td>
      <td>${school.percentage.toFixed(2)}%</td>
      <td>${school.active ? 'Sim' : 'Não'}</td>
      <td><div class="toolbar"><button class="btn small" data-role="edit-school" data-id="${school.id}">Editar</button><button class="btn danger small" data-role="delete-school" data-id="${school.id}">Excluir</button></div></td>
    </tr>
  `).join('') : '<tr><td colspan="4">Nenhuma escola cadastrada.</td></tr>'
}

function renderPaymentMethods() {
  qs('paymentMethodsTable').innerHTML = state.paymentMethods.length ? state.paymentMethods.map((method) => `
    <tr>
      <td><strong>${escapeHtml(method.name)}</strong><div class="mini">${escapeHtml(method.description || '')}</div></td>
      <td>${currency(method.extra_fee, state.config.moeda)}</td>
      <td>${method.active ? 'Sim' : 'Não'}</td>
      <td>
        <div class="toolbar" style="gap:8px; flex-wrap:wrap;">
          <button class="btn small" data-role="edit-payment" data-id="${method.id}">Editar</button>
          <button class="btn danger small" data-role="delete-payment" data-id="${method.id}">Excluir</button>
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="4">Nenhuma forma de pagamento cadastrada.</td></tr>'
}

function renderOrders() {
  updateOrdersViewControls()
  const tbody = qs<HTMLTableSectionElement>('ordersTable')
  const filteredOrders = getFilteredOrders().sort((a, b) => {
    const aOverdue = isOrderOverdue(a) ? 1 : 0
    const bOverdue = isOrderOverdue(b) ? 1 : 0
    if (aOverdue !== bOverdue) return bOverdue - aOverdue
    return (a.order_date || '').localeCompare(b.order_date || '')
  })
  const activeTotal = state.orders.filter((order) => !isArchivedOrder(order)).length
  const historyTotal = state.orders.filter((order) => isArchivedOrder(order)).length
  const totalContext = state.ordersViewMode === 'active' ? activeTotal : historyTotal
  qs('ordersCount').textContent = `${filteredOrders.length} de ${totalContext} pedido(s)`
  qs('reportRepasseTotal').textContent = `Repasse: ${currency(filteredOrders.reduce((sum, order) => sum + getVisibleRepasseForOrder(order), 0), state.config.moeda)}`
  qs('ordersDeliveredCount').textContent = `Entregues: ${filteredOrders.filter(isDelivered).length}`

  if (!filteredOrders.length) {
    tbody.innerHTML = `<tr><td colspan="9">Nenhum pedido ${state.ordersViewMode === 'history' ? 'no histórico' : 'ativo'} encontrado no filtro selecionado.</td></tr>`
    return
  }

  const itemDetailsHtml = (order: Order) => {
    const items = getVisibleItemsForOrder(order)
    if (!items.length) return '<div class="mini">Sem itens</div>'

    return items.map((item, index) => {
      const schoolName = extractSchoolName(item, order) || '—'
      const personalization = String(item.personalizacao || '').trim()
      return `
        <div class="item-block" style="${index < items.length - 1 ? 'border-bottom:1px solid #e5e7eb;' : ''}">
          <div><strong>${item.qtd || 0}x ${escapeHtml(item.nome || '')}${item.size ? ` • Tam. ${escapeHtml(item.size)}` : ''}</strong></div>
          <div class="mini" style="margin-top:4px"><strong>Escola:</strong> ${escapeHtml(schoolName)}</div>
          <div class="mini"><strong>Criança:</strong></div><div class="child-highlight">${escapeHtml(item.child_name || '—')}</div>
          <div class="mini"><strong>Turma/Sala:</strong> ${escapeHtml(item.classroom || '—')}</div>
          ${personalization ? `<div class="mini" style="margin-top:6px"><strong>Personalização:</strong> ${escapeHtml(personalization)}</div>` : '<div class="mini" style="margin-top:6px"><strong>Personalização:</strong> —</div>'}
        </div>
      `
    }).join('')
  }

  tbody.innerHTML = filteredOrders.map((order) => {
    const contact = [order.phone ? `<div>${escapeHtml(order.phone)}</div>` : '', order.email ? `<div class="mini">${escapeHtml(order.email || '')}</div>` : ''].join('') || '—'
    const subtotal = getVisibleSubtotalForOrder(order)
    const cost = getVisibleCostForOrder(order)
    const repasseTotal = getVisibleRepasseForOrder(order)
    const profit = subtotal - cost - repasseTotal
    const dueDate = getOrderDueDate(order)
    const overdue = isOrderOverdue(order)
    const cancelled = isCancelled(order)
    const rowClass = overdue ? 'order-row-overdue' : (isPaid(order) && isDelivered(order) ? 'order-row-paid' : 'order-row-pending')
    const archived = isArchivedOrder(order)
    const priority = archived
      ? `<span class="priority-badge priority-history">Histórico • ${escapeHtml(formatDateBR(getArchiveReferenceDate(order)))}</span>`
      : overdue
        ? `<span class="priority-badge priority-overdue">Atrasado • venc. ${escapeHtml(formatDateBR(dueDate))}</span>`
        : `<span class="priority-badge priority-ok">Prazo ${escapeHtml(dueDate ? formatDateBR(dueDate) : '—')}</span>`
    return `
      <tr class="${rowClass}">
        <td><strong>${escapeHtml(order.client_name)}</strong><div style="margin-top:6px">${priority}</div><div class="mini" style="margin-top:6px">${escapeHtml(order.school_name || '')}</div>${cancelled ? '<div class="mini" style="margin-top:6px; color: var(--danger, #c62828); font-weight: 700;">Cancelado</div>' : ''}</td>
        <td>${contact}</td>
        <td>${escapeHtml(formatDateBR(order.order_date))}</td>
        <td>${cancelled ? '<span class="priority-badge priority-history">Cancelado</span>' : escapeHtml(formatCaptureMethodLabel(order.capture_method || order.payment_method))}</td>
        <td>${itemDetailsHtml(order)}</td>
        <td>${currency(subtotal, state.config.moeda)}<div class="mini">Lucro: ${currency(profit, state.config.moeda)}</div><div class="mini">Custo: ${currency(cost, state.config.moeda)}</div><div class="mini">Repasse: ${currency(repasseTotal, state.config.moeda)}</div></td>
        <td><input type="checkbox" data-role="toggle-delivered" data-id="${order.id}" ${order.delivered_at ? 'checked' : ''} ${cancelled ? 'disabled title="Pedido cancelado"' : ''}></td>
        <td><input type="checkbox" data-role="toggle-paid" data-id="${order.id}" ${order.amount_paid >= order.total_amount ? 'checked' : ''} ${cancelled ? 'disabled title="Pedido cancelado"' : ''}></td>
        <td><div class="toolbar" style="gap:8px;flex-wrap:nowrap"><button class="btn small" data-role="edit-order" data-id="${order.id}">Editar</button><button class="btn danger small" data-role="delete-order" data-id="${order.id}">Excluir</button></div></td>
      </tr>
    `
  }).join('')
}

function getManualProductOptions(selectedId = '') {
  const options = state.products.filter((item) => item.active !== false)
  return `<option value="">Selecione</option>` + options.map((product) => `<option value="${product.id}" ${product.id === selectedId ? 'selected' : ''}>${escapeHtml(product.name)}</option>`).join('')
}

function getManualSchoolOptions(selectedName = '') {
  return `<option value="">Selecione</option>` + state.schools.filter((item) => item.active !== false).map((school) => `<option value="${escapeHtml(school.name)}" ${school.name === selectedName ? 'selected' : ''}>${escapeHtml(school.name)}</option>`).join('')
}


function refreshManualOrderSelectOptions() {
  document.querySelectorAll<HTMLSelectElement>('#manualOrderItemsTable .manual-product-select').forEach((select) => {
    const current = select.value
    select.innerHTML = getManualProductOptions(current)
  })
  document.querySelectorAll<HTMLSelectElement>('#manualOrderItemsTable .manual-school-select').forEach((select) => {
    const current = select.value
    select.innerHTML = getManualSchoolOptions(current)
  })
}

function getSizeOptions(selected = '') {
  return '<option value="">Sem tamanho</option>' + ['P', 'M', 'G'].map((size) => `<option value="${size}" ${size === selected ? 'selected' : ''}>${size}</option>`).join('')
}

function updateManualSizeSelect(rowId: string, productId: string, selected = '') {
  const product = state.products.find((item) => item.id === productId)
  const select = document.querySelector<HTMLSelectElement>(`.manual-size-select[data-row-id="${rowId}"]`)
  if (!select) return
  if (product?.has_sizes) {
    select.disabled = false
    select.innerHTML = getSizeOptions(selected)
  } else {
    select.disabled = true
    select.innerHTML = '<option value="">Não se aplica</option>'
  }
}

function addManualOrderItemRow(defaults?: Partial<OrderItem>) {
  state.manualOrderRowCounter += 1
  const rowId = `manual-row-${state.manualOrderRowCounter}`
  const tbody = qs<HTMLTableSectionElement>('manualOrderItemsTable')
  tbody.insertAdjacentHTML('beforeend', `
    <tr data-manual-row-id="${rowId}">
      <td><select class="input manual-product-select" data-row-id="${rowId}">${getManualProductOptions(defaults?.productId || '')}</select></td>
      <td><select class="input manual-size-select" data-row-id="${rowId}"></select></td>
      <td><input class="input manual-qty-input" data-row-id="${rowId}" type="number" min="1" step="1" value="${Number(defaults?.qtd || 1)}"></td>
      <td><input class="input manual-sale-price-input" data-row-id="${rowId}" type="number" min="0" step="0.01" value="${Number(defaults?.sale_price || 0)}"></td>
      <td><select class="input manual-school-select" data-row-id="${rowId}">${getManualSchoolOptions(defaults?.school_name || '')}</select></td>
      <td><input class="input manual-child-input" data-row-id="${rowId}" value="${escapeHtml(defaults?.child_name || '')}"></td>
      <td><input class="input manual-classroom-input" data-row-id="${rowId}" value="${escapeHtml(defaults?.classroom || '')}"></td>
      <td><input class="input manual-personalizacao-input" data-row-id="${rowId}" value="${escapeHtml(defaults?.personalizacao || '')}" placeholder="Tema, cor, nome..."></td>
      <td>
        <div class="toolbar" style="gap:8px;flex-wrap:nowrap">
          <button class="btn primary small" type="button" data-role="add-manual-row" data-id="${rowId}">Adicionar</button>
          <button class="btn danger small" type="button" data-role="remove-manual-row" data-id="${rowId}">Remover</button>
        </div>
      </td>
    </tr>
  `)
  const productSelect = tbody.querySelector<HTMLSelectElement>(`select.manual-product-select[data-row-id="${rowId}"]`)
  if (productSelect) updateManualSizeSelect(rowId, productSelect.value, defaults?.size || '')
  if (productSelect && !defaults?.sale_price) {
    const product = state.products.find((item) => item.id === productSelect.value)
    const priceInput = tbody.querySelector<HTMLInputElement>(`input.manual-sale-price-input[data-row-id="${rowId}"]`)
    if (product && priceInput) priceInput.value = String(product.sale_price)
  }
  renderManualOrderTotals()
}

function clearManualOrderForm() {
  state.editingManualOrderId = null
  qs<HTMLInputElement>('manualClientName').value = ''
  qs<HTMLInputElement>('manualPhone').value = ''
  qs<HTMLInputElement>('manualEmail').value = ''
  qs<HTMLInputElement>('manualOrderDate').value = today()
  qs<HTMLInputElement>('manualNotes').value = ''
  renderManualOrderTotals()
  qs<HTMLTableSectionElement>('manualOrderItemsTable').innerHTML = ''
  addManualOrderItemRow()
  qs<HTMLButtonElement>('saveManualOrderBtn').textContent = 'Salvar pedido manual'
  const title = document.getElementById('manualOrderTitle')
  if (title) title.textContent = 'Inserção manual de pedido'
  setStatus('manualOrderStatus', 'Preencha os dados do cliente e adicione os itens do pedido.')
}

function toggleManualOrderForm(force?: boolean) {
  const card = qs<HTMLDivElement>('manualOrderCard')
  const shouldShow = typeof force === 'boolean' ? force : card.classList.contains('hidden')
  card.classList.toggle('hidden', !shouldShow)
  qs<HTMLButtonElement>('toggleManualOrderBtn').textContent = shouldShow ? (state.editingManualOrderId ? 'Fechar edição' : 'Fechar pedido manual') : 'Novo pedido manual'
  if (shouldShow) {
    if (!qs<HTMLTableSectionElement>('manualOrderItemsTable').children.length) clearManualOrderForm()
    refreshManualOrderSelectOptions()
  }
}

function getManualOrderItems(): OrderItem[] {
  const rows = [...document.querySelectorAll<HTMLTableRowElement>('#manualOrderItemsTable tr[data-manual-row-id]')]
  return rows.map((row) => {
    const rowId = row.dataset.manualRowId || ''
    const productId = row.querySelector<HTMLSelectElement>(`.manual-product-select[data-row-id="${rowId}"]`)?.value || ''
    const product = state.products.find((item) => item.id === productId)
    const size = row.querySelector<HTMLSelectElement>(`.manual-size-select[data-row-id="${rowId}"]`)?.value || ''
    const qty = Math.max(1, Number(row.querySelector<HTMLInputElement>(`.manual-qty-input[data-row-id="${rowId}"]`)?.value || 1))
    const salePrice = Number(row.querySelector<HTMLInputElement>(`.manual-sale-price-input[data-row-id="${rowId}"]`)?.value || product?.sale_price || 0)
    const schoolName = row.querySelector<HTMLSelectElement>(`.manual-school-select[data-row-id="${rowId}"]`)?.value || ''
    const childName = row.querySelector<HTMLInputElement>(`.manual-child-input[data-row-id="${rowId}"]`)?.value?.trim() || ''
    const classroom = row.querySelector<HTMLInputElement>(`.manual-classroom-input[data-row-id="${rowId}"]`)?.value?.trim() || ''
    const personalizationRaw = row.querySelector<HTMLInputElement>(`.manual-personalizacao-input[data-row-id="${rowId}"]`)?.value?.trim() || ''
    const personalizacao = [schoolName ? `Escola: ${schoolName}` : '', personalizationRaw].filter(Boolean).join(' | ')
    return {
      productId: productId || uuid(),
      nome: product?.name || 'Item manual',
      qtd: qty,
      sale_price: salePrice,
      size: size || null,
      personalizacao,
      school_name: schoolName,
      child_name: childName,
      classroom
    }
  }).filter((item) => item.nome && item.qtd > 0 && item.sale_price >= 0)
}

function renderManualOrderTotals() {
  const items = getManualOrderItems()
  const subtotal = items.reduce((sum, item) => sum + Number(item.sale_price || 0) * Number(item.qtd || 0), 0)
  qs('manualSubtotalPill').textContent = `Subtotal: ${currency(subtotal, state.config.moeda)}`
  qs('manualTotalPill').textContent = `Total: ${currency(subtotal, state.config.moeda)}`
}

async function saveManualOrder() {
  const items = getManualOrderItems()
  if (!items.length) {
    setStatus('manualOrderStatus', 'Adicione pelo menos um item ao pedido.', 'error')
    return
  }

  const client_name = qs<HTMLInputElement>('manualClientName').value.trim()
  const phone = qs<HTMLInputElement>('manualPhone').value.trim()
  if (!client_name || !phone) {
    setStatus('manualOrderStatus', 'Preencha nome e telefone do cliente.', 'error')
    return
  }

  const subtotal_amount = items.reduce((sum, item) => sum + Number(item.sale_price || 0) * Number(item.qtd || 0), 0)
  const schools = [...new Set(items.map((item) => item.school_name).filter(Boolean))]
  const children = [...new Set(items.map((item) => item.child_name).filter(Boolean))]
  const classrooms = [...new Set(items.map((item) => item.classroom).filter(Boolean))]

  const payload = {
    client_name,
    phone,
    email: qs<HTMLInputElement>('manualEmail').value.trim() || null,
    school_name: schools.join(', ') || null,
    child_name: children.join(', ') || null,
    classroom: classrooms.join(', ') || null,
    order_date: qs<HTMLInputElement>('manualOrderDate').value || today(),
    payment_method: null,
    notes: qs<HTMLInputElement>('manualNotes').value.trim() || null,
    subtotal_amount,
    extra_fee: 0,
    total_amount: subtotal_amount,
    items
  }

  const isEditing = Boolean(state.editingManualOrderId)
  setStatus('manualOrderStatus', isEditing ? 'Atualizando pedido...' : 'Salvando pedido manual...', 'warn')
  if (state.editingManualOrderId) {
    await AdminService.updateOrder(state.editingManualOrderId, payload)
  } else {
    await AdminService.invokePublic('create-order', payload)
  }
  await loadData()
  clearManualOrderForm()
  toggleManualOrderForm(false)
  setStatus('manualOrderStatus', isEditing ? 'Pedido atualizado com sucesso.' : 'Pedido manual salvo com sucesso.', 'ok')
}


function getEditablePersonalizacao(item: OrderItem) {
  return String(item.personalizacao || '').trim()
}

function editOrder(id: string) {
  const order = state.orders.find((item) => String(item.id) === String(id))
  if (!order) return

  state.editingManualOrderId = order.id
  qs<HTMLInputElement>('manualClientName').value = order.client_name || ''
  qs<HTMLInputElement>('manualPhone').value = order.phone || ''
  qs<HTMLInputElement>('manualEmail').value = order.email || ''
  qs<HTMLInputElement>('manualOrderDate').value = order.order_date || today()
  qs<HTMLInputElement>('manualNotes').value = order.notes || ''

  const tbody = qs<HTMLTableSectionElement>('manualOrderItemsTable')
  tbody.innerHTML = ''
  const items = Array.isArray(order.items) && order.items.length ? order.items : []
  items.forEach((item) => addManualOrderItemRow({
    productId: item.productId,
    qtd: item.qtd,
    sale_price: item.sale_price,
    school_name: item.school_name,
    child_name: item.child_name,
    classroom: item.classroom,
    size: item.size || '',
    personalizacao: getEditablePersonalizacao(item)
  }))
  if (!items.length) addManualOrderItemRow()

  qs<HTMLButtonElement>('saveManualOrderBtn').textContent = 'Atualizar pedido'
  const title = document.getElementById('manualOrderTitle')
  if (title) title.textContent = 'Editar pedido'
  setStatus('manualOrderStatus', `Editando pedido de ${order.client_name || 'cliente'}.`, 'warn')
  setView('pedidos')
  toggleManualOrderForm(true)
  renderManualOrderTotals()
  document.getElementById('manualOrderCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function fillConfig() {
  qs<HTMLInputElement>('cfgLoja').value = state.config.loja
  qs<HTMLInputElement>('cfgWhatsapp').value = state.config.whatsapp
  qs<HTMLInputElement>('cfgMsg').value = state.config.mensagem
  qs<HTMLInputElement>('cfgMoeda').value = state.config.moeda
  qs<HTMLTextAreaElement>('cfgBanner').value = state.config.banner
  qs<HTMLInputElement>('deliveryLeadDays').value = String(state.config.delivery_lead_days || 5)
  if (qs<HTMLInputElement>('cfgHeroTitleEyebrow')) qs<HTMLInputElement>('cfgHeroTitleEyebrow').value = state.config.hero_title_eyebrow || 'FEITO ESPECIALMENTE PARA VOCÊ'
  if (qs<HTMLInputElement>('cfgHeroTitleMain')) qs<HTMLInputElement>('cfgHeroTitleMain').value = state.config.hero_title_main || 'Pequenos detalhes.'
  if (qs<HTMLInputElement>('cfgHeroTitleHighlight')) qs<HTMLInputElement>('cfgHeroTitleHighlight').value = state.config.hero_title_highlight || 'Grandes memórias.'
  if (qs<HTMLInputElement>('cfgHeroSubtitle')) qs<HTMLInputElement>('cfgHeroSubtitle').value = state.config.hero_subtitle || 'Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.'
  if (qs<HTMLInputElement>('cfgFeaturedEyebrow')) qs<HTMLInputElement>('cfgFeaturedEyebrow').value = state.config.featured_eyebrow || 'OS QUERIDINHOS'
  if (qs<HTMLInputElement>('cfgFeaturedTitle')) qs<HTMLInputElement>('cfgFeaturedTitle').value = state.config.featured_title || 'Feitos para a rotina real'
  renderBranding()
  renderBannerImagesPreview()
}

function setImagePreview(imageId: string, emptyId: string, url?: string | null) {
  const image = qs<HTMLImageElement>(imageId)
  const empty = qs<HTMLDivElement>(emptyId)
  if (url) {
    image.src = url
    image.classList.remove('hidden')
    empty.classList.add('hidden')
  } else {
    image.removeAttribute('src')
    image.classList.add('hidden')
    empty.classList.remove('hidden')
  }
}


function getActiveBannerImages() {
  const savedImages = Array.isArray(state.config.banner_images) ? state.config.banner_images : []
  return savedImages.filter((url) => url && !state.bannerImagesToRemove.has(url))
}

function renderBannerImagesPreview() {
  const container = document.getElementById('cfgBannerImagesPreview') as HTMLDivElement | null
  if (!container) return
  const saved = Array.isArray(state.config.banner_images) ? state.config.banner_images : []
  const activeSaved = saved.filter((url) => url && !state.bannerImagesToRemove.has(url))
  const newFiles = state.currentBannerFiles || []

  const savedHtml = activeSaved.map((url, index) => `
    <div class="banner-admin-item">
      <img src="${escapeHtml(url)}" alt="Banner cadastrado ${index + 1}">
      <button type="button" class="btn danger small" data-role="remove-banner-image" data-url="${escapeHtml(url)}">Remover</button>
    </div>
  `).join('')

  const newHtml = newFiles.map((file, index) => `
    <div class="banner-admin-item new">
      <img src="${escapeHtml(URL.createObjectURL(file))}" alt="Novo banner ${index + 1}">
      <span class="tag">Novo</span>
    </div>
  `).join('')

  container.innerHTML = savedHtml + newHtml || '<div class="brand-preview-empty">Nenhuma imagem de banner cadastrada.</div>'
}

function applyFavicon(url?: string | null) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.href = url || '/icons/admin-icon-192.png'
}

function renderNavButtonsInputs() {
  const container = document.getElementById('navButtonsContainer')
  if (!container) return

  const navButtons = Array.isArray(state.config.nav_buttons) ? state.config.nav_buttons : []
  const availableCategories = [...new Set(state.products.map((p) => p.category || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  container.innerHTML = navButtons.map((btn, index) => {
    // Normalizar categorias selecionadas (pode vir como array ou string retrocompatível)
    const selectedCats = Array.isArray(btn.categories)
      ? btn.categories
      : (btn.category ? [btn.category] : [])

    const isAllSelected = selectedCats.length === 0

    return `
      <div class="nav-button-row" style="display:flex; gap:12px; align-items:start; background:var(--card); padding:14px; border-radius:10px; border:1px solid var(--line); box-shadow:0 2px 6px rgba(0,0,0,0.02)">
        <div style="flex:1">
          <label style="font-size:12px; font-weight:bold; color:var(--text)">Nome do Botão</label>
          <input class="input nav-btn-label" data-index="${index}" value="${escapeHtml(btn.label)}" placeholder="Ex: Enxoval do bebê" style="margin-top:4px">
        </div>
        <div style="flex:1.4">
          <label style="font-size:12px; font-weight:bold; color:var(--text)">Categorias Filtradas (Múltiplas)</label>
          <select class="input nav-btn-categories" data-index="${index}" multiple size="4" style="margin-top:4px; height: auto; min-height:85px">
            <option value="" ${isAllSelected ? 'selected' : ''}>-- Todas as Categorias --</option>
            ${availableCategories.map((cat) => `<option value="${escapeHtml(cat)}" ${selectedCats.includes(cat) ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
          </select>
          <div class="mini" style="margin-top:4px; font-size:10px">Segure Ctrl (ou Cmd) para selecionar mais de uma categoria.</div>
        </div>
        <button type="button" class="btn danger small" data-role="remove-nav-btn" data-index="${index}" style="margin-top:24px">Excluir</button>
      </div>
    `
  }).join('') || '<div class="brand-preview-empty">Nenhum botão de navegação configurado. Clique abaixo para adicionar.</div>'
}

function renderBranding() {
  const brandName = document.getElementById('brandNameAdmin')
  if (brandName) brandName.textContent = state.config.loja || 'Imagine Art'
  const container = document.getElementById('brandLogoAdmin')
  if (container) {
    if (state.config.logo_url) {
      container.innerHTML = `<img src="${escapeHtml(state.config.logo_url)}" alt="Logo" class="brand-logo-image" style="width:44px; height:44px; object-fit:cover; border-radius:50%; border:1px solid #e3b9bc">`
    } else {
      container.innerHTML = ''
    }
  }
  setImagePreview('cfgLogoPreview', 'cfgLogoEmpty', state.removeLogo ? null : state.config.logo_url)
  setImagePreview('cfgFaviconPreview', 'cfgFaviconEmpty', state.removeFavicon ? null : state.config.favicon_url)
  setImagePreview('cfgHeroBannerPreview', 'cfgHeroBannerEmpty', state.removeHeroBanner ? null : state.config.hero_banner_url)
  applyFavicon(state.removeFavicon ? null : state.config.favicon_url)
  renderNavButtonsInputs()
}


function updateProductStockFields() {
  const trackStock = qs<HTMLSelectElement>('pTrackStock').value === 'true'
  const wrapper = qs<HTMLDivElement>('pStockQuantityWrapper')
  wrapper.classList.toggle('hidden', !trackStock)
  if (!trackStock) qs<HTMLInputElement>('pStockQuantity').value = '0'
}

function isPairKitMode() {
  return qs<HTMLSelectElement>('pIsKit').value === 'true'
}

function updateKitFields() {
  const isKit = qs<HTMLSelectElement>('pIsKit').value === 'true'
  const pairKit = isPairKitMode()
  qs<HTMLButtonElement>('addLabelThemeBtn').classList.toggle('hidden', pairKit)
  qs<HTMLButtonElement>('importLabelThemeZipBtn').classList.toggle('hidden', pairKit)
  qs<HTMLButtonElement>('addLabelPairBtn').classList.toggle('hidden', !pairKit)
  qs<HTMLElement>('labelThemesHelp').textContent = pairKit
    ? 'Cadastre pares com o mesmo nome: uma etiqueta pequena e uma grande. Configure cada imagem separadamente.'
    : 'Exporte as páginas do Canva como PNG ou JPG e importe o ZIP gerado. Use imagens sem texto pronto; o contorno é configurado apenas na etiqueta grande.'
  qs<HTMLSelectElement>('pTrackStock').disabled = isKit
  if (isKit) {
    qs<HTMLSelectElement>('pTrackStock').value = 'false'
    updateProductStockFields()
  }
  renderLabelThemeDrafts()
}

function updateProductSchoolFields() {
  const requiresSchool = qs<HTMLSelectElement>('pRequiresSchool').value === 'true'
  const wrapper = qs<HTMLDivElement>('pHasSchoolRepasseWrapper')
  wrapper.classList.toggle('hidden', !requiresSchool)
  if (!requiresSchool) {
    qs<HTMLSelectElement>('pHasSchoolRepasse').value = 'false'
  }
}

function getExistingProductImageUrls(product: Product | null) {
  if (!product) return []
  const urls = [
    ...(product.image_url ? [product.image_url] : []),
    ...(Array.isArray(product.images) ? product.images : [])
  ].filter(Boolean)
  return [...new Set(urls)]
}

function syncProductImageFilesFromDrafts() {
  state.currentProductImagesFiles = state.currentProductImageDrafts
    .flatMap((draft) => draft.kind === 'new' && draft.file ? [draft.file] : [])
}

function addProductImageDrafts(files: File[]) {
  const drafts = files.map((file) => ({
    id: uuid(),
    kind: 'new' as const,
    url: URL.createObjectURL(file),
    file
  }))
  state.currentProductImageDrafts.push(...drafts)
  syncProductImageFilesFromDrafts()
  renderProductImagesPreviewDragDrop()
}

function moveProductImageDraft(id: string, direction: -1 | 1) {
  const index = state.currentProductImageDrafts.findIndex((draft) => draft.id === id)
  if (index < 0) return
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= state.currentProductImageDrafts.length) return
  const [draft] = state.currentProductImageDrafts.splice(index, 1)
  state.currentProductImageDrafts.splice(nextIndex, 0, draft)
  renderProductImagesPreviewDragDrop()
}

function reorderProductImageDraft(sourceId: string, targetId: string) {
  if (!sourceId || !targetId || sourceId === targetId) return
  const sourceIndex = state.currentProductImageDrafts.findIndex((draft) => draft.id === sourceId)
  const targetIndex = state.currentProductImageDrafts.findIndex((draft) => draft.id === targetId)
  if (sourceIndex < 0 || targetIndex < 0) return
  const [draft] = state.currentProductImageDrafts.splice(sourceIndex, 1)
  const insertIndex = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex
  state.currentProductImageDrafts.splice(insertIndex, 0, draft)
  renderProductImagesPreviewDragDrop()
}

function removeProductImageDraft(id: string) {
  const index = state.currentProductImageDrafts.findIndex((draft) => draft.id === id)
  if (index < 0) return
  const [draft] = state.currentProductImageDrafts.splice(index, 1)
  if (draft.kind === 'new') {
    URL.revokeObjectURL(draft.url)
  }
  syncProductImageFilesFromDrafts()
  renderProductImagesPreviewDragDrop()
}

function clearNewProductImageDrafts() {
  state.currentProductImageDrafts = state.currentProductImageDrafts.filter((draft) => {
    if (draft.kind === 'new') {
      URL.revokeObjectURL(draft.url)
      return false
    }
    return true
  })
  syncProductImageFilesFromDrafts()
  qs<HTMLInputElement>('pFoto').value = ''
  renderProductImagesPreviewDragDrop()
}

function resetProductImageDrafts() {
  state.currentProductImageDrafts.forEach((draft) => {
    if (draft.kind === 'new') URL.revokeObjectURL(draft.url)
  })
  state.currentProductImageDrafts = []
  state.currentProductImagesFiles = []
}

function resetLabelThemeDrafts(themes: Product['label_themes'] = []) {
  state.labelThemeDrafts.forEach((draft) => { if (draft.file) URL.revokeObjectURL(draft.url) })
  state.labelThemeDrafts = (Array.isArray(themes) ? themes : [])
    .filter((theme) => theme && typeof theme.name === 'string' && typeof theme.image_url === 'string')
    .map((theme) => {
      const firstBackground = theme.background_color || ''
      const secondBackground = theme.second_line_background_color === undefined ? firstBackground : theme.second_line_background_color || ''
      return {
        id: uuid(), pairId: theme.pair_id || null, pairSlot: theme.pair_slot, placement: theme.placement || theme.type, name: theme.name, url: theme.image_url,
        type: theme.type === 'caderno' ? 'caderno' as const : 'camiseta' as const,
        textColor: theme.text_color || theme.colors?.[0] || '#093E70',
        outlineColor: theme.outline_color || '#FFFFFF',
        backgroundColor: firstBackground || secondBackground,
        fontSize: typeof theme.font_size === 'number' && theme.font_size >= 1.5 && theme.font_size <= 12 ? theme.font_size : theme.type === 'caderno' ? 3.5 : 3,
        textPositions: normalizeLabelTextPositions(theme.text_positions)
      }
    })
  renderLabelThemeDrafts()
}

function addLabelThemeFiles(files: File[], archiveName = '') {
  for (const file of files) {
    const fileName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim()
    const baseName = /^\d+$/.test(fileName) && archiveName ? `${archiveName} ${fileName}` : fileName || 'Tema'
    const name = baseName
    state.labelThemeDrafts.push({ id: uuid(), pairId: null, name, url: URL.createObjectURL(file), type: 'camiseta', textColor: '#093E70', outlineColor: '#FFFFFF', backgroundColor: '', fontSize: 3, textPositions: null, file })
  }
  renderLabelThemeDrafts()
}

async function importLabelThemeZip(file: File) {
  if (file.size > 50 * 1024 * 1024) throw new Error('O ZIP deve ter no máximo 50 MB.')
  const buffer = await file.arrayBuffer()
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(new Uint8Array(buffer), (error, data) => error ? reject(error) : resolve(data))
  })
  const images = Object.entries(entries)
    .filter(([path]) => !path.startsWith('__MACOSX/') && /\.(png|jpe?g|webp)$/i.test(path))
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true }))
  if (!images.length) throw new Error('O ZIP não contém imagens PNG, JPG ou WebP.')
  if (images.length > 200) throw new Error('Importe no máximo 200 imagens por vez.')
  if (images.some(([, bytes]) => bytes.length > 10 * 1024 * 1024)) throw new Error('Cada imagem deve ter no máximo 10 MB.')
  if (images.reduce((total, [, bytes]) => total + bytes.length, 0) > 100 * 1024 * 1024) throw new Error('As imagens do ZIP devem somar no máximo 100 MB.')
  const files = images.map(([path, bytes]) => {
    const name = path.split('/').pop() || 'tema.png'
    const extension = name.split('.').pop()?.toLowerCase()
    const type = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg'
    return new File([new Uint8Array(bytes)], name, { type })
  })
  addLabelThemeFiles(files, file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ').trim())
  return files.length
}

function getPairDraftGroups() {
  const groups = new Map<string, { id: string; name: string; small?: LabelThemeDraft; large?: LabelThemeDraft }>()
  for (const draft of state.labelThemeDrafts) {
    if (!draft.pairId) continue
    const group = groups.get(draft.pairId) || { id: draft.pairId, name: draft.name }
    if (draft.pairSlot === 1 || (!draft.pairSlot && draft.type === 'camiseta')) group.small = draft
    else group.large = draft
    groups.set(draft.pairId, group)
  }
  return [...groups.values()]
}

function addLabelPairDraft() {
  const pairId = uuid()
  const name = `Tema ${getPairDraftGroups().length + 1}`
  for (const [index, type] of (['camiseta', 'caderno'] as const).entries()) {
    state.labelThemeDrafts.push({
      id: uuid(), pairId, pairSlot: (index + 1) as 1 | 2, placement: type, name, url: '', type, textColor: '#093E70', outlineColor: '#FFFFFF',
      backgroundColor: '', fontSize: type === 'caderno' ? 3.5 : 3, textPositions: null
    })
  }
  renderLabelThemeDrafts()
}

function renderThemeDraftRow(draft: LabelThemeDraft, paired: boolean) {
  return `
    <div class="label-theme-admin-row" data-theme-id="${draft.id}">
      ${draft.url ? `<img src="${escapeHtml(draft.url)}" alt="Prévia do tema ${escapeHtml(draft.name)}">` : '<span class="label-pair-image-empty">Sem imagem</span>'}
      ${paired ? `<label>Imagem da ${draft.pairSlot === 2 || (!draft.pairSlot && draft.type === 'caderno') ? '2ª' : '1ª'} etiqueta (${draft.type === 'camiseta' ? 'pequena' : 'grande'})<input class="input" type="file" accept="image/png,image/jpeg,image/webp" data-pair-image></label><label>Aplicar em<select class="input" data-pair-placement><option value="camiseta" ${draft.placement === 'camiseta' ? 'selected' : ''}>Camiseta</option><option value="caderno" ${draft.placement === 'caderno' ? 'selected' : ''}>Caderno</option></select></label>` : `<label>Nome do tema<input class="input" data-theme-name value="${escapeHtml(draft.name)}" placeholder="Ex.: Dragão"></label><label>Tipo da etiqueta<select class="input" data-theme-type aria-label="Tipo da etiqueta ${escapeHtml(draft.name)}"><option value="camiseta" ${draft.type === 'camiseta' ? 'selected' : ''}>Camiseta</option><option value="caderno" ${draft.type === 'caderno' ? 'selected' : ''}>Caderno (grande)</option></select></label>`}
      <label>Cor do texto<input class="input" data-theme-color value="${escapeHtml(draft.textColor)}" maxlength="7" placeholder="#093E70"></label>
      <label>Escolher cor<input type="color" data-theme-color-picker value="${/^#[0-9a-fA-F]{6}$/.test(draft.textColor) ? draft.textColor : '#093E70'}" aria-label="Escolher cor do texto para ${escapeHtml(draft.name)}"></label>
      ${draft.type === 'caderno' ? `<label>Cor do contorno<input class="input" data-theme-outline value="${escapeHtml(draft.outlineColor)}" maxlength="7" placeholder="#FFFFFF"></label><label>Escolher contorno<input type="color" data-theme-outline-picker value="${/^#[0-9a-fA-F]{6}$/.test(draft.outlineColor) ? draft.outlineColor : '#FFFFFF'}" aria-label="Escolher cor do contorno para ${escapeHtml(draft.name)}"></label>` : ''}
      <label>Tamanho da fonte (% da largura da prévia)<input class="input" type="number" data-theme-font-size min="1.5" max="12" step="0.1" value="${draft.fontSize}"></label>
      <button type="button" class="btn small" data-preview-theme="${draft.id}">Ver prévia ampliada</button>
      ${paired ? '' : `<button type="button" class="btn small danger" data-remove-theme="${draft.id}">Remover</button>`}
    </div>
  `
}

function renderLabelThemeDrafts() {
  const container = document.getElementById('labelThemesAdmin')
  if (!container) return
  if (isPairKitMode()) {
    const groups = getPairDraftGroups()
    container.innerHTML = groups.length ? groups.map((group) => `
      <section class="label-pair-admin" data-pair-id="${group.id}">
        <div class="toolbar"><label>Nome do par<input class="input" data-pair-name value="${escapeHtml(group.name)}" placeholder="Ex.: Dragão"></label><span class="mini" title="${group.id}">Código: ${group.id.slice(0, 8)}</span><span class="spacer"></span><button type="button" class="btn small danger" data-remove-pair="${group.id}">Remover par</button></div>
        <label>Tamanho das etiquetas<select class="input" data-pair-composition><option value="camiseta_caderno" ${group.small?.type === 'camiseta' && group.large?.type === 'caderno' ? 'selected' : ''}>Pequena e grande</option><option value="duas_camisetas" ${group.small?.type === 'camiseta' && group.large?.type === 'camiseta' ? 'selected' : ''}>Duas pequenas</option><option value="dois_cadernos" ${group.small?.type === 'caderno' && group.large?.type === 'caderno' ? 'selected' : ''}>Duas grandes</option></select></label>
        <div class="label-pair-admin-grid">
          ${group.small ? renderThemeDraftRow(group.small, true) : '<p>Falta a etiqueta pequena.</p>'}
          ${group.large ? renderThemeDraftRow(group.large, true) : '<p>Falta a etiqueta grande.</p>'}
        </div>
      </section>
    `).join('') : '<p class="mini">Adicione um par para começar e escolha a composição das duas etiquetas.</p>'
    return
  }
  container.innerHTML = state.labelThemeDrafts.filter((draft) => !draft.pairId).map((draft) => renderThemeDraftRow(draft, false)).join('')
}

function openLabelThemePreview(draft: LabelThemeDraft) {
  const isNotebook = (draft.placement || draft.type) === 'caderno'
  const isLarge = draft.type === 'caderno'
  const dialog = document.createElement('dialog')
  dialog.className = 'label-theme-preview-dialog'
  dialog.setAttribute('aria-label', `Prévia da etiqueta ${draft.name}`)
  dialog.innerHTML = `
    <div class="toolbar label-theme-preview-header">
      <h3>Prévia: ${escapeHtml(draft.name)}</h3>
      <span class="spacer"></span>
      <button class="btn small" type="button" data-close-theme-preview>Fechar</button>
    </div>
    <div class="label-preview ${isNotebook ? draft.type === 'camiseta' ? 'label-preview-notebook-small' : 'label-preview-notebook' : ''}" aria-label="Etiqueta aplicada ${isNotebook ? 'no caderno' : 'na camiseta'}">
      <div class="label-print"><span class="label-print-text"><strong class="label-preview-line1" tabindex="0" aria-label="Mover nome da criança"></strong><small class="label-preview-line2" tabindex="0" aria-label="Mover segunda linha"></small></span></div>
    </div>
    <div class="toolbar label-theme-preview-position-help"><span>Arraste o nome ou a segunda linha sobre a etiqueta. Use as setas para ajustes finos.</span><span class="spacer"></span><button class="btn small" type="button" data-reset-theme-position>Restaurar posição</button></div>
    <div class="label-theme-preview-controls">
      <label>Nome da criança<input class="input" data-preview-name maxlength="24" value="Nome da criança"></label>
      <label>${isLarge ? 'Turma' : '2ª linha (opcional)'}<input class="input" data-preview-class maxlength="24" value="${isLarge ? 'Turma' : ''}"></label>
      <label>Tamanho da fonte (% da largura da prévia)<input class="input" type="number" data-preview-font-size min="1.5" max="12" step="0.1" value="${draft.fontSize}"></label>
      <label>Cor da fonte (código #RRGGBB)<input class="input" data-preview-text-hex maxlength="7" spellcheck="false" value="${escapeHtml(draft.textColor)}"></label>
      <label>Escolher cor da fonte<input class="input" type="color" data-preview-text-color value="${/^#[0-9a-fA-F]{6}$/.test(draft.textColor) ? draft.textColor : '#093E70'}"></label>
      <label>Cor do fundo (código #RRGGBB)<input class="input" data-preview-background-hex maxlength="7" spellcheck="false" placeholder="Sem fundo" value="${escapeHtml(draft.backgroundColor)}"></label>
      <label>Escolher cor do fundo<input class="input" type="color" data-preview-background-color value="${/^#[0-9a-fA-F]{6}$/.test(draft.backgroundColor) ? draft.backgroundColor : '#FFFFFF'}"></label>
      <button class="btn small" type="button" data-clear-preview-background>Sem fundo</button>
    </div>
  `
  const print = dialog.querySelector<HTMLElement>('.label-print')!
  print.style.backgroundImage = `url(${JSON.stringify(draft.url)})`
  applyLabelTextPositions(print, draft.textPositions)
  if (isLarge) print.style.setProperty('--label-outline-color', /^#[0-9a-fA-F]{6}$/.test(draft.outlineColor) ? draft.outlineColor : '#FFFFFF')
  print.style.setProperty('--label-font-size', `${Number.isFinite(draft.fontSize) && draft.fontSize >= 1.5 && draft.fontSize <= 12 ? draft.fontSize : isLarge ? 3.5 : 3}cqw`)
  const updateText = () => {
    const first = dialog.querySelector<HTMLElement>('.label-preview-line1')!
    const second = dialog.querySelector<HTMLElement>('.label-preview-line2')!
    const color = /^#[0-9a-fA-F]{6}$/.test(draft.textColor) ? draft.textColor : '#093E70'
    const name = dialog.querySelector<HTMLInputElement>('[data-preview-name]')?.value.trim() || 'Nome da criança'
    const showPlaceholder = name.toLocaleLowerCase('pt-BR') === 'nome da criança'
    first.classList.toggle('label-name-placeholder', showPlaceholder)
    if (showPlaceholder) first.innerHTML = '<span>NOME DA</span><span>CRIANÇA</span>'
    else first.textContent = name
    second.textContent = dialog.querySelector<HTMLInputElement>('[data-preview-class]')?.value.trim() || (isLarge ? 'Turma' : '')
    first.style.color = color
    second.style.color = color
    const backgroundColor = /^#[0-9a-fA-F]{6}$/.test(draft.backgroundColor) ? draft.backgroundColor : ''
    first.style.backgroundColor = backgroundColor
    second.style.backgroundColor = second.textContent ? backgroundColor : ''
    first.classList.toggle('has-background', Boolean(backgroundColor))
    second.classList.toggle('has-background', Boolean(backgroundColor && second.textContent))
    fitNotebookPreviewText(dialog.querySelector<HTMLElement>('.label-preview')!)
    keepLabelLinesSeparate(print)
  }
  const ensurePositions = () => {
    if (!draft.textPositions) draft.textPositions = captureLabelTextPositions(print)
    applyLabelTextPositions(print, draft.textPositions)
    return draft.textPositions
  }
  const moveLine = (line: HTMLElement, key: 'first' | 'second', x: number, y: number) => {
    const positions = ensurePositions()
    const bounds = print.getBoundingClientRect()
    const textBounds = line.getBoundingClientRect()
    const halfWidth = Math.min(49, textBounds.width / bounds.width * 50)
    const halfHeight = Math.min(49, textBounds.height / bounds.height * 50)
    positions[key] = {
      x: Math.round(Math.max(halfWidth, Math.min(100 - halfWidth, x)) * 10) / 10,
      y: Math.round(Math.max(halfHeight, Math.min(100 - halfHeight, y)) * 10) / 10
    }
    applyLabelTextPositions(print, positions)
    keepLabelLinesSeparate(print)
  }
  let dragging: { line: HTMLElement; key: 'first' | 'second'; pointerId: number } | null = null
  dialog.addEventListener('pointerdown', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const line = target.closest<HTMLElement>('.label-preview-line1, .label-preview-line2')
    if (!line || !print.contains(line)) return
    event.preventDefault()
    ensurePositions()
    const key = line.classList.contains('label-preview-line1') ? 'first' : 'second'
    dragging = { line, key, pointerId: event.pointerId }
    line.setPointerCapture(event.pointerId)
    line.focus()
  })
  dialog.addEventListener('pointermove', (event) => {
    if (!dragging || event.pointerId !== dragging.pointerId) return
    const bounds = print.getBoundingClientRect()
    moveLine(dragging.line, dragging.key, (event.clientX - bounds.left) / bounds.width * 100, (event.clientY - bounds.top) / bounds.height * 100)
  })
  const stopDragging = (event: PointerEvent) => { if (dragging?.pointerId === event.pointerId) dragging = null }
  dialog.addEventListener('pointerup', stopDragging)
  dialog.addEventListener('pointercancel', stopDragging)
  dialog.addEventListener('keydown', (event) => {
    const target = event.target
    if (!(target instanceof HTMLElement) || !target.matches('.label-preview-line1, .label-preview-line2')) return
    const delta = event.shiftKey ? 5 : 1
    const offset = event.key === 'ArrowLeft' ? [-delta, 0] : event.key === 'ArrowRight' ? [delta, 0] : event.key === 'ArrowUp' ? [0, -delta] : event.key === 'ArrowDown' ? [0, delta] : null
    if (!offset) return
    event.preventDefault()
    const key = target.classList.contains('label-preview-line1') ? 'first' : 'second'
    const current = ensurePositions()[key]
    moveLine(target, key, current.x + offset[0], current.y + offset[1])
  })
  dialog.querySelector<HTMLButtonElement>('[data-reset-theme-position]')?.addEventListener('click', () => {
    draft.textPositions = null
    applyLabelTextPositions(print, null)
  })
  dialog.addEventListener('input', (event) => {
    event.stopPropagation()
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return
    if (target.matches('[data-preview-font-size]')) {
      draft.fontSize = Number(target.value)
      const rowInput = document.querySelector<HTMLInputElement>(`[data-theme-id="${draft.id}"] [data-theme-font-size]`)
      if (rowInput) rowInput.value = target.value
      if (Number.isFinite(draft.fontSize) && draft.fontSize >= 1.5 && draft.fontSize <= 12) print.style.setProperty('--label-font-size', `${draft.fontSize}cqw`)
    }
    if (target.matches('[data-preview-text-color], [data-preview-text-hex]')) {
      draft.textColor = target.value.toUpperCase()
      const modalHex = dialog.querySelector<HTMLInputElement>('[data-preview-text-hex]')
      const modalPicker = dialog.querySelector<HTMLInputElement>('[data-preview-text-color]')
      if (target.matches('[data-preview-text-color]') && modalHex) modalHex.value = draft.textColor
      if (/^#[0-9a-fA-F]{6}$/.test(draft.textColor) && modalPicker) modalPicker.value = draft.textColor
      const row = document.querySelector<HTMLElement>(`[data-theme-id="${draft.id}"]`)
      const hex = row?.querySelector<HTMLInputElement>('[data-theme-color]')
      const picker = row?.querySelector<HTMLInputElement>('[data-theme-color-picker]')
      if (hex) hex.value = draft.textColor
      if (picker && /^#[0-9a-fA-F]{6}$/.test(draft.textColor)) picker.value = draft.textColor
    }
    if (target.matches('[data-preview-background-color], [data-preview-background-hex]')) {
      draft.backgroundColor = target.value.toUpperCase()
      const hex = dialog.querySelector<HTMLInputElement>('[data-preview-background-hex]')
      const picker = dialog.querySelector<HTMLInputElement>('[data-preview-background-color]')
      if (target.matches('[data-preview-background-color]') && hex) hex.value = draft.backgroundColor
      if (/^#[0-9a-fA-F]{6}$/.test(draft.backgroundColor) && picker) picker.value = draft.backgroundColor
    }
    updateText()
  })
  dialog.querySelector<HTMLButtonElement>('[data-clear-preview-background]')?.addEventListener('click', () => {
    draft.backgroundColor = ''
    const hex = dialog.querySelector<HTMLInputElement>('[data-preview-background-hex]')
    if (hex) hex.value = ''
    updateText()
  })
  dialog.querySelector<HTMLButtonElement>('[data-close-theme-preview]')?.addEventListener('click', () => { if (dialog.open) dialog.close() })
  dialog.addEventListener('click', (event) => event.stopPropagation())
  dialog.addEventListener('close', () => dialog.remove())
  document.body.appendChild(dialog)
  dialog.showModal()
  updateText()
}

function renderProductImagesPreviewDragDrop() {
  const container = document.getElementById('productImagesPreviewContainer')
  if (!container) return

  if (!state.currentProductImageDrafts.length) {
    const editingProduct = state.editingProductId ? state.products.find((p) => p.id === state.editingProductId) ?? null : null
    state.currentProductImageDrafts = getExistingProductImageUrls(editingProduct).map((url) => ({
      id: uuid(),
      kind: 'saved',
      url
    }))
  }

  if (!state.currentProductImageDrafts.length) {
    container.innerHTML = '<div class="brand-preview-empty">Nenhuma foto selecionada para este produto.</div>'
    return
  }

  container.innerHTML = state.currentProductImageDrafts.map((draft, index) => `
    <div class="banner-admin-item" draggable="true" data-role="product-image-item" data-id="${draft.id}" style="cursor:grab;">
      <div class="mini" style="display:flex; justify-content:space-between; gap:10px; margin-bottom:6px;">
        <span>${draft.kind === 'saved' ? 'Salva' : 'Nova'} · posição ${index + 1}</span>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn small" data-role="move-product-image-up" data-id="${draft.id}" ${index === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="btn small" data-role="move-product-image-down" data-id="${draft.id}" ${index === state.currentProductImageDrafts.length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </div>
      <img src="${escapeHtml(draft.url)}" alt="Foto ${index + 1}">
      <div class="toolbar" style="justify-content:space-between; margin-top:8px">
        <button type="button" class="btn danger small" data-role="remove-product-image" data-id="${draft.id}">Remover</button>
      </div>
    </div>
  `).join('')
}

function renderProductImagesPreview() {
  const container = document.getElementById('productImagesPreviewContainer')
  if (!container) return

  if (!state.currentProductImageDrafts.length) {
    const editingProduct = state.editingProductId ? state.products.find((p) => p.id === state.editingProductId) ?? null : null
    state.currentProductImageDrafts = getExistingProductImageUrls(editingProduct).map((url) => ({
      id: uuid(),
      kind: 'saved',
      url
    }))
  }

  if (!state.currentProductImageDrafts.length) {
    container.innerHTML = '<div class="brand-preview-empty">Nenhuma foto selecionada para este produto.</div>'
    return
  }

  container.innerHTML = state.currentProductImageDrafts.map((draft, index) => `
    <div class="banner-admin-item">
      <div class="mini" style="display:flex; justify-content:space-between; gap:10px; margin-bottom:6px;">
        <span>${draft.kind === 'saved' ? 'Salva' : 'Nova'} · posição ${index + 1}</span>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn small" data-role="move-product-image-up" data-id="${draft.id}" ${index === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="btn small" data-role="move-product-image-down" data-id="${draft.id}" ${index === state.currentProductImageDrafts.length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </div>
      <img src="${escapeHtml(draft.url)}" alt="Foto ${index + 1}">
      <div class="toolbar" style="justify-content:space-between; margin-top:8px">
        <button type="button" class="btn danger small" data-role="remove-product-image" data-id="${draft.id}">Remover</button>
      </div>
    </div>
  `).join('')
}

function clearProductForm() {
  state.editingProductId = null
  qs<HTMLSelectElement>('pIsKit').value = 'false'
  updateKitFields()
  resetProductImageDrafts()
  resetLabelThemeDrafts()
  state.productImagesToRemove.clear()
  ;(['pNome','pCategoria','pCollection','pPreco','pCusto','pTempo','pSku','pDescricao','pCampos'] as const).forEach((id) => { qs<HTMLInputElement | HTMLTextAreaElement>(id).value = '' })
  qs<HTMLSelectElement>('pActive').value = 'true'
  qs<HTMLSelectElement>('pHasSizes').value = 'false'
  qs<HTMLSelectElement>('pTrackStock').value = 'false'
  qs<HTMLInputElement>('pStockQuantity').value = '0'
  updateProductStockFields()
  qs<HTMLSelectElement>('pRequiresSchool').value = 'false'
  qs<HTMLSelectElement>('pHasSchoolRepasse').value = 'false'
  updateProductSchoolFields()
  updateProductStockFields()
  qs<HTMLInputElement>('pFoto').value = ''
  qs<HTMLButtonElement>('duplicateProduto').classList.add('hidden')
  renderProductImagesPreviewDragDrop()
  setStatus('produtoStatus', 'Preencha os dados e clique em salvar.')
}

function clearSchoolForm() {
  state.editingSchoolId = null
  qs<HTMLInputElement>('schoolName').value = ''
  qs<HTMLInputElement>('schoolPercentage').value = '0'
  qs<HTMLSelectElement>('schoolActive').value = 'true'
  setStatus('schoolStatus', 'Cadastre aqui as escolas e o percentual de repasse.')
}

function clearPaymentMethodForm() {
  state.editingPaymentMethodId = null
  qs<HTMLInputElement>('paymentMethodName').value = ''
  qs<HTMLInputElement>('paymentMethodFee').value = '0'
  qs<HTMLInputElement>('paymentMethodDescription').value = ''
  qs<HTMLSelectElement>('paymentMethodActive').value = 'true'
  qs<HTMLButtonElement>('deletePaymentMethodBtn').classList.add('hidden')
  setStatus('paymentMethodStatus', 'Cadastre aqui as formas de pagamento.')
}

async function loadData() {
  const data = await AdminService.getDashboardData()
  state.products = data.products.map((item) => ({ ...item, custom_fields: Array.isArray(item.custom_fields) ? item.custom_fields : [], has_school_repasse: item.has_school_repasse !== false, requires_school: item.requires_school !== false, has_sizes: item.has_sizes === true, track_stock: item.track_stock === true, stock_quantity: Math.max(0, Number(item.stock_quantity || 0)) }))
  state.schools = data.schools
  state.paymentMethods = data.paymentMethods
  state.orders = data.orders
  state.config = data.config
  populateReportSchoolFilter()
  renderDashboard()
  renderProducts()
  renderSchools()
  renderPaymentMethods()
  renderOrders()
  fillConfig()
  refreshManualOrderSelectOptions()
  if (document.getElementById('manualOrderCard') && !qs<HTMLDivElement>('manualOrderCard').classList.contains('hidden')) renderManualOrderTotals()
  if (!state.knownOrderIds.size) {
    state.knownOrderIds = new Set(state.orders.map((order) => String(order.id)))
  }
}

function playNewOrderSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) return
    const ctx = new AudioContextClass()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.5)
  } catch {
    // Ignora navegadores que bloqueiam áudio automático.
  }
}

function showNewOrderNotification(newOrders: Order[]) {
  const count = newOrders.length
  const first = newOrders[0]
  document.title = count === 1 ? `Novo pedido • ${state.originalTitle}` : `${count} novos pedidos • ${state.originalTitle}`
  window.setTimeout(() => { document.title = state.originalTitle }, 12000)

  playNewOrderSound()

  if ('Notification' in window && Notification.permission === 'granted') {
    const title = count === 1 ? 'Novo pedido recebido' : `${count} novos pedidos recebidos`
    const body = count === 1
      ? `${first.client_name || 'Cliente'} • ${currency(first.total_amount || 0, state.config.moeda)}`
      : 'Abra o painel para conferir os pedidos.'
    new Notification(title, { body })
  } else {
    const label = count === 1 ? '1 pedido novo recebido.' : `${count} pedidos novos recebidos.`
    console.info(label)
  }
}

async function checkForNewOrders() {
  try {
    const data = await AdminService.getDashboardData()
    const freshOrders = data.orders
    const newOrders = freshOrders.filter((order) => !state.knownOrderIds.has(String(order.id)))

    if (newOrders.length) {
      state.products = data.products.map((item) => ({ ...item, custom_fields: Array.isArray(item.custom_fields) ? item.custom_fields : [], has_school_repasse: item.has_school_repasse !== false, requires_school: item.requires_school !== false, has_sizes: item.has_sizes === true, track_stock: item.track_stock === true, stock_quantity: Math.max(0, Number(item.stock_quantity || 0)) }))
      state.schools = data.schools
      state.paymentMethods = data.paymentMethods
      state.orders = freshOrders
      state.config = data.config
      state.knownOrderIds = new Set(freshOrders.map((order) => String(order.id)))
      populateReportSchoolFilter()
      renderDashboard()
      renderProducts()
      renderSchools()
      renderPaymentMethods()
      renderOrders()
      fillConfig()
      refreshManualOrderSelectOptions()
      showNewOrderNotification(newOrders)
    }
  } catch (error) {
    console.warn('Falha ao verificar novos pedidos:', error)
  }
}

function startOrderPolling() {
  if (state.orderPollingTimer !== null) return
  state.orderPollingTimer = window.setInterval(() => void checkForNewOrders(), 30000)
}

async function requestOrderNotifications() {
  if (!('Notification' in window)) {
    alert('Este navegador não oferece suporte a notificações do sistema.')
    return
  }

  const result = await Notification.requestPermission()
  if (result === 'granted') {
    alert('Notificações ativadas. Deixe o painel aberto para receber alertas de novos pedidos.')
  } else {
    alert('As notificações não foram permitidas. O painel continuará atualizando os pedidos automaticamente.')
  }
}

async function saveProduct() {
  try {
    const productId = state.editingProductId || uuid()
    const isKit = qs<HTMLSelectElement>('pIsKit').value === 'true'
    const pairKit = isKit && isPairKitMode()
    const themeDrafts = state.labelThemeDrafts.filter((draft) => pairKit ? Boolean(draft.pairId) : !draft.pairId)
    if (pairKit) {
      const pairs = getPairDraftGroups()
      if (!pairs.length) throw new Error('Adicione ao menos um par de etiquetas ao kit.')
      if (pairs.some((pair) => !pair.name.trim() || !pair.small || !pair.large || !pair.small.url || !pair.large.url)) {
        throw new Error('Cada par precisa de um nome e das imagens das duas etiquetas.')
      }
    }
    setStatus('produtoStatus', 'Salvando produto...', 'warn')

    const existingProduct = state.products.find((item) => item.id === productId) ?? null
    const drafts = state.currentProductImageDrafts.length
      ? state.currentProductImageDrafts
      : getExistingProductImageUrls(existingProduct).map((url) => ({ id: uuid(), kind: 'saved' as const, url }))
    const newDrafts = drafts.flatMap((draft) => draft.kind === 'new' && draft.file ? [draft.file] : [])
    const uploadedImages = newDrafts.length ? await StorageService.uploadProductImages(newDrafts, productId) : []
    let uploadIndex = 0
    const images = drafts
      .map((draft) => {
        if (draft.kind === 'saved') return draft.url
        const uploaded = uploadedImages[uploadIndex]
        uploadIndex += 1
        return uploaded
      })
      .filter((url): url is string => Boolean(url))
    const image_url = images[0] || null

    const themeNames = themeDrafts.map((draft) => draft.name.trim())
    if (themeNames.some((name) => !name)) throw new Error('Informe o nome de todos os temas.')
    for (const draft of themeDrafts) {
      if (!/^#[0-9a-fA-F]{6}$/.test(draft.textColor)) throw new Error(`Informe a cor no formato #RRGGBB para o tema ${draft.name}.`)
      if (draft.type === 'caderno' && !/^#[0-9a-fA-F]{6}$/.test(draft.outlineColor)) throw new Error(`Informe a cor do contorno no formato #RRGGBB para o tema ${draft.name}.`)
      if (draft.backgroundColor && !/^#[0-9a-fA-F]{6}$/.test(draft.backgroundColor)) throw new Error(`Informe a cor do fundo no formato #RRGGBB para o tema ${draft.name}.`)
      if (!Number.isFinite(draft.fontSize) || draft.fontSize < 1.5 || draft.fontSize > 12) throw new Error(`Informe um tamanho de fonte entre 1,5 e 12 para o tema ${draft.name}.`)
      if (draft.textPositions && !normalizeLabelTextPositions(draft.textPositions)) throw new Error(`A posição do texto do tema ${draft.name} é inválida.`)
      draft.textColor = draft.textColor.toUpperCase()
      draft.outlineColor = draft.outlineColor.toUpperCase()
      draft.backgroundColor = draft.backgroundColor.toUpperCase()
    }
    const label_themes: { name: string; image_url: string; pair_id: string | null; pair_slot?: 1 | 2; placement?: 'camiseta' | 'caderno'; type: 'camiseta' | 'caderno'; text_color: string; outline_color: string; background_color: string | null; second_line_background_color: string | null; font_size: number; text_positions: LabelTextPositions | null }[] = []
    for (let index = 0; index < themeDrafts.length; index += 5) {
      const batch = await Promise.all(themeDrafts.slice(index, index + 5).map(async (draft) => ({
        name: draft.name.trim(),
        image_url: draft.file ? await StorageService.uploadLabelTheme(draft.file, productId) : draft.url,
        pair_id: draft.pairId,
        ...(draft.pairId ? { pair_slot: draft.pairSlot } : {}),
        ...(draft.pairId ? { placement: draft.placement || draft.type } : {}),
        type: draft.type,
        text_color: draft.textColor,
        outline_color: draft.outlineColor,
        background_color: draft.backgroundColor || null,
        second_line_background_color: draft.backgroundColor || null,
        font_size: draft.fontSize,
        text_positions: draft.textPositions
      })))
      label_themes.push(...batch)
      if (themeDrafts.length > 5) setStatus('produtoStatus', `Enviando temas ${Math.min(index + 5, themeDrafts.length)} de ${themeDrafts.length}...`, 'warn')
    }

    const requiresSchool = qs<HTMLSelectElement>('pRequiresSchool').value === 'true'
    const payload = {
      id: productId,
      is_kit: isKit,
      kit_items: [],
      name: qs<HTMLInputElement>('pNome').value.trim(),
      category: qs<HTMLInputElement>('pCategoria').value.trim() || null,
      collection: qs<HTMLInputElement>('pCollection').value.trim() || null,
      sale_price: Number(qs<HTMLInputElement>('pPreco').value || 0),
      cost: Number(qs<HTMLInputElement>('pCusto').value || 0),
      production_time: Number(qs<HTMLInputElement>('pTempo').value || 0),
      sku: qs<HTMLInputElement>('pSku').value.trim() || null,
      active: qs<HTMLSelectElement>('pActive').value === 'true',
      has_sizes: qs<HTMLSelectElement>('pHasSizes').value === 'true',
      track_stock: !isKit && qs<HTMLSelectElement>('pTrackStock').value === 'true',
      stock_quantity: !isKit && qs<HTMLSelectElement>('pTrackStock').value === 'true' ? Math.max(0, Math.floor(Number(qs<HTMLInputElement>('pStockQuantity').value || 0))) : 0,
      requires_school: requiresSchool,
      has_school_repasse: requiresSchool ? qs<HTMLSelectElement>('pHasSchoolRepasse').value === 'true' : false,
      description: qs<HTMLTextAreaElement>('pDescricao').value.trim() || null,
      custom_fields: qs<HTMLInputElement>('pCampos').value.split(',').map((item) => item.trim()).filter(Boolean),
      image_url,
      images,
      label_themes
    }

    await AdminService.saveProduct(payload, existingProduct)
    clearProductForm()
    await loadData()
    setStatus('produtoStatus', 'Produto salvo com sucesso.', 'ok')
  } catch (error) {
    setStatus('produtoStatus', error instanceof Error ? error.message : 'Erro ao salvar produto.', 'error')
  }
}

function editProduct(id: string) {
  const product = state.products.find((item) => item.id === id)
  if (!product) return
  qs<HTMLButtonElement>('duplicateProduto').classList.remove('hidden')
  state.editingProductId = product.id
  qs<HTMLSelectElement>('pIsKit').value = String(product.is_kit === true)
  updateKitFields()
  resetProductImageDrafts()
  resetLabelThemeDrafts(product.label_themes)
  state.currentProductImageDrafts = getExistingProductImageUrls(product ?? null).map((url) => ({
    id: uuid(),
    kind: 'saved',
    url
  }))
  state.productImagesToRemove.clear()

  qs<HTMLInputElement>('pNome').value = product.name
  qs<HTMLInputElement>('pCategoria').value = product.category || ''
  qs<HTMLInputElement>('pCollection').value = product.collection || ''
  qs<HTMLInputElement>('pPreco').value = String(product.sale_price)
  qs<HTMLInputElement>('pCusto').value = String(product.cost)
  qs<HTMLInputElement>('pTempo').value = String(product.production_time || 0)
  qs<HTMLInputElement>('pSku').value = product.sku || ''
  qs<HTMLSelectElement>('pActive').value = String(product.active)
  qs<HTMLSelectElement>('pHasSizes').value = String(product.has_sizes === true)
  qs<HTMLSelectElement>('pTrackStock').value = String(product.track_stock === true)
  qs<HTMLInputElement>('pStockQuantity').value = String(Math.max(0, Number(product.stock_quantity || 0)))
  updateProductStockFields()
  qs<HTMLSelectElement>('pRequiresSchool').value = String(product.requires_school !== false)
  qs<HTMLSelectElement>('pHasSchoolRepasse').value = String(product.requires_school !== false && product.has_school_repasse !== false)
  updateProductSchoolFields()
  qs<HTMLTextAreaElement>('pDescricao').value = product.description || ''
  qs<HTMLInputElement>('pCampos').value = (product.custom_fields || []).join(', ')

  renderProductImagesPreviewDragDrop()

  setView('produtos')
  setStatus('produtoStatus', `Editando: ${product.name}`, 'warn')

  window.requestAnimationFrame(() => {
    const formCard = document.querySelector<HTMLElement>('#produtos .product-form-card')
    if (formCard) {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    qs<HTMLInputElement>('pNome').focus({ preventScroll: true })
  })
}

function duplicateProduct(id: string) {
  const product = state.products.find((item) => item.id === id)
  if (!product) return
  state.editingProductId = null
  qs<HTMLSelectElement>('pIsKit').value = String(product.is_kit === true)
  updateKitFields()
  resetProductImageDrafts()
  resetLabelThemeDrafts(product.label_themes)
  state.productImagesToRemove.clear()

  qs<HTMLInputElement>('pNome').value = `${product.name} - cópia`
  qs<HTMLInputElement>('pCategoria').value = product.category || ''
  qs<HTMLInputElement>('pCollection').value = product.collection || ''
  qs<HTMLInputElement>('pPreco').value = String(product.sale_price)
  qs<HTMLInputElement>('pCusto').value = String(product.cost)
  qs<HTMLInputElement>('pTempo').value = String(product.production_time || 0)
  qs<HTMLInputElement>('pSku').value = product.sku || ''
  qs<HTMLSelectElement>('pActive').value = String(product.active)
  qs<HTMLSelectElement>('pHasSizes').value = String(product.has_sizes === true)
  qs<HTMLSelectElement>('pTrackStock').value = String(product.track_stock === true)
  qs<HTMLInputElement>('pStockQuantity').value = String(Math.max(0, Number(product.stock_quantity || 0)))
  updateProductStockFields()
  qs<HTMLSelectElement>('pRequiresSchool').value = String(product.requires_school !== false)
  qs<HTMLSelectElement>('pHasSchoolRepasse').value = String(product.requires_school !== false && product.has_school_repasse !== false)
  updateProductSchoolFields()
  qs<HTMLTextAreaElement>('pDescricao').value = product.description || ''
  qs<HTMLInputElement>('pCampos').value = (product.custom_fields || []).join(', ')

  state.currentProductImageDrafts = getExistingProductImageUrls(product ?? null).map((url) => ({
    id: uuid(),
    kind: 'saved',
    url
  }))
  renderProductImagesPreviewDragDrop()

  qs<HTMLButtonElement>('duplicateProduto').classList.add('hidden')
  setView('produtos')
  setStatus('produtoStatus', `Duplicando: ${product.name}`, 'warn')

  window.requestAnimationFrame(() => {
    const formCard = document.querySelector<HTMLElement>('#produtos .product-form-card')
    if (formCard) {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    qs<HTMLInputElement>('pNome').focus({ preventScroll: true })
  })
}

async function saveSchool() {
  const payload = {
    id: state.editingSchoolId || undefined,
    name: qs<HTMLInputElement>('schoolName').value.trim(),
    percentage: Number(qs<HTMLInputElement>('schoolPercentage').value || 0),
    active: qs<HTMLSelectElement>('schoolActive').value === 'true'
  }
  await AdminService.invoke('save-school', payload)
  clearSchoolForm()
  await loadData()
  setStatus('schoolStatus', 'Escola salva com sucesso.', 'ok')
}

function editSchool(id: string) {
  const school = state.schools.find((item) => item.id === id)
  if (!school) return
  state.editingSchoolId = school.id
  qs<HTMLInputElement>('schoolName').value = school.name
  qs<HTMLInputElement>('schoolPercentage').value = String(school.percentage)
  qs<HTMLSelectElement>('schoolActive').value = String(school.active)
  setView('escolas')
  setStatus('schoolStatus', `Editando: ${school.name}`, 'warn')
}

async function savePaymentMethod() {
  const payload = {
    id: state.editingPaymentMethodId || undefined,
    name: qs<HTMLInputElement>('paymentMethodName').value.trim(),
    extra_fee: Number(qs<HTMLInputElement>('paymentMethodFee').value || 0),
    description: qs<HTMLInputElement>('paymentMethodDescription').value.trim() || null,
    active: qs<HTMLSelectElement>('paymentMethodActive').value === 'true'
  }
  await AdminService.invoke('save-payment-method', payload)
  clearPaymentMethodForm()
  await loadData()
  setStatus('paymentMethodStatus', 'Forma de pagamento salva com sucesso.', 'ok')
}

async function deletePaymentMethod() {
  const id = state.editingPaymentMethodId
  if (!id) return
  const method = state.paymentMethods.find((item) => item.id === id)
  const confirmed = window.confirm(`Excluir a forma de pagamento "${method?.name || 'selecionada'}"?`)
  if (!confirmed) return

  setStatus('paymentMethodStatus', 'Excluindo forma de pagamento...', 'warn')
  await AdminService.invoke('delete-payment-method', { id })
  clearPaymentMethodForm()
  await loadData()
  setStatus('paymentMethodStatus', 'Forma de pagamento excluída com sucesso.', 'ok')
}

function editPaymentMethod(id: string) {
  const method = state.paymentMethods.find((item) => item.id === id)
  if (!method) return
  state.editingPaymentMethodId = method.id
  qs<HTMLInputElement>('paymentMethodName').value = method.name
  qs<HTMLInputElement>('paymentMethodFee').value = String(method.extra_fee)
  qs<HTMLInputElement>('paymentMethodDescription').value = method.description || ''
  qs<HTMLSelectElement>('paymentMethodActive').value = String(method.active)
  qs<HTMLButtonElement>('deletePaymentMethodBtn').classList.remove('hidden')
  setView('pagamentos')
  setStatus('paymentMethodStatus', `Editando: ${method.name}`, 'warn')
}

async function saveConfig() {
  setStatus('configStatus', 'Salvando configurações...', 'warn')
  let logo_url = state.removeLogo ? null : state.config.logo_url || null
  let favicon_url = state.removeFavicon ? null : state.config.favicon_url || null
  let hero_banner_url = state.removeHeroBanner ? null : state.config.hero_banner_url || null

  if (state.currentLogoFile) logo_url = await StorageService.uploadStoreLogo(state.currentLogoFile)
  if (state.currentFaviconFile) favicon_url = await StorageService.uploadStoreFavicon(state.currentFaviconFile)
  if (state.currentHeroBannerFile) hero_banner_url = await StorageService.uploadHeroBanner(state.currentHeroBannerFile)

  const existingBannerImages = Array.isArray(state.config.banner_images) ? state.config.banner_images : []
  const keptBannerImages = existingBannerImages.filter((url) => url && !state.bannerImagesToRemove.has(url))
  const uploadedBannerImages = await Promise.all((state.currentBannerFiles || []).map((file, index) => StorageService.uploadStoreBanner(file, index)))
  const banner_images = [...keptBannerImages, ...uploadedBannerImages]

  // Coletar botões de navegação dinâmicos com suporte a múltiplas categorias
  const nav_buttons: { label: string; category?: string; categories?: string[] }[] = []
  const labelInputs = document.querySelectorAll<HTMLInputElement>('.nav-btn-label')
  const categorySelects = document.querySelectorAll<HTMLSelectElement>('.nav-btn-categories')
  labelInputs.forEach((input, index) => {
    const label = input.value.trim()
    const select = categorySelects[index]
    const selectedOptions = select ? Array.from(select.selectedOptions).map((opt) => opt.value).filter(Boolean) : []
    
    if (label) {
      nav_buttons.push({
        label,
        category: selectedOptions.length === 1 ? selectedOptions[0] : (selectedOptions.length === 0 ? '' : selectedOptions.join(', ')),
        categories: selectedOptions
      })
    }
  })

  const payload = {
    id: 1,
    loja: qs<HTMLInputElement>('cfgLoja').value.trim(),
    whatsapp: qs<HTMLInputElement>('cfgWhatsapp').value.trim(),
    mensagem: qs<HTMLInputElement>('cfgMsg').value.trim(),
    moeda: qs<HTMLInputElement>('cfgMoeda').value.trim() || 'BRL',
    banner: qs<HTMLTextAreaElement>('cfgBanner').value.trim(),
    banner_images,
    delivery_lead_days: Math.max(1, Number(qs<HTMLInputElement>('deliveryLeadDays').value || state.config.delivery_lead_days || 5)),
    logo_url,
    favicon_url,
    hero_banner_url,
    nav_buttons,
    hero_title_eyebrow: qs<HTMLInputElement>('cfgHeroTitleEyebrow')?.value.trim() || 'FEITO ESPECIALMENTE PARA VOCÊ',
    hero_title_main: qs<HTMLInputElement>('cfgHeroTitleMain')?.value.trim() || 'Pequenos detalhes.',
    hero_title_highlight: qs<HTMLInputElement>('cfgHeroTitleHighlight')?.value.trim() || 'Grandes memórias.',
    hero_subtitle: qs<HTMLInputElement>('cfgHeroSubtitle')?.value.trim() || 'Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.',
    featured_eyebrow: qs<HTMLInputElement>('cfgFeaturedEyebrow')?.value.trim() || 'OS QUERIDINHOS',
    featured_title: qs<HTMLInputElement>('cfgFeaturedTitle')?.value.trim() || 'Feitos para a rotina real',
    updated_at: new Date().toISOString()
  }
  await AdminService.invoke('save-store-config', payload)
  state.currentLogoFile = null
  state.currentFaviconFile = null
  state.currentHeroBannerFile = null
  state.currentBannerFiles = []
  state.bannerImagesToRemove.clear()
  state.removeLogo = false
  state.removeFavicon = false
  state.removeHeroBanner = false
  if (document.getElementById('cfgLogoFile')) qs<HTMLInputElement>('cfgLogoFile').value = ''
  if (document.getElementById('cfgFaviconFile')) qs<HTMLInputElement>('cfgFaviconFile').value = ''
  if (document.getElementById('cfgHeroBannerFile')) qs<HTMLInputElement>('cfgHeroBannerFile').value = ''
  if (document.getElementById('cfgBannerImagesFile')) qs<HTMLInputElement>('cfgBannerImagesFile').value = ''
  await loadData()
  setStatus('configStatus', 'Configurações salvas com sucesso.', 'ok')
}


async function updateOrderStatus(id: string, field: 'paid' | 'delivered', checked: boolean) {
  const order = state.orders.find((item) => item.id === id)
  if (!order) return
  if (isCancelled(order)) return
  await AdminService.invoke('update-order-status', {
    id,
    amount_paid: field === 'paid' ? (checked ? order.total_amount : 0) : order.amount_paid,
    delivered_at: field === 'delivered' ? (checked ? today() : null) : order.delivered_at
  })
  await loadData()
}

async function login() {
  try {
    await AdminService.signIn(qs<HTMLInputElement>('authEmail').value.trim(), qs<HTMLInputElement>('authPassword').value)
    const role = await getMarketplaceRole()
    if (role !== 'admin') {
      throw new Error('A conta autenticada não tem acesso administrativo.')
    }
    setStatus('authStatus', 'Login realizado com sucesso.', 'ok')
    showApp()
    await loadData()
    startOrderPolling()
  } catch (error) {
    setStatus('authStatus', error instanceof Error ? error.message : 'Erro ao entrar.', 'error')
  }
}

async function bindAuthState() {
  const session = await AdminService.getSession()
  if (session?.user) {
    const role = await getMarketplaceRole()
    if (role !== 'admin') {
      showAuth()
      setStatus('authStatus', 'A conta autenticada não tem acesso administrativo.', 'error')
      return
    }
    showApp()
    await loadData()
    startOrderPolling()
  } else {
    showAuth()
  }
}

function isRunningStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

async function registerAdminPwa() {
  if (!('serviceWorker' in navigator)) return
  try {
    await navigator.serviceWorker.register('./admin-sw.js')
  } catch (error) {
    console.warn('Service worker não pôde ser registrado:', error)
  }
}

function setupAdminInstallPrompt() {
  const button = qs<HTMLButtonElement>('btnInstallAdminApp')
  if (isRunningStandalone()) {
    button.classList.add('hidden')
    return
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    state.deferredInstallPrompt = event as BeforeInstallPromptEvent
    button.classList.remove('hidden')
  })

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null
    button.classList.add('hidden')
  })
}

async function installAdminApp() {
  if (state.deferredInstallPrompt) {
    await state.deferredInstallPrompt.prompt()
    await state.deferredInstallPrompt.userChoice
    state.deferredInstallPrompt = null
    qs<HTMLButtonElement>('btnInstallAdminApp').classList.add('hidden')
    return
  }

  alert('Para instalar no celular: abra o menu do navegador e escolha “Adicionar à Tela de Início”. No iPhone/Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.')
}

function bindEvents() {
  document.querySelectorAll<HTMLElement>('#navBar button').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view || 'dashboard')))
  qs<HTMLButtonElement>('btnPreviewCliente').addEventListener('click', () => openCatalogEntry())
  qs<HTMLButtonElement>('btnEnableNotifications').addEventListener('click', () => void requestOrderNotifications())
  qs<HTMLButtonElement>('btnInstallAdminApp').addEventListener('click', () => void installAdminApp())
  qs<HTMLButtonElement>('btnRefresh').addEventListener('click', () => void loadData())
  qs<HTMLButtonElement>('btnLogout').addEventListener('click', () => void AdminService.signOut().then(showAuth))
  qs<HTMLButtonElement>('btnLogin').addEventListener('click', () => void login())
  qs<HTMLButtonElement>('saveProdutoBtn').addEventListener('click', () => void saveProduct())
  qs<HTMLSelectElement>('pIsKit').addEventListener('change', updateKitFields)
  qs<HTMLButtonElement>('duplicateProduto').addEventListener('click', () => {
    if (!state.editingProductId) return
    duplicateProduct(state.editingProductId)
  })
  qs<HTMLButtonElement>('applyBulkPriceBtn').addEventListener('click', () => void applyBulkPriceAdjustment())
  qs<HTMLButtonElement>('resetProduto').addEventListener('click', clearProductForm)
  qs<HTMLInputElement>('pFoto').addEventListener('change', (event) => {
    const files = Array.from((event.target as HTMLInputElement).files || [])
    addProductImageDrafts(files)
  })
  qs<HTMLButtonElement>('addLabelThemeBtn').addEventListener('click', () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.onchange = () => {
      addLabelThemeFiles(Array.from(input.files || []).filter((file) => /^image\/(png|jpeg|webp)$/.test(file.type)))
    }
    input.click()
  })
  qs<HTMLButtonElement>('addLabelPairBtn').addEventListener('click', addLabelPairDraft)
  qs<HTMLButtonElement>('importLabelThemeZipBtn').addEventListener('click', () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.zip,application/zip'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        setStatus('produtoStatus', 'Importando imagens do ZIP...', 'warn')
        const count = await importLabelThemeZip(file)
        setStatus('produtoStatus', `${count} imagem(ns) importada(s). Confira os nomes e salve o produto.`, 'ok')
      } catch (error) {
        setStatus('produtoStatus', error instanceof Error ? error.message : 'Não foi possível importar o ZIP.', 'error')
      }
    }
    input.click()
  })
  qs<HTMLDivElement>('labelThemesAdmin').addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement
    if (target.matches('[data-pair-name]')) {
      const pairId = target.closest<HTMLElement>('[data-pair-id]')?.dataset.pairId
      state.labelThemeDrafts.filter((draft) => draft.pairId === pairId).forEach((draft) => { draft.name = target.value })
      return
    }
    const row = target.closest<HTMLElement>('[data-theme-id]')
    const id = row?.dataset.themeId
    const draft = state.labelThemeDrafts.find((item) => item.id === id)
    if (!draft) return
    if (target.matches('[data-theme-name]')) draft.name = target.value
    if (target.matches('[data-theme-font-size]')) draft.fontSize = Number(target.value)
    if (target.matches('[data-theme-color], [data-theme-color-picker]')) {
      draft.textColor = target.value.toUpperCase()
      const hex = row?.querySelector<HTMLInputElement>('[data-theme-color]')
      const picker = row?.querySelector<HTMLInputElement>('[data-theme-color-picker]')
      const sample = row?.querySelector<HTMLElement>('[data-theme-sample]')
      if (target.matches('[data-theme-color-picker]') && hex) hex.value = draft.textColor
      if (/^#[0-9a-fA-F]{6}$/.test(draft.textColor)) {
        if (picker) picker.value = draft.textColor
        if (sample) sample.style.color = draft.textColor
      }
    }
    if (target.matches('[data-theme-outline], [data-theme-outline-picker]')) {
      draft.outlineColor = target.value.toUpperCase()
      const hex = row?.querySelector<HTMLInputElement>('[data-theme-outline]')
      const picker = row?.querySelector<HTMLInputElement>('[data-theme-outline-picker]')
      const sample = row?.querySelector<HTMLElement>('[data-theme-sample]')
      if (target.matches('[data-theme-outline-picker]') && hex) hex.value = draft.outlineColor
      if (/^#[0-9a-fA-F]{6}$/.test(draft.outlineColor)) {
        if (picker) picker.value = draft.outlineColor
        if (sample) sample.style.setProperty('--label-outline-color', draft.outlineColor)
      }
    }
  })
  qs<HTMLDivElement>('labelThemesAdmin').addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement
    if (target.matches('[data-pair-composition]')) {
      const pairId = target.closest<HTMLElement>('[data-pair-id]')?.dataset.pairId
      const pair = getPairDraftGroups().find((group) => group.id === pairId)
      if (!pair?.small || !pair.large) return
      const types = target.value === 'duas_camisetas' ? ['camiseta', 'camiseta'] : target.value === 'dois_cadernos' ? ['caderno', 'caderno'] : ['camiseta', 'caderno']
      for (const [index, draft] of [pair.small, pair.large].entries()) {
        const type = types[index] as 'camiseta' | 'caderno'
        if (draft.type !== type) {
          draft.type = type
          draft.textPositions = null
          draft.fontSize = type === 'caderno' ? 3.5 : 3
        }
        draft.pairSlot = (index + 1) as 1 | 2
        draft.placement = type
      }
      renderLabelThemeDrafts()
      return
    }
    if (target.matches('[data-pair-placement]')) {
      const draftId = target.closest<HTMLElement>('[data-theme-id]')?.dataset.themeId
      const draft = state.labelThemeDrafts.find((item) => item.id === draftId)
      if (draft) draft.placement = target.value === 'caderno' ? 'caderno' : 'camiseta'
      return
    }
    if (target.matches('[data-pair-image]')) {
      const draftId = target.closest<HTMLElement>('[data-theme-id]')?.dataset.themeId
      const draft = state.labelThemeDrafts.find((item) => item.id === draftId)
      const file = (target as HTMLInputElement).files?.[0]
      if (!draft || !file) return
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
        setStatus('produtoStatus', 'Use uma imagem PNG, JPG ou WebP de até 10 MB.', 'error')
        return
      }
      if (draft.file) URL.revokeObjectURL(draft.url)
      draft.file = file
      draft.url = URL.createObjectURL(file)
      renderLabelThemeDrafts()
      return
    }
    if (!target.matches('[data-theme-type]')) return
    const id = target.closest<HTMLElement>('[data-theme-id]')?.dataset.themeId
    const draft = state.labelThemeDrafts.find((item) => item.id === id)
    if (draft) {
      const type = target.value === 'caderno' ? 'caderno' : 'camiseta'
      if (draft.type !== type) draft.textPositions = null
      draft.type = type
      renderLabelThemeDrafts()
    }
  })
  qs<HTMLDivElement>('labelThemesAdmin').addEventListener('click', (event) => {
    const previewButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preview-theme]')
    if (previewButton) {
      const draft = state.labelThemeDrafts.find((item) => item.id === previewButton.dataset.previewTheme)
      if (draft?.url) openLabelThemePreview(draft)
      else setStatus('produtoStatus', 'Escolha a imagem da etiqueta antes de abrir a prévia.', 'warn')
      return
    }
    const removePairButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove-pair]')
    if (removePairButton) {
      const pairId = removePairButton.dataset.removePair
      const removed = state.labelThemeDrafts.filter((draft) => draft.pairId === pairId)
      removed.forEach((draft) => { if (draft.file) URL.revokeObjectURL(draft.url) })
      state.labelThemeDrafts = state.labelThemeDrafts.filter((draft) => draft.pairId !== pairId)
      renderLabelThemeDrafts()
      return
    }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove-theme]')
    if (!button) return
    const index = state.labelThemeDrafts.findIndex((item) => item.id === button.dataset.removeTheme)
    if (index < 0) return
    const [draft] = state.labelThemeDrafts.splice(index, 1)
    if (draft.file) URL.revokeObjectURL(draft.url)
    renderLabelThemeDrafts()
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    const upButton = target.closest<HTMLButtonElement>('[data-role="move-product-image-up"]')
    if (upButton) {
      moveProductImageDraft(upButton.dataset.id || '', -1)
      return
    }
    const downButton = target.closest<HTMLButtonElement>('[data-role="move-product-image-down"]')
    if (downButton) {
      moveProductImageDraft(downButton.dataset.id || '', 1)
      return
    }
    const button = target.closest<HTMLButtonElement>('[data-role="remove-product-image"]')
    if (!button) return
    removeProductImageDraft(button.dataset.id || '')
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('dragstart', (event) => {
    const target = event.target as HTMLElement
    const item = target.closest<HTMLElement>('[data-role="product-image-item"]')
    const dataTransfer = (event as DragEvent).dataTransfer
    if (!item || !dataTransfer) return
    const id = item.dataset.id || ''
    if (!id) return
    dataTransfer.effectAllowed = 'move'
    dataTransfer.setData('text/plain', id)
    item.style.opacity = '0.55'
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('dragend', (event) => {
    const target = event.target as HTMLElement
    const item = target.closest<HTMLElement>('[data-role="product-image-item"]')
    if (item) item.style.opacity = ''
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('dragover', (event) => {
    event.preventDefault()
    const target = event.target as HTMLElement
    const item = target.closest<HTMLElement>('[data-role="product-image-item"]')
    if (item) item.style.outline = '2px dashed var(--rose)'
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('dragleave', (event) => {
    const target = event.target as HTMLElement
    const item = target.closest<HTMLElement>('[data-role="product-image-item"]')
    if (item) item.style.outline = ''
  })
  document.getElementById('productImagesPreviewContainer')?.addEventListener('drop', (event) => {
    event.preventDefault()
    const target = event.target as HTMLElement
    const item = target.closest<HTMLElement>('[data-role="product-image-item"]')
    const dataTransfer = (event as DragEvent).dataTransfer
    if (!item || !dataTransfer) return
    const sourceId = dataTransfer.getData('text/plain')
    const targetId = item.dataset.id || ''
    reorderProductImageDraft(sourceId, targetId)
  })
  qs<HTMLButtonElement>('clearNewProductImagesBtn').addEventListener('click', () => {
    clearNewProductImageDrafts()
  })
  qs<HTMLButtonElement>('saveSchoolBtn').addEventListener('click', () => void saveSchool())
  qs<HTMLButtonElement>('resetEscola').addEventListener('click', clearSchoolForm)
  qs<HTMLButtonElement>('savePaymentMethodBtn').addEventListener('click', () => void savePaymentMethod())
  qs<HTMLButtonElement>('deletePaymentMethodBtn').addEventListener('click', () => void deletePaymentMethod())
  qs<HTMLButtonElement>('resetPaymentMethod').addEventListener('click', clearPaymentMethodForm)
  qs<HTMLInputElement>('cfgLogoFile').addEventListener('change', (event) => {
    const file = (event.target as HTMLInputElement).files?.[0] || null
    state.currentLogoFile = file
    state.removeLogo = false
    setImagePreview('cfgLogoPreview', 'cfgLogoEmpty', file ? URL.createObjectURL(file) : state.config.logo_url)
  })
  qs<HTMLInputElement>('cfgFaviconFile').addEventListener('change', (event) => {
    const file = (event.target as HTMLInputElement).files?.[0] || null
    state.currentFaviconFile = file
    state.removeFavicon = false
    const previewUrl = file ? URL.createObjectURL(file) : state.config.favicon_url
    setImagePreview('cfgFaviconPreview', 'cfgFaviconEmpty', previewUrl)
    applyFavicon(previewUrl)
  })
  qs<HTMLInputElement>('cfgBannerImagesFile').addEventListener('change', (event) => {
    const files = Array.from((event.target as HTMLInputElement).files || [])
    state.currentBannerFiles = files
    renderBannerImagesPreview()
  })
  qs<HTMLDivElement>('cfgBannerImagesPreview').addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    const button = target.closest<HTMLButtonElement>('[data-role="remove-banner-image"]')
    if (!button) return
    const url = button.dataset.url || ''
    if (url) state.bannerImagesToRemove.add(url)
    renderBannerImagesPreview()
  })
  qs<HTMLButtonElement>('clearNewBannerImagesBtn').addEventListener('click', () => {
    state.currentBannerFiles = []
    qs<HTMLInputElement>('cfgBannerImagesFile').value = ''
    renderBannerImagesPreview()
  })
  qs<HTMLButtonElement>('removeLogoBtn').addEventListener('click', () => {
    state.currentLogoFile = null
    state.removeLogo = true
    qs<HTMLInputElement>('cfgLogoFile').value = ''
    setImagePreview('cfgLogoPreview', 'cfgLogoEmpty', null)
  })
  qs<HTMLButtonElement>('removeFaviconBtn').addEventListener('click', () => {
    state.currentFaviconFile = null
    state.removeFavicon = true
    qs<HTMLInputElement>('cfgFaviconFile').value = ''
    setImagePreview('cfgFaviconPreview', 'cfgFaviconEmpty', null)
    applyFavicon(null)
  })
  qs<HTMLInputElement>('cfgHeroBannerFile').addEventListener('change', (event) => {
    const file = (event.target as HTMLInputElement).files?.[0] || null
    state.currentHeroBannerFile = file
    state.removeHeroBanner = false
    setImagePreview('cfgHeroBannerPreview', 'cfgHeroBannerEmpty', file ? URL.createObjectURL(file) : state.config.hero_banner_url)
  })
  qs<HTMLButtonElement>('removeHeroBannerBtn').addEventListener('click', () => {
    state.currentHeroBannerFile = null
    state.removeHeroBanner = true
    qs<HTMLInputElement>('cfgHeroBannerFile').value = ''
    setImagePreview('cfgHeroBannerPreview', 'cfgHeroBannerEmpty', null)
  })
  qs<HTMLButtonElement>('addNavButtonBtn').addEventListener('click', () => {
    if (!Array.isArray(state.config.nav_buttons)) state.config.nav_buttons = []
    state.config.nav_buttons.push({ label: 'Nova Categoria', category: '' })
    renderNavButtonsInputs()
  })
  document.getElementById('navButtonsContainer')?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    const removeBtn = target.closest<HTMLButtonElement>('[data-role="remove-nav-btn"]')
    if (removeBtn) {
      const index = Number(removeBtn.dataset.index)
      if (!Number.isNaN(index) && Array.isArray(state.config.nav_buttons)) {
        state.config.nav_buttons.splice(index, 1)
        renderNavButtonsInputs()
      }
    }
  })
  qs<HTMLButtonElement>('saveConfigBtn').addEventListener('click', () => void saveConfig())
  qs<HTMLButtonElement>('saveDeliveryLeadDaysBtn').addEventListener('click', () => void saveDeliveryLeadDaysSetting())
  qs<HTMLInputElement>('buscaProduto').addEventListener('input', renderProducts)
  qs<HTMLButtonElement>('toggleManualOrderBtn').addEventListener('click', () => toggleManualOrderForm())
  qs<HTMLButtonElement>('addManualOrderItemBtn').addEventListener('click', () => addManualOrderItemRow())
  qs<HTMLButtonElement>('cancelManualOrderBtn').addEventListener('click', () => { clearManualOrderForm(); toggleManualOrderForm(false) })
  qs<HTMLButtonElement>('saveManualOrderBtn').addEventListener('click', () => void saveManualOrder())
  qs<HTMLButtonElement>('ordersActiveViewBtn').addEventListener('click', () => { state.ordersViewMode = 'active'; renderOrders() })
  qs<HTMLButtonElement>('ordersHistoryViewBtn').addEventListener('click', () => { state.ordersViewMode = 'history'; renderOrders() })
  qs<HTMLInputElement>('ordersHistoryMonth').addEventListener('change', renderOrders)
  qs<HTMLButtonElement>('clearHistoryMonthBtn').addEventListener('click', () => { qs<HTMLInputElement>('ordersHistoryMonth').value = ''; renderOrders() })
  qs<HTMLButtonElement>('applyReportFilter').addEventListener('click', renderOrders)
  qs<HTMLButtonElement>('clearReportFilter').addEventListener('click', () => {
    qs<HTMLInputElement>('reportStartDate').value = ''
    qs<HTMLInputElement>('reportEndDate').value = ''
    qs<HTMLSelectElement>('reportSchoolFilter').value = ''
    document.querySelectorAll<HTMLInputElement>('#reportStatusFilter input').forEach((input) => { input.checked = false })
    qs<HTMLInputElement>('ordersHistoryMonth').value = ''
    renderOrders()
  })
  qs<HTMLButtonElement>('exportReportExcel').addEventListener('click', exportFilteredOrdersExcel)
  qs<HTMLButtonElement>('exportReportPdf').addEventListener('click', exportFilteredOrdersPdf)
  document.querySelectorAll<HTMLInputElement>('#reportStatusFilter input').forEach((input) => input.addEventListener('change', renderOrders))
  qs<HTMLSelectElement>('reportSchoolFilter').addEventListener('change', renderOrders)
  qs<HTMLInputElement>('reportStartDate').addEventListener('change', renderOrders)
  qs<HTMLInputElement>('reportEndDate').addEventListener('change', renderOrders)
  qs<HTMLSelectElement>('pRequiresSchool').addEventListener('change', updateProductSchoolFields)
  qs<HTMLSelectElement>('pTrackStock').addEventListener('change', updateProductStockFields)
  updateProductSchoolFields()
  updateProductStockFields()

  document.addEventListener('click', async (event) => {
    const target = event.target as HTMLElement
    const role = target.dataset.role
    const id = target.dataset.id
    if (!role || !id) return

    if (role === 'edit-product') editProduct(id)
    if (role === 'duplicate-product') duplicateProduct(id)
    if (role === 'edit-school') editSchool(id)
    if (role === 'edit-payment') editPaymentMethod(id)
    if (role === 'edit-order') editOrder(id)
    if (role === 'delete-product') {
      await AdminService.invoke('delete-product', { id })
      await loadData()
    }
    if (role === 'delete-school') {
      await AdminService.invoke('delete-school', { id })
      await loadData()
    }
    if (role === 'delete-payment') {
      await AdminService.invoke('delete-payment-method', { id })
      await loadData()
    }
    if (role === 'delete-order') {
      await AdminService.invoke('delete-order', { id })
      await loadData()
    }
    if (role === 'add-manual-row') {
      addManualOrderItemRow()
      renderManualOrderTotals()
    }
    if (role === 'remove-manual-row') {
      document.querySelector(`tr[data-manual-row-id="${id}"]`)?.remove()
      if (!qs<HTMLTableSectionElement>('manualOrderItemsTable').children.length) addManualOrderItemRow()
      renderManualOrderTotals()
    }
  })

  document.addEventListener('input', (event) => {
    const target = event.target as HTMLElement
    if (target.closest('#manualOrderItemsTable')) renderManualOrderTotals()
  })

  document.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement

    if (target.classList.contains('manual-product-select')) {
      const select = target as unknown as HTMLSelectElement
      const rowId = select.dataset.rowId || ''
      const product = state.products.find((item) => item.id === select.value)
      const priceInput = document.querySelector<HTMLInputElement>(`.manual-sale-price-input[data-row-id="${rowId}"]`)
      if (priceInput) priceInput.value = String(Number(product?.sale_price || 0))
      updateManualSizeSelect(rowId, select.value)
      renderManualOrderTotals()
      return
    }

    const role = target.dataset.role
    const id = target.dataset.id
    if (!role || !id) return
    const order = state.orders.find((item) => item.id === id)
    if (order && isCancelled(order)) {
      target.checked = false
      return
    }
    if (role === 'toggle-paid') void updateOrderStatus(id, 'paid', target.checked)
    if (role === 'toggle-delivered') void updateOrderStatus(id, 'delivered', target.checked)

    const selectTarget = event.target as HTMLSelectElement
    if (selectTarget.classList.contains('manual-product-select')) {
      const rowId = selectTarget.dataset.rowId || ''
      const product = state.products.find((item) => item.id === selectTarget.value)
      const priceInput = document.querySelector<HTMLInputElement>(`.manual-sale-price-input[data-row-id="${rowId}"]`)
      if (product && priceInput && (!priceInput.value || Number(priceInput.value) === 0)) priceInput.value = String(product.sale_price)
      updateManualSizeSelect(rowId, selectTarget.value)
      renderManualOrderTotals()
    }
    if (selectTarget.classList.contains('manual-school-select')) renderManualOrderTotals()
  })
}

async function init() {
  // Initialize Vercel Analytics
  inject()
  injectSpeedInsights()

  renderShell()
  providersView(qs<HTMLDivElement>('providersRoot'))
  bindEvents()
  setupAdminInstallPrompt()
  void registerAdminPwa()
  clearManualOrderForm()
  await bindAuthState()
}

void init().catch((error) => {
  renderShell()
  setStatus('authStatus', error instanceof Error ? error.message : 'Erro ao iniciar painel.', 'error')
})
