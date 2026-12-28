/**
 * Integer-grosz expense balance & minimum-transfer settlement engine.
 * All monetary math uses integer grosz (1 PLN = 100 grosz) to eliminate floating-point drift.
 */

export function normalizeName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

export function personKey(name) {
  return normalizeName(name).toLocaleLowerCase('pl-PL');
}

export function plnToGrosz(amount) {
  const num = typeof amount === 'string' ? Number(amount.replace(',', '.').trim()) : Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function groszToPln(grosz) {
  return Math.round(grosz) / 100;
}

/**
 * Computes balances from raw expenses and recorded settlement marks.
 * @param {Array<{ paid_by: string, amount_grosz: number, participants: string[] }>} expenses
 * @param {Array<{ id?: number, from_name: string, to_name: string, amount_grosz: number }>} settlementMarks
 */
export function computeBalancesAndSettlements(expenses, settlementMarks = []) {
  /** @type {Map<string, { key: string, name: string, paidGrosz: number, shareGrosz: number, settledSentGrosz: number, settledReceivedGrosz: number }>} */
  const map = new Map();

  const ensure = (rawName) => {
    const clean = normalizeName(rawName);
    if (!clean) return null;
    const key = personKey(clean);
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: clean,
        paidGrosz: 0,
        shareGrosz: 0,
        settledSentGrosz: 0,
        settledReceivedGrosz: 0,
      });
    }
    return map.get(key);
  };

  let totalGrosz = 0;

  for (const exp of expenses) {
    const amount = Math.round(Number(exp.amount_grosz) || 0);
    if (amount <= 0) continue;

    const payer = ensure(exp.paid_by);
    const rawParticipants = Array.isArray(exp.participants) && exp.participants.length > 0
      ? exp.participants
      : [exp.paid_by];

    const uniqueParticipants = [];
    const seen = new Set();
    for (const p of rawParticipants) {
      const entry = ensure(p);
      if (entry && !seen.has(entry.key)) {
        seen.add(entry.key);
        uniqueParticipants.push(entry);
      }
    }

    if (!payer || uniqueParticipants.length === 0) continue;

    totalGrosz += amount;
    payer.paidGrosz += amount;

    // Distribute exact integer grosz with remainder spread deterministically
    const base = Math.floor(amount / uniqueParticipants.length);
    const remainder = amount - base * uniqueParticipants.length;

    const sorted = [...uniqueParticipants].sort((a, b) => a.key.localeCompare(b.key, 'pl-PL'));
    sorted.forEach((entry, idx) => {
      entry.shareGrosz += base + (idx < remainder ? 1 : 0);
    });
  }

  for (const mark of settlementMarks) {
    const amount = Math.round(Number(mark.amount_grosz) || 0);
    if (amount <= 0) continue;
    const from = ensure(mark.from_name);
    const to = ensure(mark.to_name);
    if (!from || !to || from.key === to.key) continue;
    from.settledSentGrosz += amount;
    to.settledReceivedGrosz += amount;
  }

  const balances = Array.from(map.values())
    .map((b) => {
      const rawNetGrosz = b.paidGrosz - b.shareGrosz;
      const netGrosz = rawNetGrosz + b.settledSentGrosz - b.settledReceivedGrosz;
      return {
        name: b.name,
        paidGrosz: b.paidGrosz,
        shareGrosz: b.shareGrosz,
        settledSentGrosz: b.settledSentGrosz,
        settledReceivedGrosz: b.settledReceivedGrosz,
        rawNetGrosz,
        netGrosz,
      };
    })
    .sort((a, b) => b.netGrosz - a.netGrosz || a.name.localeCompare(b.name, 'pl-PL'));

  // Greedy minimum-transfers matching on remaining netGrosz
  const debtors = balances
    .filter((b) => b.netGrosz < 0)
    .map((b) => ({ name: b.name, amount: -b.netGrosz }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pl-PL'));

  const creditors = balances
    .filter((b) => b.netGrosz > 0)
    .map((b) => ({ name: b.name, amount: b.netGrosz }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pl-PL'));

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amt = Math.min(d.amount, c.amount);
    if (amt > 0) {
      transfers.push({
        fromName: d.name,
        toName: c.name,
        amountGrosz: amt,
      });
      d.amount -= amt;
      c.amount -= amt;
    }
    if (d.amount === 0) i++;
    if (c.amount === 0) j++;
  }

  return {
    totalGrosz,
    balances,
    transfers,
  };
}
