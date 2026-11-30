// Shell_Flow: pure screen state machine (no Phaser, no DOM).

export type ShellScreen = 'home' | 'inserting' | 'playing' | 'summary';

export interface ShellState {
  readonly screen: ShellScreen;
  readonly cartridgeId: string | null;
}

export type ShellEvent =
  | { readonly type: 'pick'; readonly cartridgeId: string }
  | { readonly type: 'transitionEnd' }
  | { readonly type: 'acceptedPress' }
  | { readonly type: 'eject' }
  | { readonly type: 'summaryDismissed' }
  | { readonly type: 'startStandalone'; readonly cartridgeId: string };

export function createShellFlow(): ShellState {
  return { screen: 'home', cartridgeId: null };
}

export function reduceShellFlow(state: ShellState, event: ShellEvent): ShellState {
  switch (event.type) {
    case 'pick':
      return state.screen === 'home'
        ? { screen: 'inserting', cartridgeId: event.cartridgeId }
        : state;
    case 'transitionEnd':
    case 'acceptedPress':
      return state.screen === 'inserting' ? { screen: 'playing', cartridgeId: state.cartridgeId } : state;
    case 'eject':
      return state.screen === 'inserting' || state.screen === 'playing'
        ? { screen: 'summary', cartridgeId: state.cartridgeId }
        : state;
    case 'summaryDismissed':
      return state.screen === 'summary' ? { screen: 'home', cartridgeId: null } : state;
    case 'startStandalone':
      return { screen: 'inserting', cartridgeId: event.cartridgeId };
  }
}
