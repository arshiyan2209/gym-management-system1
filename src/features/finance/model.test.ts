import { it, expect } from "vitest";
import { book, ledger, summary, money } from "./model";
const data = book.parse({
  today: "2026-12-25",
  currency: "INR",
  bills: [
    {
      id: "b",
      number: "1",
      issued: "2026-11-30",
      version: 1,
      member: "m",
      code: "1",
      name: "M",
      plan: "Annual",
      due: "2026-12-24",
      amount: "10000",
      cancelled: false,
      joining: "0",
      discount: "0",
    },
  ],
  payments: [
    {
      id: "p",
      invoice: "b",
      amount: "10000",
      method: "cash",
      reference: null,
      date: "2026-12-01",
    },
  ],
  changes: [
    {
      id: "a",
      kind: "refund",
      amount: "200",
      payment: "p",
      expense: null,
      date: "2026-12-25",
      reason: "refund",
      category: null,
    },
    {
      id: "e",
      kind: "expense",
      amount: "400",
      payment: null,
      expense: null,
      date: "2026-12-25",
      reason: "rent",
      category: "Rent",
    },
  ],
});
it("distinguishes invoice date, cash flows and open dues", () => {
  expect(ledger(data).invoices[0]).toMatchObject({
    balance: 200n,
    status: "Overdue",
  });
  expect(summary(data, "2026-12")["Net cash flow"]).toBe(9400n);
  expect(summary(data, "2026-12-25")["Net cash flow"]).toBe(-600n);
  expect(summary(data, "2026-11")["Gross invoiced"]).toBe(10000n);
  expect(money(-600n)).toBe("-6.00");
});
it("removes cancelled balances without removing posted revenue", () => {
  const item = ledger({
    ...data,
    bills: [{ ...data.bills[0], cancelled: true }],
  }).invoices[0];
  expect(item).toMatchObject({ paid: 9800n, balance: 0n, status: "Cancelled" });
});
