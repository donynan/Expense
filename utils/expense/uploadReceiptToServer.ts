export interface UploadedReceipt {
  imageName: string;
  imageUrl: string;
}

export async function uploadReceiptToServer(params: {
  expenseId: string;
  fileUri: string;
  fileName: string;
  mimeType?: string;
}): Promise<UploadedReceipt> {
  const baseUrl = (
    process.env.EXPO_PUBLIC_RECEIPT_UPLOAD_API_URL ||
    process.env.EXPO_PUBLIC_BILL_AI_API_URL ||
    'http://localhost:3001'
  ).replace(/\/+$/, '');
  const mimeType = params.mimeType || 'image/jpeg';
  const formData = new FormData();
  formData.append('expenseId', params.expenseId);
  formData.append('fileName', params.fileName);

  if (typeof window !== 'undefined') {
    const fileResponse = await fetch(params.fileUri);
    if (!fileResponse.ok) {
      throw new Error(`Could not read receipt file (HTTP ${fileResponse.status}).`);
    }
    formData.append('file', await fileResponse.blob(), params.fileName);
  } else {
    formData.append('file', {
      uri: params.fileUri,
      name: params.fileName,
      type: mimeType,
    } as unknown as Blob);
  }

  const response = await fetch(`${baseUrl}/api/receipts/upload`, {
    method: 'POST',
    body: formData,
  });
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
