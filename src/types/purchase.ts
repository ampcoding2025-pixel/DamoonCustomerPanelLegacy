/** Purchase request line item stored locally and synced to Didar. */
export interface PurchaseItem {
  productId: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
  quantity: number;
}

/** Product row shown in the purchase catalog UI. */
export interface CatalogProduct {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
}

/** Customer-facing purchase history row. */
export interface PurchaseHistoryItem {
  id: string;
  dealId: string;
  title: string;
  status: string;
  statusLabel: string;
  statusClass: string;
  pipelineStageTitle: string;
  note: string;
  items: PurchaseItem[];
  createdAt: string;
  customerRating?: number;
  customerReview?: string;
  customerReviewAt?: string;
  didarDealId?: string;
}
