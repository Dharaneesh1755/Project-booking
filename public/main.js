let currentTrip = null;
let activeTrips = {};
let priceSource = null;
let selectedSeats = [];

document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  loadCities();

  document.getElementById('date').min = new Date().toISOString().split('T')[0];

  document.getElementById('searchForm').addEventListener('submit', handleSearch);

  // Swap button
  document.querySelector('.swap-icon').addEventListener('click', () => {
    const from = document.getElementById('from');
    const to = document.getElementById('to');
    const temp = from.value;
    from.value = to.value;
    to.value = temp;
  });

  // Close modal
  document.querySelector('.close-modal').addEventListener('click', () => {
    document.getElementById('booking-modal').classList.add('hidden');
  });

  document.getElementById('confirmBookBtn').addEventListener('click', bookTrip);
});

async function loadCities() {
  try {
    const res = await fetch('/api/cities');
    const cities = await res.json();

    const fromSelect = document.getElementById('from');
    const toSelect = document.getElementById('to');

    const options = cities.map(c => `<option value="${c.code}">${c.name} (${c.code})</option>`).join('');

    fromSelect.innerHTML = '<option value="" disabled selected>Select Origin</option>' + options;
    toSelect.innerHTML = '<option value="" disabled selected>Select Destination</option>' + options;
  } catch (err) {
    console.error("Failed to load cities", err);
  }
}

function setMode(mode, btnElement) {
  document.getElementById('mode').value = mode;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  if (btnElement) {
      btnElement.classList.add('active');
  }
}

async function handleSearch(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const params = new URLSearchParams(fd);

  // Validation: Check if source and destination are the same
  const from = fd.get('from');
  const to = fd.get('to');

  if (from === to) {
    alert("Source and Destination cannot be the same!");
    return;
  }

  const resultsContainer = document.getElementById('results');
  resultsContainer.innerHTML = '<div class="loading-spinner"></div>';
  document.getElementById('results-header').classList.remove('hidden');

  try {
    const res = await fetch(`/api/search?${params.toString()}`);
    const results = await res.json();
    renderResults(results);
    // Scroll to results
    document.getElementById('results-header').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    resultsContainer.innerHTML = '<p class="text-error text-center">Failed to search trips.</p>';
  }
}

function renderResults(trips) {
  const container = document.getElementById('results');
  
  // Clean up any existing price stream
  if (priceSource) {
    priceSource.close();
    priceSource = null;
  }
  activeTrips = {}; // Reset active trips

  if (trips.length === 0) {
    container.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-ban"></i>
                <p>No trips found for this route/mode.</p>
            </div>`;
    return;
  }

  container.innerHTML = trips.map(trip => {
    // Store original trip with original base price
    activeTrips[trip.id] = { ...trip, originalPrice: trip.price, currentPrice: trip.price };

    const dep = new Date(trip.depTime);
    const arr = new Date(trip.arrTime);
    const icon = trip.mode === 'flight' ? 'fa-plane' : trip.mode === 'train' ? 'fa-train' : 'fa-bus';

    return `
        <div class="trip-card" id="card-${trip.id}">
            <div class="trip-main">
                <div class="trip-logo">
                    <i class="fa-solid ${icon}"></i>
                </div>
                <div class="trip-info">
                    <h3>${trip.operator}</h3>
                    <p class="trip-operator">${trip.number || trip.type || ''}</p>
                </div>
            </div>
            
            <div class="trip-schedule">
                <div>
                    <div class="time">${dep.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    <div class="city-code">${trip.from}</div>
                </div>
                <div>
                    <div class="duration-line">${trip.duration}</div>
                    <div style="font-size: 0.8rem; color: #aaa;">Non-stop</div>
                </div>
                <div>
                    <div class="time">${arr.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    <div class="city-code">${trip.to}</div>
                </div>
            </div>

            <div class="trip-price">
                <span class="price-tag" id="price-${trip.id}">₹${trip.price}</span>
                <span class="seats-left">${trip.seats} seats left</span>
                <button class="btn btn-primary" onclick="openBooking('${trip.id}')" style="margin-top: 0.5rem; width: 100%;">Book</button>
            </div>
        </div>
        `;
  }).join('');

  // Start listening to real-time price updates
  startPriceStream(Object.keys(activeTrips));
}

function startPriceStream(tripIds) {
  if (tripIds.length === 0) return;
  const idsParam = tripIds.join(',');
  priceSource = new EventSource(`/api/prices/stream?ids=${idsParam}`);

  priceSource.onmessage = (event) => {
    const updates = JSON.parse(event.data);
    for (const [id, multiplier] of Object.entries(updates)) {
      if (activeTrips[id]) {
        const oldPrice = activeTrips[id].currentPrice;
        const newPrice = Math.round(activeTrips[id].originalPrice * multiplier);
        
        if (oldPrice !== newPrice) {
          activeTrips[id].currentPrice = newPrice;
          const priceElement = document.getElementById(`price-${id}`);
          if (priceElement) {
            priceElement.innerText = `₹${newPrice}`;
            // Add animation class based on whether price went up or down
            priceElement.classList.remove('price-up', 'price-down');
            void priceElement.offsetWidth; // trigger reflow
            priceElement.classList.add(newPrice > oldPrice ? 'price-up' : 'price-down');
          }
          
          // Update modal total if this trip is currently being viewed
          if (currentTrip && currentTrip.id === id) {
            const qty = document.getElementById('qty').value || 1;
            const liveTotalElement = document.getElementById('totalPrice');
            if(liveTotalElement) {
                liveTotalElement.innerText = newPrice * qty;
                liveTotalElement.classList.remove('price-up', 'price-down');
                void liveTotalElement.offsetWidth;
                liveTotalElement.classList.add(newPrice > oldPrice ? 'price-up' : 'price-down');
            }
          }
        }
      }
    }
  };

  priceSource.onerror = (err) => {
    console.warn("Price stream disconnected. Retrying...", err);
  };
}

function openBooking(tripId) {
  checkAuth().then(user => {
    if (!user) {
      window.location.href = '/login.html';
      return;
    }
    const trip = activeTrips[tripId];
    if(!trip) return;

    currentTrip = trip;
    const modal = document.getElementById('booking-modal');
    const details = document.getElementById('booking-details');

    details.innerHTML = `
            <p><strong>${trip.operator}</strong> (${trip.mode})</p>
            <p>${trip.from} ➝ ${trip.to}</p>
            <p>${new Date(trip.depTime).toLocaleString()}</p>
            <p style="font-size: 1.2rem; font-weight: 700; margin-top: 1rem;">Total: ₹<span id="totalPrice" style="display:inline-block;">${trip.currentPrice}</span></p>
        `;

    document.getElementById('qty').value = 1;
    document.getElementById('qty').onchange = (e) => {
      if (currentTrip.mode === 'flight' || currentTrip.mode === 'bus') {
        updateFlightPrice(); // For flight/bus, this handles it
      } else {
        document.getElementById('totalPrice').innerText = currentTrip.currentPrice * e.target.value;
      }
    };

    // 1. Initial Visibility & Basic Info
    const seatSelectionArea = document.getElementById('seat-selection-area');
    const trainPrefArea = document.getElementById('train-pref-area');
    const bookingActionsQty = document.getElementById('booking-actions-qty');
    const seatMap = document.getElementById('seat-map');
    
    // Reset selections
    selectedSeats = [];
    document.getElementById('selected-seats-display').innerText = 'None';
    document.getElementById('qty').value = 1;

    // Show/Hide based on mode
    const flightPrefArea = document.getElementById('flight-pref-area');
    if (trip.mode === 'bus') {
        seatSelectionArea.classList.remove('hidden');
        trainPrefArea.classList.add('hidden');
        flightPrefArea.classList.add('hidden');
        bookingActionsQty.classList.add('hidden'); 
    } else if (trip.mode === 'flight') {
        seatSelectionArea.classList.remove('hidden');
        trainPrefArea.classList.add('hidden');
        flightPrefArea.classList.remove('hidden');
        bookingActionsQty.classList.remove('hidden'); // Show for flight too
    } else if (trip.mode === 'train') {
        seatSelectionArea.classList.add('hidden');
        trainPrefArea.classList.remove('hidden');
        flightPrefArea.classList.add('hidden');
        bookingActionsQty.classList.remove('hidden');
        updateTrainPrefOptions();
    } else {
        seatSelectionArea.classList.add('hidden');
        trainPrefArea.classList.add('hidden');
        bookingActionsQty.classList.remove('hidden');
    }

    // 2. Generate Seat Map if needed
    if (trip.mode === 'bus' || trip.mode === 'flight') {
        let seatHTML = '';
        seatMap.className = 'seat-map'; // reset
        
        if (trip.mode === 'bus') {
            const isSleeper = trip.type && trip.type.toLowerCase().includes('sleeper');
            if (isSleeper) {
                seatHTML += `<div class="bus-deck-wrapper">`;
                const states = ['available', 'available', 'available', 'available-male', 'available-female', 'sold'];
                ['Lower', 'Upper'].forEach((deck) => {
                    seatHTML += `
                    <div class="bus-deck">
                        <div class="deck-title"><span>${deck} deck</span>${deck === 'Lower' ? '<i class="fa-solid fa-dharmachakra steering-icon"></i>' : ''}</div>
                        <div class="seat-map-bus">
                    `;
                    for(let i=1; i<=15; i++) {
                        const row = Math.ceil(i/3);
                        const col = ['A', 'B', 'C'][(i-1)%3];
                        const seatId = `${deck[0]}${row}${col}`;
                        const state = states[Math.floor(Math.random() * states.length)];
                        let icon = '', seatClass = 'seat', priceText = `₹${trip.currentPrice}`;
                        if (state === 'sold') { seatClass += ' sold'; icon = '<i class="fa-solid fa-xmark"></i>'; priceText = 'Sold'; }
                        else if (state === 'available-male') { seatClass += ' available-male'; icon = '<i class="fa-solid fa-person"></i>'; }
                        else if (state === 'available-female') { seatClass += ' available-female'; icon = '<i class="fa-solid fa-person-dress"></i>'; }
                        else { seatClass += ' available'; }
                        const onClick = state !== 'sold' ? `onclick="toggleSeat(this, '${seatId}')"` : '';
                        seatHTML += `<div class="seat-wrapper"><div class="${seatClass}" data-seat="${seatId}" ${onClick}>${icon}</div><span class="seat-label">${priceText}</span></div>`;
                        if (i % 3 === 1) seatHTML += `<div class="aisle-spacer"></div>`;
                    }
                    seatHTML += `</div></div>`;
                });
                seatHTML += `</div>`;
            } else {
                seatMap.classList.add('seat-map-bus-seater');
                for(let i=1; i<=40; i++) {
                    const row = Math.ceil(i/4), col = ['A', 'B', 'C', 'D'][(i-1)%4], seatId = `${row}${col}`;
                    const isOccupied = Math.random() < 0.3;
                    const seatClass = isOccupied ? 'seat occupied seater' : 'seat available seater';
                    const onClick = !isOccupied ? `onclick="toggleSeat(this, '${seatId}')"` : '';
                    seatHTML += `<div class="seat-wrapper"><div class="${seatClass}" data-seat="${seatId}" ${onClick}><i class="fa-solid fa-couch" style="font-size: 0.8rem;"></i></div><span class="seat-label" style="margin-top:2px;">${seatId}</span></div>`;
                    if (i % 4 === 2) seatHTML += `<div class="aisle-spacer"></div>`;
                }
            }
        } else {
            seatMap.classList.add('seat-map-flight');
            const fClass = document.getElementById('f_class').value;
            let multiplier = 1;
            if (fClass === 'Business') multiplier = 2.5;
            if (fClass === 'First Class') multiplier = 4;
            const seatPrice = Math.round(trip.currentPrice * multiplier);

            for(let i=1; i<=60; i++) {
                const row = Math.ceil(i/6), col = ['A', 'B', 'C', 'D', 'E', 'F'][(i-1)%6], seatId = `${row}${col}`;
                const isOccupied = Math.random() < 0.3;
                const seatClass = isOccupied ? 'seat occupied' : 'seat available';
                const onClick = !isOccupied ? `onclick="toggleSeat(this, '${seatId}')"` : '';
                seatHTML += `
                    <div class="seat-wrapper">
                        <div class="${seatClass}" data-seat="${seatId}" ${onClick}>${seatId}</div>
                        <span class="seat-label">₹${isOccupied ? 'Sold' : seatPrice}</span>
                    </div>`;
                if (i % 6 === 3) seatHTML += `<div class="aisle-spacer"></div>`;
            }
        }
        seatMap.innerHTML = seatHTML;
        document.getElementById('totalPrice').innerText = '0'; // Wait for selection
    } else {
        document.getElementById('totalPrice').innerText = trip.currentPrice;
    }

    // 3. Setup Qty Change Listener
    document.getElementById('qty').onchange = (e) => {
        if (trip.mode === 'train') {
            document.getElementById('totalPrice').innerText = currentTrip.currentPrice * e.target.value;
        }
    };

    if (trip.mode === 'flight') {
        updateFlightPrice();
    }

    modal.classList.remove('hidden');
  });
}

function updateTrainPrefOptions() {
  const tClass = document.getElementById('t_class').value;
  const berthGroup = document.getElementById('berth-pref-group');
  const seatGroup = document.getElementById('seat-pref-group');

  if (tClass === 'Sleeper' || tClass === 'AC') {
    berthGroup.classList.remove('hidden');
    seatGroup.classList.add('hidden');
  } else {
    berthGroup.classList.add('hidden');
    seatGroup.classList.remove('hidden');
  }
}

function updateFlightPrice() {
  if (!currentTrip || currentTrip.mode !== 'flight') return;
  const liveTotalElement = document.getElementById('totalPrice');
  const oldTotal = parseInt(liveTotalElement.innerText) || 0;
  
  const fClass = document.getElementById('f_class').value;
  let multiplier = 1;
  if (fClass === 'Business') multiplier = 2.5;
  if (fClass === 'First Class') multiplier = 4;
  
  const seatPrice = Math.round(currentTrip.currentPrice * multiplier);
  const newTotal = Math.round(selectedSeats.length * seatPrice);
  
  // Update UI displays
  const seatPriceElement = document.getElementById('flight-seat-price');
  if (seatPriceElement) {
    seatPriceElement.innerText = seatPrice;
  }

  // Update seat labels in the map
  const labels = document.querySelectorAll('#seat-map .seat-label');
  labels.forEach(label => {
    if (label.innerText !== 'Sold') {
      label.innerText = `₹${seatPrice}`;
    }
  });

  liveTotalElement.innerText = newTotal;
  liveTotalElement.classList.remove('price-up', 'price-down');
  void liveTotalElement.offsetWidth;
  if(newTotal !== oldTotal) {
    liveTotalElement.classList.add(newTotal > oldTotal ? 'price-up' : 'price-down');
  }
}

function toggleSeat(element, seatId) {
  if (element.classList.contains('occupied')) return;
  
  if (selectedSeats.includes(seatId)) {
    // Deselect
    selectedSeats = selectedSeats.filter(s => s !== seatId);
    element.classList.remove('selected');
  } else {
    // Select (limit to 10 max)
    if(selectedSeats.length >= 10) {
      alert("Maximum 10 seats allowed per booking.");
      return;
    }
    selectedSeats.push(seatId);
    element.classList.add('selected');
  }
  
  document.getElementById('selected-seats-display').innerText = selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None';
  
  // Update Live Price
  const liveTotalElement = document.getElementById('totalPrice');
  const oldTotal = parseInt(liveTotalElement.innerText) || 0;
  
  let multiplier = 1;
  if (currentTrip.mode === 'flight') {
    const fClass = document.getElementById('f_class').value;
    if (fClass === 'Business') multiplier = 2.5;
    if (fClass === 'First Class') multiplier = 4;
  }
  
  const seatPrice = Math.round(currentTrip.currentPrice * multiplier);
  const newTotal = Math.round(selectedSeats.length * seatPrice);
  
  liveTotalElement.innerText = newTotal;
  liveTotalElement.classList.remove('price-up', 'price-down');
  void liveTotalElement.offsetWidth;
  if(newTotal !== oldTotal) {
    liveTotalElement.classList.add(newTotal > oldTotal ? 'price-up' : 'price-down');
  }
}

async function bookTrip() {
  if (!currentTrip) return;

  let qty = document.getElementById('qty').value;
  let seatNums = selectedSeats.length > 0 ? selectedSeats : null;
  
  if (currentTrip.mode === 'bus' || currentTrip.mode === 'flight') {
    if (selectedSeats.length === 0) {
      alert("Please select at least one seat.");
      return;
    }
    qty = selectedSeats.length;
  }

  if (currentTrip.mode === 'flight') {
    const fClass = document.getElementById('f_class').value;
    seatNums = [`Class: ${fClass}`, ...selectedSeats];
  }

  if (currentTrip.mode === 'train') {
    const tClass = document.getElementById('t_class').value;
    const tBerth = document.getElementById('t_berth').value;
    const tSeat = document.getElementById('t_seat').value;
    
    let prefText = tClass;
    if (tClass === 'Sleeper' || tClass === 'AC') prefText += ` (${tBerth})`;
    else prefText += ` (${tSeat})`;
    
    seatNums = [`Pref: ${prefText}`];
  }

  const ids = ['p_name', 'p_age', 'p_gender', 'p_id_type', 'p_id_num'];
  const [pName, pAge, pGender, pIdType, pIdNum] = ids.map(id => document.getElementById(id).value);

  const msg = document.getElementById('booking-msg');
  msg.innerHTML = '<span style="color: blue;">Processing...</span>';

  const bookingData = {
    trip: currentTrip,
    quantity: qty,
    seatNumbers: seatNums,
    passengerName: pName,
    passengerAge: pAge,
    passengerGender: pGender,
    passengerIdType: pIdType,
    passengerIdNumber: pIdNum
  };

  try {
    const response = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bookingData)
    });

    const result = await response.json();

    if (result.success) {
      msg.innerHTML = '<span class="text-success">Booking Successful! Redirecting...</span>';
      
      let multiplier = 1;
      if (currentTrip.mode === 'flight') {
        const fClass = document.getElementById('f_class').value;
        if (fClass === 'Business') multiplier = 2.5;
        if (fClass === 'First Class') multiplier = 4;
      }
      const finalPrice = Math.round(currentTrip.currentPrice * multiplier * qty);

      setTimeout(() => {
        // Redirect to payment page with live evaluated price
        window.location.href = `/payment.html?bookingId=${result.bookingId}&amount=${finalPrice}`;
      }, 1000);
    } else {
      msg.innerHTML = `<span class="text-error">Booking failed: ${result.error}</span>`;
    }
  } catch (err) {
    console.error(err);
    msg.innerHTML = '<span class="text-error">Booking failed.</span>';
  }
}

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
      return data.user;
    } else {
      authSection.innerHTML = `
                <a href="/login.html" class="btn btn-secondary">Login</a>
                <a href="/signup.html" class="btn btn-primary" style="margin-left: 10px;">Sign Up</a>
            `;
      return null;
    }
  } catch (err) {
    console.error('Auth check failed', err);
    return null;
  }
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.reload();
}

function openHelpModal() {
  document.getElementById('help-modal').classList.remove('hidden');
}

function closeHelpModal() {
  document.getElementById('help-modal').classList.add('hidden');
}
