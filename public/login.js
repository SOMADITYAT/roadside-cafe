const form = document.getElementById('loginForm');
const errorBox = document.getElementById('loginError');
const button = document.getElementById('loginButton');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.textContent = '';
  button.disabled = true;
  button.textContent = 'Signing in…';
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email.value, password: form.password.value, role: document.body.dataset.role })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Login failed.');
    const destinations = { cook: '/kitchen', admin: '/admin', super_admin: '/super-admin' };
    window.location.assign(destinations[data.user.role]);
  } catch (error) {
    errorBox.textContent = error.message || 'Unable to sign in.';
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in';
  }
});
