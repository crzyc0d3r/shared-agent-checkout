const el = id => document.getElementById(id);
let state;
async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}
function render() {
  el('messages').replaceChildren(...state.messages.map(message => {
    const item = document.createElement('li'), name = document.createElement('strong'), text = document.createElement('p');
    name.textContent = state.people[message.actor]?.name ?? `@${message.actor}`;
    text.textContent = message.text;
    item.className = state.bots[message.actor] ? 'agent' : 'human'; item.append(name, text); return item;
  }));
  const next = state.next;
  el('step').textContent = next ? `Next: ${next.label}` : 'Every role has completed its part.';
  el('actor').textContent = next ? state.people[next.actor].name : 'the team';
  el('message').value = next?.text ?? '';
  el('message').disabled = !next;
  el('advance').hidden = !next; el('advance').textContent = next?.label ?? '';
  el('decision').hidden = next?.action !== 'decide'; el('finish').hidden = !!next;
  if (state.tests.length) el('tests').replaceChildren(...state.tests.map(test => { const item = document.createElement('li'); item.textContent = `${test.passed ? 'Pass' : 'Fail'}: ${JSON.stringify(test.input)} (${test.expected ? 'accepted' : 'rejected'})`; return item; }));
  else { const item = document.createElement('li'); item.textContent = 'Run the implementation step to see actual results.'; el('tests').replaceChildren(item); }
}
el('advance').addEventListener('click', async () => {
  el('room-error').textContent = ''; el('advance').disabled = true;
  try { const next = state.next; state = await api('/api/event', { action: next.action, actor: next.actor, text: el('message').value, revision: state.revision, ...(next.action === 'decide' ? { countries: ['US', 'GB', 'CA'] } : {}) }); render(); }
  catch (error) { el('room-error').textContent = error.message; }
  finally { el('advance').disabled = false; }
});
el('reset').addEventListener('click', async () => { try { state = await api('/api/reset', {}); el('room-error').textContent = ''; render(); } catch (error) { el('room-error').textContent = error.message; } });
el('checkout-form').addEventListener('submit', async event => {
  event.preventDefault();
  try { const result = await api('/api/checkout', { mode: el('mode').value, postcode: el('postcode').value }); el('checkout-result').textContent = result.valid ? `Format accepted${result.country ? ` for ${result.country}: ${result.normalized}` : ''}.` : result.error; el('checkout-result').className = result.valid ? 'success' : 'error'; }
  catch (error) { el('checkout-result').textContent = error.message; }
});
api('/api/room').then(result => { state = result; render(); }).catch(error => { el('room-error').textContent = error.message; });
