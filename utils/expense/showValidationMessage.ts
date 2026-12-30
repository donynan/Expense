import { Alert, Platform } from 'react-native';

let validationMessageHandler: ((message: string) => void) | null = null;

export function registerValidationMessageHandler(
  handler: ((message: string) => void) | null
): void {
  validationMessageHandler = handler;
}

export function showValidationMessage(message: string): void {
  if (validationMessageHandler) {
    validationMessageHandler(message);
    return;
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`Validation Error\n\n${message}`);
    return;
  }

  Alert.alert('Validation Error', message);
}
