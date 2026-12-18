import type { ColorMode, PaperOrientation, PrintSides, ShopPricing } from '../types/qrprint';

export interface PrintItemConfig {
  fileName: string;
  pageCount: number;
  copies: number;
  colorMode: ColorMode;
  paperSize: string;
  sides: PrintSides;
  orientation: PaperOrientation;
  pageSelection: string;
  collation: boolean;
  stapling: boolean;
  binding: boolean;
  lamination: boolean;
  specialInstructions: string;
}

export interface FilePriceBreakdown {
  effectivePages: number;
  impressionsPerCopy: number;
  physicalSheetsPerCopy: number;
  totalImpressions: number;
  totalPhysicalSheets: number;
  printSubtotalInr: number;
  addonsInr: number;
  lineTotalInr: number;
}

export interface OrderPriceSummary {
  items: FilePriceBreakdown[];
  printSubtotalInr: number;
  addonsTotalInr: number;
  bulkDiscountInr: number;
  minChargeAdjustmentInr: number;
  taxInr: number;
  grandTotalInr: number;
  totalImpressions: number;
  totalPhysicalSheets: number;
}

export function getDefaultShopPricing(shopId: string, ownerId: string): Omit<ShopPricing, 'createdAt' | 'updatedAt'> {
  return {
    id: shopId,
    shopId,
    ownerId,
    bwSingleA4: 2,
    bwDoubleA4: 3,
    colorSingleA4: 10,
    colorDoubleA4: 18,
    a3Multiplier: 2,
    a5Multiplier: 0.75,
    legalMultiplier: 1.25,
    letterMultiplier: 1,
    staplingFee: 5,
    bindingFee: 40,
    laminationFee: 25,
    minOrderCharge: 10,
    taxPercent: 0,
    bulkDiscountPercent: 10,
    bulkDiscountThresholdPages: 100,
    minCopies: 1,
    maxCopies: 1000,
    supportedSizes: ['A4', 'A3', 'A5', 'Legal', 'Letter'],
  };
}

/**
 * Parses a page selection string like "All Pages", "1-5", "1,3,5-8" against document pageCount.
 */
export function resolveSelectedPageCount(pageSelection: string, totalDocumentPages: number): number {
  const maxPages = Math.max(1, totalDocumentPages);
  const raw = (pageSelection || '').trim().toLowerCase();
  if (!raw || raw === 'all' || raw === 'all pages') {
    return maxPages;
  }

  const uniquePages = new Set<number>();
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Math.max(1, Math.min(maxPages, parseInt(startStr, 10) || 1));
      const end = Math.max(1, Math.min(maxPages, parseInt(endStr, 10) || start));
      const low = Math.min(start, end);
      const high = Math.max(start, end);
      for (let i = low; i <= high; i++) {
        uniquePages.add(i);
      }
    } else {
      const single = parseInt(part, 10);
      if (!Number.isNaN(single) && single >= 1 && single <= maxPages) {
        uniquePages.add(single);
      }
    }
  }
  return uniquePages.size > 0 ? uniquePages.size : maxPages;
}

function getPaperMultiplier(paperSize: string, pricing: ShopPricing): number {
  const size = (paperSize || 'A4').toUpperCase();
  if (size === 'A3') return pricing.a3Multiplier ?? 2;
  if (size === 'A5') return pricing.a5Multiplier ?? 0.75;
  if (size === 'LEGAL') return pricing.legalMultiplier ?? 1.25;
  if (size === 'LETTER') return pricing.letterMultiplier ?? 1;
  return 1;
}

/**
 * Calculates per-file pricing, cleanly separating:
 * - Page impressions (2 sides on 1 physical duplex sheet = 2 page impressions or duplex sheet rate)
 * - Physical sheets consumed (ceil(effectivePages / 2) for DOUBLE, effectivePages for SINGLE)
 */
export function calculateFileBreakdown(item: PrintItemConfig, pricing: ShopPricing): FilePriceBreakdown {
  const effectivePages = resolveSelectedPageCount(item.pageSelection, item.pageCount);
  const copies = Math.max(1, Math.min(pricing.maxCopies ?? 5000, item.copies || 1));
  const multiplier = getPaperMultiplier(item.paperSize, pricing);

  const impressionsPerCopy = effectivePages;
  const physicalSheetsPerCopy =
    item.sides === 'DOUBLE' ? Math.ceil(effectivePages / 2) : effectivePages;

  let printCostPerCopy = 0;
  if (item.sides === 'DOUBLE') {
    const doubleSheetRate =
      item.colorMode === 'COLOR'
        ? pricing.colorDoubleA4 ?? pricing.colorSingleA4 * 1.8
        : pricing.bwDoubleA4 ?? pricing.bwSingleA4 * 1.5;

    const singleSideRate =
      item.colorMode === 'COLOR' ? pricing.colorSingleA4 : pricing.bwSingleA4;

    const fullDoubleSheets = Math.floor(effectivePages / 2);
    const trailingSinglePage = effectivePages % 2;
    printCostPerCopy =
      (fullDoubleSheets * doubleSheetRate + trailingSinglePage * singleSideRate) * multiplier;
  } else {
    const singleSideRate =
      item.colorMode === 'COLOR' ? pricing.colorSingleA4 : pricing.bwSingleA4;
    printCostPerCopy = effectivePages * singleSideRate * multiplier;
  }

  const printSubtotalInr = round2(printCostPerCopy * copies);

  // Add-ons applied per copy set (stapling, binding, lamination)
  const addonsPerCopy =
    (item.stapling ? pricing.staplingFee ?? 5 : 0) +
    (item.binding ? pricing.bindingFee ?? 40 : 0) +
    (item.lamination ? pricing.laminationFee ?? 25 : 0);
  const addonsInr = round2(addonsPerCopy * copies);

  return {
    effectivePages,
    impressionsPerCopy,
    physicalSheetsPerCopy,
    totalImpressions: impressionsPerCopy * copies,
    totalPhysicalSheets: physicalSheetsPerCopy * copies,
    printSubtotalInr,
    addonsInr,
    lineTotalInr: round2(printSubtotalInr + addonsInr),
  };
}

export function calculateOrderPriceSummary(items: PrintItemConfig[], pricing: ShopPricing): OrderPriceSummary {
  const breakdowns = items.map((item) => calculateFileBreakdown(item, pricing));

  const printSubtotalInr = round2(breakdowns.reduce((sum, b) => sum + b.printSubtotalInr, 0));
  const addonsTotalInr = round2(breakdowns.reduce((sum, b) => sum + b.addonsInr, 0));
  const totalImpressions = breakdowns.reduce((sum, b) => sum + b.totalImpressions, 0);
  const totalPhysicalSheets = breakdowns.reduce((sum, b) => sum + b.totalPhysicalSheets, 0);

  const discountThreshold = pricing.bulkDiscountThresholdPages ?? 100;
  const discountRate = (pricing.bulkDiscountPercent ?? 0) / 100;
  const bulkDiscountInr =
    totalImpressions >= discountThreshold && discountRate > 0
      ? round2(printSubtotalInr * discountRate)
      : 0;

  const afterDiscount = Math.max(0, printSubtotalInr - bulkDiscountInr) + addonsTotalInr;
  const minCharge = pricing.minOrderCharge ?? 0;
  const minChargeAdjustmentInr =
    items.length > 0 && afterDiscount < minCharge ? round2(minCharge - afterDiscount) : 0;

  const taxableBase = afterDiscount + minChargeAdjustmentInr;
  const taxRate = (pricing.taxPercent ?? 0) / 100;
  const taxInr = round2(taxableBase * taxRate);

  return {
    items: breakdowns,
    printSubtotalInr,
    addonsTotalInr,
    bulkDiscountInr,
    minChargeAdjustmentInr,
    taxInr,
    grandTotalInr: round2(taxableBase + taxInr),
    totalImpressions,
    totalPhysicalSheets,
  };
}

export function formatInr(amount: number): string {
  return `₹${(Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
