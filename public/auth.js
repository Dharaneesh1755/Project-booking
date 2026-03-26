async function post(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res;
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(loginForm);
    const obj = { username: fd.get('username'), password: fd.get('password') };
    const msg = document.getElementById('msg');
    msg.innerHTML = '<span style="color: blue;">Logging in...</span>';

    try {
      const res = await post('/api/login', obj);
      if (res.ok) {
        msg.innerHTML = '<span class="text-success">Logged in! Redirecting...</span>';
        setTimeout(() => window.location.href = '/index.html', 1000);
      } else {
        const data = await res.json();
        msg.innerHTML = `<span class="text-error">${data.error || 'Login failed'}</span>`;
      }
    } catch (err) {
      msg.innerHTML = '<span class="text-error">Network error</span>';
    }
  });
}

const signupForm = document.getElementById('signupForm');
if (signupForm) {
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(signupForm);
    const obj = { username: fd.get('username'), password: fd.get('password') };
    const msg = document.getElementById('msg');
    msg.innerHTML = '<span style="color: blue;">Creating account...</span>';

    try {
      const res = await post('/api/signup', obj);
      if (res.ok) {
        msg.innerHTML = '<span class="text-success">Account created! Redirecting...</span>';
        setTimeout(() => window.location.href = '/index.html', 1000);
      } else {
        const data = await res.json();
        msg.innerHTML = `<span class="text-error">${data.error || 'Signup failed'}</span>`;
      }
    } catch (err) {
      msg.innerHTML = '<span class="text-error">Network error</span>';
    }
  });
}
