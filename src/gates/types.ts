// Gate control (Phase 10b). A gate is DEMO until the admin links a sensor board to it.
// A real gate is never shown as open or closed unless its board has reported it.

export type GateState = 'open' | 'closed' | 'unknown';
export type GateCommand = '' | 'open' | 'close';

export interface Gate {
  id: string; name: string; location: string; demo: boolean; boardId: string;
  state: GateState; stateAt: number | null; command: GateCommand; commandAt: number | null;
}
export interface GateLogRow { id: string; gateId: string; gateName: string; action: 'open' | 'close'; byName: string; at: number; demo: boolean; visitorName: string }

/** How long a real gate is given to answer before a new command is allowed (matches firestore.rules). */
export const COMMAND_WAIT_MS = 60_000;

export interface GateStatus { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' }

/** What to say about a gate. Plain words; never a state the gate did not report. */
export function gateStatus(g: Gate, now: number): GateStatus {
  const label = g.state === 'open' ? 'Open' : g.state === 'closed' ? 'Closed' : '';
  if (g.demo) return label ? { text: `${label} (DEMO)`, tone: 'warn' } : { text: '-- (DEMO gate, nothing moved yet)', tone: 'muted' };
  if (g.command !== '' && g.commandAt !== null) {
    return now - g.commandAt < COMMAND_WAIT_MS
      ? { text: `Waiting for the gate board to ${g.command === 'open' ? 'open' : 'close'} it…`, tone: 'warn' }
      : { text: 'The gate board did not answer. Check it is on and online.', tone: 'bad' };
  }
  if (!label) return { text: '--', tone: 'muted' };
  return { text: `${label} (as last reported by the board)`, tone: label === 'Open' ? 'warn' : 'ok' };
}

/** A real gate that is waiting for the board cannot take another command until the wait is over. Demo gates always can. */
export const canSend = (g: Gate, now: number) => g.demo || g.command === '' || g.commandAt === null || now - g.commandAt >= COMMAND_WAIT_MS;
