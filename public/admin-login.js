document.addEventListener('DOMContentLoaded', () => {
    // Check if already logged in as admin
    fetch('/api/me')
        .then(r => r.json())
        .then(data => {
            if (data.user && (data.user.role === 'admin' || data.user.role === 'operator')) {
                window.location.href = '/admin-dashboard.html';
            }
        });

    const form = document.getElementById('adminLoginForm');
    const msg = document.getElementById('msg');

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(form);
            const data = Object.fromEntries(formData.entries());

            try {
                const res = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                
                if (res.ok) {
                    // Check role after successful login
                    const meRes = await fetch('/api/me');
                    const meData = await meRes.json();
                    if (meData.user && (meData.user.role === 'admin' || meData.user.role === 'operator')) {
                        window.location.href = '/admin-dashboard.html';
                    } else {
                        // User is not admin, log them out and show error
                        fetch('/api/logout', { method: 'POST' });
                        msg.textContent = 'Access Denied: You do not have admin privileges.';
                    }
                } else {
                    const err = await res.json();
                    msg.textContent = err.error || 'Login failed';
                }
            } catch (err) {
                msg.textContent = 'Network error occurred';
            }
        });
    }
});
