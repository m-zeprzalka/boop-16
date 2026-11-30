/** Receives a raw on/off change at an explicit timestamp (ms). */
export interface RawSignalCallback {
  (timestamp: number, on: boolean): void;
}

/** A signal source reduced to an on/off timeline. Carries no source identity. */
export interface Adapter {
  start(onChange: RawSignalCallback): void;
  stop(): void;
}
