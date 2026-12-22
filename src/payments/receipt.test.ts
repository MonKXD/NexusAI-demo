import { describe, expect, it } from 'vitest';
import { NOT_TAX, canReceipt, latinOnly, pastDues, receiptCsv, receiptName, receiptNumber, receiptRows, rupeesInWords, sumOf } from './receipt';
import type { Invoice } from './types';

const details = { address: '1 Lake Road, Pune', regNo: 'REG/12', signerName: 'Meera Shah', signerRole: 'Treasurer' };
const inv = (o: Partial<Invoice> = {}): Invoice => ({ id: 'm_2026-12_A-1', flat: 'A-1', period: '2026-12', kind: 'maintenance', title: 'Maintenance', amount: 2500, dueDate: '2026-12-10', status: 'paid', reference: 'UPI123', paidAtMs: Date.UTC(2026, 11, 8, 6), paidBy: 'acc', ...o });

describe('receipts', () => {
  it('only a paid bill can have a receipt', () => { expect(canReceipt(inv())).toBe(true); expect(canReceipt(inv({ status: 'due' }))).toBe(false); });
  it('the number is the month and the flat, with no spaces', () => {
    expect(receiptNumber(inv())).toBe('R-2026-12-A-1');
    expect(receiptNumber(inv({ flat: 'B 2' }))).toBe('R-2026-12-B2');
    expect(receiptName(inv(), 'pdf')).toBe('nexus-receipt-2026-12-A-1.pdf');
  });
  it('lists the facts and shows -- for a missing reference', () => {
    const rows = Object.fromEntries(receiptRows({ invoice: inv({ reference: '' }), society: 'Lakeview', confirmedBy: 'Anu', details }));
    expect(rows['Society']).toBe('Lakeview'); expect(rows['Flat']).toBe('A-1'); expect(rows['Amount']).toContain('2,500');
    expect(rows['Payment reference']).toBe('--'); expect(rows['Received by']).toBe('Anu'); expect(rows['Paid on']).not.toBe('--');
  });
  it('the CSV has one data row with the note that it is not a tax invoice', () => {
    const lines = receiptCsv({ invoice: inv(), society: 'Lake, view', confirmedBy: 'Anu', details }).replace(/^\ufeff/, '').split('\r\n').filter(Boolean);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('R-2026-12-A-1'); expect(lines[1]).toContain('"Lake, view"'); expect(lines[1]).toContain('UPI123'); expect(lines[1]).toContain(NOT_TAX);
  });
  it('the PDF text turns other scripts into ?', () => { expect(latinOnly('Asha आशा')).toBe('Asha ???'); });
  it('amount in words uses Indian grouping', () => {
    expect(rupeesInWords(2500)).toBe('Two Thousand Five Hundred Rupees Only');
    expect(rupeesInWords(125000)).toBe('One Lakh Twenty Five Thousand Rupees Only');
    expect(rupeesInWords(10000000)).toBe('One Crore Rupees Only');
    expect(rupeesInWords(0)).toBe('Zero Rupees Only');
    expect(rupeesInWords(19)).toBe('Nineteen Rupees Only');
  });
  it('past dues are this flat\'s older bills that were unpaid on the day of payment', () => {
    const paid = inv({ id: 'now', dueDate: '2026-12-10', paidAtMs: Date.UTC(2026, 11, 8, 6) });
    const older = inv({ id: 'old', period: '2026-11', dueDate: '2026-11-10', status: 'due', amount: 700, reference: '', paidAtMs: null });
    const paidLater = inv({ id: 'later', period: '2026-10', dueDate: '2026-10-10', amount: 300, paidAtMs: Date.UTC(2026, 11, 9, 6) });
    const paidBefore = inv({ id: 'before', period: '2026-09', dueDate: '2026-09-10', paidAtMs: Date.UTC(2026, 10, 1, 6) });
    const notDue = inv({ id: 'future', period: '2027-01', dueDate: '2027-01-10', status: 'due', paidAtMs: null });
    const otherFlat = inv({ id: 'x', flat: 'B-2', dueDate: '2026-11-10', status: 'due', paidAtMs: null });
    const dues = pastDues(paid, [paid, older, paidLater, paidBefore, notDue, otherFlat]);
    expect(dues.map((d) => d.id)).toEqual(['later', 'old']);
    expect(sumOf(dues)).toBe(1000);
    expect(pastDues(paid, undefined)).toEqual([]);
    const rows = Object.fromEntries(receiptRows({ invoice: paid, society: 'S', confirmedBy: 'A', details, all: [paid, older] }));
    expect(rows['Previous dues']).toContain('700'); expect(rows['Address']).toBe('1 Lake Road, Pune'); expect(rows['Received by']).toBe('A');
  });
});
