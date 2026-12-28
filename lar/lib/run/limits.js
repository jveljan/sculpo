'use strict';
// What a run may spend. An agent reserves its expected tokens BEFORE it starts, so agents that start together cannot pass
// the limit together. The gateway reports the real use afterwards; one long answer can still end a little over it.

/** @typedef {{tokens: number, agents: number, minutes: number}} Limits */
/** @typedef {{release: (used: number) => void, more: (used: number) => boolean}} Reservation release = the call ended; more = may this agent make one more call? */
/** @typedef {{reserve: (expected: number) => Reservation | string, signal: AbortSignal, report: () => {tokens: number, agents: number}}} Purse reserve gives the reason as text when it refuses */

/**
 * @param {Limits} limits
 * @returns {Purse}
 */
function createPurse({ tokens, agents, minutes }) {
  const state = { spent: 0, held: 0, agents: 0 }; // the one place that counts
  const signal = AbortSignal.timeout(minutes * 60000);
  return {
    signal,
    report: () => ({ tokens: state.spent, agents: state.agents }),
    reserve: (expected) => {
      if (signal.aborted) return `not started: the run's ${minutes} minutes are over`;
      if (state.agents >= agents) return `not started: the run may use ${agents} agents`;
      if (state.spent + state.held + expected > tokens) return `not started: the run's ${tokens} tokens are used or reserved`;
      state.agents += 1;
      state.held += expected;
      return {
        release: (used) => { state.held -= expected; state.spent += used; },
        // the first call stays inside `held` until release; a second one needs room for itself
        more: (used) => !signal.aborted && state.spent + state.held + Math.max(0, used - expected) + expected <= tokens,
      };
    },
  };
}

module.exports = { createPurse };
