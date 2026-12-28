import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBalancesAndSettlements, plnToGrosz } from './settlement.mjs';

test('plnToGrosz parses comma and dot formats safely', () => {
  assert.equal(plnToGrosz('123,45'), 12345);
  assert.equal(plnToGrosz('99.9'), 9990);
  assert.equal(plnToGrosz(50), 5000);
  assert.equal(plnToGrosz('-5'), null);
  assert.equal(plnToGrosz('0'), null);
});

test('computes exact grosz splits without rounding loss', () => {
  const result = computeBalancesAndSettlements([
    { paid_by: 'Anna', amount_grosz: 10000, participants: ['Anna', 'Bartek', 'Celina'] },
  ]);
  assert.equal(result.totalGrosz, 10000);
  const netSum = result.balances.reduce((acc, b) => acc + b.netGrosz, 0);
  assert.equal(netSum, 0);
  assert.equal(result.transfers.length, 2);
  const transferSum = result.transfers.reduce((acc, t) => acc + t.amountGrosz, 0);
  const anna = result.balances.find((b) => b.name === 'Anna');
  assert.equal(transferSum, anna.netGrosz);
});

test('handles settled transfers and reduces remaining debt', () => {
  const res = computeBalancesAndSettlements(
    [{ paid_by: 'Maja', amount_grosz: 20000, participants: ['Maja', 'Kacper'] }],
    [{ from_name: 'Kacper', to_name: 'Maja', amount_grosz: 10000 }],
  );
  assert.equal(res.transfers.length, 0);
  assert.equal(res.balances.every((b) => b.netGrosz === 0), true);
});
