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

interface PositionedLine {
  text: string;
  top: number;
  height: number;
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
      /\b(restaurant|cafe|coffee|tea|bakery|bakes|hotel|dining|food|lunch|dinner|breakfast|pizza|burger|kfc|mcdonald|supermarket|hypermarket|minimart|mart|grocery|groceries|provision|keells|cargills|arpico|laugfs|paneer|naan|cgst|sgst)\b/i,
  },
  {
    category: 'Travel',
    categoryId: 'C1001',
    pattern:
      /\b(petrol|diesel|fuel|filling\s*station|shed|gas|uber|pickme|taxi|cab|bus|train|airlines?|air\s*fare|airfare|airport|flight|ticket|parking|toll|travel\s*invoice|traveller|sector|return|booking|travel|travels|transport|transit|metro|auto|rickshaw|baggage|cmb|maa|blr|del|chennai|colombo|bengaluru|delhi)\b/i,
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

function normalizeDateText(line: string): string {
  return line
    .replace(/(\d{1,2})(st|nd|rd|th)\b/gi, '$1')
    .replace(/\s*([/.-])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDateFromString(raw: string, preferMonthFirst = false): string | undefined {
  const cleaned = normalizeDateText(raw);

  const isoMatch = cleaned.match(/\b(20\d{2}|19\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    return formatDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const numericMatch = cleaned.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    const rawYear = Number(numericMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;

    if (preferMonthFirst || (first <= 12 && second > 12)) {
      return formatDate(year, first, second);
    }
    return formatDate(year, second, first);
  }

  const dayMonthYearMatch = cleaned.match(
    /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[,]?\s+(20\d{2}|19\d{2})\b/i
  );
  if (dayMonthYearMatch) {
    const month =
      ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(
        dayMonthYearMatch[2].slice(0, 3).toLowerCase()
      ) + 1;
    return formatDate(Number(dayMonthYearMatch[3]), month, Number(dayMonthYearMatch[1]));
  }

  const monthDayYearMatch = cleaned.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})[,]?\s+(20\d{2}|19\d{2})\b/i
  );
  if (monthDayYearMatch) {
    const month =
      ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(
        monthDayYearMatch[1].slice(0, 3).toLowerCase()
      ) + 1;
    return formatDate(Number(monthDayYearMatch[3]), month, Number(monthDayYearMatch[2]));
  }

  return undefined;
}

function parseReceiptDate(line: string): string | undefined {
  const preferMonthFirst = /\b(?:ird|tax\s*invoice|date\s*of\s*invoice|mm\/dd\/yyyy)\b/i.test(line);
  return parseDateFromString(line, preferMonthFirst);
}

function parseInvoiceDate(lines: string[]): string | undefined {
  const joined = lines.join('\n');
  const preferMonthFirst = /\b(?:ird|tax\s*invoice|mm\/dd\/yyyy)\b/i.test(joined);

  for (const line of lines) {
    if (/\b(?:date\s*of\s*invoice|invoice\s*date|bill\s*date|receipt\s*date|^date)\b/i.test(line)) {
      const parsed = parseDateFromString(line, preferMonthFirst);
      if (parsed) return parsed;
    }
  }

  for (const line of lines) {
    if (/\b(?:date\s*of\s*supply|travel\s*date|flight\s*date|issued)\b/i.test(line)) {
      const parsed = parseDateFromString(line, preferMonthFirst);
      if (parsed) return parsed;
    }
  }

  for (const line of lines) {
    if (/\b(?:layout\s*follows|effective\s+\d+\s+[a-z]+\s+\d{4}|due\s+in)\b/i.test(line)) {
      continue;
    }
    const parsed = parseReceiptDate(line);
    if (parsed) return parsed;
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
  `\\b(?:total\\s*amount\\s*(?:\\/\\s*consideration)?\\s*including\\s*vat|grand\\s*${OCR_TOTAL_WORD}|invoice\\s*(?:${OCR_TOTAL_WORD}|amount)|bill\\s*(?:${OCR_TOTAL_WORD}|amount)|amount\\s*(?:to\\s*be\\s*)?(?:due|payable|paid)|balance\\s*(?:due|payable)|${OCR_TOTAL_WORD}\\s*(?:amt|amount|due|payable|paid)|net\\s*(?:${OCR_TOTAL_WORD}|amount|amt|payable)|payable\\s*amount|amount\\s*payable|total\\s*value\\s*of\\s*supply|sub\\s*${OCR_TOTAL_WORD}|${OCR_TOTAL_WORD})\\b`,
  'gi'
);
const excludedTotalLabelPattern = new RegExp(
  `\\b(?:tax\\s*${OCR_TOTAL_WORD}|vat\\s*amount|${OCR_TOTAL_WORD}\\s*items?|items?\\s*${OCR_TOTAL_WORD}|${OCR_TOTAL_WORD}\\s*due\\s+in)\\b`,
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
        /\b(?:qty|quantity|items?|pcs|pieces|units?|inv|bill|no|code|ref|tin|in)\s*[:#-]?\s*$/i.test(
          before
        ) ||
        /^\s*(?:%|\b(?:items?|pcs|pieces|units?|days?|months?|years?)\b)/i.test(after)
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
  if (/\b(?:including\s*vat|grand|invoice|bill)\b/.test(normalized)) return 7;
  if (/\b(?:due|payable)\b/.test(normalized)) return 5;
  if (/\b(?:net|amount|amt)\b/.test(normalized)) return 4;
  if (/\bvalue\s*of\s*supply|sub\b/.test(normalized)) return 2;
  return 6;
}

function parseTotal(lines: string[]): string | undefined {
  const candidates: {
    priority: number;
    lineIndex: number;
    amount: string;
    numericValue: number;
  }[] = [];

  lines.forEach((line, lineIndex) => {
    if (/\b(?:due\s+in\s+\d+\s+days?)\b/i.test(line)) return;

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

type BillLabelType = 'Receipt No' | 'Bill No' | 'Invoice No' | 'Tax Invoice No';

function isInvalidBillToken(token: string): boolean {
  const cleaned = token.trim();
  if (!cleaned || cleaned.length < 2) return true;
  if (!/\d/.test(cleaned)) return true;
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(cleaned)) return true;
  if (
    /^(?:no|number|inv|bill|receipt|date|time|table|customer|payment|mode|card|cash|total|subtotal|cgst|sgst|tin)$/i.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
}

function resolveBillLabel(text: string, token?: string): BillLabelType {
  if (/tax\s*invoice/i.test(text)) return 'Tax Invoice No';
  if (/^REC/i.test(token ?? '') || /\breceipt\b/i.test(text)) return 'Receipt No';
  if (/^INV/i.test(token ?? '') || /\b(?:invoice|inv)\b/i.test(text)) return 'Invoice No';
  return 'Bill No';
}

function parseBillNumber(lines: string[]): {
  billNumber?: string;
  labelType?: BillLabelType;
} {
  for (const line of lines) {
    const noMatch = line.match(/\bNo\.?\s*([A-Z0-9-]{3,})\b/i);
    if (noMatch?.[1] && !isInvalidBillToken(noMatch[1])) {
      return {
        billNumber: noMatch[1],
        labelType: resolveBillLabel(line, noMatch[1]),
      };
    }
  }

  const serialPattern = /\b\d{4,6}_[A-Z0-9]+_[A-Z0-9_-]{2,}\b/i;
  for (const line of lines) {
    const serialMatch = line.match(serialPattern);
    if (serialMatch && !isInvalidBillToken(serialMatch[0])) {
      return {
        billNumber: serialMatch[0],
        labelType: resolveBillLabel(line, serialMatch[0]),
      };
    }
  }

  const labeledBillNumber =
    /\b(?:tax\s*invoice|invoice|inv|bill|receipt)\s*(?:number|no\.?|#|id)?\s*[:#-]*\s*(.*)$/i;
  const standaloneNoLine =
    /^(?:tax\s*invoice|receipt|bill|invoice|inv)?\s*(?:number|no\.?|#)\s*[-:#]*$/i;
  const invoiceCodePattern = /\b(?:INV|REC|BILL)[-A-Z0-9./_]{2,}\b/i;
  const codeNumberPattern = /\b\d{3,6}[-/]\d{2,6}\b/;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(labeledBillNumber);
    if (match) {
      const candidates = [...match[1].matchAll(/[A-Z0-9][A-Z0-9./_-]{1,}/gi)].map(m => m[0]);
      const validSameLine = candidates.find(c => !isInvalidBillToken(c));
      if (validSameLine) {
        return {
          billNumber: validSameLine,
          labelType: resolveBillLabel(line, validSameLine),
        };
      }

      for (let offset = 1; offset <= 3; offset += 1) {
        const nextLine = lines[index + offset];
        if (!nextLine) break;
        if (/^(?:customer|payment|mode|date|time|table|subtotal|total)\b/i.test(nextLine)) {
          break;
        }
        const nextCandidate = nextLine.match(/[A-Z0-9][A-Z0-9./_-]{1,}/i)?.[0];
        if (nextCandidate && !isInvalidBillToken(nextCandidate)) {
          return {
            billNumber: nextCandidate,
            labelType: resolveBillLabel(line, nextCandidate),
          };
        }
      }
    }

    if (standaloneNoLine.test(line)) {
      const prevLine = lines[index - 1] ?? '';
      for (let offset = 1; offset <= 3; offset += 1) {
        const nextLine = lines[index + offset];
        if (!nextLine) break;
        if (/^(?:customer|payment|mode|date|time|table|subtotal|total)\b/i.test(nextLine)) {
          break;
        }
        const candidate = nextLine.match(/[A-Z0-9][A-Z0-9./_-]{1,}/i)?.[0];
        if (candidate && !isInvalidBillToken(candidate)) {
          return {
            billNumber: candidate,
            labelType: resolveBillLabel(`${prevLine} ${line}`, candidate),
          };
        }
      }
    }
  }

  for (const line of lines) {
    const codeMatch = line.match(invoiceCodePattern);
    if (codeMatch && !isInvalidBillToken(codeMatch[0])) {
      return {
        billNumber: codeMatch[0],
        labelType: resolveBillLabel(line, codeMatch[0]),
      };
    }
  }

  for (const line of lines) {
    const numMatch = line.match(codeNumberPattern);
    if (numMatch && !isInvalidBillToken(numMatch[0])) {
      return {
        billNumber: numMatch[0],
        labelType: resolveBillLabel(lines.join(' '), numMatch[0]),
      };
    }
  }

  return {};
}

function formatBillDescription(
  billNumber?: string,
  labelType: BillLabelType = 'Bill No'
): string | undefined {
  if (!billNumber || isInvalidBillToken(billNumber)) return undefined;
  const cleanedNumber = billNumber.trim();
  const resolvedLabel =
    labelType === 'Tax Invoice No'
      ? 'Tax Invoice No'
      : resolveBillLabel('', cleanedNumber) || labelType;
  return `${resolvedLabel}: ${cleanedNumber}`;
}

function cleanHeadingCandidate(line: string): string {
  return line
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/^(?:[a-z]{1,3}\s+)+\d{1,3}\s+(?=[A-Z][a-z]{2,})/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNoisyTopLine(line: string): boolean {
  const cleaned = cleanHeadingCandidate(line);
  if (cleaned.length < 2) return true;
  if (/^powered\s+by\b/i.test(cleaned)) return true;
  if (/^scan\s*&\s*pay\b/i.test(cleaned)) return true;
  if (/^(?:tax\s*invoice|invoice|receipt|bill)$/i.test(cleaned)) return true;
  const letters = cleaned.match(/[A-Za-z]/g)?.length ?? 0;
  if (letters < 2 || letters / cleaned.length < 0.5) return true;
  if (cleaned.length <= 4 && !/[aeiou]/i.test(cleaned) && !/^(?:kfc|ibm|hp)$/i.test(cleaned)) {
    return true;
  }
  return false;
}

function isAddressOrLocationLine(line: string): boolean {
  return /\b(ave|avenue|blvd|boulevard|lane|ln|dr|drive|way|ct|court|pl|place|cir|circle|pkwy|parkway|ste|suite|apt|unit|fl|floor|po\s*box|p\.?o\.?\s*box|u\.?s\.?a\.?|usa|uk|canada|india|sri\s*lanka|jaffna|colombo|north|south|east|west)\b/i.test(
    line
  );
}

function isLineItemOrPriceLine(line: string): boolean {
  return (
    /^\d+\s*[x×*]\s*/i.test(line) ||
    /(?:₹|INR\b|LKR\b|Rs\.?|USD\b|\$|€|£)\s*\d[\d,.]*\s*$/i.test(line) ||
    /\b[A-Z]?\d+\.\d{2}\s*$/.test(line)
  );
}

const EXCLUDED_TOP_LINE =
  /\b(tin|invoice|receipt|receipt\s*no|invoice\s*no|bill|quick\s*bill|tax|gstin|vat|phone|mobile|tel|ph|contact|address|street|road|rd|nagar|city|state|pin|zip|date|time|customer|payment|pay\s*mode|upi|cash|order|table|total|subtotal|sub\s*total|cgst|sgst|cashier|thank\s*you|powered\s*by|bill\s*to|ship\s*to|terms\s*&?\s*conditions|your\s+journey|sample\s+format|visit\s+us)\b/i;

function isValidHeadingLine(line: string): boolean {
  const cleaned = cleanHeadingCandidate(line);
  return (
    cleaned.length >= 2 &&
    cleaned.length <= 55 &&
    !isNoisyTopLine(cleaned) &&
    !EXCLUDED_TOP_LINE.test(cleaned) &&
    !isAddressOrLocationLine(cleaned) &&
    !isLineItemOrPriceLine(cleaned) &&
    !/@/.test(cleaned) &&
    !/^\d[\d\s.,/-]*$/.test(cleaned) &&
    !parseReceiptDate(cleaned)
  );
}

function extractLabeledHeading(lines: string[]): string | undefined {
  const labelPattern =
    /^(?:expense\s*name|expense|merchant(?:\s*name)?|vendor(?:\s*name)?|supplier(?:'s)?(?:\s*name)?|company(?:\s*name)?|store(?:\s*name)?|restaurant(?:\s*name)?|shop(?:\s*name)?)/i;

  for (let index = 0; index < lines.length; index += 1) {
    const line = cleanHeadingCandidate(lines[index]);
    const labelMatch = line.match(labelPattern);
    if (!labelMatch) continue;

    const sameLineValue = line
      .slice(labelMatch[0].length)
      .replace(/^\s*[:#-]\s*/, '')
      .trim();
    if (sameLineValue && isValidHeadingLine(sameLineValue)) {
      return cleanHeadingCandidate(sameLineValue);
    }

    const nextLine = cleanHeadingCandidate(lines[index + 1] ?? '');
    if (nextLine && isValidHeadingLine(nextLine)) {
      return nextLine;
    }
  }

  return undefined;
}

function parseTopHeadingName(lines: string[], positionedLines?: PositionedLine[]): string | undefined {
  const labeledHeading = extractLabeledHeading(lines);
  if (labeledHeading) return labeledHeading;

  // 1) Bounding-box height மூலம் மேல் பகுதியில் உள்ள பெரிய/Bold heading-ஐத் தேர்ந்தெடுக்கவும்
  if (positionedLines && positionedLines.length > 0) {
    const maxTop = Math.max(...positionedLines.map(p => p.top + p.height), 1);
    const topBand = positionedLines
      .filter(p => p.top <= maxTop * 0.35 && isValidHeadingLine(p.text))
      .sort((a, b) => b.height - a.height || a.top - b.top);

    if (topBand[0]) {
      return cleanHeadingCandidate(topBand[0].text);
    }
  }

  // 2) Fallback: மேல் வரிகளில் இருந்து heading தேடல்
  const topLines = lines.slice(0, 12).map(cleanHeadingCandidate);
  const invoiceHeading = topLines.find(line => /^travel\s+invoice$/i.test(line));
  if (invoiceHeading) return 'Travel invoice';

  const firstHeading = topLines.find(isValidHeadingLine);
  if (!firstHeading) return undefined;

  const headingIndex = topLines.indexOf(firstHeading);
  const nextLine = topLines[headingIndex + 1];

  if (
    nextLine &&
    nextLine.length >= 2 &&
    nextLine.length <= 25 &&
    isValidHeadingLine(nextLine) &&
    !/\d/.test(nextLine) &&
    /^(?:pvt\.?|ltd\.?|inc\.?|llc|corp\.?|co\.?|group|holdings|enterprises|solutions|technologies|hub|services|agency|travel|food\s*court)\b/i.test(
      nextLine
    )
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

export async function extractReceiptText(
  uri: string
): Promise<{ text: string; positionedLines?: PositionedLine[] }> {
  if (Platform.OS === 'web') {
    const worker = await createWorker('eng');
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: '6' as never,
      });
      const result = await worker.recognize(uri);
      const positionedLines: PositionedLine[] = [];
      for (const block of result.data.blocks ?? []) {
        for (const paragraph of block.paragraphs ?? []) {
          for (const line of paragraph.lines ?? []) {
            positionedLines.push({
              text: line.text,
              top: line.bbox.y0,
              height: Math.max(1, line.bbox.y1 - line.bbox.y0),
            });
          }
        }
      }
      return { text: result.data.text, positionedLines };
    } finally {
      await worker.terminate();
    }
  }

  try {
    const result = await TextRecognition.recognize(uri);
    const positionedLines: PositionedLine[] = [];
    for (const block of result.blocks ?? []) {
      for (const line of block.lines ?? []) {
        const frame = line.frame;
        positionedLines.push({
          text: line.text,
          top: frame?.top ?? 0,
          height: Math.max(1, frame?.height ?? 0),
        });
      }
    }
    return { text: result.text, positionedLines };
  } catch (error) {
    if (error instanceof Error && error.message.includes("doesn't seem to be linked")) {
      throw new Error(
        'Expo Go does not include native ML Kit OCR. Install this app EAS preview APK for local OCR.'
      );
    }
    throw error;
  }
}

export function parseReceiptText(
  input: string | { text: string; positionedLines?: PositionedLine[] }
): ReceiptDetails {
  const text = typeof input === 'string' ? input : input.text;
  const positionedLines = typeof input === 'string' ? undefined : input.positionedLines;

  const lines = text
    .split(/\r?\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const topHeading = parseTopHeadingName(lines, positionedLines);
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
    date: parseInvoiceDate(lines),
  };
}