// Employee selector for Admin → User Accounts → Add/Edit account: a searchable combobox over HR's
// employee list (pdg_hr_employees_v1). WAI-ARIA combobox pattern: the text box controls a listbox,
// Arrow keys move through employees, Enter picks one, Escape closes the list. Employees already
// linked to another account are shown but cannot be picked.

export const optionLabel = option => `${option.employeeId} — ${option.fullName}`;

const fold = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Employees matching the query by employee ID or name (every word must match, any order, accents
// ignored). `unavailable` marks employees linked to another account; the account being edited keeps
// its own employee available.
export function filterEmployeeOptions(options, query = '', { currentEmployeeId = null } = {}) {
  const words = fold(query).split(' ').filter(Boolean);
  return options
    .map(option => ({ ...option, label: optionLabel(option), unavailable: Boolean(option.account) && option.employeeId !== currentEmployeeId }))
    .filter(option => {
      const haystack = fold(`${option.employeeId} ${option.fullName}`);
      return words.every(word => haystack.includes(word) || fold(option.label).includes(word));
    });
}

// The employee a typed value names exactly (its ID, or the full "EMP-001 — Name" label), or null.
export function exactOption(options, text) {
  const value = fold(text);
  if (!value) return null;
  return options.find(option => fold(option.employeeId) === value || fold(optionLabel(option)) === value) || null;
}

export const unavailableReason = option => option.account ? `Already has the account ${option.account}` : '';

export function createEmployeePicker({ input, listbox, status, hiddenInput, onSelect = () => {} }) {
  let options = [];
  let state = 'idle'; // idle | loading | error | ready
  let errorMessage = '';
  let retry = null;
  let currentEmployeeId = null;
  let locked = false;
  let visible = [];
  let activeIndex = -1;
  let isOpen = false;
  const optionId = option => `${listbox.id}-${option.employeeId}`;

  function setStatus(message, { withRetry = false } = {}) {
    status.replaceChildren();
    status.hidden = !message;
    if (!message) return;
    status.append(Object.assign(document.createElement('span'), { textContent: message }));
    if (withRetry && retry) {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'button button-small', textContent: 'Try again' });
      button.addEventListener('click', () => retry());
      status.append(button);
    }
  }

  function render() {
    listbox.replaceChildren();
    if (state === 'loading') return setStatus('Loading employees…');
    if (state === 'error') return setStatus(errorMessage || 'Employees could not be loaded.', { withRetry: true });
    if (state !== 'ready') return setStatus('');
    visible = filterEmployeeOptions(options, input.value === selectedLabel() ? '' : input.value, { currentEmployeeId });
    if (!options.length) return setStatus('HR has no employees yet. Add the person in HR → Employees first.');
    if (!visible.length) return setStatus(`No employees match “${input.value.trim()}”. Search by employee ID or name.`);
    setStatus(isOpen ? `${visible.length} employee${visible.length === 1 ? '' : 's'} found.` : '');
    for (const [index, option] of visible.entries()) {
      const item = document.createElement('li');
      item.id = optionId(option);
      item.setAttribute('role', 'option');
      item.className = 'combobox-option';
      item.dataset.index = String(index);
      item.setAttribute('aria-selected', String(option.employeeId === hiddenInput.value));
      if (option.unavailable) item.setAttribute('aria-disabled', 'true');
      item.classList.toggle('is-active', index === activeIndex);
      const main = Object.assign(document.createElement('span'), { className: 'combobox-option-label', textContent: option.label });
      const meta = Object.assign(document.createElement('span'), { className: 'combobox-option-meta',
        textContent: [option.position, option.status && option.status !== 'Active' ? option.status : '', option.unavailable ? unavailableReason(option) : ''].filter(Boolean).join(' · ') });
      item.append(main, meta);
      listbox.append(item);
    }
    const active = visible[activeIndex];
    if (active) {
      input.setAttribute('aria-activedescendant', optionId(active));
      listbox.querySelector(`#${CSS.escape(optionId(active))}`)?.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function open() {
    if (locked) return;
    isOpen = true;
    input.setAttribute('aria-expanded', String(state === 'ready'));
    listbox.hidden = state !== 'ready';
    render();
  }
  function close() {
    isOpen = false;
    activeIndex = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    listbox.hidden = true;
    if (state === 'ready') setStatus('');
  }
  const selectedOption = () => options.find(option => option.employeeId === hiddenInput.value) || null;
  const selectedLabel = () => { const option = selectedOption(); return option ? optionLabel(option) : null; };

  // Kept current at all times, so the browser's form check reports a missing employee together with
  // the other required fields.
  function validityMessage() {
    if (locked) return '';
    const option = selectedOption();
    return state === 'loading' ? 'Wait for the employee list to load.'
      : state === 'error' ? 'The employee list could not be loaded. Try again.'
      : !option ? "Choose an employee from HR's list."
      : option.account && option.employeeId !== currentEmployeeId ? `${optionLabel(option)} already has an account.` : '';
  }
  const syncValidity = () => { const message = validityMessage(); input.setCustomValidity(message); return message; };

  function select(option) {
    if (!option || option.unavailable) return false;
    hiddenInput.value = option.employeeId;
    input.value = optionLabel(option);
    syncValidity();
    close();
    onSelect(option);
    return true;
  }
  function move(step) {
    if (!visible.length) return;
    activeIndex = activeIndex < 0 ? (step > 0 ? 0 : visible.length - 1) : Math.min(visible.length - 1, Math.max(0, activeIndex + step));
    render();
  }

  input.addEventListener('focus', () => { if (!locked) open(); });
  input.addEventListener('click', () => { if (!locked && !isOpen) open(); });
  input.addEventListener('input', () => {
    if (locked) return;
    if (input.value !== selectedLabel()) hiddenInput.value = '';
    syncValidity();
    activeIndex = -1;
    open();
    activeIndex = visible.findIndex(option => !option.unavailable);
    render();
  });
  input.addEventListener('keydown', event => {
    if (locked) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) open();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && isOpen && activeIndex >= 0) {
      event.preventDefault(); // pick the employee instead of submitting the form
      const option = visible[activeIndex];
      if (option?.unavailable) setStatus(`${option.label}: ${unavailableReason(option)}. Choose another employee.`);
      else select(option);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault(); // close the list, not the dialog
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') close();
  });
  // Keep focus in the text box while choosing with the mouse.
  listbox.addEventListener('mousedown', event => event.preventDefault());
  listbox.addEventListener('click', event => {
    const item = event.target.closest('[role="option"]');
    if (!item) return;
    const option = visible[Number(item.dataset.index)];
    if (option?.unavailable) setStatus(`${option.label}: ${unavailableReason(option)}. Choose another employee.`);
    else select(option);
  });
  input.addEventListener('blur', event => {
    if (status.contains(event.relatedTarget)) return; // e.g. the Try again button
    if (!locked && !hiddenInput.value) {
      const typed = exactOption(filterEmployeeOptions(options, '', { currentEmployeeId }), input.value);
      if (typed && !typed.unavailable) { select(typed); return; }
    }
    close();
  });

  return {
    // Add account: empty and searchable. Edit account: shows the account's employee, locked.
    reset({ employeeId = null, fallbackLabel = '', lock = false } = {}) {
      currentEmployeeId = employeeId;
      locked = lock;
      hiddenInput.value = employeeId || '';
      input.readOnly = lock;
      input.setAttribute('aria-readonly', String(lock));
      input.value = employeeId ? (selectedLabel() || fallbackLabel) : '';
      syncValidity();
      close();
    },
    loading() { state = 'loading'; setStatus('Loading employees…'); listbox.hidden = true; input.setAttribute('aria-busy', 'true'); syncValidity(); },
    failed(message, onRetry) { state = 'error'; errorMessage = message; retry = onRetry; input.removeAttribute('aria-busy'); listbox.hidden = true; setStatus(message, { withRetry: true }); syncValidity(); },
    loaded(list) {
      options = list;
      state = 'ready';
      input.removeAttribute('aria-busy');
      if (hiddenInput.value && selectedLabel()) input.value = selectedLabel();
      syncValidity();
      if (document.activeElement === input && !locked) open(); else setStatus('');
    },
    // Form validation: an employee from the list must be chosen.
    validate() { return !syncValidity(); },
    get value() { return hiddenInput.value; },
  };
}
