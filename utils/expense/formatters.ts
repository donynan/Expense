/**
 * Formats a number as USD currency
 */
export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString()}.00`;
}