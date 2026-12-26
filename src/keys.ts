// Which keys are held. A press is remembered by its physical key (e.code), because Shift changes
// what e.key says: "/" pressed alone comes back as "?" if Shift goes down before it is let go.
export const LEFT = ['arrowleft', 'a', 'z', 'shift'], RIGHT = ['arrowright', 'd', 'l', '/', '?'], PLUNGE = [' ', 'arrowdown', 's'];

type Key = Pick<KeyboardEvent, 'key' | 'code'>;
// both Shift keys count as one: Windows may only report the last one let go
const idOf = (e: Key) => (e.key === 'Shift' ? 'Shift' : e.code || e.key.toLowerCase());

export class HeldKeys {
  private held = new Map<string, string>();
  down(e: Key) { this.held.set(idOf(e), e.key.toLowerCase()); }
  up(e: Key) { this.held.delete(idOf(e)); }
  any(names: string[]) { return [...this.held.values()].some(k => names.includes(k)); }
  clear() { this.held.clear(); }
}
