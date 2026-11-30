import { describe, it, expect } from 'vitest';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine/signal-engine';
import { createSignalGate, gatePanelChange, gateRaw, gateSignalEvents } from '../../skeleton/src/console/signal-gate';

describe('signal gate: press due exactly at the panel open instant', () => {
  it('delivers the press, then the forced release, both stamped at the open instant', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 6, ignoreRepeatMs: 0, holdThresholdMs: 300 });
    let gate = createSignalGate();
    const delivered: SignalEvent[] = [];

    // t=0: raw on
    gate = gateRaw(gate, true, false).state;
    const r0 = gateSignalEvents(gate, engine.setRaw(true, 0), false);
    gate = r0.state;
    delivered.push(...r0.gameEvents);

    // t=6: panel opens; the press is due at exactly 6
    const r1 = gateSignalEvents(gate, engine.advanceTo(6), false);
    gate = r1.state;
    delivered.push(...r1.gameEvents);
    const c = gatePanelChange(gate, true, 6);
    gate = c.state;
    delivered.push(...c.gameEvents);
    const r2 = gateSignalEvents(gate, engine.setRaw(false, 6), true);
    gate = r2.state;
    delivered.push(...r2.gameEvents);

    expect(delivered).toEqual([
      { type: 'press', timestamp: 6 },
      { type: 'release', timestamp: 6 },
    ]);
    expect(delivered.filter((e) => e.type === 'press')).toHaveLength(engine.pressCount);
  });
});
