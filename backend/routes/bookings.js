const express = require('express');
const db = require('../db');
const router = express.Router();

// Middleware to check Login
function isLoggedIn(req, res, next) {
    if (req.session.userId) next();
    else res.status(401).json({ error: 'Login required' });
}

// Get Bookings (User sees own, Staff/Admin sees all)
router.get('/', isLoggedIn, (req, res) => {
    let query = 'SELECT bookings.*, rooms.name as room_name FROM bookings JOIN rooms ON bookings.room_id = rooms.id';
    let params = [];

    if (req.session.role === 'customer') {
        query += ' WHERE user_id = ?';
        params.push(req.session.userId);
    }
    // Staff/Admin see all

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Create Booking
router.post('/', isLoggedIn, (req, res) => {
    const { room_id, start_date, end_date } = req.body;
    const userId = req.session.userId;
    // ... validation logic matches existing ...

    if (!room_id || !start_date || !end_date) {
        return res.status(400).json({ error: 'Missing fields' });
    }

    // Check for overlap
    // Overlap logic: (NewStart < ExistingEnd) AND (NewEnd > ExistingStart)
    const checkQuery = `
        SELECT * FROM bookings 
        WHERE room_id = ? 
        AND (start_date < ? AND end_date > ?)
    `;

    db.get(checkQuery, [room_id, end_date, start_date], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row) return res.status(409).json({ error: 'Room already booked for these dates' });

        // Create booking
        db.run('INSERT INTO bookings (user_id, room_id, start_date, end_date) VALUES (?, ?, ?, ?)',
            [userId, room_id, start_date, end_date],
            function (err) {
                if (err) return res.status(500).json({ error: err.message });
                res.status(201).json({ message: 'Booking successful', id: this.lastID });
            }
        );
    });
});

// Check-in (Customer/Staff)
router.post('/:id/checkin', isLoggedIn, (req, res) => {
    const bookingId = req.params.id;
    // Validate ownership if customer
    const ownershipCheck = req.session.role === 'customer' ? 'AND user_id = ?' : '';
    const params = req.session.role === 'customer' ? [bookingId, req.session.userId] : [bookingId];

    db.get(`SELECT * FROM bookings WHERE id = ? ${ownershipCheck}`, params, (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Booking not found' });

        // Simple date check
        const today = new Date().toISOString().split('T')[0];
        if (today < row.start_date) return res.status(400).json({ error: 'Too early to check in' });

        db.run('UPDATE bookings SET isCheckedIn = 1, cleaningStatus = "NEEDS_CLEANING" WHERE id = ?', [bookingId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            // Also set room to occupied? (Foreign key join needed or separate update). 
            // For simplicity, just update booking. Staff will update room manually or we trigger it.
            // Let's autoset room to occupied for better UX:
            db.run('UPDATE rooms SET occupancyStatus = "OCCUPIED" WHERE id = ?', [row.room_id], (err) => {
                if (err) console.error("Error updating room occupancy status:", err.message);
            });
            res.json({ message: 'Checked In' });
        });
    });
});

// Check-out (Customer/Staff)
router.post('/:id/checkout', isLoggedIn, (req, res) => {
    const bookingId = req.params.id;
    const ownershipCheck = req.session.role === 'customer' ? 'AND user_id = ?' : '';
    const params = req.session.role === 'customer' ? [bookingId, req.session.userId] : [bookingId];

    db.get(`SELECT * FROM bookings WHERE id = ? ${ownershipCheck}`, params, (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Booking not found' });
        if (!row.isCheckedIn) return res.status(400).json({ error: 'Not checked in' });

        db.run('UPDATE bookings SET isCheckedOut = 1, paymentStatus = "PAID" WHERE id = ?', [bookingId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            // Autoset room to Dirty and Available
            db.run('UPDATE rooms SET occupancyStatus = "AVAILABLE", cleaningStatus = "NEEDS_CLEANING" WHERE id = ?', [row.room_id], (err) => {
                if (err) console.error("Error updating room occupancy status on checkout:", err.message);
            });
            res.json({ message: 'Checked Out' });
        });
    });
});

// Delete Booking (Cancel)
router.delete('/:id', isLoggedIn, (req, res) => {
    // Customers can only cancel if not checked in? For simplicity, allow delete.
    const query = (req.session.role === 'super_admin' || req.session.role === 'staff')
        ? 'DELETE FROM bookings WHERE id = ?'
        : 'DELETE FROM bookings WHERE id = ? AND user_id = ?';

    const params = (req.session.role === 'super_admin' || req.session.role === 'staff')
        ? [req.params.id]
        : [req.params.id, req.session.userId];

    db.run(query, params, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Booking not found or unauthorized' });
        res.json({ message: 'Booking cancelled' });
    });
});

module.exports = router;
