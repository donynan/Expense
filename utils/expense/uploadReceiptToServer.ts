import Constants from 'expo-constants';

export interface UploadedReceipt {
  imageName: string;
  imageUrl: string;
}

function getUploadFileName(fileName: string, mimeType: string): string {
  const trimmed = fileName.trim() || `receipt-${Date.now()}`;
  if (/\.[a-z0-9]+$/i.test(trimmed)) return trimmed;
  const extensionByMimeType: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'application/pdf': '.pdf',
  };
  return `${trimmed}${extensionByMimeType[mimeType.toLowerCase()] || '.jpg'}`;
}

export async function uploadReceiptToServer(params: {
  expenseId: string;
  fileUri: string;
  fileName: string;
  mimeType?: string;
}): Promise<UploadedReceipt> {
  const configuredBaseUrl = (
    process.env.EXPO_PUBLIC_RECEIPT_UPLOAD_API_URL ||
    process.env.EXPO_PUBLIC_BILL_AI_API_URL ||
    'http://localhost:3001'
  ).replace(/\/+$/, '');
  // Expo's localhost URL works in a browser on the development computer, but
  // on a device localhost points back to the device. Use the Expo dev server
  // host when available so the companion API uses the same reachable machine.
  const expoHostUri = Constants.expoConfig?.hostUri;
  const expoHost = expoHostUri?.split(':')[0];
  const baseUrl = typeof window === 'undefined' && expoHost &&
      /^(localhost|127\.0\.0\.1)$/i.test(new URL(configuredBaseUrl).hostname)
    ? `http://${expoHost}:3001`
    : configuredBaseUrl;
  const mimeType = params.mimeType || 'image/jpeg';
  const uploadFileName = getUploadFileName(params.fileName, mimeType);
  const formData = new FormData();
  formData.append('expenseId', params.expenseId);
  formData.append('fileName', params.fileName.trim() || uploadFileName);

  if (typeof window !== 'undefined') {
    const fileResponse = await fetch(params.fileUri);
    if (!fileResponse.ok) {
      throw new Error(`Could not read receipt file (HTTP ${fileResponse.status}).`);
    }
    formData.append('file', await fileResponse.blob(), uploadFileName);
  } else {
    formData.append('file', {
      uri: params.fileUri,
      name: uploadFileName,
      type: mimeType,
    } as unknown as Blob);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/receipts/upload`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    const hostHint = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(baseUrl)
      ? ' On a physical phone, localhost refers to the phone; set EXPO_PUBLIC_RECEIPT_UPLOAD_API_URL to your computer’s reachable LAN URL.'
      : '';
    throw new Error(`Could not reach the receipt upload service at ${baseUrl}.${hostHint} Start it with "npm run dev" and keep it running.`);
  }
  const data = await response.json().catch(() => ({})) as {
    success?: boolean;
    imageName?: string;
    imageUrl?: string;
    message?: string;
  };

  if (!response.ok || !data.success || !data.imageUrl) {
    throw new Error(data.message || `Receipt upload failed (${response.status}).`);
  }
  return {
    imageName: data.imageName || params.fileName,
    imageUrl: data.imageUrl,
  };
}
