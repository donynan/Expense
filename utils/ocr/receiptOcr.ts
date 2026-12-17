import TextRecognition from '@react-native-ml-kit/text-recognition';
import { Platform } from 'react-native';
import { createWorker } from 'tesseract.js';

export interface ReceiptDetails {
  companyName?: string;
  expenseName?: string;
  description?: string;
  expenseCategory?: string;
  expenseCategoryId?: string;
  billNumber?: string;
  total?: string;
  date?: string;
}

const CATEGORY_RULES: {
  category: string;
  categoryId: string;
  pattern: RegExp;
}[] = [
  {
    category: 'Food',
    categoryId: 'C1000',
    pattern:
      /\b(restaurant|cafe|coffee|tea|bakery|bakes|hotel|dining|food|lunch|dinner|breakfast|pizza|burger|kfc|mcdonald|supermarket|hypermarket|minimart|mart|grocery|groceries|provision|keells|cargills|arpico|laugfs)\b/i,
  },
  {
    category: 'Travel',
    categoryId: 'C1001',
    pattern:
      /\b(petrol|diesel|fuel|filling\s*station|shed|gas|uber|pickme|taxi|cab|bus|train|airlines?|flight|ticket|parking|toll|travel|transport)\b/i,
  },
  {
    category: 'Medical Expenses',
    categoryId: 'C1002',
    pattern:
      /\b(pharmacy|medical|hospital|clinic|dental|lab|laboratory|medicine|tablet|syrup|health|doctor|diagnostic)\b/i,
  },
  {
    category: 'Office Supply',
    categoryId: 'C1004',
    pattern:
      /\b(stationery|office|supplies|supply|paper|print|printing|ink|toner|hardware|tools|software|cloud|domain|electronics?|camera|dslr|laptop|computer|tracker|gadget|device)\b/i,
  },
  {
    category: 'Party',
    categoryId: 'C1005',
    pattern:
      /\b(party|celebration|event|catering|cake|decor|decoration|gift|gifts|banquet|outing|club|bar|pub)\b/i,
  },
];

function formatDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  ) {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return undefined;
}

function parseReceiptDate(line: string): string | undefined {
  const isoMatch = line.match(/\b(20\d{2}|19\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    return formatDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const numericMatch = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (numericMatch) {
    const year = Number(numericMatch[3]);
    return formatDate(
      year < 100 ? 2000 + year : year,
      Number(numericMatch[2]),
      Number(numericMatch[1])
    );
  }

  const namedMonthMatch = line.match(
    /\b(\d{1,2})\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[,]?\s+(20\d{2}|19\d{2})\b/i
  );
  if (namedMonthMatch) {
    const month =
      ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(
        namedMonthMatch[2].slice(0, 3).toLowerCase()
      ) + 1;
    return formatDate(Number(namedMonthMatch[3]), month, Number(namedMonthMatch[1]));
  }

  return undefined;
}

function normalizeAmount(rawAmount: string): { formatted: string; numeric: number } | undefined {
  const cleaned = rawAmount.replace(/^[,.]+|[,.]+$/g, '').trim();
  if (!cleaned) return undefined;

  const commaIndex = cleaned.lastIndexOf(',');
  const dotIndex = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (commaIndex !== -1 && dotIndex !== -1) {
    const decimalIndex = Math.max(commaIndex, dotIndex);
    const decimalPlaces = cleaned.length - decimalIndex - 1;
    if (decimalPlaces >= 1 && decimalPlaces <= 2) {
      normalized = `${cleaned
        .slice(0, decimalIndex)
        .replace(/[,.]/g, '')}.${cleaned.slice(decimalIndex + 1)}`;
    } else {
      normalized = cleaned.replace(/[,.]/g, '');
    }
  } else if (commaIndex !== -1) {
    if (/^\d{1,3}(?:,\d{3})+$/.test(cleaned) || /^\d{1,3}(?:,\d{2})+,\d{3}$/.test(cleaned)) {
      normalized = cleaned.replace(/,/g, '');
    } else if (/,\d{1,2}$/.test(cleaned)) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (dotIndex !== -1) {
    if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric) || numeric <= 0) return undefined;

  return {
    formatted: numeric.toFixed(2).replace(/\.00$/, ''),
    numeric,
  };
}

const OCR_TOTAL_WORD = '(?:t[o0]t[a4][l1i]|t[o0]t)';
const totalLabelPattern = new RegExp(
  `\\b(?:grand\\s*${OCR_TOTAL_WORD}|invoice\\s*(?:${OCR_TOTAL_WORD}|amount)|bill\\s*(?:${OCR_TOTAL_WORD}|amount)|amount\\s*(?:to\\s*be\\s*)?(?:due|payable|paid)|balance\\s*(?:due|payable)|${OCR_TOTAL_WORD}\\s*(?:amt|amount|due|payable|paid)|net\\s*(?:${OCR_TOTAL_WORD}|amount|amt|payable)|payable\\s*amount|amount\\s*payable|sub\\s*${OCR_TOTAL_WORD}|${OCR_TOTAL_WORD})\\b`,
  'gi'
);
const excludedTotalLabelPattern = new RegExp(
  `\\b(?:tax\\s*${OCR_TOTAL_WORD}|${OCR_TOTAL_WORD}\\s*items?|items?\\s*${OCR_TOTAL_WORD})\\b`,
  'gi'
);
const amountTokenPattern =
  /(?<![\d,.])(?:(LKR\b|₹|INR\b|Rs\.?|Rupees|US\$|[$]|USD\b|€|EUR\b|£|GBP\b)\s*)?(\d[\d,.]*)/gi;
const currencyPattern = /\b(?:LKR|INR|Rs\.?|Rupees|US\$|USD|EUR|GBP)\b|[₹$€£]/i;

function containsTotalLabel(line: string): boolean {
  return new RegExp(totalLabelPattern.source, 'i').test(line);
}

function containsExcludedTotalLabel(line: string): boolean {
  return new RegExp(excludedTotalLabelPattern.source, 'i').test(line);
}

function findAmounts(text: string) {
  return [...text.matchAll(amountTokenPattern)]
    .map(match => {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      const before = text.slice(Math.max(0, start - 16), start);
      const after = text.slice(end);
      if (
        /\b(?:qty|quantity|items?|pcs|pieces|units?|inv|bill|no|code|ref)\s*[:#-]?\s*$/i.test(
          before
        ) ||
        /^\s*(?:%|\b(?:items?|pcs|pieces|units?)\b)/i.test(after)
      ) {
        return undefined;
      }

      const parsed = normalizeAmount(match[2]);
      return parsed
        ? {
            amount: parsed.formatted,
            numericValue: parsed.numeric,
            hasCurrency: Boolean(match[1]) || currencyPattern.test(match[0]),
            raw: match[2],
          }
        : undefined;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

function chooseAmount(
  text: string
): { amount: string; numericValue: number; hasCurrency: boolean; raw: string } | undefined {
  const matches = findAmounts(text);
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    if (matches[index].hasCurrency) return matches[index];
  }
  return matches[matches.length - 1];
}

function totalPriority(label: string): number {
  const normalized = label.toLowerCase().replace(/0/g, 'o').replace(/[1|]/g, 'l');
  if (/\b(?:grand|invoice|bill)\b/.test(normalized)) return 6;
  if (/\b(?:due|payable)\b/.test(normalized)) return 5;
  if (/\b(?:net|amount|amt)\b/.test(normalized)) return 4;
  if (/\bsub\b/.test(normalized)) return 2;
  return 3;
}

function parseTotal(lines: string[]): string | undefined {
  const candidates: {
    priority: number;
    lineIndex: number;
    amount: string;
    numericValue: number;
  }[] = [];

  lines.forEach((line, lineIndex) => {
    const excludedLabels = [...line.matchAll(excludedTotalLabelPattern)];
    for (const label of line.matchAll(totalLabelPattern)) {
      const labelStart = label.index ?? 0;
      const labelEnd = labelStart + label[0].length;
      if (
        excludedLabels.some(excluded => {
          const start = excluded.index ?? 0;
          return labelStart < start + excluded[0].length && labelEnd > start;
        })
      ) {
        continue;
      }

      const followingLabels = [
        ...line
          .slice(labelEnd)
          .matchAll(
            new RegExp(
              `${totalLabelPattern.source}|${excludedTotalLabelPattern.source}|\\b(?:tax|gst|vat|discount|change|tendered|balance)\\b`,
              'gi'
            )
          ),
      ];
      const nextLabelStart = followingLabels[0]?.index;
      const sameLineText = line.slice(
        labelEnd,
        nextLabelStart === undefined ? undefined : labelEnd + nextLabelStart
      );
      let candidate = chooseAmount(sameLineText);

      for (let offset = 1; !candidate && offset <= 3; offset += 1) {
        const nextLine = lines[lineIndex + offset];
        if (!nextLine || containsExcludedTotalLabel(nextLine)) break;
        if (containsTotalLabel(nextLine) && !/\bsub\b/i.test(nextLine)) break;
        candidate = chooseAmount(nextLine);
        if (candidate) break;
        if (
          !/^(?:\s|LKR|₹|INR|Rs\.?|Rupees|\$|USD|US\$|€|EUR|£|GBP|amount|due|payable|[:/-])+$/i.test(
            nextLine
          )
        ) {
          break;
        }
      }

      if (candidate) {
        candidates.push({
          priority: totalPriority(label[0]),
          lineIndex,
          amount: candidate.amount,
          numericValue: candidate.numericValue,
        });
      }
    }
  });

  if (candidates.length > 0) {
    candidates.sort((first, second) => {
      if (second.priority !== first.priority) return second.priority - first.priority;
      if (Math.abs(second.lineIndex - first.lineIndex) <= 2) {
        return second.numericValue - first.numericValue;
      }
      return second.lineIndex - first.lineIndex;
    });
    return candidates[0].amount;
  }

  const lastLinesStart = Math.max(0, lines.length - 14);
  let bestBottomAmount: { amount: string; numericValue: number } | undefined;

  for (let lineIndex = lines.length - 1; lineIndex >= lastLinesStart; lineIndex -= 1) {
    const line = lines[lineIndex];
    if (
      /\b(?:tax|gst|vat|discount|phone|mobile|tel|qty|quantity|bill\s*no|invoice\s*no)\b/i.test(
        line
      ) ||
      parseReceiptDate(line) ||
      /%/.test(line)
    ) {
      continue;
    }

    for (const item of findAmounts(line)) {
      if (item.hasCurrency || /[.,]\d{1,2}\b/.test(item.raw)) {
        if (!bestBottomAmount || item.numericValue > bestBottomAmount.numericValue) {
          bestBottomAmount = { amount: item.amount, numericValue: item.numericValue };
        }
      }
    }
  }

  return bestBottomAmount?.amount;
}

function isInvalidBillToken(token: string): boolean {
  const cleaned = token.trim();
  if (!cleaned || cleaned.length < 2) return true;
  if (!/\d/.test(cleaned)) return true;
  if (
    /^(?:no|number|inv|bill|receipt|date|time|table|customer|payment|mode|card|cash|total|subtotal|cgst|sgst)$/i.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
}

function parseBillNumber(lines: string[]): {
  billNumber?: string;
  labelType?: 'Receipt No' | 'Bill No';
} {
  const labeledBillNumber =
    /\b(?:invoice|inv|bill|receipt)\s*(?:number|no\.?|#|id)?\s*[:#-]*\s*(.*)$/i;
  const standaloneNoLine = /^(?:receipt|bill|invoice|inv)?\s*(?:number|no\.?|#)\s*[-:#]*$/i;
  const invoiceCodePattern = /\b(?:INV|REC|BILL)[-A-Z0-9./]{2,}\b/i;
  const codeNumberPattern = /\b\d{3,6}[-/]\d{2,6}\b/;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const labelType: 'Receipt No' | 'Bill No' = /\breceipt\b/i.test(line) ? 'Receipt No' : 'Bill No';

    const match = line.match(labeledBillNumber);
    if (match) {
      const sameLineCandidate = match[1]?.match(/[A-Z0-9][A-Z0-9./-]{1,}/i)?.[0];
      if (sameLineCandidate && !isInvalidBillToken(sameLineCandidate)) {
        return { billNumber: sameLineCandidate, labelType };
      }

      for (let offset = 1; offset <= 3; offset += 1) {
        const nextLine = lines[index + offset];
        if (!nextLine) break;
        if (/^(?:customer|payment|mode|date|time|table|subtotal|total)\b/i.test(nextLine)) {
          break;
        }
        const nextCandidate = nextLine.match(/[A-Z0-9][A-Z0-9./-]{1,}/i)?.[0];
        if (nextCandidate && !isInvalidBillToken(nextCandidate)) {
          return { billNumber: nextCandidate, labelType };
        }
      }
    }

    if (standaloneNoLine.test(line)) {
      const prevLine = lines[index - 1] ?? '';
      const resolvedLabel: 'Receipt No' | 'Bill No' =
        /\breceipt\b/i.test(prevLine) || /\breceipt\b/i.test(line) ? 'Receipt No' : 'Bill No';

      for (let offset = 1; offset <= 3; offset += 1) {
        const nextLine = lines[index + offset];
        if (!nextLine) break;
        if (/^(?:customer|payment|mode|date|time|table|subtotal|total)\b/i.test(nextLine)) {
          break;
        }
        const candidate = nextLine.match(/[A-Z0-9][A-Z0-9./-]{1,}/i)?.[0];
        if (candidate && !isInvalidBillToken(candidate)) {
          return { billNumber: candidate, labelType: resolvedLabel };
        }
      }
    }
  }

  for (const line of lines) {
    const codeMatch = line.match(invoiceCodePattern);
    if (codeMatch && !isInvalidBillToken(codeMatch[0])) {
      return {
        billNumber: codeMatch[0],
        labelType: /^REC/i.test(codeMatch[0]) ? 'Receipt No' : 'Bill No',
      };
    }
  }

  for (const line of lines) {
    const numMatch = line.match(codeNumberPattern);
    if (numMatch && !isInvalidBillToken(numMatch[0])) {
      return {
        billNumber: numMatch[0],
        labelType: /\breceipt\b/i.test(lines.join(' ')) ? 'Receipt No' : 'Bill No',
      };
    }
  }

  return {};
}

function formatBillDescription(
  billNumber?: string,
  labelType: 'Receipt No' | 'Bill No' = 'Bill No'
): string | undefined {
  if (!billNumber || isInvalidBillToken(billNumber)) return undefined;
  const cleanedNumber = billNumber
    .replace(/^(?:receipt|bill|invoice|inv)\s*(?:no|number)?[:#-\s]*/i, '')
    .trim();
  if (!cleanedNumber || isInvalidBillToken(cleanedNumber)) return undefined;
  return `${labelType}: ${cleanedNumber}`;
}

function isNoisyTopLine(line: string): boolean {
  const cleaned = line.trim();
  if (cleaned.length < 3) return true;
  if (/^powered\s+by\b/i.test(cleaned)) return true;
  if (/^scan\s*&\s*pay\b/i.test(cleaned)) return true;
  if (cleaned.length <= 5 && !/[aeiou]/i.test(cleaned)) return true;
  return false;
}

function parseTopHeadingName(lines: string[]): string | undefined {
  const excludedTopLine =
    /\b(invoice|receipt|bill|quick\s*bill|tax|gstin|vat|phone|mobile|tel|contact|address|street|road|rd|nagar|city|state|pin|zip|date|total|subtotal|sub\s*total|cash|pay\s*mode|cashier|thank\s*you|powered\s*by)\b/i;

  const topLines = lines.slice(0, 8);
  const firstHeading = topLines.find(
    line =>
      line.length >= 3 &&
      line.length <= 55 &&
      !isNoisyTopLine(line) &&
      !excludedTopLine.test(line) &&
      !/@/.test(line) &&
      !/^\d[\d\s.,/-]*$/.test(line) &&
      !parseReceiptDate(line)
  );

  if (!firstHeading) return undefined;

  const headingIndex = topLines.indexOf(firstHeading);
  const nextLine = topLines[headingIndex + 1];

  if (
    nextLine &&
    nextLine.length >= 3 &&
    nextLine.length <= 25 &&
    !isNoisyTopLine(nextLine) &&
    !/\b(invoice|receipt|bill|quick\s*bill|tax|phone|mobile|tel|contact|address|road|rd|street|date|total|cash|pay\s*mode|powered\s*by)\b/i.test(
      nextLine
    ) &&
    !/\d/.test(nextLine)
  ) {
    return `${firstHeading} ${nextLine}`;
  }

  return firstHeading;
}

function parseExpenseCategory(
  lines: string[],
  companyName?: string,
  expenseName?: string
): { category?: string; categoryId?: string } {
  const combinedText = [companyName, expenseName, ...lines].filter(Boolean).join(' ');
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(combinedText)) {
      return { category: rule.category, categoryId: rule.categoryId };
    }
  }
  return {};
}

export async function extractReceiptText(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const worker = await createWorker('eng');
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: '6' as never,
      });
      const result = await worker.recognize(uri);
      return result.data.text;
    } finally {
      await worker.terminate();
    }
  }

  try {
    const result = await TextRecognition.recognize(uri);
    return result.text;
  } catch (error) {
    if (error instanceof Error && error.message.includes("doesn't seem to be linked")) {
      throw new Error(
        'Expo Go does not include native ML Kit OCR. Install this app EAS preview APK for local OCR.'
      );
    }
    throw error;
  }
}

export function parseReceiptText(text: string): ReceiptDetails {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const topHeading = parseTopHeadingName(lines);
  const parsedBill = parseBillNumber(lines);
  const description = formatBillDescription(parsedBill.billNumber, parsedBill.labelType);
  const parsedCategory = parseExpenseCategory(lines, topHeading, topHeading);

  return {
    companyName: topHeading,
    expenseName: topHeading,
    description,
    expenseCategory: parsedCategory.category,
    expenseCategoryId: parsedCategory.categoryId,
    billNumber: parsedBill.billNumber,
    total: parseTotal(lines),
    date: lines.map(parseReceiptDate).find(Boolean),
  };
}