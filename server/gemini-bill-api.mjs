import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const environmentFile = resolve(projectRoot, '.env.local');
const MAX_REQUEST_BYTES = 15 * 1024 * 1024;
const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

function loadLocalEnvironment() {
  if (!existsSync(environmentFile)) return;

  for (const line of readFileSync(environmentFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || process.env[match[1]] !== undefined) continue;

    process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
}

loadLocalEnvironment();

const allowedOrigins = (process.env.BILL_AI_ALLOWED_ORIGINS ||
  'http://localhost:8081,http://127.0.0.1:8081')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

function setCorsHeaders(request, response) {
  const origin = request.headers.origin;
  if (!origin) return true;
  const isLocalDevelopmentOrigin =
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
  if (!allowedOrigins.includes(origin) && !isLocalDevelopmentOrigin) return false;

  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Vary', 'Origin');
  response.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
  const chunks = [];
  let bytesRead = 0;

  for await (const chunk of request) {
    bytesRead += chunk.length;
    if (bytesRead > MAX_REQUEST_BYTES) {
      const error = new Error('The selected bill image is too large. Choose a smaller image.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('The bill extraction request was invalid.');
    error.statusCode = 400;
    throw error;
  }
}

function normalizeDate(value) {
  if (typeof value !== 'string') return undefined;
  const isoDate = value.match(/^(20\d{2}|19\d{2})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString().slice(0, 10);
}

function normalizeTotal(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const amount = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(amount) ? String(amount) : undefined;
}

function parseGeminiJson(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('Gemini returned an invalid bill details response.');
  }
}

function mapGeminiResult(result) {
  const text = result?.candidates?.[0]?.content?.parts
    ?.map(part => part?.text)
    .filter(part => typeof part === 'string')
    .join('');

  if (!text) {
    throw new Error('Gemini returned no bill details.');
  }

  const parsed = parseGeminiJson(text);
  const vendorName =
    typeof parsed?.vendorName === 'string' && parsed.vendorName.trim()
      ? parsed.vendorName.trim()
      : undefined;
  const billNumber =
    typeof parsed?.billNumber === 'string' && parsed.billNumber.trim()
      ? parsed.billNumber.trim()
      : undefined;
  const description =
    typeof parsed?.description === 'string' && parsed.description.trim()
      ? parsed.description.trim().slice(0, 500)
      : undefined;
  const category =
    typeof parsed?.category === 'string' && parsed.category.trim()
      ? parsed.category.trim()
      : undefined;

  return {
    vendorName,
    billNumber,
    description,
    category,
    total: normalizeTotal(parsed?.total),
    date: normalizeDate(parsed?.date),
  };
}

async function extractBill(imageBase64, mimeType) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || /<[^>]+>/.test(apiKey)) {
    const error = new Error('GEMINI_API_KEY is missing from .env.local.');
    error.statusCode = 503;
    throw error;
  }

  const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text:
                'Extract bill details from this image. Return only valid JSON with these fields: ' +
                'vendorName (merchant/business name), billNumber, description (item summary), ' +
                'total (numeric amount without currency symbols), date (YYYY-MM-DD), ' +
                'category (choose one: Food, Travel, Medical Expenses, Office Supply, Party). ' +
                'Choose the category from the merchant name and bill items. ' +
                'Use null for fields that are not visible.',
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    }),
    signal: AbortSignal.timeout(30000),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Gemini returned an invalid response.');
  }

  if (!response.ok) {
    const message = result?.error?.message || `Gemini request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return mapGeminiResult(result);
}

const server = createServer(async (request, response) => {
  if (!setCorsHeaders(request, response)) {
    sendJson(response, 403, { message: 'This origin is not allowed to use the bill API.' });
    return;
  }

  const requestUrl = new URL(request.url || '/', 'http://localhost');
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method === 'GET' && requestUrl.pathname === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }
  if (request.method !== 'POST' || requestUrl.pathname !== '/api/bill/extract') {
    sendJson(response, 404, { message: 'Route not found.' });
    return;
  }

  try {
    const body = await readJsonBody(request);
    const mimeType = body?.mimeType;
    const base64 = body?.imageBase64;
    const supportedMimeTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'image/gif',
      'image/bmp',
    ];
    if (!supportedMimeTypes.includes(mimeType)) {
      sendJson(response, 400, {
        message: 'Choose a PDF or a supported image (JPEG, PNG, WebP, HEIC, HEIF, GIF, or BMP).',
      });
      return;
    }
    if (typeof base64 !== 'string' || !base64.trim()) {
      sendJson(response, 400, { message: 'No bill image data was provided.' });
      return;
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) {
      sendJson(response, 400, { message: 'The bill image data is invalid.' });
      return;
    }

    const imageBytes = Buffer.from(base64, 'base64');
    if (!imageBytes.length || imageBytes.length > 10 * 1024 * 1024) {
      sendJson(response, 400, { message: 'The bill image must be smaller than 10 MB.' });
      return;
    }

    const details = await extractBill(base64, mimeType);
    if (!Object.values(details).some(Boolean)) {
      sendJson(response, 422, { message: 'Gemini found no bill details to add.' });
      return;
    }
    sendJson(response, 200, details);
  } catch (error) {
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 502;
    sendJson(response, statusCode, {
      message: error instanceof Error ? error.message : 'Gemini bill extraction failed.',
    });
  }
});

const host = process.env.BILL_AI_API_HOST || '127.0.0.1';
const port = Number(process.env.BILL_AI_API_PORT || 3001);
server.listen(port, host, () => {
  console.log(`Gemini bill extraction API listening on http://${host}:${port}`);
});
