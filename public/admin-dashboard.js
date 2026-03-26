let allBookings = [];
let currentAdmin = null;
let currentRefundBookingId = null;

document.addEventListener('DOMContentLoaded', async () => {
    // Check auth
    try {
        const res = await fetch('/api/me');
        const data = await res.json();
        if (!data.user || (data.user.role !== 'admin' && data.user.role !== 'operator')) {
            window.location.href = '/admin-login.html';
            return;
        }
        currentAdmin = data.user;
        document.getElementById('adminName').textContent = currentAdmin.username;
        document.getElementById('adminType').textContent = currentAdmin.role === 'admin' ? 'Super Admin' : (currentAdmin.service_type || 'Operator');
        
        if (currentAdmin.role === 'admin') {
            document.getElementById('nav-operators').style.display = 'flex';
        }
        
        loadBookings();
    } catch (e) {
        window.location.href = '/admin-login.html';
    }

    // Event Listeners
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/admin-login.html';
    });

    document.getElementById('searchInput').addEventListener('input', renderTable);
    document.getElementById('typeFilter').addEventListener('change', renderTable);
    document.getElementById('dateFilter').addEventListener('change', renderTable);
    
    document.getElementById('exportCsvBtn').addEventListener('click', exportCSV);

    // Modals
    document.getElementById('closeRefundModal').addEventListener('click', () => toggleModal('refundModal', false));
    document.getElementById('closeSeatModal').addEventListener('click', () => toggleModal('seatModal', false));
    
    // Refund Modal Logic
    const refundSelect = document.getElementById('refundStatusSelect');
    const amountGroup = document.getElementById('refundAmountGroup');
    
    refundSelect.addEventListener('change', (e) => {
        if(e.target.value === 'completed') {
            amountGroup.classList.remove('hidden');
            document.getElementById('refundAmount').required = true;
        } else {
            amountGroup.classList.add('hidden');
            document.getElementById('refundAmount').required = false;
        }
    });

    document.getElementById('refundForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = refundSelect.value;
        const amt = parseFloat(document.getElementById('refundAmount').value);
        
        if(!currentRefundBookingId) return;
        
        const payload = { bookingId: currentRefundBookingId, status: status };
        if (status === 'completed') {
            if (isNaN(amt)) return;
            payload.amount = amt;
        }
        
        try {
            const res = await fetch('/api/admin/refund', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if(res.ok) {
                toggleModal('refundModal', false);
                loadBookings(); // reload
            } else {
                alert('Failed to process refund');
            }
        } catch(err) {
            console.error(err);
        }
    });

    // Add Operator Form listener
    const addOpForm = document.getElementById('addOperatorForm');
    if (addOpForm) {
        addOpForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('op_username').value;
            const password = document.getElementById('op_password').value;
            const operatorName = document.getElementById('op_name').value;
            try {
                const res = await fetch('/api/admin/operators', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({username, password, operatorName})
                });
                const data = await res.json();
                if (data.success) {
                    document.getElementById('addOperatorForm').reset();
                    loadOperators();
                    alert('Operator added successfully');
                } else {
                    alert('Error: ' + data.error);
                }
            } catch (err) {
                console.error(err);
            }
        });
    }
});

// Tab switching
window.switchTab = function(tabId) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.querySelector(`.nav-item[data-view="${tabId}"]`).classList.add('active');
    
    if (tabId === 'bookings') {
        document.getElementById('view-bookings').style.display = 'block';
        document.getElementById('view-operators').style.display = 'none';
        document.getElementById('pageTitle').innerText = 'Customer Bookings';
        loadBookings();
    } else if (tabId === 'operators') {
        document.getElementById('view-bookings').style.display = 'none';
        document.getElementById('view-operators').style.display = 'block';
        document.getElementById('pageTitle').innerText = 'Manage Operators';
        loadOperators();
    }
};

async function loadOperators() {
    try {
        const res = await fetch('/api/admin/operators');
        if (res.ok) {
            const ops = await res.json();
            const tbody = document.getElementById('operatorsTableBody');
            if (ops.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 2rem;">No operators found</td></tr>';
                return;
            }
            tbody.innerHTML = ops.map(op => `
                <tr>
                    <td>#${op.id}</td>
                    <td><strong>${op.username}</strong></td>
                    <td><span class="badge" style="background:#e0e7ff; color:#3730a3">${op.operatorName}</span></td>
                </tr>
            `).join('');
        }
    } catch(e) {
        console.error('Failed to load operators', e);
    }
}

async function loadBookings() {
    try {
        const res = await fetch('/api/admin/bookings');
        if (res.ok) {
            allBookings = await res.json();
            renderTable();
        }
    } catch (e) {
        console.error('Failed to load bookings', e);
    }
}

function renderTable() {
    const tbody = document.getElementById('bookingsTableBody');
    const search = document.getElementById('searchInput').value.toLowerCase();
    const typeFilter = document.getElementById('typeFilter').value;
    const dateFilter = document.getElementById('dateFilter').value;

    let filtered = allBookings.filter(b => {
        const matchSearch = String(b.id).includes(search) || 
                            (b.passenger_name || '').toLowerCase().includes(search) ||
                            (b.customer_username || '').toLowerCase().includes(search);
        
        const matchType = typeFilter === 'all' || b.mode === typeFilter;
        
        const matchDate = !dateFilter || (b.dep_time && b.dep_time.startsWith(dateFilter));

        return matchSearch && matchType && matchDate;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding: 2rem;">No bookings found</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    filtered.forEach(b => {
        const tr = document.createElement('tr');
        
        // Status Badges
        const statusBadge = `<span class="badge ${b.status}">${b.status}</span>`;
        let refundBadge = `<span class="badge refund-${b.refund_status}">${b.refund_status}</span>`;
        if (b.refund_status === 'processed') {
            refundBadge += ` <div>$${b.refund_amount}</div>`;
        }

        // Actions
        let actions = '';
        if (b.status === 'cancelled' && (b.refund_status === 'requested' || b.refund_status === 'processing')) {
            actions += `<button class="btn btn-primary btn-action" onclick="openRefundModal(${b.id}, '${b.passenger_name || b.customer_username}', ${b.price}, '${b.refund_status}')">Process Refund</button> `;
        }
        if (b.seat_numbers) {
            actions += `<button class="btn btn-secondary btn-action" onclick="openSeatModal('${b.seat_numbers}', '${b.mode}')">View Seats</button>`;
        }

        tr.innerHTML = `
            <td>#${b.id}</td>
            <td>
                <strong>${b.passenger_name || 'N/A'}</strong><br>
                <span style="font-size:0.8rem; color:var(--text-light)">UID: ${b.customer_username}</span>
            </td>
            <td>
                <span style="text-transform:uppercase; font-size:0.8rem; font-weight:600; color:var(--text-light)">${b.mode}</span><br>
                ${b.operator}
            </td>
            <td>
                ${b.from_city} &rarr; ${b.to_city}
            </td>
            <td>
                Dep: ${new Date(b.dep_time).toLocaleString()}<br>
                Arr: ${new Date(b.arr_time).toLocaleString()}
            </td>
            <td>
                Qty: ${b.quantity}<br>
                $${b.price}
            </td>
            <td>${statusBadge}</td>
            <td>${refundBadge}</td>
            <td>${actions}</td>
        `;
        tbody.appendChild(tr);
    });
}

function openRefundModal(id, passenger, price, currentStatus) {
    currentRefundBookingId = id;
    document.getElementById('r_bookingId').textContent = id;
    document.getElementById('r_passenger').textContent = passenger;
    document.getElementById('r_price').textContent = price;
    document.getElementById('refundAmount').value = price;
    
    // Reset form based on current status
    const select = document.getElementById('refundStatusSelect');
    const amtGroup = document.getElementById('refundAmountGroup');
    
    if (currentStatus === 'processing') {
        select.innerHTML = '<option value="completed">Complete Refund</option>';
        amtGroup.classList.remove('hidden');
        document.getElementById('refundAmount').required = true;
    } else {
        select.innerHTML = `
            <option value="processing">Mark as Processing</option>
            <option value="completed">Complete Refund</option>
        `;
        amtGroup.classList.add('hidden');
        document.getElementById('refundAmount').required = false;
    }
    
    toggleModal('refundModal', true);
}

function openSeatModal(seatsStr, mode) {
    const seats = seatsStr.split(',').map(s => s.trim()).filter(s => s);
    const container = document.getElementById('seatMapDisplay');
    container.innerHTML = '';
    
    // Reset classes
    container.className = 'seat-map'; 
    if(mode === 'bus') container.classList.add('seat-map-bus');
    else if(mode === 'flight') container.classList.add('seat-map-flight');
    else if(mode === 'train') container.classList.add('seat-map-train');
    
    if(seats.length === 0) {
        container.innerHTML = '<p>No seats specified.</p>';
        toggleModal('seatModal', true);
        return;
    }

    let seatHTML = '';
    
    if (mode === 'bus') {
        for(let i=1; i<=40; i++) {
            const row = Math.ceil(i/4);
            const col = ['A', 'B', 'C', 'D'][(i-1)%4];
            const seatId = `${row}${col}`;
            const isSelected = seats.includes(seatId);
            const seatClass = isSelected ? 'seat selected' : 'seat occupied';
            seatHTML += `<div class="${seatClass}" style="cursor:default">${seatId}</div>`;
            if (i % 4 === 2) seatHTML += `<div class="aisle-spacer"></div>`;
        }
    } else if (mode === 'flight') {
        for(let i=1; i<=60; i++) {
            const row = Math.ceil(i/6);
            const col = ['A', 'B', 'C', 'D', 'E', 'F'][(i-1)%6];
            const seatId = `${row}${col}`;
            const isSelected = seats.includes(seatId);
            const seatClass = isSelected ? 'seat selected' : 'seat occupied';
            seatHTML += `<div class="${seatClass}" style="cursor:default">${seatId}</div>`;
            if (i % 6 === 3) seatHTML += `<div class="aisle-spacer"></div>`;
        }
    } else if (mode === 'train') {
        let seatNum = 1;
        for(let c=1; c<=3; c++) {
            let compHTML = `<div class="train-compartment">`;
            compHTML += `<div class="train-main-berths">`;
            for(let mb=0; mb<6; mb++) {
                const sId = `T${seatNum++}`;
                const isSelected = seats.includes(sId);
                const sClass = isSelected ? 'seat selected' : 'seat occupied';
                compHTML += `<div class="${sClass}" style="width:100%;cursor:default">${sId}</div>`;
            }
            compHTML += `</div><div class="train-side-berths">`;
            for(let sb=0; sb<2; sb++) {
                const sId = `T${seatNum++}`;
                const isSelected = seats.includes(sId);
                const sClass = isSelected ? 'seat selected' : 'seat occupied';
                compHTML += `<div class="${sClass}" style="width:100%;cursor:default">${sId}</div>`;
            }
            compHTML += `</div></div>`;
            seatHTML += compHTML;
        }
    } else {
        // Fallback for unknown modes
        seats.forEach(s => {
            seatHTML += `<div class="seat selected" style="cursor:default">${s}</div>`;
        });
    }

    container.innerHTML = seatHTML;
    toggleModal('seatModal', true);
}

function toggleModal(id, show) {
    const modal = document.getElementById(id);
    if (show) modal.classList.remove('hidden');
    else modal.classList.add('hidden');
}

function exportCSV() {
    if (allBookings.length === 0) return;
    
    const headers = ['Booking ID', 'Customer Username', 'Passenger Name', 'Mode', 'Operator', 'From', 'To', 'Dep Time', 'Price', 'Qty', 'Seats', 'Status', 'Refund Status', 'Refund Amount', 'Booking Date'];
    
    // Create CSV rows
    let csvContent = headers.join(',') + '\n';
    
    allBookings.forEach(b => {
        const row = [
            b.id,
            b.customer_username || '',
            b.passenger_name || '',
            b.mode,
            b.operator,
            b.from_city,
            b.to_city,
            b.dep_time,
            b.price,
            b.quantity,
            `"${b.seat_numbers || ''}"`, // Wrap in quotes case there are commas
            b.status,
            b.refund_status,
            b.refund_amount || 0,
            b.created_at
        ];
        csvContent += row.join(',') + '\n';
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `bookings_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function openHelpModal() {
  document.getElementById('help-modal').classList.remove('hidden');
}

function closeHelpModal() {
  document.getElementById('help-modal').classList.add('hidden');
}
