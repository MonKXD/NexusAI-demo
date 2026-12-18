import { describe, expect, it } from 'vitest';
import { COMMAND_WAIT_MS, canSend, gateStatus, type Gate } from './types';

const g = (o: Partial<Gate> = {}): Gate => ({ id: 'g', name: 'Main', location: '', demo: false, boardId: 'b', state: 'unknown', stateAt: null, command: '', commandAt: null, ...o });
const now = 1e12;

describe('gateStatus', () => {
  it('never shows a real gate as open or closed without a report', () => {
    expect(gateStatus(g(), now)).toEqual({ text: '--', tone: 'muted' });
    expect(gateStatus(g({ state: 'closed', stateAt: now }), now).text).toBe('Closed (as last reported by the board)');
    expect(gateStatus(g({ state: 'open', stateAt: now }), now).text).toContain('Open');
  });
  it('labels a demo gate as DEMO', () => {
    expect(gateStatus(g({ demo: true }), now).text).toContain('DEMO');
    expect(gateStatus(g({ demo: true, state: 'open' }), now).text).toBe('Open (DEMO)');
  });
  it('says it is waiting, then that the board did not answer', () => {
    expect(gateStatus(g({ command: 'open', commandAt: now - 5000 }), now).text).toMatch(/Waiting for the gate board to open/);
    expect(gateStatus(g({ command: 'close', commandAt: now - COMMAND_WAIT_MS - 1 }), now)).toMatchObject({ tone: 'bad' });
  });
});
describe('canSend', () => {
  it('lets a demo gate or an idle gate take a command, and a waiting one only after the wait', () => {
    expect(canSend(g({ demo: true, command: 'open', commandAt: now }), now)).toBe(true);
    expect(canSend(g(), now)).toBe(true);
    expect(canSend(g({ command: 'open', commandAt: now - 1000 }), now)).toBe(false);
    expect(canSend(g({ command: 'open', commandAt: now - COMMAND_WAIT_MS }), now)).toBe(true);
  });
});
