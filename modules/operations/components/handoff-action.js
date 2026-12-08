import { readReceiverState } from '../data/mock-receiver-state.js';
import { findHandoff, submitHandoff } from '../data/handoff-store.js';

export function renderHandoff(container, {kind, source, destination, payload, label, disabled = false, buttonClass = '', beforeSubmit = () => {}, afterSubmit = () => {}}) {
  container.replaceChildren();
  const status = document.createElement('p');
  status.className = 'handoff-status';
  status.setAttribute('role', 'status');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = buttonClass;
  button.textContent = label;
  const show = record => {
    button.disabled = disabled || Boolean(record);
    const response = record && readReceiverState().responses[record.reference];
    status.textContent = record
      ? `${record.reference} · Submitted (mock) · ${new Date(record.submittedAt).toLocaleString('en-PH', {timeZone: 'Asia/Manila'})} · ${response ? response.decision + ' · ' + response.reference : 'Awaiting ' + destination + ' review'}`
      : 'Local prototype submission; departmental receipt is separate.';
  };
  try { show(findHandoff(kind, source, payload)); }
  catch (error) { button.disabled = true; status.textContent = error.message; }
  button.addEventListener('click', () => {
    try { beforeSubmit(); show(submitHandoff(kind, source, destination, payload)); afterSubmit(); }
    catch (error) { status.textContent = error.message; }
  });
  container.append(button, status);
}
