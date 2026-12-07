import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseUsdCents, splitCreatorRevenue, MAX_EXAMPLE_CENTS } from '../lib/creator-revenue.ts';
import { CREATOR_POLICY } from '../constants/creator-policy.ts';

test('policy is an explicit draft with payments and payouts off', () => {
  assert.equal(CREATOR_POLICY.status, 'draft');
  assert.equal(CREATOR_POLICY.paymentsEnabled, false);
  assert.equal(CREATOR_POLICY.payoutsEnabled, false);
  assert.equal(CREATOR_POLICY.support.fundingApprovalRequired, true);
  assert.equal(CREATOR_POLICY.support.months, 3);
  assert.deepEqual(CREATOR_POLICY.channels.map((channel) => channel.id), ['chat', 'content', 'tips']);
});

test('parses money exactly, including Arabic and Persian input', () => {
  for (const [input, expected] of [
    ['100', 10000], ['0.01', 1], ['0', 0], ['12.3', 1230],
    [' 42.08 ', 4208], ['5.', 500], ['٠٫٠١', 1],
    ['١٢٣٫٤٥', 12345], ['۱۲۳٫۴۵', 12345], ['1000000.00', MAX_EXAMPLE_CENTS],
  ]) assert.equal(parseUsdCents(input), expected, input);
});

test('rejects invalid, negative, excessive or ambiguous amounts without a fallback balance', () => {
  for (const input of ['', ' ', '-1', '+10', '1,000', '1.234', '1.2.3', '.',
    'NaN', 'Infinity', '1e4', '$100', '1000000.01', '999999999999999999999999999']) {
    assert.equal(parseUsdCents(input), null, input);
  }
});

test('all proposed channel splits reconcile to the entered receipts', () => {
  for (const { creatorBasisPoints } of CREATOR_POLICY.channels) {
    for (const amount of [0, 1, 2, 99, 100, 101, 12345, MAX_EXAMPLE_CENTS]) {
      const result = splitCreatorRevenue(amount, creatorBasisPoints);
      assert.equal(result.creatorCents + result.platformCents, amount);
      assert.equal(result.creatorCents, Math.floor((amount * creatorBasisPoints + 5000) / 10000));
    }
  }
  assert.deepEqual(splitCreatorRevenue(10000, 3000), {
    netCents: 10000, creatorCents: 3000, platformCents: 7000,
  });
  assert.equal(splitCreatorRevenue(10000, 8000).creatorCents, 8000);
  assert.equal(splitCreatorRevenue(10000, 9000).creatorCents, 9000);
  assert.equal(splitCreatorRevenue(1, 3000).creatorCents, 0);
  assert.equal(splitCreatorRevenue(2, 3000).creatorCents, 1);
  assert.equal(splitCreatorRevenue(12345, 3000).creatorCents, 3704);
  assert.equal(splitCreatorRevenue(12345, 9000).creatorCents, 11111);
});

test('validates endpoints and rejects fractional cents or invalid percentages', () => {
  assert.equal(splitCreatorRevenue(100, 0).creatorCents, 0);
  assert.equal(splitCreatorRevenue(100, 10000).creatorCents, 100);
  for (const amount of [-1, 0.01, Infinity, NaN, MAX_EXAMPLE_CENTS + 1]) {
    assert.throws(() => splitCreatorRevenue(amount, 3000), RangeError);
  }
  for (const rate of [-1, 10001, 30.5, Infinity, NaN]) {
    assert.throws(() => splitCreatorRevenue(10000, rate), RangeError);
  }
});
