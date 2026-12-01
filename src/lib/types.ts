

export type DeliveryZone = {
  name: string;
  fee: number;
  keywords: string[];
  cepPrefixes: string[];
  showInNotice?: boolean;
  /** Texto curto exibido abaixo do nome no aviso (ex.: "A partir de 01/11/2026") */
  notice?: string;
};

export type StoreSettings = {
  storeName: string;
  storeCity: string;
  storeAddress: string;
  pixKey: string;
  storePhone: string;
  logoUrl?: string;
  accessControlEnabled?: boolean;
  commercialHourStart?: string;
  commercialHourEnd?: string;
  solicitationsTrashRetentionDays?: number;
  wapiInstance?: string;
  wapiToken?: string;
  deliveryZones?: DeliveryZone[];
  /** Dados legais exibidos no rodapé e nas políticas (Decreto 7.962/2013 e LGPD). */
  companyLegalName?: string; // Razão social
  cnpj?: string;
  storeEmail?: string; // E-mail de atendimento
  privacyOfficer?: string; // Encarregado de dados (LGPD art. 41) — nome ou setor
  privacyEmail?: string; // Canal do titular para pedidos LGPD
};

export type BannerLinkType = 'none' | 'category' | 'product' | 'offers' | 'whatsapp' | 'url';

export type StoreBanner = {
  id: string;
  /** 'image' = banner com imagem; 'offers' = banner automático de ofertas */
  kind: 'image' | 'offers';
  title: string;
  desktopImage?: string; // 1600 x 400
  mobileImage?: string;  // 1200 x 800 (opcional)
  linkType: BannerLinkType;
  linkValue?: string;    // nome da categoria, id do produto ou URL
  startDate?: string;    // yyyy-mm-dd
  endDate?: string;      // yyyy-mm-dd
  active: boolean;
};

export type AsaasSettings = {
  env?: 'sandbox' | 'production';
  accessToken?: string;
  webhookToken?: string;
};


export type Product = {
  id: string;
  code?: string;
  name: string;
  description: string;
  longDescription: string;
  price: number;
  originalPrice?: number;
  cost?: number;
  onSale?: boolean;
  promotionEndDate?: string;
  isHidden?: boolean;
  category: string;
  subcategory?: string;
  stock: number;
  minStock?: number; // Added
  unit?: string; // Added ('UN', 'KG', 'L')
  imageUrl?: string; // Legacy support or single image
  imageUrls: string[];
  maxInstallments?: number;
  paymentCondition?: string;
  commissionType?: 'percentage' | 'fixed';
  commissionValue?: number;
  dimensions?: string; // Added
  "data-ai-hint"?: string;
  createdAt: string;
  deletedAt?: string; // Soft delete timestamp
};

export type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
};

export type Attachment = {
  name: string;
  type: 'image' | 'pdf';
  url: string;
  comment?: string;
  addedAt?: string; // ISO String
  addedBy?: string; // User name
};

export type CustomerInfo = {
  id: string;
  code?: string;
  name: string;
  cpf?: string;
  phone: string;
  phone2?: string;
  phone3?: string;
  email?: string;
  zip: string;
  address: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  password?: string;
  observations?: string;
  sellerId?: string;
  sellerName?: string;
  blocked?: boolean;
  blockedReason?: string;
  rating?: number;
  source?: 'active' | 'blocked' | 'trash';
};

export type Payment = {
  id: string;
  amount: number;
  date: string;
  method: 'Dinheiro' | 'Pix' | 'Cartão (Crédito)' | 'Cartão (Débito)';
  change?: number;
  receivedBy?: string; // User name
}

export type Installment = {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  status: 'Pendente' | 'Pago' | 'Parcial';
  paidAmount: number;
  paymentDate?: string;
  payments: Payment[];
}

export type PaymentMethod = 'Crediário' | 'Pix' | 'Dinheiro' | 'Cartão Crédito' | 'Cartão Débito';

export type AsaasInstallmentCharge = {
  installmentNumber: number;
  chargeId: string;
  status: string;
  invoiceUrl: string;
  createdAt: string;
};

export type AsaasPaymentInfo = {
  customerId?: string;
  // Per-installment charges (new flow)
  charges?: AsaasInstallmentCharge[];
  // Legacy single-payment fields
  paymentId?: string;
  status?: string | null;
  lastEvent?: string;
  updatedAt?: string;
  paidAt?: string | null;
  pix?: {
    payload?: string;
    encodedImage?: string | null;
    expirationDate?: string | null;
  };
};

export type Order = {
  id: string;
  customer: CustomerInfo;
  items: CartItem[];
  total: number;
  subtotal?: number; // Added
  discount?: number;
  downPayment?: number;
  deliveryFee?: number;
  deliveryFeePaid?: boolean;
  installments: number;
  installmentValue: number;
  date: string;
  firstDueDate?: Date;
  status: 'Processando' | 'Enviado' | 'Entregue' | 'Cancelado' | 'Excluído';
  paymentMethod: PaymentMethod;
  installmentDetails: Installment[];
  installmentCardDetails?: any; // Legacy or specific structure
  trackingCode?: string; // Added
  attachments?: Attachment[];
  sellerId?: string;
  sellerName?: string;
  commission?: number;
  commissionDate?: string; // Added
  commissionPaid?: boolean;
  isCommissionManual?: boolean;
  observations?: string;
  source?: 'Online' | 'Manual';
  createdAt?: string;
  createdById?: string;
  createdByName?: string;
  createdByRole?: OrderCreatorRole;
  createdIp?: string;
  asaas?: AsaasPaymentInfo;
  printLogs?: PrintLogEntry[];
};

export type PrintLogEntry = {
  userId: string | null;
  userName: string;
  printedAt: string;
};

export type CommissionPayment = {
  id: string;
  sellerId: string;
  sellerName: string;
  amount: number;
  paymentDate: string;
  period: string;
  orderIds: string[];
};

export type UserRole = 'admin' | 'gerente' | 'vendedor' | 'vendedor_externo' | 'vendedor_cobranca';

export type OrderCreatorRole = UserRole | 'cliente';

export type User = {
  id: string;
  username: string;
  password?: string;
  name: string;
  role: UserRole;
  active?: boolean;
  canBeAssigned?: boolean;
};

export type Category = {
  id: string;
  name: string;
  order: number;
  subcategories: string[];
};

export type AuditLog = {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  details: string;
};

export type AppSection =
  | 'dashboard'
  | 'pedidos'
  | 'cobrancas'
  | 'criar-pedido'
  | 'solicitacoes'
  | 'clientes'
  | 'produtos'
  | 'categorias'
  | 'financeiro'
  | 'minhas-comissoes'
  | 'auditoria'
  | 'configuracao'
  | 'usuarios'
  | 'avarias'
  | 'pastas'
  | 'estoque'
  | 'caixa'
  | 'validar-pix'
  | 'relatorios-vendas'
  | 'relatorios-produtos'
  | 'relatorios-clientes'
  | 'relatorios-financeiro';

export type FinancialPeriod = 'today' | 'week' | 'month' | 'year' | 'custom';

export type FinancialFilters = {
  period: FinancialPeriod;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string;   // YYYY-MM-DD
};

export type OverdueInstallment = {
  orderId: string;
  customerName: string;
  sellerName?: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  remaining: number;
};

export type FinancialReportOrder = {
  id: string;
  customerName: string;
  sellerName?: string;
  total: number;
  date: string;
  status: string;
  paymentMethod: string;
  downPayment: number;
  commission: number;
};

export type FinancialReport = {
  totalVendido: number;
  totalRecebido: number;
  totalEmAberto: number;
  totalVencido: number;
  lucroBruto: number;
  custoTotal: number;
  comissoesGeradas: number;
  comissoesPagas: number;
  totalPedidos: number;
  parcelasVencidas: number;
  monthlyData: { name: string; vendido: number; recebido: number }[];
  overdueInstallments: OverdueInstallment[];
  recentOrders: FinancialReportOrder[];
};

export type CashRegisterStatus = 'ABERTO' | 'FECHADO';
export type CashMovementType = 'ABERTURA' | 'RECEBIMENTO' | 'ENTRADA_PEDIDO' | 'QUITACAO' | 'SANGRIA' | 'SUPRIMENTO' | 'ESTORNO';
export type CashPaymentMethod = 'DINHEIRO' | 'PIX' | 'CARTAO' | 'BOLETO' | 'OUTRO';

export type CashRegister = {
  id: string;
  openedById: string;
  openedByName: string;
  openingAmount: number;
  closingAmount?: number;
  expectedAmount?: number;
  difference?: number;
  status: CashRegisterStatus;
  openedAt: string;
  closedAt?: string;
  movements?: CashMovement[];
};

export type CashMovement = {
  id: string;
  cashRegisterId: string;
  type: CashMovementType;
  paymentMethod: CashPaymentMethod;
  amount: number;
  reason?: string;
  referenceType?: string;
  referenceId?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
};

export type StockMovementType = 'ENTRADA' | 'SAIDA' | 'AJUSTE' | 'AVARIA' | 'VENDA';

export type StockMovement = {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantity: number;
  unitCost?: number;
  totalCost?: number;
  reason?: string;
  referenceId?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
};

export type FolderFile = {
  id: string;
  folderId: string;
  name: string;
  fileType: 'image' | 'document';
  mimeType?: string;
  size?: number;
  dataUrl: string;
  observations?: string;
  createdAt: string;
};

export type PersonFolder = {
  id: string;
  name: string;
  observations?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  files: FolderFile[];
};

export type RolePermissions = Record<UserRole, AppSection[]>;

export type StockAuditProduct = {
  productId: string;
  productName: string;
  systemStock: number;
  physicalCount: number | null;
  difference: number | null;
};

export type StockAudit = {
  id: string; // e.g., "audit-2023-12"
  month: string;
  year: string;
  createdAt: string; // ISO String
  auditedBy: string; // User ID
  auditedByName: string;
  products: StockAuditProduct[];
};

export type Avaria = {
  id: string;
  createdAt: string; // ISO String
  createdBy: string; // User ID
  createdByName: string; // User name
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  description: string;
};

export type ChatAttachment = {
  name: string;
  type: 'image' | 'pdf'; // or more types like 'video', 'document'
  url: string; // data:URL or a real URL
};

export type ChatMessage = {
  id: string;
  text: string;
  timestamp: string; // ISO String
  sender: 'visitor' | 'seller';
  senderName: string; // "Visitante" or seller's name
  sessionId: string;
  attachment?: ChatAttachment;
  type?: 'survey' | 'feedback';
  rating?: 'Ótimo' | 'Bom' | 'Ruim';
};

export type ChatSession = {
  id: string; // Corresponds to visitorId
  visitorId: string;
  visitorName?: string;
  status: 'open' | 'active' | 'closed' | 'awaiting-feedback';
  createdAt: string; // ISO String
  lastMessageAt: string; // ISO String
  lastMessageText: string;
  sellerId?: string;
  sellerName?: string;
  unreadBySeller: boolean;
  unreadByVisitor: boolean;
  satisfaction?: 'Ótimo' | 'Bom' | 'Ruim';
};

// This can be removed if not used elsewhere, but good for type safety
export type WhatsAppIconProps = {};
