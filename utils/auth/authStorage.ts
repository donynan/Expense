import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

const EXPENSE_AUTH_KEY = 'expense_auth';

function redirectToLoginIfExpenseAuth(key: string): void {
  if (key === EXPENSE_AUTH_KEY) {
    router.replace('/login');
  }
}

export async function getAuthItemAsync(key: string): Promise<string | null> {
  let value: string | null;

  if (Platform.OS === 'web') {
    value = typeof window === 'undefined' ? null : window.sessionStorage.getItem(key);
  } else {
    value = await SecureStore.getItemAsync(key);
  }

  if (value === null) {
    redirectToLoginIfExpenseAuth(key);
  }

  return value;
}

export async function setAuthItemAsync(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') {
      throw new Error('Browser storage is unavailable.');
    }
    window.sessionStorage.setItem(key, value);
    return;
  }

  await SecureStore.setItemAsync(key, value);
}

export async function deleteAuthItemAsync(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') {
      throw new Error('Browser storage is unavailable.');
    }
    window.sessionStorage.removeItem(key);
    redirectToLoginIfExpenseAuth(key);
    return;
  }

  await SecureStore.deleteItemAsync(key);
  redirectToLoginIfExpenseAuth(key);
}
