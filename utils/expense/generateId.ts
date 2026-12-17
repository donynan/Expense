/**
 * Generates a unique ID with a specified prefix
 * @param prefix The prefix to use ('E' for expenses, 'L' for line items)
 * @returns A unique ID string
 */
export function generateId(prefix: string): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${randomNum}`;
}