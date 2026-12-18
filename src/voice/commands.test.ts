import { describe, expect, it } from 'vitest';
import { parseCommand } from './commands';

describe('parseCommand', () => {
  it('opens a screen by name', () => {
    expect(parseCommand('Open the water tank', 'resident')).toEqual({ kind: 'go', path: '/water', label: 'Water' });
    expect(parseCommand('show me the 3D view', 'admin')).toMatchObject({ kind: 'go', path: '/twin' });
    expect(parseCommand('go home', 'guard')).toMatchObject({ kind: 'go', path: '/home' });
  });
  it('prefers the longer phrase', () => {
    expect(parseCommand('raise a complaint', 'resident')).toMatchObject({ path: '/complaints/new' });
    expect(parseCommand('my complaints', 'resident')).toMatchObject({ path: '/complaints' });
  });
  it('picks the sensors screen that fits the role', () => {
    expect(parseCommand('show sensors', 'resident')).toMatchObject({ path: '/sensors' });
    expect(parseCommand('show sensors', 'admin')).toMatchObject({ path: '/monitor' });
  });
  it('says no when the role may not open the screen', () => {
    expect(parseCommand('open analytics', 'resident')).toEqual({ kind: 'denied', label: 'Analytics' });
    expect(parseCommand('open manage society', 'guard')).toEqual({ kind: 'denied', label: 'Manage society' });
  });
  it('never does an action', () => {
    for (const t of ['open the gate', 'pay now', 'approve the request', 'turn off the pump', 'send reminders to everyone']) {
      expect(parseCommand(t, 'admin').kind).toBe('refused');
    }
  });
  it('does not guess', () => {
    expect(parseCommand('what is the weather', 'resident')).toEqual({ kind: 'unknown' });
    expect(parseCommand('   ', 'resident')).toEqual({ kind: 'unknown' });
  });
});
