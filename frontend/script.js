const API_BASE = ''; // Relative path since frontend is served by backend

async function apiFetch(endpoint, options = {}) {
    const defaultHeaders = {
        'Content-Type': 'application/json'
    };

    // Merge headers
    options.headers = { ...defaultHeaders, ...options.headers };
    options.credentials = 'same-origin'; // Send cookies

    try {
        const response = await fetch(endpoint, options);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'API Request Failed');
        }
        return data;
    } catch (err) {
        console.error('API Fetch Error:', err);
        throw err;
    }
}

async function checkSession() {
    try {
        const user = await apiFetch('/auth/me');
        return user;
    } catch (err) {
        return { loggedIn: false };
    }
}

function updateNav(user) {
    const navLinks = document.querySelector('.nav-links');
    if (!navLinks) return;

    if (user.loggedIn) {
        navLinks.innerHTML = `
            <span style="color: var(--text-muted); margin-right: 1rem;">Hello, ${user.username}</span>
            <a href="#" id="logoutBtn" style="color: var(--danger)">Logout</a>
        `;

        document.getElementById('logoutBtn').addEventListener('click', async (e) => {
            e.preventDefault();
            await apiFetch('/auth/logout', { method: 'POST' });
            window.location.href = '/login.html';
        });

        // Also update Dashboard actions if we are on the home page
        updateDashboard(user);
    } else {
        navLinks.innerHTML = `<a href="/login.html" class="btn">Login / Register</a>`;
        updateDashboard(null);
    }
}

function updateDashboard(user) {
    const actionContainer = document.getElementById('dashboard-actions');
    if (!actionContainer) return;

    if (!user || !user.loggedIn) {
        actionContainer.innerHTML = '';
        return;
    }

    console.log('Current User:', user); // Debugging

    let buttons = '';
    // Allow 'admin' or 'super_admin' for legacy compatibility
    if (user.role === 'super_admin' || user.role === 'admin') {
        buttons += `
            <a href="/admin_users.html" class="btn" style="background: var(--primary);">Manage Users</a>
            <a href="/admin.html" class="btn" style="background: var(--primary);">Manage Rooms</a>
            <a href="/staff.html" class="btn" style="background: var(--primary);">Staff View</a>
        `;
    } else if (user.role === 'staff') {
        buttons += `<a href="/staff.html" class="btn" style="background: var(--primary);">Staff Dashboard</a>`;
    } else { // Customer
        buttons += `<a href="/my-bookings.html" class="btn" style="background: var(--primary);">My Bookings</a>`;
    }

    actionContainer.innerHTML = buttons;
}
