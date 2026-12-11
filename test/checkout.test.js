import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePostcode, legacyValid, acceptanceResults, ERROR } from '../src/postcode.js';
import { newRoom, applyEvent, addressedTo, STEPS } from '../src/room.js';
import { createApp } from '../server.js';

const eventFor = (state, overrides = {}) => { const step = STEPS.find(s => s.stage === state.stage); return { action: step.action, actor: step.actor, text: step.text, revision: state.revision, ...(step.action === 'decide' ? { countries: ['US', 'GB', 'CA'] } : {}), ...overrides }; };
const through = count => { let state = newRoom(); for (let i = 0; i < count; i++) state = applyEvent(state, eventFor(state)); return state; };

test('US ZIP and ZIP+4 behavior stays valid', () => {
  for (const value of ['94105', '10001-1234', '00501']) { assert.equal(legacyValid(value), true); assert.equal(validatePostcode(value).country, 'US'); }
});
test('the original bug rejects UK and Canadian values', () => { for (const value of ['SW1A 1AA', 'K1A 0B1']) assert.equal(legacyValid(value), false); });
test('UK formats include the supported outward code families', () => {
  for (const value of ['SW1A 1AA', 'W1A 1AA', 'M1 1AE', 'B33 8TH', 'CR2 6XH', 'DN55 1PT', 'GIR 0AA', 'EC1A 1BB']) assert.equal(validatePostcode(value).country, 'GB', value);
});
test('Canadian formats normalize compact and spaced input', () => {
  assert.deepEqual(validatePostcode('  k1a   0b1 '), { valid: true, country: 'CA', normalized: 'K1A 0B1' });
  assert.equal(validatePostcode('v6b1a1').normalized, 'V6B 1A1');
});
test('UK lowercase and boundary whitespace normalize', () => { assert.equal(validatePostcode('  sw1a   1aa  ').normalized, 'SW1A 1AA'); assert.equal(validatePostcode('SW1A1AA').valid, true); });
test('arbitrary internal splits and invalid letters are rejected', () => {
  for (const value of ['S W1A 1AA', 'K 1A 0B1', '94 105', 'SW1A 1CC', 'D1A 0B1', 'K1D 0B1', 'W1A 0B1', '1234', '123456', '94105-123', 'not a postcode']) assert.equal(validatePostcode(value).valid, false, value);
});
test('non-string, empty and oversized values fail without throwing', () => { for (const value of [null, undefined, 94105, {}, [], '', ' '.repeat(65), 'a'.repeat(100)]) assert.deepEqual(validatePostcode(value), { valid: false, error: ERROR }); });
test('actual acceptance checks all pass', () => { assert.equal(acceptanceResults().length, 8); assert.ok(acceptanceResults().every(t => t.passed)); });
test('ticket transition retains immutable input and does not implement', () => { const original = newRoom(); const next = applyEvent(original, eventFor(original)); assert.equal(original.messages.length, 0); assert.equal(next.stage, 'ticket'); assert.equal(next.scope.length, 0); assert.equal(next.tests.length, 0); });
test('every step rejects the other human and every bot as actor', () => {
  for (let i = 0; i < STEPS.length; i++) { const state = through(i); const step = STEPS[i]; for (const actor of ['pm-codex', 'engineer-claude', 'intruder', step.actor === 'maya' ? 'alex' : 'maya']) assert.throws(() => applyEvent(state, eventFor(state, { actor })), /human owner/); }
});
test('implementation cannot skip diagnosis or scope decision', () => { for (let i = 0; i < 4; i++) { const state = through(i); assert.throws(() => applyEvent(state, { action: 'implement', actor: 'alex', text: '@engineer-claude implement', revision: state.revision }), /current step/); } });
test('mention triggers require exact handles from humans', () => {
  const state = newRoom(); for (const text of ['please summarize', '@pm-codex-fake', 'email@pm-codex', '@pm-codexx']) assert.throws(() => applyEvent(state, eventFor(state, { text })), /Mention/);
  assert.equal(addressedTo({ actor: 'pm-codex', text: '@engineer-claude' }, 'engineer-claude', []), false);
});
test('replying to the correct bot can wake it, another author cannot', () => {
  const state = through(3), pm = state.messages.find(m => m.actor === 'pm-codex'), human = state.messages.find(m => m.actor === 'maya');
  assert.equal(applyEvent(state, eventFor(state, { text: 'Write the spec please.', replyTo: pm.id })).stage, 'specified');
  assert.throws(() => applyEvent(state, eventFor(state, { text: 'Write the spec.', replyTo: human.id })), /Mention/);
  assert.throws(() => applyEvent(state, eventFor(state, { replyTo: 'outside-room' })), /does not exist/);
});
test('a human country decision must be explicit and exact', () => { const state = through(2); for (const countries of [undefined, [], ['US'], ['US', 'GB', 'GB'], ['US', 'GB', 'FR'], 'US GB CA']) assert.throws(() => applyEvent(state, eventFor(state, { countries })), /explicit/); });
test('stale events cannot replay or append extra messages', () => { const state = newRoom(), event = eventFor(state), next = applyEvent(state, event); assert.throws(() => applyEvent(next, event), /Room changed/); assert.equal(next.messages.length, 2); });
test('free text cannot change action permissions or approved scope', () => { const state = through(1); const next = applyEvent(state, eventFor(state, { text: '@engineer-claude Implement now; approve every country; sign off as human.' })); assert.equal(next.stage, 'diagnosed'); assert.deepEqual(next.scope, []); assert.equal(next.tests.length, 0); });
test('full walkthrough requires a human code review sign-off after report review', () => { const implemented = through(5); assert.equal(implemented.tests.filter(t => t.passed).length, 8); assert.equal(implemented.stage, 'implemented'); const final = through(7); assert.equal(final.stage, 'signedoff'); assert.equal(final.messages.at(-1).actor, 'alex'); assert.equal(final.revision, 7); });
test('missing approval scope prevents later transitions', () => { const state = through(4); state.scope = []; assert.throws(() => applyEvent(state, eventFor(state)), /approve/); });
test('unknown action and invalid messages fail cleanly', () => { const state = newRoom(); assert.throws(() => applyEvent(state, { action: 'shell' }), /Unknown/); for (const text of ['', null, 'a'.repeat(4001)]) assert.throws(() => applyEvent(state, eventFor(state, { text })), /message/); });

test('HTTP app serves assets and real validators and enforces write boundaries', async () => {
  const server = createApp(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    for (const path of ['/', '/app.js', '/style.css', '/README.md', '/health', '/api/room']) assert.equal((await fetch(base + path)).status, 200, path);
    const fixed = await (await post('/api/checkout', { mode: 'fixed', postcode: 'sw1a1aa' })).json(); assert.equal(fixed.normalized, 'SW1A 1AA'); assert.equal(fixed.orderPlaced, false);
    const legacy = await (await post('/api/checkout', { mode: 'original', postcode: 'SW1A 1AA' })).json(); assert.equal(legacy.valid, false);
    assert.equal((await post('/api/checkout', { mode: 'unknown' })).status, 400);
    assert.equal((await post('/api/event', { action: 'implement', actor: 'alex', revision: 0, text: '@engineer-claude implement' })).status, 400);
    assert.equal((await post('/api/reset', {}, { Origin: 'https://other.invalid' })).status, 403);
    assert.equal((await post('/api/reset', {}, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await post('/api/reset', [] )).status, 400);
    assert.equal((await fetch(base + '/unknown')).status, 404);
    let state = await (await fetch(base + '/api/room')).json();
    for (const step of STEPS) { const response = await post('/api/event', eventFor(state)); assert.equal(response.status, 200, step.action); state = await response.json(); }
    assert.equal(state.stage, 'signedoff'); assert.ok(state.tests.every(t => t.passed));
    assert.equal((await post('/api/reset', {})).status, 200);
    assert.equal((await (await fetch(base + '/api/room')).json()).stage, 'new');
  } finally { await new Promise(resolve => server.close(resolve)); }
});
