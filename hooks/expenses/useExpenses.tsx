import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { deleteAuthItemAsync, getAuthItemAsync } from '@/utils/auth/authStorage';
import {
  normalizeLinePatternIds,
  sortLineItemsByPattern,
} from '@/utils/expense/sortLineItems';
import type { Expense, ExpenseCategory, ExpenseStatus, LineItem } from '@/types';

const API_BASE_URL = 'https://qmswebapi-uat-fne9cuc8hkg9grep.northcentralus-01.azurewebsites.net';
const PAGE_SIZE = 10;

interface ExpenseApiItem {
  ExpenseId: string;
  ExpenseTitle: string;
  Description: string | null;
  Status: string | null;
  ApprovalStatus: string;
  TotalPrice: number;
  UserID: string | null;
  ExpenseLines: null;
}

interface ExpenseLineApiItem {
  Action: string | null;
  ExpenseLineId: string;
  ExpenseId: string;
  ExpenseName: string;
  CategoryName: string;
  CategoryId: string;
  Description: string | null;
  Amount: number;
  Status: string | null;
  ExpenseDate: string;
  LinePatternId: number;
  CreateDate: string;
  UpdateDate: string;
  ImageName: string | null;
  ImageURL: string | null;
}

interface ExpenseDetailsResponse {
  Data: (Omit<ExpenseApiItem, 'ExpenseLines'> & {
    ExpenseLines: ExpenseLineApiItem[] | null;
  }) | null;
  TotalAmount: number;
  Success: boolean;
  Message?: string;
}

interface ExpenseCategoryApiItem {
  CategoryId: string;
  CategoryName: string;
}

interface ExpenseCategoryListResponse {
  Data: ExpenseCategoryApiItem[];
  Success: boolean;
  Message?: string;
}

interface ExpenseListResponse {
  TotalPages: number;
  Data: ExpenseApiItem[];
  Success: boolean;
  Message?: string;
}

interface CreateExpenseInput {
  title: string;
  description: string;
  recordStatus: 'Y' | 'N';
  approvalStatus: ExpenseStatus;
  totalPrice: number;
}

type NewExpenseLine = Omit<LineItem, 'id'>;

type SaveExpenseLineInput =
  | { action: 'ADD'; lineItem: NewExpenseLine }
  | { action: 'UPDATE'; lineItem: LineItem };

type ManageExpenseCategoryInput =
  | { action: 'INSERT'; name: string }
  | { action: 'UPDATE'; id: string; name: string }
  | { action: 'DELETE'; id: string };

interface ExpenseContextValue {
  expenses: Expense[];
  currentUserId: string | null;
  isLoading: boolean;
  error: string | null;
  refreshExpenses: () => Promise<void>;
  loadExpenseCategories: () => Promise<ExpenseCategory[]>;
  manageExpenseCategory: (input: ManageExpenseCategoryInput) => Promise<void>;
  loadExpenseDetails: (expenseId: string) => Promise<LineItem[]>;
  getStatusTotals: () => Record<ExpenseStatus, number>;
  getExpenseById: (id: string) => Expense | undefined;
  addExpense: (expense: Expense) => void;
  createExpense: (input: CreateExpenseInput) => Promise<void>;
  updateExpense: (updatedExpense: Expense) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  addLineItem: (expenseId: string, lineItem: NewExpenseLine) => Promise<LineItem>;
  deleteLineItem: (expenseId: string, lineId: string) => Promise<void>;
  updateLineItem: (expenseId: string, updatedLineItem: LineItem) => Promise<void>;
}

const ExpenseContext = createContext<ExpenseContextValue | null>(null);

function mapExpense(item: ExpenseApiItem): Expense {
  const status = item.ApprovalStatus?.toUpperCase();
  if (status !== 'OPEN' && status !== 'PENDING' && status !== 'APPROVED') {
    throw new Error(`Unknown approval status for expense ${item.ExpenseId}.`);
  }

  return {
    id: item.ExpenseId,
    title: item.ExpenseTitle,
    description: item.Description || '',
    cost: Number(item.TotalPrice),
    status,
    approver: '',
    dateSubmitted: '',
    comments: '',
    lineItems: [],
    lineItemsLoaded: false,
    recordStatus: item.Status || undefined,
    userId: item.UserID || undefined,
  };
}

function mapExpenseLine(item: ExpenseLineApiItem): LineItem {
  const cost = Number(item.Amount);
  if (!Number.isFinite(cost)) {
    throw new Error(`The expense service returned an invalid amount for line ${item.ExpenseLineId}.`);
  }

  return {
    id: item.ExpenseLineId,
    action: item.Action,
    expenseId: item.ExpenseId,
    name: item.ExpenseName,
    category: item.CategoryName,
    categoryId: item.CategoryId,
    description: item.Description || '',
    cost,
    status: item.Status || undefined,
    date: item.ExpenseDate,
    linePatternId: item.LinePatternId,
    createDate: item.CreateDate,
    updateDate: item.UpdateDate,
    imageName: item.ImageName || undefined,
    imageUri: item.ImageURL || undefined,
  };
}

async function saveExpenseLine(
  expenseId: string,
  input: SaveExpenseLineInput,
  token: string
): Promise<void> {
  const { action, lineItem } = input;
  if (action === 'UPDATE' && !lineItem.id) {
    throw new Error('The expense line is missing its ID. Refresh the expense and try again.');
  }
  const response = await fetch(`${API_BASE_URL}/api/Expense/ManageExpenseLine`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      Action: action,
      ExpenseId: expenseId,
      ...(input.action === 'UPDATE'
        ? {
            ExpenseLineId: input.lineItem.id,
          }
        : {}),
      ExpenseName: lineItem.name || '',
      CategoryName: lineItem.category,
      CategoryId: lineItem.categoryId || '',
      Description: lineItem.description,
      Amount: lineItem.cost,
      Status: lineItem.status || 'Y',
      ExpenseDate: lineItem.date,
      LinePatternId: lineItem.linePatternId ?? 0,
      ...(action === 'UPDATE' || (lineItem.imageUri && /^https?:\/\//i.test(lineItem.imageUri))
        ? {
            ImageName: lineItem.imageUri && /^https?:\/\//i.test(lineItem.imageUri)
              ? lineItem.imageName || ''
              : '',
            ImageURL: lineItem.imageUri && /^https?:\/\//i.test(lineItem.imageUri)
              ? lineItem.imageUri
              : '',
          }
        : {}),
    }),
  });

  let result: { Success?: boolean; Message?: string } | null = null;
  let responseText = '';
  let responseWasJson = false;
  if (response.status !== 204) {
    responseText = await response.text();
    if (responseText.trim()) {
      try {
        result = JSON.parse(responseText);
        responseWasJson = true;
      } catch {
        // Preserve the exact response below for both logs and the UI.
      }
    }
  }

  if (response.status === 401) {
    await deleteAuthItemAsync('expense_auth');
    throw new Error('Your session has expired. Please sign in again.');
  }
  if (!response.ok || result?.Success === false) {
    const fallbackMessage =
      action === 'ADD'
        ? 'Unable to add the expense line.'
        : `Unable to update the expense line (HTTP ${response.status}).`;
    console.error('ManageExpenseLine failed:', {
      status: response.status,
      body: responseText,
    });
    throw new Error(
      responseText.trim()
        ? `HTTP ${response.status}: ${responseWasJson && result?.Message ? result.Message : responseText}`
        : result?.Message || fallbackMessage
    );
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unable to load expenses.';
}

export function ExpenseProvider({ children }: { children: ReactNode }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshExpenses = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const savedAuth = await getAuthItemAsync('expense_auth');
      if (!savedAuth) {
        setCurrentUserId(null);
        throw new Error('Your session has expired. Please sign in again.');
      }

      const auth: { token?: string; user?: { UserId?: string } } = JSON.parse(savedAuth);
      setCurrentUserId(auth.user?.UserId || null);
      if (!auth.token) {
        throw new Error('Your session has expired. Please sign in again.');
      }

      const loadedExpenses: Expense[] = [];
      let totalPages = 1;

      for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        const query = new URLSearchParams({
          approvalStatus: '',
          search: '',
          pageNumber: String(pageNumber),
          pageSize: String(PAGE_SIZE),
          sortBy: '',
          sortDir: '',
        });
        const response = await fetch(
          `${API_BASE_URL}/api/Expense/GetExpenseList?${query.toString()}`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${auth.token}`,
            },
          }
        );

        let result: ExpenseListResponse;
        try {
          result = await response.json();
        } catch {
          throw new Error('The expense service returned an invalid response.');
        }

        if (response.status === 401) {
          await deleteAuthItemAsync('expense_auth');
          throw new Error('Your session has expired. Please sign in again.');
        }
        if (!response.ok || result.Success !== true) {
          throw new Error(result.Message || 'Unable to load expenses from the server.');
        }
        if (!Array.isArray(result.Data) || !Number.isInteger(result.TotalPages)) {
          throw new Error('The expense service returned an unexpected response.');
        }

        totalPages = result.TotalPages;
        loadedExpenses.push(...result.Data.map(mapExpense));
      }

      setExpenses(previous =>
        loadedExpenses.map(loadedExpense => {
          const existingExpense = previous.find(expense => expense.id === loadedExpense.id);
          return existingExpense?.lineItemsLoaded
            ? {
                ...loadedExpense,
                lineItems: existingExpense.lineItems,
                lineItemsLoaded: true,
                cost: existingExpense.cost,
              }
            : loadedExpense;
        })
      );
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadExpenseDetails = useCallback(async (expenseId: string): Promise<LineItem[]> => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const query = new URLSearchParams({ expenseId });
    const response = await fetch(
      `${API_BASE_URL}/api/Expense/GetExpenseDetails?${query.toString()}`,
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${auth.token}`,
        },
      }
    );

    let result: ExpenseDetailsResponse;
    try {
      result = await response.json();
    } catch {
      throw new Error('The expense service returned an invalid response.');
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result.Success !== true) {
      throw new Error(result.Message || 'Unable to load expense details from the server.');
    }
    if (!result.Data) {
      throw new Error('The expense service returned unexpected expense details.');
    }
    if (result.Data.ExpenseLines !== null && !Array.isArray(result.Data.ExpenseLines)) {
      throw new Error('The expense service returned unexpected line item details.');
    }
    const totalAmount = Number(result.TotalAmount);
    if (!Number.isFinite(totalAmount)) {
      throw new Error('The expense service returned an invalid total amount.');
    }

    const loadedLineItems = (result.Data.ExpenseLines || []).map(mapExpenseLine);
    const lineItems = normalizeLinePatternIds(loadedLineItems);

    // The expense API can return duplicate LinePatternId values (often all 1).
    // Normalizing only in React makes the UI look ordered but leaves the saved
    // records unchanged. Persist the repaired positions so later reads and
    // newly added line items use the same sequence.
    const normalizedById = new Map(lineItems.map(item => [item.id, item]));
    for (const original of loadedLineItems) {
      const normalized = normalizedById.get(original.id);
      if (normalized && original.linePatternId !== normalized.linePatternId) {
        await saveExpenseLine(
          expenseId,
          { action: 'UPDATE', lineItem: normalized },
          auth.token
        );
      }
    }

    const expenseDetails = mapExpense({
      ...result.Data,
      ExpenseLines: null,
    });

    setExpenses(previous => {
      const existingExpense = previous.find(expense => expense.id === expenseId);
      if (!existingExpense) {
        return [
          ...previous,
          {
            ...expenseDetails,
            lineItems,
            lineItemsLoaded: true,
            cost: totalAmount,
          },
        ];
      }

      return previous.map(expense =>
        expense.id === expenseId
          ? {
              ...expense,
              lineItems,
              lineItemsLoaded: true,
              cost: totalAmount,
            }
          : expense
      );
    });
    return lineItems;
  }, []);

  const loadExpenseCategories = useCallback(async (): Promise<ExpenseCategory[]> => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const response = await fetch(`${API_BASE_URL}/api/Expense/GetCategoryList`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
    });

    let result: ExpenseCategoryListResponse;
    try {
      result = await response.json();
    } catch {
      throw new Error('The category service returned an invalid response.');
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result.Success !== true) {
      throw new Error(result.Message || 'Unable to load expense categories.');
    }
    if (!Array.isArray(result.Data)) {
      throw new Error('The category service returned an unexpected response.');
    }

    return result.Data.map(category => {
      if (!category.CategoryId || !category.CategoryName) {
        throw new Error('The category service returned a category without an ID or name.');
      }
      return {
        id: category.CategoryId,
        name: category.CategoryName,
      };
    });
  }, []);

  const manageExpenseCategory = useCallback(async (input: ManageExpenseCategoryInput) => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const body = input.action === 'INSERT'
      ? {
          Action: input.action,
          CategoryName: input.name,
          Status: 'Y',
        }
      : input.action === 'UPDATE'
        ? {
            Action: input.action,
            CategoryId: input.id,
            CategoryName: input.name,
            Status: 'Y',
          }
        : {
            Action: input.action,
            CategoryId: input.id,
          };

    const response = await fetch(`${API_BASE_URL}/api/Expense/ManageCategory`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify(body),
    });

    let result: { Success?: boolean; Message?: string } | null = null;
    if (response.status !== 204) {
      try {
        result = await response.json();
      } catch {
        throw new Error('The category service returned an invalid response.');
      }
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result?.Success === false) {
      throw new Error(result?.Message || 'Unable to save the category.');
    }
  }, []);

  useEffect(() => {
    void refreshExpenses();
  }, [refreshExpenses]);

  const getStatusTotals = () => {
    const totals: Record<ExpenseStatus, number> = { OPEN: 0, PENDING: 0, APPROVED: 0 };
    expenses.forEach(expense => {
      totals[expense.status] += expense.cost;
    });
    return totals;
  };

  const getExpenseById = (id: string) => expenses.find(expense => expense.id === id);

  const addExpense = (expense: Expense) => {
    setExpenses(previous => [...previous, expense]);
  };

  const createExpense = async (input: CreateExpenseInput) => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string; user?: { UserId?: string } } = JSON.parse(savedAuth);
    if (!auth.token || !auth.user?.UserId) {
      throw new Error('Your session is missing the signed-in user. Please sign in again.');
    }

    const response = await fetch(`${API_BASE_URL}/api/Expense/ManageExpense`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        Action: 'INSERT',
        ExpenseTitle: input.title,
        userId: auth.user.UserId,
        Description: input.description,
        Status: input.recordStatus,
        ApprovalStatus: input.approvalStatus,
        TotalPrice: input.totalPrice,
      }),
    });

    let result: { Success?: boolean; Message?: string } | null = null;
    if (response.status !== 204) {
      try {
        result = await response.json();
      } catch {
        throw new Error('The expense service returned an invalid response.');
      }
    }

    if (!response.ok || result?.Success === false) {
      if (response.status === 401) {
        await deleteAuthItemAsync('expense_auth');
        throw new Error('Your session has expired. Please sign in again.');
      }
      throw new Error(result?.Message || 'Unable to create the expense.');
    }

    await refreshExpenses();
  };

  const updateExpense = async (updatedExpense: Expense) => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const response = await fetch(`${API_BASE_URL}/api/Expense/ManageExpense`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        Action: 'UPDATE',
        ExpenseId: updatedExpense.id,
        ExpenseTitle: updatedExpense.title,
        Description: updatedExpense.description,
        Status: updatedExpense.recordStatus || 'Y',
        ApprovalStatus: updatedExpense.status,
        TotalPrice: updatedExpense.cost,
      }),
    });

    let result: { Success?: boolean; Message?: string } | null = null;
    if (response.status !== 204) {
      try {
        result = await response.json();
      } catch {
        throw new Error('The expense service returned an invalid response.');
      }
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result?.Success === false) {
      throw new Error(result?.Message || 'Unable to update the expense.');
    }

    setExpenses(previous =>
      previous.map(expense => expense.id === updatedExpense.id ? updatedExpense : expense)
    );
  };

  const deleteExpense = async (expenseId: string) => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const response = await fetch(`${API_BASE_URL}/api/Expense/ManageExpense`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        Action: 'DELETE',
        ExpenseId: expenseId,
      }),
    });

    let result: { Success?: boolean; Message?: string } | null = null;
    if (response.status !== 204) {
      try {
        result = await response.json();
      } catch {
        throw new Error('The expense service returned an invalid response.');
      }
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result?.Success === false) {
      throw new Error(result?.Message || 'Unable to delete the expense.');
    }

    setExpenses(previous => previous.filter(expense => expense.id !== expenseId));
  };

  const addLineItem = async (expenseId: string, lineItem: NewExpenseLine): Promise<LineItem> => {
    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    // Always derive the next position from a fresh server read. The add form
    // can be opened while the cached expense still has no line details, which
    // otherwise makes every new line appear to be position 1.
    const currentLineItems = await loadExpenseDetails(expenseId);
    const previousIds = new Set(currentLineItems.map(item => item.id));
    const nextLinePatternId = currentLineItems.reduce(
      (highest, item) => Math.max(highest, item.linePatternId ?? 0),
      0
    ) + 1;
    const lineItemToSave = { ...lineItem, linePatternId: nextLinePatternId };
    await saveExpenseLine(expenseId, { action: 'ADD', lineItem: lineItemToSave }, auth.token);
    let refreshedLines: LineItem[];
    try {
      refreshedLines = await loadExpenseDetails(expenseId);
    } catch (refreshError) {
      throw new Error(`Expense line was added, but its new ID could not be loaded: ${getErrorMessage(refreshError)}`);
    }
    const addedLine = refreshedLines
      .filter(item => !previousIds.has(item.id))
      .sort((a, b) => (b.createDate || '').localeCompare(a.createDate || ''))[0];
    if (!addedLine) {
      throw new Error('Expense line was added, but the server did not return its new line ID.');
    }
    return addedLine;
  };

  const deleteLineItem = async (expenseId: string, lineId: string) => {
    const expense = expenses.find(item => item.id === expenseId);
    const lineToDelete = expense?.lineItems.find(item => item.id === lineId);
    if (!expense || !lineToDelete) {
      throw new Error('The expense line is no longer available. Refresh the expense and try again.');
    }

    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const response = await fetch(`${API_BASE_URL}/api/Expense/ManageExpenseLine`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        Action: 'DELETE',
        ExpenseId: expenseId,
        ExpenseLineId: lineId,
      }),
    });

    let result: { Success?: boolean; Message?: string } | null = null;
    if (response.status !== 204) {
      const responseText = await response.text();
      if (responseText.trim()) {
        try {
          result = JSON.parse(responseText);
        } catch {
          if (!response.ok) {
            result = { Message: responseText };
          } else {
            throw new Error(
              `The expense service returned an invalid response (HTTP ${response.status}).`
            );
          }
        }
      }
    }

    if (response.status === 401) {
      await deleteAuthItemAsync('expense_auth');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result?.Success === false) {
      throw new Error(result?.Message || 'Unable to delete the expense line.');
    }

    const remainingLineItems = expense.lineItems
      .filter(item => item.id !== lineId)
      .sort((a, b) => {
        const positionDifference =
          (a.linePatternId ?? Number.MAX_SAFE_INTEGER) -
          (b.linePatternId ?? Number.MAX_SAFE_INTEGER);
        return positionDifference || a.id.localeCompare(b.id);
      });
    const originalPatterns = new Map(
      remainingLineItems.map(item => [item.id, item.linePatternId])
    );
    const lineItems = remainingLineItems.map((item, index) => ({
      ...item,
      linePatternId: index + 1,
    }));

    try {
      for (const lineItem of lineItems) {
        if (
          lineItem.expenseId &&
          originalPatterns.get(lineItem.id) !== lineItem.linePatternId
        ) {
          await saveExpenseLine(
            expenseId,
            { action: 'UPDATE', lineItem },
            auth.token
          );
        }
      }
    } catch (updateError) {
      try {
        await loadExpenseDetails(expenseId);
      } catch (refreshError) {
        throw new Error(
          `The line was deleted, but updating the remaining line positions failed: ${getErrorMessage(updateError)}. Refreshing the list also failed: ${getErrorMessage(refreshError)}`
        );
      }
      throw new Error(
        `The line was deleted, but updating the remaining line positions failed: ${getErrorMessage(updateError)}. The list was reloaded.`
      );
    }

    setExpenses(previous =>
      previous.map(item =>
        item.id === expenseId
          ? {
              ...item,
              lineItems,
              cost: lineItems.reduce((sum, lineItem) => sum + lineItem.cost, 0),
            }
          : item
      )
    );
  };

  const updateLineItem = async (expenseId: string, updatedLineItem: LineItem) => {
    const currentExpense = expenses.find(expense => expense.id === expenseId);
    const currentLineItems = currentExpense?.lineItems || [updatedLineItem];
    const sortedLineItems = sortLineItemsByPattern(currentLineItems);
    const currentLineItem = sortedLineItems.find(item => item.id === updatedLineItem.id);
    if (!currentLineItem) {
      // An ADD can be followed immediately by an image UPDATE before React
      // commits the refreshed expense state. The server-issued line ID is
      // authoritative, so save this update directly and then refresh state.
      if (!updatedLineItem.id) {
        throw new Error('The expense line is missing its ID. Refresh the expense and try again.');
      }
      const savedAuth = await getAuthItemAsync('expense_auth');
      if (!savedAuth) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      const auth: { token?: string } = JSON.parse(savedAuth);
      if (!auth.token) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      await saveExpenseLine(
        expenseId,
        { action: 'UPDATE', lineItem: updatedLineItem },
        auth.token
      );
      await loadExpenseDetails(expenseId);
      return;
    }

    const currentPosition =
      sortedLineItems.findIndex(item => item.id === updatedLineItem.id) + 1;
    const targetPosition = updatedLineItem.linePatternId ?? currentPosition;
    if (!Number.isInteger(targetPosition) || targetPosition < 1 || targetPosition > sortedLineItems.length) {
      throw new Error(`Line position must be between 1 and ${sortedLineItems.length}.`);
    }

    const lineToMove = { ...currentLineItem, ...updatedLineItem };
    const targetPositionChanged = currentPosition !== targetPosition;
    let lineItems: LineItem[];
    if (targetPositionChanged) {
      const reorderedLineItems = sortedLineItems.filter(item => item.id !== updatedLineItem.id);
      reorderedLineItems.splice(targetPosition - 1, 0, lineToMove);
      lineItems = reorderedLineItems.map((item, index) => ({
        ...item,
        linePatternId: index + 1,
      }));
    } else {
      lineItems = currentLineItems.map(item =>
        item.id === updatedLineItem.id ? lineToMove : item
      );
    }
    const originalPatterns = new Map(
      currentLineItems.map(item => [item.id, item.linePatternId])
    );

    const savedAuth = await getAuthItemAsync('expense_auth');
    if (!savedAuth) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const auth: { token?: string } = JSON.parse(savedAuth);
    if (!auth.token) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    try {
      if (targetPositionChanged) {
        const temporaryPosition =
          Math.max(
            sortedLineItems.length,
            ...sortedLineItems.map(item => item.linePatternId ?? 0)
          ) + 1;
        await saveExpenseLine(
          expenseId,
          {
            action: 'UPDATE',
            lineItem: { ...lineToMove, linePatternId: temporaryPosition },
          },
          auth.token
        );
      }

      if (targetPositionChanged) {
        const shiftedItems = lineItems
          .filter(item =>
            item.id !== updatedLineItem.id &&
            originalPatterns.get(item.id) !== item.linePatternId
          )
          .sort((a, b) => {
            const oldPositionA = originalPatterns.get(a.id) ?? 0;
            const oldPositionB = originalPatterns.get(b.id) ?? 0;
            return currentPosition > targetPosition
              ? oldPositionB - oldPositionA
              : oldPositionA - oldPositionB;
          });

        for (const lineItem of shiftedItems) {
          await saveExpenseLine(
            expenseId,
            { action: 'UPDATE', lineItem },
            auth.token
          );
        }
      }

      await saveExpenseLine(
        expenseId,
        { action: 'UPDATE', lineItem: lineToMove },
        auth.token
      );
    } catch (updateError) {
      try {
        await loadExpenseDetails(expenseId);
      } catch (refreshError) {
        const updateMessage = getErrorMessage(updateError);
        const refreshMessage = getErrorMessage(refreshError);
        throw new Error(
          `${updateMessage} The server may have partially applied the reorder, and refreshing the line list also failed: ${refreshMessage}`
        );
      }
      throw new Error(
        `${getErrorMessage(updateError)} The line list was reloaded because the server may have partially applied the reorder.`
      );
    }

    setExpenses(previous =>
      previous.map(expense => {
        if (expense.id !== expenseId) return expense;

        return {
          ...expense,
          lineItems,
          cost: lineItems.reduce((sum, item) => sum + item.cost, 0),
        };
      })
    );
  };

  return (
    <ExpenseContext.Provider
      value={{
        expenses,
        currentUserId,
        isLoading,
        error,
        refreshExpenses,
        loadExpenseCategories,
        manageExpenseCategory,
        loadExpenseDetails,
        getStatusTotals,
        getExpenseById,
        addExpense,
        createExpense,
        updateExpense,
        deleteExpense,
        addLineItem,
        deleteLineItem,
        updateLineItem,
      }}
    >
      {children}
    </ExpenseContext.Provider>
  );
}

export function useExpenses(): ExpenseContextValue {
  const context = useContext(ExpenseContext);
  if (!context) {
    throw new Error('useExpenses must be used within an ExpenseProvider.');
  }
  return context;
}
