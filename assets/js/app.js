const state = {
    view: 'dashboard',
    rooms: [],
    guests: [],
    services: [],
    bookings: [],
};

const VIEW_META = {
    dashboard: {
        title: 'Dashboard',
        subtitle: 'Daily occupancy, arrivals, departures, and active stays',
    },
    bookings: {
        title: 'Bookings',
        subtitle: 'Reservations, active stays, add-on services, and billing totals',
    },
    rooms: {
        title: 'Rooms',
        subtitle: 'Room inventory, nightly rates, and current availability',
    },
    guests: {
        title: 'Guests',
        subtitle: 'Guest directory and registration profiles',
    },
    services: {
        title: 'Services',
        subtitle: 'Boutique add-ons such as breakfast, spa, and airport transfers',
    },
};

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function money(val) {
    return '$' + Number(val || 0).toFixed(2);
}

function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function addDaysISO(iso, days) {
    const d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 3800);
}

async function api(url, options = {}) {
    const opts = {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    };
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
        throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
}

/* Modal Helpers */
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');

function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
}

function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalBody.innerHTML = '';
}

document.getElementById('modal-close').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
});

/* Navigation */
function switchView(view) {
    state.view = view;
    document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach((sec) => {
        sec.classList.toggle('active', sec.id === `view-${view}`);
    });
    const meta = VIEW_META[view];
    document.getElementById('page-title').textContent = meta.title;
    document.getElementById('page-subtitle').textContent = meta.subtitle;

    refreshCurrentView();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
        switchView(btn.dataset.view);
        document.body.classList.remove('sidebar-open');
    });
});

const mobileMenuButton = document.getElementById('mobile-menu');
const sidebarOverlay = document.getElementById('sidebar-overlay');

mobileMenuButton.addEventListener('click', () => document.body.classList.add('sidebar-open'));
sidebarOverlay.addEventListener('click', () => document.body.classList.remove('sidebar-open'));

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        closeModal();
        document.body.classList.remove('sidebar-open');
    }
});

document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.goto));
});

async function refreshCurrentView() {
    try {
        if (state.view === 'dashboard') {
            await loadDashboard();
        } else if (state.view === 'bookings') {
            await Promise.all([loadReferenceData(), loadBookings()]);
        } else if (state.view === 'rooms') {
            await loadRooms();
        } else if (state.view === 'guests') {
            await loadGuests();
        } else if (state.view === 'services') {
            await loadServices();
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function loadReferenceData() {
    const [rData, gData, sData] = await Promise.all([
        api('api/rooms.php'),
        api('api/guests.php'),
        api('api/services.php'),
    ]);
    state.rooms = rData.rooms;
    state.guests = gData.guests;
    state.services = sData.services;
    populateBookingFilterOptions();
}

/* Dashboard */
async function loadDashboard() {
    const data = await api('api/dashboard.php');
    const m = data.metrics;
    document.getElementById('kpi-total-rooms').textContent = m.total_rooms;
    document.getElementById('kpi-available-sub').textContent = `${m.available_rooms_today} available today`;
    document.getElementById('kpi-occupied-rooms').textContent = m.occupied_rooms_today;
    document.getElementById('kpi-total-guests').textContent = m.total_guests;
    document.getElementById('kpi-checkins').textContent = m.todays_checkins;
    document.getElementById('kpi-checkouts').textContent = m.todays_checkouts;

    const staysWrap = document.getElementById('dash-active-stays');
    if (data.active_stays.length === 0) {
        staysWrap.innerHTML = '<div class="empty-state">No guests are currently checked in.</div>';
    } else {
        staysWrap.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>Guest</th>
                        <th>Room</th>
                        <th>Stay Dates</th>
                        <th>Total</th>
                    </tr>
                </thead>
                <tbody>
                    ${data.active_stays.map((s) => `
                        <tr class="row-active-stay">
                            <td>
                                <strong>${escapeHtml(s.guest_name)}</strong>
                                <span class="badge badge-active-flag"><span class="pulse-dot"></span> Active</span>
                                <div class="muted">${escapeHtml(s.guest_phone)}</div>
                            </td>
                            <td><strong>Room ${escapeHtml(s.room_number)}</strong><div class="muted">${escapeHtml(s.room_type)}</div></td>
                            <td>${escapeHtml(s.check_in)} → ${escapeHtml(s.check_out)}<div class="muted">${s.nights} night(s)</div></td>
                            <td class="num">${money(s.total_amount)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    const schedWrap = document.getElementById('dash-today-schedule');
    if (data.today_schedule.length === 0) {
        schedWrap.innerHTML = '<div class="empty-state">No check-ins or check-outs scheduled for today.</div>';
    } else {
        schedWrap.innerHTML = data.today_schedule.map((item) => {
            const isIn = item.event_type === 'check_in';
            return `
                <div class="schedule-item">
                    <div class="schedule-left">
                        <div class="schedule-title">${escapeHtml(item.guest_name)} — Room ${escapeHtml(item.room_number)}</div>
                        <div class="schedule-meta">${isIn ? 'Arriving today' : 'Departing today'} (${escapeHtml(item.check_in)} to ${escapeHtml(item.check_out)})</div>
                    </div>
                    <span class="badge ${isIn ? 'badge-confirmed' : 'badge-occupied'}">
                        ${isIn ? 'Check-in' : 'Check-out'}
                    </span>
                </div>
            `;
        }).join('');
    }
}

/* Rooms Module */
async function loadRooms() {
    const data = await api('api/rooms.php');
    state.rooms = data.rooms;
    const wrap = document.getElementById('rooms-table-wrap');

    if (state.rooms.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No rooms configured yet. Click "+ Add Room" to begin.</div>';
        return;
    }

    wrap.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Room #</th>
                    <th>Type</th>
                    <th>Price / Night</th>
                    <th>Current Status</th>
                    <th>Active / Upcoming</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${state.rooms.map((r) => `
                    <tr>
                        <td><strong>${escapeHtml(r.room_number)}</strong></td>
                        <td>${escapeHtml(r.type)}</td>
                        <td class="num">${money(r.price_per_night)}</td>
                        <td>
                            <span class="badge ${r.is_occupied_today ? 'badge-occupied' : 'badge-available'}">
                                ${escapeHtml(r.availability_status)}
                            </span>
                        </td>
                        <td class="muted">${r.active_upcoming_count} booking(s)</td>
                        <td>
                            <div class="actions-cell">
                                <button class="btn btn-ghost btn-sm" onclick="openRoomModal(${r.id})">Edit</button>
                                <button class="btn btn-danger-ghost btn-sm" onclick="deleteRoom(${r.id}, '${escapeHtml(r.room_number)}', ${r.active_upcoming_count})" ${r.active_upcoming_count > 0 ? 'title="Cannot delete room with active/upcoming bookings"' : ''}>Delete</button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

function openRoomModal(roomId = null) {
    const room = roomId ? state.rooms.find((r) => r.id === roomId) : null;
    openModal(room ? `Edit Room ${room.room_number}` : 'Add New Room', `
        <form id="room-form" class="form-grid">
            <div class="form-field">
                <label for="room-number">Room Number</label>
                <input id="room-number" required value="${escapeHtml(room?.room_number ?? '')}" placeholder="e.g. 103">
            </div>
            <div class="form-row-2">
                <div class="form-field">
                    <label for="room-type">Type</label>
                    <select id="room-type" required>
                        ${['Single', 'Double', 'Suite'].map((t) => `<option value="${t}" ${room?.type === t ? 'selected' : ''}>${t}</option>`).join('')}
                    </select>
                </div>
                <div class="form-field">
                    <label for="room-price">Price per Night ($)</label>
                    <input id="room-price" type="number" step="0.01" min="1" required value="${room ? room.price_per_night : ''}" placeholder="150.00">
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">${room ? 'Save Changes' : 'Add Room'}</button>
            </div>
        </form>
    `);

    document.getElementById('room-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            id: room?.id,
            room_number: document.getElementById('room-number').value.trim(),
            type: document.getElementById('room-type').value,
            price_per_night: parseFloat(document.getElementById('room-price').value),
        };
        try {
            const res = await api('api/rooms.php', {
                method: room ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });
            showToast(res.message);
            closeModal();
            await loadRooms();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

async function deleteRoom(id, roomNumber, activeCount) {
    if (activeCount > 0) {
        showToast(`Cannot delete Room ${roomNumber}: it has ${activeCount} active or upcoming booking(s).`, 'error');
        return;
    }
    if (!confirm(`Delete Room ${roomNumber}? Past completed/cancelled bookings will retain the room number in history.`)) {
        return;
    }
    try {
        const res = await api(`api/rooms.php?id=${id}`, { method: 'DELETE' });
        showToast(res.message);
        await loadRooms();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

document.getElementById('btn-add-room').addEventListener('click', () => openRoomModal());

/* Guests Module */
async function loadGuests() {
    const q = document.getElementById('guest-search').value.trim();
    const url = q ? `api/guests.php?q=${encodeURIComponent(q)}` : 'api/guests.php';
    const data = await api(url);
    state.guests = data.guests;
    const wrap = document.getElementById('guests-table-wrap');

    if (state.guests.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No guests found.</div>';
        return;
    }

    wrap.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Guest Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>ID / Passport</th>
                    <th>Bookings</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${state.guests.map((g) => `
                    <tr>
                        <td><strong>${escapeHtml(g.full_name)}</strong>${g.address ? `<div class="muted">${escapeHtml(g.address)}</div>` : ''}</td>
                        <td>${escapeHtml(g.email)}</td>
                        <td>${escapeHtml(g.phone)}</td>
                        <td class="muted">${escapeHtml(g.id_number || '—')}</td>
                        <td class="num">${g.booking_count}</td>
                        <td>
                            <button class="btn btn-ghost btn-sm" onclick="openGuestModal(${g.id})">Edit</button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

function openGuestModal(guestId = null) {
    const guest = guestId ? state.guests.find((g) => g.id === guestId) : null;
    openModal(guest ? `Edit Guest: ${guest.full_name}` : 'Register New Guest', `
        <form id="guest-form" class="form-grid">
            <div class="form-field">
                <label for="guest-name">Full Name</label>
                <input id="guest-name" required value="${escapeHtml(guest?.full_name ?? '')}" placeholder="e.g. Clara Beaumont">
            </div>
            <div class="form-row-2">
                <div class="form-field">
                    <label for="guest-email">Email</label>
                    <input id="guest-email" type="email" required value="${escapeHtml(guest?.email ?? '')}" placeholder="clara@example.com">
                </div>
                <div class="form-field">
                    <label for="guest-phone">Phone</label>
                    <input id="guest-phone" required value="${escapeHtml(guest?.phone ?? '')}" placeholder="+1-555-0199">
                </div>
            </div>
            <div class="form-row-2">
                <div class="form-field">
                    <label for="guest-idnum">ID / Passport (Optional)</label>
                    <input id="guest-idnum" value="${escapeHtml(guest?.id_number ?? '')}" placeholder="P-123456">
                </div>
                <div class="form-field">
                    <label for="guest-address">Address (Optional)</label>
                    <input id="guest-address" value="${escapeHtml(guest?.address ?? '')}" placeholder="City, Country">
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">${guest ? 'Update Guest' : 'Register Guest'}</button>
            </div>
        </form>
    `);

    document.getElementById('guest-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            id: guest?.id,
            full_name: document.getElementById('guest-name').value.trim(),
            email: document.getElementById('guest-email').value.trim(),
            phone: document.getElementById('guest-phone').value.trim(),
            id_number: document.getElementById('guest-idnum').value.trim(),
            address: document.getElementById('guest-address').value.trim(),
        };
        try {
            const res = await api('api/guests.php', {
                method: guest ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });
            showToast(res.message);
            closeModal();
            await loadGuests();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

document.getElementById('btn-add-guest').addEventListener('click', () => openGuestModal());
document.getElementById('guest-search').addEventListener('input', () => {
    loadGuests().catch((err) => showToast(err.message, 'error'));
});

/* Services Module */
async function loadServices() {
    const data = await api('api/services.php');
    state.services = data.services;
    const wrap = document.getElementById('services-table-wrap');

    if (state.services.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No services added yet.</div>';
        return;
    }

    wrap.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Service Name</th>
                    <th>Description</th>
                    <th>Price</th>
                    <th>Times Ordered</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${state.services.map((s) => `
                    <tr>
                        <td><strong>${escapeHtml(s.name)}</strong></td>
                        <td class="muted">${escapeHtml(s.description || '—')}</td>
                        <td class="num">${money(s.price)}</td>
                        <td class="num">${s.times_ordered}</td>
                        <td>
                            <button class="btn btn-ghost btn-sm" onclick="openServiceModal(${s.id})">Edit</button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

function openServiceModal(serviceId = null) {
    const svc = serviceId ? state.services.find((s) => s.id === serviceId) : null;
    openModal(svc ? `Edit Service: ${svc.name}` : 'Add New Service', `
        <form id="service-form" class="form-grid">
            <div class="form-row-2">
                <div class="form-field">
                    <label for="svc-name">Service Name</label>
                    <input id="svc-name" required value="${escapeHtml(svc?.name ?? '')}" placeholder="e.g. Airport Pickup">
                </div>
                <div class="form-field">
                    <label for="svc-price">Price ($)</label>
                    <input id="svc-price" type="number" step="0.01" min="0" required value="${svc ? svc.price : ''}" placeholder="45.00">
                </div>
            </div>
            <div class="form-field">
                <label for="svc-desc">Description</label>
                <textarea id="svc-desc" rows="3" placeholder="Brief description of the service...">${escapeHtml(svc?.description ?? '')}</textarea>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">${svc ? 'Save Changes' : 'Add Service'}</button>
            </div>
        </form>
    `);

    document.getElementById('service-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            id: svc?.id,
            name: document.getElementById('svc-name').value.trim(),
            price: parseFloat(document.getElementById('svc-price').value),
            description: document.getElementById('svc-desc').value.trim(),
        };
        try {
            const res = await api('api/services.php', {
                method: svc ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });
            showToast(res.message);
            closeModal();
            await loadServices();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

document.getElementById('btn-add-service').addEventListener('click', () => openServiceModal());

/* Bookings Module */
function populateBookingFilterOptions() {
    const guestSel = document.getElementById('filter-guest');
    const roomSel = document.getElementById('filter-room');
    const curGuest = guestSel.value;
    const curRoom = roomSel.value;

    guestSel.innerHTML = '<option value="">All Guests</option>' +
        state.guests.map((g) => `<option value="${g.id}">${escapeHtml(g.full_name)}</option>`).join('');
    roomSel.innerHTML = '<option value="">All Rooms</option>' +
        state.rooms.map((r) => `<option value="${r.id}">Room ${escapeHtml(r.room_number)} (${escapeHtml(r.type)})</option>`).join('');

    guestSel.value = curGuest;
    roomSel.value = curRoom;
}

async function loadBookings() {
    const params = new URLSearchParams();
    const guestId = document.getElementById('filter-guest').value;
    const roomId = document.getElementById('filter-room').value;
    const checkIn = document.getElementById('filter-checkin').value;
    const status = document.getElementById('filter-status').value;

    if (guestId) params.set('guest_id', guestId);
    if (roomId) params.set('room_id', roomId);
    if (checkIn) params.set('check_in', checkIn);
    if (status) params.set('status', status);

    const qs = params.toString();
    const data = await api('api/bookings.php' + (qs ? `?${qs}` : ''));
    state.bookings = data.bookings;

    const wrap = document.getElementById('bookings-table-wrap');
    if (state.bookings.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No bookings match your current filters.</div>';
        return;
    }

    wrap.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Booking</th>
                    <th>Guest</th>
                    <th>Room</th>
                    <th>Dates &amp; Nights</th>
                    <th>Services Add-ons</th>
                    <th>Total Amount</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${state.bookings.map((b) => {
                    const statusClass = 'badge-' + b.status.toLowerCase();
                    const chips = b.services.map((s) => `
                        <span class="service-chip">
                            ${escapeHtml(s.service_name)} ×${s.quantity} (${money(s.line_total)})
                            ${b.status !== 'Cancelled' ? `<button title="Remove service" onclick="removeBookingService(${s.id})">&times;</button>` : ''}
                        </span>
                    `).join('');

                    return `
                        <tr class="${b.is_active ? 'row-active-stay' : ''}">
                            <td>
                                <strong>#${b.id}</strong>
                                ${b.is_active ? '<span class="badge badge-active-flag"><span class="pulse-dot"></span> Active Stay</span>' : ''}
                            </td>
                            <td>
                                <strong>${escapeHtml(b.guest_name)}</strong>
                                <div class="muted">${escapeHtml(b.guest_phone)}</div>
                            </td>
                            <td>
                                <strong>Room ${escapeHtml(b.room_number)}</strong>
                                <div class="muted">${escapeHtml(b.room_type)} · ${money(b.room_price_per_night)}/nt</div>
                            </td>
                            <td>
                                ${escapeHtml(b.check_in)} → ${escapeHtml(b.check_out)}
                                <div class="muted">${b.nights} night(s) · Room ${money(b.room_cost)}</div>
                            </td>
                            <td>
                                <div class="muted">Services: ${money(b.services_total)}</div>
                                <div class="booking-services-chips">${chips || '<span class="muted">None</span>'}</div>
                            </td>
                            <td class="num">${money(b.total_amount)}</td>
                            <td>
                                <span class="badge ${statusClass}">${escapeHtml(b.status)}</span>
                            </td>
                            <td>
                                <div class="actions-cell">
                                    ${b.status !== 'Cancelled' && b.status !== 'Checked-out' ? `<button class="btn btn-ghost btn-sm" onclick="openAddServiceToBookingModal(${b.id})">+ Service</button>` : ''}
                                    ${b.status === 'Confirmed' ? `<button class="btn btn-ghost btn-sm" onclick="updateBookingStatus(${b.id}, 'Checked-in')">Check In</button>` : ''}
                                    ${b.status === 'Checked-in' ? `<button class="btn btn-ghost btn-sm" onclick="updateBookingStatus(${b.id}, 'Checked-out')">Check Out</button>` : ''}
                                    ${b.status === 'Confirmed' || b.status === 'Checked-in' ? `<button class="btn btn-danger-ghost btn-sm" onclick="updateBookingStatus(${b.id}, 'Cancelled')">Cancel</button>` : ''}
                                    ${b.status === 'Cancelled' ? `<button class="btn btn-ghost btn-sm" onclick="updateBookingStatus(${b.id}, 'Confirmed')">Restore</button>` : ''}
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
}

async function openNewBookingModal() {
    try {
        await loadReferenceData();
    } catch (err) {
        showToast(err.message, 'error');
        return;
    }

    if (state.rooms.length === 0 || state.guests.length === 0) {
        showToast('Please ensure at least one room and one guest exist before booking.', 'error');
        return;
    }

    const t = todayISO();
    const t2 = addDaysISO(t, 2);

    openModal('Book a Room', `
        <form id="booking-form" class="form-grid">
            <div class="form-row-2">
                <div class="form-field">
                    <label for="bk-room">Room</label>
                    <select id="bk-room" required>
                        ${state.rooms.map((r) => `<option value="${r.id}" data-price="${r.price_per_night}">Room ${escapeHtml(r.room_number)} — ${escapeHtml(r.type)} (${money(r.price_per_night)}/nt)</option>`).join('')}
                    </select>
                </div>
                <div class="form-field">
                    <label for="bk-guest">Guest</label>
                    <select id="bk-guest" required>
                        ${state.guests.map((g) => `<option value="${g.id}">${escapeHtml(g.full_name)}</option>`).join('')}
                    </select>
                </div>
            </div>
            <div class="form-row-2">
                <div class="form-field">
                    <label for="bk-checkin">Check-in Date</label>
                    <input id="bk-checkin" type="date" required value="${t}">
                </div>
                <div class="form-field">
                    <label for="bk-checkout">Check-out Date</label>
                    <input id="bk-checkout" type="date" required value="${t2}">
                </div>
            </div>
            <div class="form-row-2">
                <div class="form-field">
                    <label for="bk-status">Initial Status</label>
                    <select id="bk-status">
                        <option value="Confirmed">Confirmed</option>
                        <option value="Checked-in">Checked-in (Active Now)</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="bk-notes">Notes (Optional)</label>
                    <input id="bk-notes" placeholder="Special requests...">
                </div>
            </div>
            <div class="form-field">
                <label>Optional Add-on Services</label>
                <div class="service-checklist">
                    ${state.services.map((s) => `
                        <div class="service-check-row">
                            <label>
                                <input type="checkbox" class="bk-svc-check" value="${s.id}">
                                <span>${escapeHtml(s.name)} (${money(s.price)})</span>
                            </label>
                            <input type="number" class="qty-input bk-svc-qty" data-sid="${s.id}" min="1" value="1">
                        </div>
                    `).join('')}
                </div>
            </div>
            <div id="bk-estimate" class="muted"></div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Confirm Booking</button>
            </div>
        </form>
    `);

    const updateEstimate = () => {
        const roomSel = document.getElementById('bk-room');
        const rate = parseFloat(roomSel.selectedOptions[0]?.dataset.price || '0');
        const ci = document.getElementById('bk-checkin').value;
        const co = document.getElementById('bk-checkout').value;
        const estEl = document.getElementById('bk-estimate');
        if (ci && co && co > ci) {
            const nights = Math.round((new Date(co) - new Date(ci)) / 86400000);
            estEl.textContent = `Estimated room cost: ${nights} night(s) × ${money(rate)} = ${money(nights * rate)}`;
        } else {
            estEl.textContent = 'Check-out date must be after check-in date.';
        }
    };
    ['bk-room', 'bk-checkin', 'bk-checkout'].forEach((id) => {
        document.getElementById(id).addEventListener('change', updateEstimate);
    });
    updateEstimate();

    document.getElementById('booking-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const services = [];
        document.querySelectorAll('.bk-svc-check:checked').forEach((cb) => {
            const sid = parseInt(cb.value, 10);
            const qtyEl = document.querySelector(`.bk-svc-qty[data-sid="${sid}"]`);
            services.push({ service_id: sid, quantity: Math.max(1, parseInt(qtyEl?.value || '1', 10)) });
        });

        const payload = {
            room_id: parseInt(document.getElementById('bk-room').value, 10),
            guest_id: parseInt(document.getElementById('bk-guest').value, 10),
            check_in: document.getElementById('bk-checkin').value,
            check_out: document.getElementById('bk-checkout').value,
            status: document.getElementById('bk-status').value,
            notes: document.getElementById('bk-notes').value.trim(),
            services,
        };

        try {
            const res = await api('api/bookings.php', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            showToast(res.message);
            closeModal();
            if (state.view === 'bookings') {
                await loadBookings();
            } else {
                switchView('bookings');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

function openAddServiceToBookingModal(bookingId) {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return;

    openModal(`Add Services — Booking #${bookingId} (${booking.guest_name})`, `
        <form id="add-svc-form" class="form-grid">
            <div class="form-field">
                <label>Select one or more services to add</label>
                <div class="service-checklist">
                    ${state.services.map((s) => `
                        <div class="service-check-row">
                            <label>
                                <input type="checkbox" class="add-svc-check" value="${s.id}">
                                <span>${escapeHtml(s.name)} — <strong>${money(s.price)}</strong></span>
                            </label>
                            <input type="number" class="qty-input add-svc-qty" data-sid="${s.id}" min="1" value="1">
                        </div>
                    `).join('')}
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Add to Booking</button>
            </div>
        </form>
    `);

    document.getElementById('add-svc-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const items = [];
        document.querySelectorAll('.add-svc-check:checked').forEach((cb) => {
            const sid = parseInt(cb.value, 10);
            const qtyEl = document.querySelector(`.add-svc-qty[data-sid="${sid}"]`);
            items.push({ service_id: sid, quantity: Math.max(1, parseInt(qtyEl?.value || '1', 10)) });
        });
        if (items.length === 0) {
            showToast('Please select at least one service.', 'error');
            return;
        }
        try {
            const res = await api('api/bookings.php', {
                method: 'POST',
                body: JSON.stringify({ action: 'add_service', booking_id: bookingId, items }),
            });
            showToast(res.message);
            closeModal();
            await loadBookings();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

async function updateBookingStatus(id, status) {
    if (status === 'Cancelled' && !confirm(`Cancel booking #${id}?`)) return;
    try {
        const res = await api('api/bookings.php', {
            method: 'PUT',
            body: JSON.stringify({ id, status }),
        });
        showToast(res.message);
        await loadBookings();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function removeBookingService(bookingServiceId) {
    try {
        const res = await api(`api/bookings.php?booking_service_id=${bookingServiceId}`, { method: 'DELETE' });
        showToast(res.message);
        await loadBookings();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

['filter-guest', 'filter-room', 'filter-checkin', 'filter-status'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
        loadBookings().catch((err) => showToast(err.message, 'error'));
    });
});

document.getElementById('btn-clear-filters').addEventListener('click', () => {
    document.getElementById('filter-guest').value = '';
    document.getElementById('filter-room').value = '';
    document.getElementById('filter-checkin').value = '';
    document.getElementById('filter-status').value = '';
    loadBookings().catch((err) => showToast(err.message, 'error'));
});

document.getElementById('btn-add-booking').addEventListener('click', openNewBookingModal);
document.getElementById('btn-quick-booking').addEventListener('click', openNewBookingModal);

/* Init */
document.getElementById('sidebar-today').textContent = new Date().toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});
switchView('dashboard');
