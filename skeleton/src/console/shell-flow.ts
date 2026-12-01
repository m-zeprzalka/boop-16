// Shell_Flow: pure screen state machine (no Phaser, no DOM).
//
//   home --pick--> inserting --transitionEnd / acceptedPress--> choosing --controlChosen--> playing
//   playing --eject (End)--> summary --summaryDismissed--> home
//   playing --backToGames (the completion's "Back to the games")--> home
//   summary --replay ("Play again")--> playing
//   inserting / choosing --eject (End)--> home (no game was played, so there is nothing to sum up)
//   summary / playing --switchGame (a click on another cartridge after the session ended)--> inserting
//     (the controller sends it from `playing` only while the completion choice is shown)
//
// `choosing` is the "How do you want to play?" picture on the TV: the game starts only when a
// way of playing is chosen there, never on its own.

export type ShellScreen = 'home' | 'inserting' | 'choosing' | 'playing' | 'summary';

export interface ShellState {
  readonly screen: ShellScreen;
  readonly cartridgeId: string | null;
}

export type ShellEvent =
  | { readonly type: 'pick'; readonly cartridgeId: string }
  | { readonly type: 'transitionEnd' }
  | { readonly type: 'acceptedPress' }
  | { readonly type: 'controlChosen' }
  | { readonly type: 'eject' }
  | { readonly type: 'backToGames' }
  | { readonly type: 'replay' }
  | { readonly type: 'summaryDismissed' }
  | { readonly type: 'switchGame'; readonly cartridgeId: string }
  | { readonly type: 'startStandalone'; readonly cartridgeId: string };

export function createShellFlow(): ShellState {
  return { screen: 'home', cartridgeId: null };
}

const HOME: ShellState = { screen: 'home', cartridgeId: null };

export function reduceShellFlow(state: ShellState, event: ShellEvent): ShellState {
  switch (event.type) {
    case 'pick':
      return state.screen === 'home' ? { screen: 'inserting', cartridgeId: event.cartridgeId } : state;
    case 'transitionEnd':
    case 'acceptedPress':
      return state.screen === 'inserting' ? { screen: 'choosing', cartridgeId: state.cartridgeId } : state;
    case 'controlChosen':
      return state.screen === 'choosing' ? { screen: 'playing', cartridgeId: state.cartridgeId } : state;
    case 'eject':
      if (state.screen === 'playing') return { screen: 'summary', cartridgeId: state.cartridgeId };
      return state.screen === 'inserting' || state.screen === 'choosing' ? HOME : state;
    case 'backToGames':
      return state.screen === 'playing' ? HOME : state;
    case 'replay':
      return state.screen === 'summary' ? { screen: 'playing', cartridgeId: state.cartridgeId } : state;
    case 'summaryDismissed':
      return state.screen === 'summary' ? HOME : state;
    case 'switchGame':
      // The game in the console goes back and the clicked one goes in.
      return (state.screen === 'summary' || state.screen === 'playing') && event.cartridgeId !== state.cartridgeId
        ? { screen: 'inserting', cartridgeId: event.cartridgeId }
        : state;
    case 'startStandalone':
      return { screen: 'inserting', cartridgeId: event.cartridgeId };
  }
}
