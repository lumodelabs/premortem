// "Vault": a zkApp richer than MirrorTarget, for the devnet end-to-end run (s6 deploys it, s7 exercises it).
// It has what real zkApps have and the first round did not touch: events and actions, a balance precondition,
// slot windows (network precondition and validWhile), a deposit/withdraw pair, and permissions where the contract
// itself must authorize everything that moves money (receive: proof).
import { AccountUpdate, Field, Permissions, Reducer, SmartContract, State, UInt32, UInt64, declareMethods, declareState } from 'o1js';

export class Vault extends SmartContract {
  counter = State<Field>();
  reducer = Reducer({ actionType: Field });
  events = { bumped: Field };

  init() {
    super.init();
    this.counter.set(Field(0));
    this.account.permissions.set({
      ...Permissions.default(),
      editState: Permissions.proof(),
      send: Permissions.proof(),
      receive: Permissions.proof(), // a plain payment to the vault is refused; money comes in through deposit()
      setPermissions: Permissions.impossible(),
    });
  }

  /** counter += 1, with an event and an action. Precondition: appState[0] is what we read. */
  async bump() {
    const c = this.counter.getAndRequireEquals();
    this.counter.set(c.add(1));
    this.emitEvent('bumped', c.add(1));
    this.reducer.dispatch(c.add(1));
  }

  /** Like bump(), but only if the account's action state is `expected` (an actionState precondition). */
  async bumpAt(expected: Field) {
    this.account.actionState.requireEquals(expected);
    const c = this.counter.getAndRequireEquals();
    this.counter.set(c.add(1));
    this.reducer.dispatch(c.add(1));
  }

  async deposit(amount: UInt64) {
    const payer = AccountUpdate.createSigned(this.sender.getAndRequireSignature());
    payer.send({ to: this, amount });
  }

  /** Needs `amount` in the vault (a balance precondition on the zkApp's own account). */
  async withdraw(amount: UInt64) {
    this.account.balance.requireBetween(amount, UInt64.MAXINT());
    this.send({ to: this.sender.getUnconstrained(), amount });
  }

  /** Only valid while the global slot is in [from, to] (a protocol state precondition). */
  async inWindow(from: UInt32, to: UInt32) {
    this.network.globalSlotSinceGenesis.requireBetween(from, to);
    this.emitEvent('bumped', Field(0));
  }

  /** Only valid while the current slot is in [from, to] (validWhile). */
  async validWhileWindow(from: UInt32, to: UInt32) {
    this.currentSlot.requireBetween(from, to);
    this.emitEvent('bumped', Field(0));
  }
}
declareState(Vault, { counter: Field });
declareMethods(Vault, {
  bump: [] as any,
  bumpAt: [Field] as any,
  deposit: [UInt64] as any,
  withdraw: [UInt64] as any,
  inWindow: [UInt32, UInt32] as any,
  validWhileWindow: [UInt32, UInt32] as any,
});
