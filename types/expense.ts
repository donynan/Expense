export type ExpenseStatus = 'OPEN' | 'PENDING' | 'APPROVED';

export interface ExpenseCategory {
  id: string;
  name: string;
}

export interface LineItem {
  id: string;
  date: string;
  description: string;
  category: string;
  cost: number;
  imageUri?: string;
  action?: string | null;
  name?: string;
  expenseId?: string;
  categoryId?: string;
  status?: string;
  linePatternId?: number;
  createDate?: string;
  updateDate?: string;
  imageName?: string;
}

export interface Expense {
  id: string;
  title: string;
  description: string;
  cost: number;
  status: ExpenseStatus;
  approver: string;
  dateSubmitted: string;
  comments: string;
  lineItems: LineItem[];
  lineItemsLoaded?: boolean;
  recordStatus?: string;
  userId?: string;
}
