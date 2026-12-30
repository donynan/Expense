import express from 'express';
import multer from 'multer';
import { BlobServiceClient, StorageSharedKeyCredential } from '@azure/storage-blob';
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

// Local development environments may set a placeholder HTTPS proxy (for
// example 127.0.0.1:9). Azure Blob uploads should connect directly to the
// configured storage account instead of attempting that unavailable proxy.
const azureAccountName = process.env.AZURE_ACCOUNT_NAME;
if (azureAccountName) {
  const noProxyKey = process.env.NO_PROXY !== undefined ? 'NO_PROXY' : 'no_proxy';
  const noProxyHosts = (process.env[noProxyKey] || '')
    .split(',')
    .map(host => host.trim())
    .filter(Boolean);
  const azureBlobHost = `${azureAccountName}.blob.core.windows.net`;
  if (!noProxyHosts.includes(azureBlobHost)) noProxyHosts.push(azureBlobHost);
  process.env[noProxyKey] = noProxyHosts.join(',');
  process.env[noProxyKey === 'NO_PROXY' ? 'no_proxy' : 'NO_PROXY'] = noProxyHosts.join(',');
}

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

const app = express();
const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
app.use((request, response, next) => {
  if (!setCorsHeaders(request, response)) {
    response.status(403).json({ message: 'This origin is not allowed to use the bill API.' });
    return;
  }
  if (request.method === 'OPTIONS') {
    response.sendStatus(204);
    return;
  }
  next();
});
app.use(express.json({ limit: '15mb' }));
app.get('/health', (_request, response) => response.json({ ok: true }));

app.post('/api/receipts/upload', receiptUpload.single('file'), async (request, response) => {
  try {
    const file = request.file;
    if (!file) {
      response.status(400).json({ success: false, message: 'Receipt file is required.' });
      return;
    }
    const accountName = process.env.AZURE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_CONTAINER || 'mg-documentstorage';
    const folder = (process.env.AZURE_FOLDER_NAME || 'expense').replace(/^\/+|\/+$/g, '');
    const basePath = (process.env.AZURE_PATH ||
      `https://${accountName}.blob.core.windows.net/${containerName}/`).replace(/\/?$/, '/');
    if (!accountName || !accountKey) {
      response.status(503).json({ success: false, message: 'Azure Blob credentials are not configured.' });
      return;
    }
    const expenseId = String(request.body.expenseId || '').replace(/[^a-z0-9_-]/gi, '_');
    if (!expenseId) {
      response.status(400).json({ success: false, message: 'Expense ID is required.' });
      return;
    }
    const extMatch = file.originalname.match(/\.(jpe?g|png|webp|gif|pdf)$/i);
    const ext = extMatch?.[0].toLowerCase() || ({
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'application/pdf': '.pdf',
    }[file.mimetype] || '.jpg');
    const rawBase = String(request.body.fileName || file.originalname || `receipt_${Date.now()}`);
    const safeBase = rawBase.replace(/\.(jpe?g|png|webp|gif|pdf)$/i, '')
      .replace(/[^a-z0-9_-]/gi, '_') || `receipt_${Date.now()}`;
    const imageName = `${safeBase}${ext}`;
    const blobName = `${folder}/${expenseId}/${imageName}`;
    const serviceClient = new BlobServiceClient(
      `https://${accountName}.blob.core.windows.net`,
      new StorageSharedKeyCredential(accountName, accountKey)
    );
    const blobClient = serviceClient.getContainerClient(containerName).getBlockBlobClient(blobName);
    await blobClient.uploadData(file.buffer, {
      blobHTTPHeaders: { blobContentType: file.mimetype || 'image/jpeg' },
    });
    response.json({
      success: true,
      imageName: safeBase,
      imageUrl: `${basePath}${blobName}`,
    });
  } catch (error) {
    response.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to upload receipt.',
    });
  }
});

app.post('/api/bill/extract', async (request, response) => {
  try {
    const mimeType = request.body?.mimeType;
    const base64 = request.body?.imageBase64;
    const supportedMimeTypes = [
      'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
      'image/heic', 'image/heif', 'image/gif', 'image/bmp',
    ];
    if (!supportedMimeTypes.includes(mimeType)) {
      response.status(400).json({ message: 'Choose a PDF or a supported image.' });
      return;
    }
    if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) {
      response.status(400).json({ message: 'The bill image data is invalid.' });
      return;
    }
    const imageBytes = Buffer.from(base64, 'base64');
    if (!imageBytes.length || imageBytes.length > 10 * 1024 * 1024) {
      response.status(400).json({ message: 'The bill image must be smaller than 10 MB.' });
      return;
    }
    const details = await extractBill(base64, mimeType);
    if (!Object.values(details).some(Boolean)) {
      response.status(422).json({ message: 'Gemini found no bill details to add.' });
      return;
    }
    response.json(details);
  } catch (error) {
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 502;
    response.status(statusCode).json({
      message: error instanceof Error ? error.message : 'Gemini bill extraction failed.',
    });
  }
});

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    response.status(413).json({ success: false, message: 'Receipt must be 10 MB or smaller.' });
    return;
  }
  response.status(400).json({
    success: false,
    message: error instanceof Error ? error.message : 'Request failed.',
  });
});

const host = process.env.BILL_AI_API_HOST || '127.0.0.1';
const port = Number(process.env.BILL_AI_API_PORT || 3001);
app.listen(port, host, () => {
  console.log(`Gemini bill extraction API listening on http://${host}:${port}`);
});
