export interface GeminiBillDetails {
  vendorName?: string;
  billNumber?: string;
  description?: string;
  category?: string;
  total?: string;
  date?: string;
}

interface GeminiBillExtractionResponse extends GeminiBillDetails {
  message?: string;
}

const BILL_AI_API_URL =
  process.env.EXPO_PUBLIC_BILL_AI_API_URL || 'http://localhost:3001';

export async function extractBillWithGemini(
  imageBase64: string,
  mimeType: string
): Promise<GeminiBillDetails> {
  const apiUrl = `${BILL_AI_API_URL.replace(/\/+$/, '')}/api/bill/extract`;
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
    });
  } catch {
    throw new Error(
      `Cannot reach the Gemini bill API at ${BILL_AI_API_URL}. Start the app with "npm run dev" and check that this API URL is reachable from your device.`
    );
  }

  let result: GeminiBillExtractionResponse;
  try {
    result = await response.json() as GeminiBillExtractionResponse;
  } catch {
    throw new Error('The bill extraction service returned an invalid response.');
  }

  if (!response.ok) {
    throw new Error(result.message || 'Unable to extract bill details with Gemini.');
  }
  return result;
}
