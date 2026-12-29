'use strict';
// One checked model answer: ask, check, and ask once more with the mistakes when the answer is not right. A correct answer
// with warnings is asked for once more too, and the better one of the two is kept.
// A call that fails (a timeout, a lost connection) is made once more too.

/** @typedef {{role: 'system' | 'user' | 'assistant', content: string}} Message */
/** @typedef {{model: string, input: number, cached: number, output: number}} Call what one model call used; model = the real one that answered */
/** @typedef {{text: string, tokens: number, call?: Call}} Answer */
/** @typedef {{raw: unknown, errors: string[], tokens: number, repaired: string[], calls: Call[]}} Checked errors = what is still wrong; repaired = the mistakes or warnings of the first answer */
/** @typedef {{ask: (messages: Message[]) => Promise<Answer>, messages: Message[], opening: '{' | '[', errorsIn: (raw: unknown) => string[], warningsIn?: (raw: unknown) => string[], mayRepair?: (used: number) => boolean}} Question mayRepair = asked before the second call, with the tokens of the first (0 = it failed); warningsIn = what is probably wrong in a correct answer */

/**
 * The JSON in a model's answer: the outermost {...} or [...], with or without a code fence around it.
 * @param {string} text
 * @param {'{' | '['} opening
 * @returns {unknown} undefined when there is none
 */
function jsonIn(text, opening) {
  const [start, end] = [text.indexOf(opening), text.lastIndexOf(opening === '{' ? '}' : ']')];
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return undefined; }
}

/**
 * @param {...Answer} answers
 * @returns {Call[]}
 */
const callsOf = (...answers) => answers.flatMap((answer) => answer.call ?? []);

/**
 * The better one of a correct answer with warnings and the answer after it. The second must be correct and have fewer warnings.
 * @param {{one: {raw: unknown, errors: string[]}, first: Answer, warnings: string[]}} before
 * @param {Answer | null} second null when the call failed
 * @param {{read: (answer: Answer) => {raw: unknown, errors: string[]}, warningsIn: (raw: unknown) => string[]}} how
 * @returns {Checked}
 */
function better({ one, first, warnings }, second, { read, warningsIn }) {
  const spent = { tokens: first.tokens + (second?.tokens ?? 0), calls: callsOf(first, ...(second ? [second] : [])) };
  const two = second && read(second);
  return two && !two.errors.length && warningsIn(two.raw).length < warnings.length ? { ...two, ...spent, repaired: warnings } : { ...one, ...spent, repaired: [] };
}

/**
 * @param {Question} question
 * @returns {Promise<Checked>}
 */
async function askChecked({ ask, messages, opening, errorsIn, warningsIn = () => [], mayRepair = () => true }) {
  const read = (/** @type {Answer} */ answer) => {
    const raw = jsonIn(answer.text, opening);
    return { raw, errors: raw === undefined ? ['the answer has no valid JSON'] : errorsIn(raw) };
  };
  const first = await ask(messages).catch((problem) => { if (mayRepair(0)) return ask(messages); throw problem; });
  const one = read(first);
  const warnings = one.errors.length ? [] : warningsIn(one.raw);
  if ((!one.errors.length && !warnings.length) || !mayRepair(first.tokens)) return { ...one, tokens: first.tokens, repaired: [], calls: callsOf(first) };
  const wish = warnings.length
    ? `The JSON is correct, but measuring it found this:\n${warnings.join('\n')}\nCorrect what you did not mean, keep the rest as it is, and answer with the whole JSON only.`
    : `The checker found these mistakes:\n${one.errors.slice(0, 20).join('\n')}\nAnswer with the whole corrected JSON only.`;
  const again = ask([...messages, { role: 'assistant', content: first.text || '(empty)' }, { role: 'user', content: wish }]);
  if (warnings.length) return better({ one, first, warnings }, await again.catch(() => null), { read, warningsIn });
  const second = await again;
  const two = read(second);
  return { raw: two.raw ?? one.raw, errors: two.errors, tokens: first.tokens + second.tokens, repaired: one.errors, calls: callsOf(first, second) };
}

/**
 * A question that must not stop the others: a failed model call becomes an outcome with an error.
 * @param {Promise<Checked>} asked
 * @returns {Promise<Checked>}
 */
const orFailed = (asked) => asked.catch((problem) => ({ raw: undefined, errors: [String(problem?.message ?? problem)], tokens: 0, repaired: [], calls: [] }));

module.exports = { askChecked, jsonIn, orFailed };
