import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const environmentFile = resolve(projectRoot, '.env.local');
const MAX_REQUEST_BYTES = 15 * 1024 * 1024;
const MAX_POLL_ATTEMPTS = 45;
const POLL_INTERVAL_MS = 1000;

function loadLocalEnvironment() {
  if (!existsSync(environmentFile)) return;

  for (const line of readFileSync(environmentFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || process.env[match[1]] !== undefined) continue;

    const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    process.env[match[1]] = value;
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
  const isLocalDevelopmentOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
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

function getFieldText(field) {
  const value = field?.valueString ?? field?.valueDate ?? field?.content;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function getFieldAmount(field) {
  const value = field?.valueCurrency?.amount ?? field?.valueNumber;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const amount = Number(value);
  return Number.isFinite(amount) ? String(amount) : undefined;
}

function normalizeDate(value) {
  if (typeof value !== 'string') return undefined;
  const isoDate = value.match(/^(20\d{2}|19\d{2})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString().slice(0, 10);
}

function mapInvoiceResult(result) {
  const fields = result?.analyzeResult?.documents?.[0]?.fields || {};
  const itemDescriptions = (fields.Items?.valueArray || [])
    .map(item => getFieldText(item?.valueObject?.Description))
    .filter(Boolean);

  return {
    vendorName: getFieldText(fields.VendorName),
    billNumber: getFieldText(fields.InvoiceId),
    description: itemDescriptions.slice(0, 5).join('; ').slice(0, 500) || undefined,
    total: getFieldAmount(fields.InvoiceTotal),
    date: normalizeDate(getFieldText(fields.InvoiceDate)),
  };
}

async function readAzureError(response) {
  try {
    const body = await response.json();
    return body?.error?.message || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

async function analyzeInvoice(imageBytes) {
  const endpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT?.replace(/\/+$/, '');
  const key = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;
  if (!endpoint || !key || /<[^>]+>/.test(endpoint) || /<[^>]+>/.test(key)) {
    const error = new Error(
      'Replace the Azure endpoint and key placeholders in .env.local with values from your Document Intelligence resource.'
    );
    error.statusCode = 503;
    throw error;
  }

  let endpointUrl;
  try {
    endpointUrl = new URL(endpoint);
  } catch {
    throw new Error('AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT must be a valid HTTPS URL.');
  }
  if (endpointUrl.protocol !== 'https:') {
    throw new Error('AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT must use HTTPS.');
  }

  const analyzeUrl = new URL(
    `${endpoint}/documentintelligence/documentModels/prebuilt-invoice:analyze`
  );
  analyzeUrl.searchParams.set('_overload', 'analyzeDocument');
  analyzeUrl.searchParams.set('api-version', '2024-11-30');

  const analyzeResponse = await fetch(analyzeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Ocp-Apim-Subscription-Key': key,
    },
    body: JSON.stringify({ base64Source: imageBytes.toString('base64') }),
    signal: AbortSignal.timeout(20000),
  });

  if (!analyzeResponse.ok) {
    throw new Error(`Azure Document Intelligence request failed: ${await readAzureError(analyzeResponse)}`);
  }

  const operationLocation = analyzeResponse.headers.get('Operation-Location');
  if (!operationLocation) {
    throw new Error('Azure did not return an analysis operation URL.');
  }

  const operationUrl = new URL(operationLocation);
  if (operationUrl.origin !== endpointUrl.origin) {
    throw new Error('Azure returned an unexpected analysis operation URL.');
  }

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
    await new Promise(resolveDelay => setTimeout(resolveDelay, POLL_INTERVAL_MS));
    const pollResponse = await fetch(operationUrl, {
      headers: { 'Ocp-Apim-Subscription-Key': key },
      signal: AbortSignal.timeout(20000),
    });

    if (!pollResponse.ok) {
      throw new Error(`Azure analysis status request failed: ${await readAzureError(pollResponse)}`);
    }

    const result = await pollResponse.json();
    const status = result.status?.toLowerCase();
    if (status === 'succeeded') return mapInvoiceResult(result);
    if (status === 'failed') {
      throw new Error('Azure AI could not read this bill. Try a clearer image.');
    }
  }

  throw new Error('Azure bill analysis timed out. Please try again.');
}

const server = createServer(async (request, response) => {
  if (!setCorsHeaders(request, response)) {
    sendJson(response, 403, { message: 'This origin is not allowed to use the local bill API.' });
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
    if (!['image/jpeg', 'image/png'].includes(mimeType)) {
      sendJson(response, 400, { message: 'Choose a JPEG or PNG bill image.' });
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

    const details = await analyzeInvoice(imageBytes);
    if (!Object.values(details).some(Boolean)) {
      sendJson(response, 422, { message: 'Azure AI found no bill details to add.' });
      return;
    }
    sendJson(response, 200, details);
  } catch (error) {
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 502;
    sendJson(response, statusCode, {
      message: error instanceof Error ? error.message : 'Azure bill extraction failed.',
    });
  }
});

const host = process.env.BILL_AI_API_HOST || '127.0.0.1';
const port = Number(process.env.BILL_AI_API_PORT || 3001);
server.listen(port, host, () => {
  console.log(`Azure bill extraction API listening on http://${host}:${port}`);
});
