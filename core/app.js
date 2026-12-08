import { authenticate } from './auth/auth.js';
import { getCurrentUser, startSession } from './auth/session.js';
import { getRoleHomeUrl } from './navigation/routes.js';

const form = document.querySelector('#login-form');
const username = document.querySelector('#username');
const password = document.querySelector('#password');
const submitButton = document.querySelector('#login-submit');
const errorMessage = document.querySelector('#login-error');
const passwordToggle = document.querySelector('#toggle-password');

function redirectToHome(user) {
  const home = getRoleHomeUrl(user.roleId);
  if (!home) return false;
  document.documentElement.style.visibility = 'hidden';
  window.location.replace(home);
  return true;
}

const existingUser = getCurrentUser();
if (existingUser) redirectToHome(existingUser);
else document.body.classList.remove('auth-pending');

function setError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
  form.classList.toggle('has-error', Boolean(message));
}

passwordToggle.addEventListener('click', () => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  passwordToggle.textContent = show ? 'Hide' : 'Show';
  passwordToggle.setAttribute('aria-pressed', String(show));
  passwordToggle.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} password`);
  password.focus();
});

[username, password].forEach(input => input.addEventListener('input', () => setError('')));

form.addEventListener('submit', event => {
  event.preventDefault();
  setError('');
  if (!form.reportValidity()) return;

  submitButton.disabled = true;
  submitButton.classList.add('is-busy');
  submitButton.querySelector('span').textContent = 'Signing in…';

  const result = authenticate(username.value, password.value);
  if (!result.ok) {
    setError(result.message);
    submitButton.disabled = false;
    submitButton.classList.remove('is-busy');
    submitButton.querySelector('span').textContent = 'Sign in';
    password.select();
    return;
  }

  const user = startSession(result.user);
  if (!user) {
    setError('Your browser could not start a secure session. Enable session storage and try again.');
    submitButton.disabled = false;
    submitButton.classList.remove('is-busy');
    submitButton.querySelector('span').textContent = 'Sign in';
    return;
  }
  redirectToHome(user);
});
