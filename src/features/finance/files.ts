import Papa from "papaparse";
import { type Book, ledger, money, receipt } from "./model";
export function downloadCsv(data: Book) {
  const { invoices, payments } = ledger(data);
  const csv = Papa.unparse(
    [
      [
        "Type",
        "Date",
        "ID",
        "Linked ID",
        "Currency",
        "Amount",
        "Balance",
        "Member",
        "Detail",
        "Reference or reason",
        "Status",
      ],
      ...invoices.map((i) => [
        "invoice",
        i.issued,
        i.number,
        i.id,
        data.currency,
        money(i.amount),
        money(i.balance),
        i.code,
        i.plan,
        i.due,
        i.status,
      ]),
      ...payments.map((p) => [
        "payment",
        p.date,
        "R-" + p.id,
        p.invoice,
        data.currency,
        money(p.amount),
        "",
        "",
        p.method,
        p.reference,
        p.reversed ? "Reversed" : "Manual",
      ]),
      ...data.changes.map((a) => [
        a.kind,
        a.date,
        a.id,
        a.payment ? "R-" + a.payment : a.expense,
        data.currency,
        money(a.amount),
        "",
        "",
        a.category,
        a.reason,
        "",
      ]),
    ],
    { escapeFormulae: /^[\s]*[=+@-]|^[\t\r\n]/ },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "finance-" + data.today + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export async function downloadReceipt(raw: unknown) {
  const r = receipt.parse(raw);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  // Render text with browser font fallback for local scripts.
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = 2000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 1440, 2000);
  let y = 115;
  function line(text: string, size = 30, color = "#23344c") {
    ctx.font = size + "px sans-serif";
    ctx.fillStyle = color;
    let row = "";
    for (const c of text.replace(/[\r\n\t]/g, " ")) {
      if (ctx.measureText(row + c).width > 1240) {
        ctx.fillText(row, 90, y);
        y += size + 10;
        row = "";
      }
      row += c;
    }
    ctx.fillText(row, 90, y);
    y += size + 25;
  }
  line("PAYMENT RECEIPT", 47, "#006756");
  line(r.number);
  line(r.gym + " / " + r.branch, 36);
  line([r.address, r.phone].filter(Boolean).join(" | "));
  y += 35;
  line("Member: " + r.name + " (" + r.code + ")");
  line("Membership: " + r.plan);
  line("At payment: " + r.start + " to " + r.expiry + " (exclusive)");
  line("Invoice: " + r.invoice);
  line(
    "Total: " +
      r.currency +
      " " +
      money(r.total) +
      " including joining fee " +
      money(r.joining) +
      " / discount " +
      r.discount +
      "%",
  );
  y += 35;
  line("Received: " + r.currency + " " + money(r.amount), 42, "#006756");
  line(
    r.date +
      " | " +
      r.method.toUpperCase() +
      " | " +
      (r.reference ?? "No reference"),
  );
  if (r.reversed) line("REVERSED - original entry corrected", 38, "#a11b12");
  else if (BigInt(r.refunded))
    line("Refunded: " + r.currency + " " + money(r.refunded), 38, "#a11b12");
  line("Manually recorded by gym staff. Bank settlement unverified.", 26);
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, 210, 292);
  pdf.save(r.number + ".pdf");
}
