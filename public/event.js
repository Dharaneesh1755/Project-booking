const id = new URLSearchParams(location.search).get('id');
const container = document.getElementById('event-container');

async function checkAuth() {
  try {
    const res = await fetch('/api/me');
    const data = await res.json();
    const authSection = document.getElementById('auth-section');

    if (data.user) {
      authSection.innerHTML = `
                <span style="font-weight: 500; color: var(--text-main);">Hi, ${data.user.username}</span>
                <button onclick="logout()" class="btn btn-secondary" style="margin-left: 10px;">Logout</button>
            `;
    } else {
      authSection.innerHTML = `
                <a href="/login.html" class="btn btn-secondary">Login</a>
                <a href="/signup.html" class="btn btn-primary" style="margin-left: 10px;">Sign Up</a>
            `;
    }
  } catch (err) {
    console.error('Auth check failed', err);
  }
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.reload();
}

async function loadEvent() {
  if (!id) {
    container.innerHTML = '<p class="text-error" style="padding: 2rem;">No event ID specified.</p>';
    return;
  }

  try {
    const res = await fetch('/api/events/' + id);
    if (res.status === 404) {
      container.innerHTML = '<p class="text-error" style="padding: 2rem;">Event not found.</p>';
      return;
    }

    const e = await res.json();

    container.innerHTML = `
            <div style="display: flex; flex-direction: column; md:flex-row;">
                <div style="height: 300px; background: #e2e8f0; background: linear-gradient(45deg, #e2e8f0 25%, #f1f5f9 25%, #f1f5f9 50%, #e2e8f0 50%, #e2e8f0 75%, #f1f5f9 75%, #f1f5f9 100%); background-size: 20px 20px;"></div>
                <div style="padding: 2rem;">
                    <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                        <h1 style="font-size: 2rem; color: var(--secondary); margin: 0;">${e.title}</h1>
                        <span class="price">₹${e.price}</span>
                    </div>
                    
                    <div style="display: flex; gap: 1.5rem; color: var(--text-light); margin-bottom: 1.5rem;">
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                             <span style="font-weight: 600; color: var(--primary);">DATE</span>
                             <span>${new Date(e.date).toLocaleDateString()}</span>
                        </div>
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                             <span style="font-weight: 600; color: var(--primary);">VENUE</span>
                             <span>${e.venue || 'TBA'}</span>
                        </div>
                         <div style="display: flex; align-items: center; gap: 0.5rem;">
                             <span style="font-weight: 600; color: var(--primary);">SEATS (Avail)</span>
                             <span>${e.seats_available}</span>
                        </div>
                    </div>

                    <p style="margin-bottom: 2rem; color: var(--text-main); line-height: 1.7;">
                        ${e.description}
                    </p>

                    <div style="border-top: 1px solid var(--border); padding-top: 1.5rem;">
                        <h3 style="margin-bottom: 1rem;">Select Tickets</h3>
                        <div style="display: flex; gap: 1rem; align-items: center;">
                            <div style="position: relative;">
                                <input id="qty" type="number" value="1" min="1" max="${e.seats_available}" class="form-control" style="width: 100px;">
                            </div>
                            <button id="bookBtn" class="btn btn-primary btn-lg">Book Tickets</button>
                        </div>
                        <div id="msg" style="margin-top: 1rem;"></div>
                    </div>
                </div>
            </div>
        `;

    document.getElementById('bookBtn').addEventListener('click', () => bookEvent(e.id));

  } catch (err) {
    console.error(err);
    container.innerHTML = '<p class="text-error" style="padding: 2rem;">Failed to load event details.</p>';
  }
}

async function bookEvent(eventId) {
  const qty = document.getElementById('qty').value;
  const msg = document.getElementById('msg');
  msg.innerHTML = '<span style="color: blue;">Processing...</span>';

  try {
    const res = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId, quantity: qty })
    });

    if (res.status === 401) {
      msg.innerHTML = '<span class="text-error">Please <a href="/login.html" style="text-decoration: underline;">login</a> to book tickets.</span>';
      return;
    }

    const data = await res.json();

    if (data.error) {
      msg.innerHTML = `<span class="text-error">${data.error}</span>`;
    } else {
      msg.innerHTML = `<span class="text-success">Booking successful! Redirecting...</span>`;
      setTimeout(() => {
        window.location.href = '/bookings.html';
      }, 1000);
    }
  } catch (err) {
    msg.innerHTML = '<span class="text-error">Error booking ticket.</span>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  loadEvent();
});
