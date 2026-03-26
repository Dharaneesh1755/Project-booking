const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./db');
const searchEngine = require('./services/searchEngine');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(session({
  secret: 'change_this_secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// Serve static frontend
app.use('/', express.static(path.join(__dirname, '..', 'public')));

// Auth helpers
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.userId) {
    db.get('SELECT role, service_type FROM users WHERE id = ?', [req.session.userId], (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user || (user.role !== 'admin' && user.role !== 'operator')) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      req.adminUser = user; // attach for later use
      next();
    });
  } else {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

// Routes

// Get list of cities for autocomplete
app.get('/api/cities', (req, res) => {
  const cities = searchEngine.getCities().map(c => ({
    name: c.name,
    code: c.code,
    hasAirport: c.airport,
    hasTrain: c.train,
    hasBus: c.bus
  }));
  res.json(cities);
});

// Search trips
app.get('/api/search', (req, res) => {
  const { from, to, date, mode } = req.query;
  if (!from || !to || !date || !mode) {
    return res.status(400).json({ error: 'Missing search parameters' });
  }

  const results = searchEngine.search(from, to, date, mode);
  res.json(results);
});

app.post('/api/signup', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing fields' });
  const hash = bcrypt.hashSync(password, 8);
  db.run('INSERT INTO users (username, password) VALUES (?,?)', [username, hash], function (err) {
    if (err) {
      return res.status(400).json({ error: 'Username may already exist' });
    }
    req.session.userId = this.lastID;
    res.json({ success: true });
  });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing fields' });
  db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const ok = bcrypt.compareSync(password, user.password);
    if (!ok) return res.status(400).json({ error: 'Invalid credentials' });
    req.session.userId = user.id;
    res.json({ success: true });
  });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/me', (req, res) => {
  if (req.session && req.session.userId) {
    db.get('SELECT id, username, role, service_type FROM users WHERE id = ?', [req.session.userId], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ user: row });
    });
  } else {
    res.json({ user: null });
  }
});

app.post('/api/book', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const { trip, quantity, seatNumbers, passengerName, passengerAge, passengerGender, passengerIdType, passengerIdNumber } = req.body;

  const qty = parseInt(quantity, 10) || 1;
  const seatsStr = seatNumbers ? seatNumbers.join(', ') : null;
  if (qty <= 0) return res.status(400).json({ error: 'Invalid quantity' });

  // Calculate actual price per seat based on mode and class
  let actualPricePerSeat = trip.price;
  if (trip.mode === 'flight' && seatNumbers && seatNumbers.length > 0) {
    const classInfo = seatNumbers.find(s => s.startsWith('Class: '));
    if (classInfo) {
      const fClass = classInfo.replace('Class: ', '');
      if (fClass === 'Business') actualPricePerSeat = Math.round(trip.price * 2.5);
      else if (fClass === 'First Class') actualPricePerSeat = Math.round(trip.price * 4);
    }
  }

  const now = new Date().toISOString();

  const stmt = `INSERT INTO bookings (
      user_id, mode, operator, from_city, to_city, 
      dep_time, arr_time, price, quantity, seat_numbers, trip_id, status, 
      passenger_name, passenger_age, passenger_gender, passenger_id_type, passenger_id_number,
      created_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

  const values = [
    userId, trip.mode, trip.operator, trip.from, trip.to,
    trip.depTime, trip.arrTime, actualPricePerSeat, qty, seatsStr, trip.id, 'pending',
    passengerName, passengerAge, passengerGender, passengerIdType, passengerIdNumber,
    now
  ];

  db.run(stmt, values, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, bookingId: this.lastID });
  });
});

app.post('/api/pay', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const { bookingId, amount, paymentMethod } = req.body;

  if (!bookingId || !amount || !paymentMethod) {
    return res.status(400).json({ error: 'Missing payment details' });
  }

  // verification of amount can be done here by fetching booking details
  db.get('SELECT * FROM bookings WHERE id = ? AND user_id = ?', [bookingId, userId], (err, booking) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.status === 'confirmed') return res.status(400).json({ error: 'Booking already confirmed' });

    const transactionId = 'TXN-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const now = new Date().toISOString();

    db.serialize(() => {
      db.run('INSERT INTO payments (booking_id, user_id, amount, payment_method, transaction_id, status, created_at) VALUES (?,?,?,?,?,?,?)',
        [bookingId, userId, amount, paymentMethod, transactionId, 'success', now], (err) => {
          if (err) {
            console.error("Payment insert error:", err);
            return res.status(500).json({ error: 'Payment recoring failed' });
          }
        });

      db.run('UPDATE bookings SET status = ? WHERE id = ?', ['confirmed', bookingId], function (err) {
        if (err) {
          console.error("Booking update error:", err);
          return res.status(500).json({ error: 'Booking update failed' });
        }
        res.json({ success: true, transactionId: transactionId });
      });
    });
  });
});

app.post('/api/cancel', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const { bookingId } = req.body;
  const now = new Date();

  db.get('SELECT dep_time, price, quantity FROM bookings WHERE id = ? AND user_id = ?', [bookingId, userId], (err, booking) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    
    const depDate = new Date(booking.dep_time);
    const diffHours = (depDate - now) / (1000 * 60 * 60);
    
    let refundAmount = 0;
    const totalPaid = booking.price * (booking.quantity || 1); // fallback to 1 if undefined
    
    if (diffHours > 24) {
      refundAmount = totalPaid * 0.90; // 90% refund
    } else if (diffHours > 12) {
      refundAmount = totalPaid * 0.50; // 50% refund
    } else {
      refundAmount = 0; // 0% refund
    }

    // Keep the number to 2 decimal places max
    refundAmount = Math.round(refundAmount * 100) / 100;

    db.run('UPDATE bookings SET status = ?, refund_status = ?, refund_requested_date = ?, refund_amount = ? WHERE id = ? AND user_id = ?', 
      ['cancelled', 'requested', now.toISOString(), refundAmount, bookingId, userId], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, refundAmount });
    });
  });
});

app.get('/api/bookings', requireAuth, (req, res) => {
  const userId = req.session.userId;
  db.all('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC', [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get('/api/pending-bookings', requireAuth, (req, res) => {
  const userId = req.session.userId;
  db.all("SELECT * FROM bookings WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC", [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Admin routes
app.get('/api/admin/bookings', requireAdmin, (req, res) => {
  const admin = req.adminUser;
  let query = 'SELECT * FROM bookings';
  let params = [];

  if (admin.role === 'operator' && admin.service_type && admin.service_type !== 'all') {
    query += ' WHERE operator = ?';
    params.push(admin.service_type);
  }
  query += ' ORDER BY created_at DESC';

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    db.all('SELECT id, username FROM users', [], (err2, users) => {
       if (err2) return res.status(500).json({ error: err2.message });
       const userMap = {};
       users.forEach(u => userMap[u.id] = u.username);
       const enhancedRows = rows.map(r => ({...r, customer_username: userMap[r.user_id]}));
       res.json(enhancedRows);
    });
  });
});

app.post('/api/admin/refund', requireAdmin, (req, res) => {
  const { bookingId, amount, status } = req.body;
  if (!bookingId || !status) return res.status(400).json({ error: 'Missing parameters' });

  const now = new Date().toISOString();
  let query = '';
  let params = [];

  if (status === 'processing') {
      query = 'UPDATE bookings SET refund_status = ?, refund_processing_date = ? WHERE id = ?';
      params = ['processing', now, bookingId];
  } else if (status === 'completed') {
      if (amount === undefined) return res.status(400).json({ error: 'Missing amount for completion' });
      query = 'UPDATE bookings SET refund_status = ?, refund_amount = ?, refund_completed_date = ? WHERE id = ?';
      params = ['completed', amount, now, bookingId];
  } else {
      return res.status(400).json({ error: 'Invalid status update' });
  }

  db.run(query, params, function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
  });
});

app.post('/api/admin/operators', requireAdmin, (req, res) => {
  if (req.adminUser.role !== 'admin') return res.status(403).json({ error: 'Only super admin can create operators' });
  const { username, password, operatorName } = req.body;
  if (!username || !password || !operatorName) return res.status(400).json({ error: 'Missing fields' });
  
  const hash = bcrypt.hashSync(password, 8);
  db.run('INSERT INTO users (username, password, role, service_type) VALUES (?,?,?,?)', [username, hash, 'operator', operatorName], function(err) {
    if (err) return res.status(400).json({ error: 'Username may already exist' });
    res.json({ success: true, id: this.lastID });
  });
});

app.get('/api/admin/operators', requireAdmin, (req, res) => {
  if (req.adminUser.role !== 'admin') return res.status(403).json({ error: 'Only super admin can view operators' });
  db.all("SELECT id, username, service_type as operatorName FROM users WHERE role = 'operator'", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Real-time Pricing Stream (SSE)
app.get('/api/prices/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // Parse trip IDs from query params (e.g. ?ids=TR-123,BS-456)
  const idsParam = req.query.ids;
  if (!idsParam) {
    res.write(`data: ${JSON.stringify({})}\n\n`);
    return res.end();
  }
  const tripIds = idsParam.split(',');

  // Send initial connected message (optional)
  res.write(': connected\n\n');

  // Interval to broadcast updated prices
  const interval = setInterval(() => {
    const updates = {};
    tripIds.forEach(id => {
      // Fluctuate price by ±5%
      const change = 1 + ((Math.random() * 0.1) - 0.05);
      updates[id] = parseFloat(change.toFixed(3)); 
    });
    res.write(`data: ${JSON.stringify(updates)}\n\n`);
  }, 5000);

  // Clear interval if client disconnects
  req.on('close', () => {
    clearInterval(interval);
  });
});

app.listen(PORT, () => {
  console.log('Server listening on port', PORT);
});
