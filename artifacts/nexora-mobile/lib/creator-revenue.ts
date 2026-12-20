/** This calculator is illustrative. It is not a ledger or an earnings balance. */
export const MAX_EXAMPLE_CENTS = 100_000_000; // USD 1,000,000; keeps all arithmetic exact.

/** Accept US dollars plus Arabic/Persian digits and the Arabic decimal mark. */
export function parseUsdCents(input: string): number | null {
  const value = input.trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.');
  if (value.length > 24 || !/^\d+(?:\.\d{0,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents <= MAX_EXAMPLE_CENTS ? cents : null;
}

/** Integer cents; round to the nearest cent (half up), with the platform taking the remainder. */
export function splitCreatorRevenue(netCents: number, creatorBasisPoints: number) {
  if (!Number.isSafeInteger(netCents) || netCents < 0 || netCents > MAX_EXAMPLE_CENTS) {
    throw new RangeError('Example receipts must be between 0 and 1,000,000 USD in integer cents.');
  }
  if (!Number.isInteger(creatorBasisPoints) || creatorBasisPoints < 0 || creatorBasisPoints > 10_000) {
    throw new RangeError('Creator share must be between 0 and 10,000 basis points.');
  }
  const creatorCents = Math.floor((netCents * creatorBasisPoints + 5000) / 10_000);
  return { netCents, creatorCents, platformCents: netCents - creatorCents };
}
