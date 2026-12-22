# Bill receipts (Phase 35)

- On every **paid** bill a resident (own flat) sees **Receipt PDF** and **Receipt CSV**. The accountant and admin see the same buttons on each paid bill in the Invoices list.
- The PDF is one A4 page in a classic invoice layout: cream paper, double border, pale PAID stamp, society name, address and registration number, an item table, amount in words, **previous dues** of that flat on the day of payment (older bills still unpaid, or paid later), a dashed **seal area**, and the signer's name and role. It also shows who received the payment.
- **No GST is calculated** and no GST number is shown. The receipt says it is a society payment record and not a tax invoice.
- **Receipt details** (Invoices page, accountant or admin): society address, registration number, signer name and role. Stored in `societies/<id>/settings/receipt`. Members who can browse the society can read it; only the accountant and admin can write it.
- **Fund for every flat** (Invoices page): one bill of kind "fund" per flat, for money residents pay for something the society decided (drainage, festival, repair…). The same fund name in the same month is never billed twice to a flat. The receipt marks the line as "Society fund".
- Files are made on the device (nothing is uploaded). Names in other scripts appear as "?" in the PDF; the CSV keeps them.
- Rules change: `kind` may now be `fund`, and the new `settings/receipt` document.

**Untested:** downloads inside the Android, Windows and Mac app shells, printing the PDF, long addresses and names in non-Latin scripts in the PDF, the seal area on a real printer, many past dues (the PDF lists the first 6).
