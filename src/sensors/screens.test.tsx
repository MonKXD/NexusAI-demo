import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FireAlarm } from '../components/FireAlarm';
import { LiveStatusCard } from '../components/LiveStatusCard';
import { AlertsScreen } from '../screens/AlertsScreen';
import { SensorsScreen } from '../screens/SensorsScreen';
import { chooseCurrent, type Reading, type Sample } from './types';
import type { SensorCtx } from './SensorProvider';

let ctx: SensorCtx | null;
vi.mock('./SensorProvider', () => ({ useSensors: () => ctx }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ state: { phase: 'in', profile: { uid: 'u' } } }), useAuthOptional: () => null }));
vi.mock('../data/NoticesProvider', () => ({ useNotices: () => ({ notices: [], online: true, unread: 0, error: '', markRead: vi.fn() }), useOnline: () => true }));

const R = (o: Partial<Reading> = {}): Reading => ({
  deviceId: 'D1', uptimeMs: 1000, demo: false, voltage: 231.4, current: 2.43, power: 560, energy: 12.4, flowRate: 4.8, totalWater: 128,
  pressure: 2.8, tankLevel: 72, turbidityVoltage: 3.9, fireDetected: false, ...o,
});
const S = (at: number, o: Partial<Reading> = {}): Sample => ({ reading: R(o), progressedAt: at });
const startTest = vi.fn();
const endTest = vi.fn();
const make = (local: Sample | null, now: number, extra: Partial<SensorCtx> = {}): SensorCtx => ({
  ...chooseCurrent(local, null, now), address: '', setAddress: vi.fn(), testActive: false, startTest, endTest, now, ...extra,
});
const LIVE = (o: Partial<Reading> = {}) => make(S(0, o), 1000);
const OFFLINE = (o: Partial<Reading> = {}) => make(S(0, o), 60_000);

beforeEach(() => { ctx = null; vi.clearAllMocks(); });
const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('home live status card', () => {
  it('shows "--" and no safe wording without any data', () => {
    ctx = make(null, 0);
    inRouter(<LiveStatusCard />);
    for (const n of ['Fire', 'Power', 'Water tank']) expect(screen.getByLabelText(`${n}: no reading`)).toHaveTextContent('--');
    expect(screen.queryByText(/no fire/i)).not.toBeInTheDocument();
    expect(screen.getByText('No live data yet')).toBeInTheDocument();
  });
  it('shows real values for a current reading, with a Live chip', () => {
    ctx = LIVE();
    inRouter(<LiveStatusCard />);
    expect(screen.getByLabelText('Power: 560 W')).toBeInTheDocument();
    expect(screen.getByLabelText('Water tank: 72 %')).toBeInTheDocument();
    expect(screen.getByLabelText('Fire: none detected')).toHaveTextContent('No fire detected');
    expect(screen.getByText(/Live · Wi-Fi/)).toBeInTheDocument();
  });
  it('labels demo data', () => {
    ctx = LIVE({ demo: true });
    inRouter(<LiveStatusCard />);
    expect(screen.getByText('DEMO data')).toBeInTheDocument();
  });
  it('a null fire reading stays "--", never safe', () => {
    ctx = LIVE({ fireDetected: null });
    inRouter(<LiveStatusCard />);
    expect(screen.getByLabelText('Fire: no reading')).toHaveTextContent('--');
  });
  it('stale data says Sensor offline everywhere and hides numbers', () => {
    ctx = OFFLINE({ power: 560 });
    inRouter(<LiveStatusCard />);
    expect(screen.getByLabelText('Fire: sensor offline')).toHaveTextContent('Sensor offline');
    expect(screen.getByLabelText('Power: sensor offline')).toBeInTheDocument();
    expect(screen.queryByText(/560/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no fire detected/i)).not.toBeInTheDocument();
  });
});

describe('sensors screen', () => {
  it('shows every metric from a current reading', () => {
    ctx = LIVE();
    inRouter(<SensorsScreen title="Sensors" />);
    expect(screen.getByLabelText('Power: 560 W')).toBeInTheDocument();
    expect(screen.getByLabelText('Voltage: 231.4 V')).toBeInTheDocument();
    expect(screen.getByLabelText('Current: 2.43 A')).toBeInTheDocument();
    expect(screen.getByLabelText('Flow: 4.8 L/min')).toBeInTheDocument();
    expect(screen.getByLabelText('Pressure: 2.8 bar')).toBeInTheDocument();
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '72');
  });
  it('a null metric is "--" while others keep working', () => {
    ctx = LIVE({ pressure: null });
    inRouter(<SensorsScreen title="Sensors" />);
    expect(screen.getByLabelText('Pressure: no reading')).toHaveTextContent('--');
    expect(screen.getByLabelText('Power: 560 W')).toBeInTheDocument();
  });
  it('offline hides all numbers and the tank meter has no value', () => {
    ctx = OFFLINE();
    inRouter(<SensorsScreen title="Sensors" />);
    expect(screen.getByRole('status')).toHaveTextContent(/sensor offline/i);
    expect(screen.queryByText(/560|231|72/)).not.toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument(); // no reading: a plain picture, not a meter with a value
    expect(screen.getByRole('img', { name: 'Water tank level' })).not.toHaveAttribute('aria-valuenow');
  });
  it('no data yet explains how to start and shows "--"', () => {
    ctx = make(null, 0);
    inRouter(<SensorsScreen title="Sensors" />);
    expect(screen.getByText(/no sensor has reported yet/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Fire: no reading')).toHaveTextContent('--');
  });
  it('says the water clarity value is not a drinking-water test, and flame sensor is not an alarm system', () => {
    ctx = LIVE();
    inRouter(<SensorsScreen title="Sensors" />);
    expect(screen.getByText(/not a drinking-water test/i)).toBeInTheDocument();
    expect(screen.getByText(/not a fire alarm system/i)).toBeInTheDocument();
  });
  it('flags demo devices in the health section', () => {
    ctx = LIVE({ demo: true });
    inRouter(<SensorsScreen title="Sensors" />);
    expect(within(screen.getByRole('heading', { name: 'Sensor health' }).closest('section')!).getByText(/DEMO data/)).toBeInTheDocument();
  });
});

describe('fire alarm', () => {
  it('stays hidden when there is no fire, no data, or only old data', () => {
    for (const c of [null, make(null, 0), LIVE(), OFFLINE({ fireDetected: false }), LIVE({ fireDetected: null })]) {
      ctx = c;
      const { unmount } = render(<FireAlarm />);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      unmount();
    }
  });
  it('appears for a current fire reading', () => {
    ctx = LIVE({ fireDetected: true });
    render(<FireAlarm />);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('FIRE DETECTED');
    expect(screen.getByText(/call the fire brigade on 101/i)).toBeInTheDocument();
    expect(screen.queryByText(/TEST ONLY/)).not.toBeInTheDocument();
  });
  it('a test is clearly labelled and can be ended', async () => {
    ctx = LIVE({ testActive: true } as never);
    ctx = { ...LIVE(), testActive: true };
    render(<FireAlarm />);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('FIRE ALARM TEST');
    expect(screen.getByText(/TEST ONLY. This is not a real fire/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'End test' }));
    expect(endTest).toHaveBeenCalled();
  });
  it('silencing only changes the sound button; the alarm stays up', async () => {
    ctx = LIVE({ fireDetected: true });
    render(<FireAlarm />);
    await userEvent.click(screen.getByRole('button', { name: 'Silence sound' }));
    expect(screen.getByRole('button', { name: 'Sound on' })).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
  it('minimising keeps a red bar until the fire clears', async () => {
    ctx = LIVE({ fireDetected: true });
    render(<FireAlarm />);
    await userEvent.click(screen.getByRole('button', { name: 'Minimise' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /FIRE DETECTED/ })).toBeInTheDocument();
  });
  it('if the sensor goes offline during a fire the alarm stays and says so; it never clears itself to "safe"', () => {
    ctx = LIVE({ fireDetected: true });
    const { rerender } = render(<FireAlarm />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    ctx = OFFLINE({ fireDetected: true });
    rerender(<FireAlarm />);
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/gone offline after reporting fire/i);
  });
  it('clears only when the sensor is live and reports no fire', () => {
    ctx = LIVE({ fireDetected: true });
    const { rerender } = render(<FireAlarm />);
    ctx = LIVE({ fireDetected: false });
    rerender(<FireAlarm />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('alerts screen fire section', () => {
  it('shows "--" with no data and offers a test', async () => {
    ctx = make(null, 0);
    inRouter(<AlertsScreen />);
    expect(screen.getByLabelText('Fire: no reading')).toHaveTextContent('--');
    await userEvent.click(screen.getByRole('button', { name: 'Run fire alarm test' }));
    expect(startTest).toHaveBeenCalled();
    expect(screen.getByText(/labelled TEST/i)).toBeInTheDocument();
  });
});
