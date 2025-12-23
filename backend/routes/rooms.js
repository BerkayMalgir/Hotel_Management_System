const express = require('express');
const db = require('../db');
const router = express.Router();

// Middleware to check Staff or Admin
function isStaffOrAdmin(req, res, next) {
    const role = req.session.role;
    if (role === 'staff' || role === 'super_admin' || role === 'admin') next();
    else res.status(403).json({ error: 'Staff access required' });
}

// Middleware for Admin only
function isAdmin(req, res, next) {
    const role = req.session.role;
    if (role === 'super_admin' || role === 'admin') next();
    else res.status(403).json({ error: 'Super Admin access required' });
}

// Get All Rooms (Public - Filtered, Staff - Full)
router.get('/', (req, res) => {
    db.all('SELECT * FROM rooms', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Update Room Details (Admin Only: Name, Price, Type)
router.put('/:id', isAdmin, (req, res) => {
    const { name, type, price } = req.body;
    db.run(`UPDATE rooms SET name = ?, type = ?, price = ? WHERE id = ?`,
        [name, type, price, req.params.id],
        function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Room updated' });
        }
    );
});

// Update Room Status (Staff Only: Cleaning, Occupancy, Maintenance)
router.patch('/:id/status', isStaffOrAdmin, (req, res) => {
    const { occupancyStatus, cleaningStatus, maintenanceStatus } = req.body;

    // Build dynamic query
    let fields = [];
    let values = [];
    if (occupancyStatus) { fields.push('occupancyStatus = ?'); values.push(occupancyStatus); }
    if (cleaningStatus) { fields.push('cleaningStatus = ?'); values.push(cleaningStatus); }
    if (maintenanceStatus) { fields.push('maintenanceStatus = ?'); values.push(maintenanceStatus); }

    if (fields.length === 0) return res.status(400).json({ error: 'No status provided' });

    values.push(req.params.id);

    db.run(`UPDATE rooms SET ${fields.join(', ')} WHERE id = ?`, values, function (err) {
        if (err) return res.status(500).json({ error: err.message });

        // Auto-create Task Logic
        if (cleaningStatus === 'NEEDS_CLEANING') {
            db.get("SELECT name FROM rooms WHERE id = ?", [req.params.id], (err, room) => {
                if (room) {
                    db.run("INSERT INTO tasks (description, room_id, type) VALUES (?, ?, ?)",
                        [`Clean ${room.name}`, req.params.id, 'CLEANING']);
                }
            });
        }
        if (maintenanceStatus === 'OUT_OF_ORDER') {
            db.get("SELECT name FROM rooms WHERE id = ?", [req.params.id], (err, room) => {
                if (room) {
                    db.run("INSERT INTO tasks (description, room_id, type) VALUES (?, ?, ?)",
                        [`Maintenance for ${room.name}`, req.params.id, 'MAINTENANCE']);
                }
            });
        }

        res.json({ message: 'Room status updated' });
    });
});

// Create Room (Admin Only)
router.post('/', isAdmin, (req, res) => {
    const { name, type, price } = req.body;

    if (!price || price <= 0) {
        return res.status(400).json({ error: 'Price must be greater than 0' });
    }
    if (isNaN(price)) {
        return res.status(400).json({ error: 'Price must be a number' });
    }

    // Check if room name exists
    db.get('SELECT id FROM rooms WHERE name = ?', [name], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row) return res.status(409).json({ error: 'Room with this name already exists' });

        db.run('INSERT INTO rooms (name, type, price) VALUES (?, ?, ?)', [name, type, price], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ id: this.lastID, name, type, price });
        });
    });
});

// Delete Room (Admin Only)
router.delete('/:id', isAdmin, (req, res) => {
    db.run('DELETE FROM rooms WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Room deleted' });
    });
});

module.exports = router;
