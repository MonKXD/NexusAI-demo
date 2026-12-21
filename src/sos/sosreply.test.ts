import { describe, expect, it } from 'vitest';
import { latestSlot, parseSosId, replyId, replyNotice, sosDocId, sosSlot, whoIsComing, type SosReply } from './types';

const R = (o: Partial<SosReply>): SosReply => ({ id: 'x', senderUid: 'u1', slot: 100, responderUid: 'g1', responderName: 'Gita', responderRole: 'guard', status: 'onit', updatedAtMs: 0, ...o });

describe('SOS replies', () => {
  it('reads the role, person and slot out of an SOS notice id, and refuses anything else', () => {
    const id = sosDocId('guard', 'abc123', 120_000 * 777 + 5);
    expect(parseSosId(id)).toEqual({ role: 'guard', senderUid: 'abc123', slot: 777 });
    for (const bad of ['', 'sos_guard_abc', 'sos_resident_abc_1', 'fireAlert_guard_1', 'sos_guard_a/b_1', 'sos_guard_abc_x']) expect(parseSosId(bad), bad).toBeNull();
  });
  it('matches the slot of the id the app writes', () => {
    expect(sosSlot(120_000 * 9 + 1)).toBe(9);
    expect(replyId('u', 9, 'g')).toBe('u_9_g');
  });
  it('says who is coming, who resolved it, and ignores other people and other SOS', () => {
    const list = [R({ responderName: 'A' }), R({ responderUid: 'g2', responderName: 'B', status: 'resolved' }), R({ senderUid: 'u2' }), R({ slot: 99 })];
    const w = whoIsComing(list, 'u1', 100);
    expect(w.coming.map((r) => r.responderName)).toEqual(['A']);
    expect(w.resolvedBy.map((r) => r.responderName)).toEqual(['B']);
    expect(latestSlot(list)).toBe(100);
    expect(latestSlot([])).toBeNull();
  });
  it('words the notice for the sender with the name and role', () => {
    const n = replyNotice({ responderName: 'Gita', responderRole: 'guard' });
    expect(n.title).toBe('Gita (Security guard) is on it');
    expect(n.body.length).toBeLessThanOrEqual(300);
  });
});
