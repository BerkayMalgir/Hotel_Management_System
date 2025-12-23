const express = require('express');
const router = express.Router();
const db = require('../db');

// Middleware to check if user is admin or super_admin
const isAdmin = (req, res, next) => {
    if (req.session && (req.session.role === 'admin' || req.session.role === 'super_admin')) {
        next();
    } else {
        res.status(403).json({ error: 'Unauthorized' });
    }
};

// Middleware to check if user is logged in
const isLoggedIn = (req, res, next) => {
    if (req.session && req.session.userId) {
        next();
    } else {
        res.status(401).json({ error: 'Not logged in' });
    }
};

// GET all tasks (with optional filters)
router.get('/', isLoggedIn, (req, res) => {
    const { staff_id, status } = req.query;
    let query = `
        SELECT t.*, 
               u.username as staff_name, 
               r.name as room_name 
        FROM tasks t
        LEFT JOIN users u ON t.staff_id = u.id
        LEFT JOIN rooms r ON t.room_id = r.id
        WHERE 1=1
    `;
    const params = [];

    // Filter by staff if provided (or if user is staff)
    if (req.session.role === 'staff') {
        // Staff can only see their own tasks
        query += ' AND t.staff_id = ?';
        params.push(req.session.userId);
    } else if (staff_id) {
        // Admin can filter by staff
        query += ' AND t.staff_id = ?';
        params.push(staff_id);
    }

    if (status) {
        query += ' AND t.status = ?';
        params.push(status);
    }

    query += ' ORDER BY t.created_at DESC';

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// POST Create new task (Admin only)
router.post('/', isAdmin, (req, res) => {
    const { description, staff_id, room_id, type } = req.body;

    if (!description || !staff_id || !type) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    db.run("INSERT INTO tasks (description, staff_id, room_id, type) VALUES (?, ?, ?, ?)",
        [description, staff_id, room_id || null, type],
        function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ id: this.lastID, message: 'Task created successfully' });
        }
    );
});

// PATCH Update task status or details (Staff: Status only, Admin: Any)
router.patch('/:id', isLoggedIn, (req, res) => {
    const { status, staff_id, description, type } = req.body;
    const taskId = req.params.id;
    const userId = req.session.userId;
    const userRole = req.session.role;

    // Staff can only update Status
    if (userRole === 'staff') {
        if (status && !['PENDING', 'IN_PROGRESS', 'COMPLETED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        // Staff cannot update other fields
        if (staff_id !== undefined || description !== undefined || type !== undefined) {
            return res.status(403).json({ error: 'Staff can only update task status' });
        }
        if (!status) {
            return res.status(400).json({ error: 'No status provided for staff update' });
        }

        db.get("SELECT staff_id FROM tasks WHERE id = ?", [taskId], (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!row) return res.status(404).json({ error: 'Task not found' });

            if (row.staff_id !== userId) {
                return res.status(403).json({ error: 'Unauthorized' });
            }

            // Perform update (Status only)
            updateTask(taskId, { status }, res);
        });
    } else {
        // Admin can update anything. 
        // If staff_id provided, we update it (Assignment). 
        // If status provided, we update it.
        const updates = {};
        if (status) {
            if (!['PENDING', 'IN_PROGRESS', 'COMPLETED'].includes(status)) {
                return res.status(400).json({ error: 'Invalid status' });
            }
            updates.status = status;
        }
        if (staff_id !== undefined) updates.staff_id = staff_id;
        if (description) updates.description = description;
        if (type) updates.type = type;

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
        }

        updateTask(taskId, updates, res);
    }
});

function updateTask(id, fields, res) {
    let query = "UPDATE tasks SET ";
    const params = [];
    const keys = Object.keys(fields);

    keys.forEach((key, index) => {
        query += `${key} = ?`;
        params.push(fields[key]);
        if (index < keys.length - 1) query += ", ";
    });

    if (fields.status === 'COMPLETED') {
        query += ", completed_at = CURRENT_TIMESTAMP";
    }

    query += " WHERE id = ?";
    params.push(id);

    db.run(query, params, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Task updated successfully' });
    });
}

// DELETE Task (Admin only)
router.delete('/:id', isAdmin, (req, res) => {
    db.run("DELETE FROM tasks WHERE id = ?", [req.params.id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Task deleted' });
    });
});

module.exports = router;
