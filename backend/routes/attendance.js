const express = require('express');
const db = require('../db');
const router = express.Router();

// Helper to get today's date in YYYY-MM-DD
const getToday = () => new Date().toISOString().split('T')[0];

// Get status for current user (Staff)
router.get('/status', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });

    const date = getToday();
    db.get("SELECT * FROM attendance WHERE user_id = ? AND date = ?", [req.session.userId, date], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || { status: 'ABSENT' });
    });
});

// Perform Action
router.post('/action', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });

    const { action } = req.body;
    const date = getToday();
    const now = new Date().toISOString();
    const userId = req.session.userId;

    // Check existing record
    db.get("SELECT * FROM attendance WHERE user_id = ? AND date = ?", [userId, date], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });

        if (action === 'clock_in') {
            if (row) return res.status(400).json({ error: 'Already clocked in today' });

            db.run("INSERT INTO attendance (user_id, date, clock_in, status) VALUES (?, ?, ?, 'WORKING')",
                [userId, date, now],
                (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: 'Clocked In', status: 'WORKING' });
                }
            );
        } else if (action === 'break_start') {
            if (!row || row.status !== 'WORKING') return res.status(400).json({ error: 'Must be working to take a break' });

            db.run("UPDATE attendance SET break_start = ?, status = 'ON_BREAK' WHERE id = ?", [now, row.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: 'Break Started', status: 'ON_BREAK' });
            });
        } else if (action === 'break_end') {
            if (!row || row.status !== 'ON_BREAK') return res.status(400).json({ error: 'Not on break' });

            db.run("UPDATE attendance SET break_end = ?, status = 'WORKING' WHERE id = ?", [now, row.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: 'Break Ended', status: 'WORKING' });
            });
        } else if (action === 'clock_out') {
            if (!row || (row.status !== 'WORKING' && row.status !== 'ON_BREAK')) return res.status(400).json({ error: 'Cannot clock out' });

            // Calculate hours
            const start = new Date(row.clock_in);
            const end = new Date(now);
            let durationMs = end - start;

            // Subtract break if exists
            if (row.break_start && row.break_end) {
                const bStart = new Date(row.break_start);
                const bEnd = new Date(row.break_end);
                durationMs -= (bEnd - bStart);
            } else if (row.status === 'ON_BREAK' && row.break_start) {
                // If clocking out while on break, count break until now
                const bStart = new Date(row.break_start);
                durationMs -= (end - bStart);
            }

            const totalHours = durationMs / (1000 * 60 * 60);

            // Fetch user wage
            db.get("SELECT wage FROM users WHERE id = ?", [userId], (err, user) => {
                const wage = user ? user.wage : 0;
                const earnings = totalHours * wage;

                db.run("UPDATE attendance SET clock_out = ?, status = 'COMPLETED', total_hours = ?, earnings = ? WHERE id = ?",
                    [now, totalHours, earnings, row.id],
                    (err) => {
                        if (err) return res.status(500).json({ error: err.message });
                        res.json({ message: 'Clocked Out', status: 'COMPLETED', total_hours: totalHours, earnings: earnings });
                    }
                );
            });
        } else {
            res.status(400).json({ error: 'Invalid action' });
        }
    });
});

// Admin Stats
router.get('/stats', (req, res) => {
    if (req.session.role !== 'super_admin' && req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }

    const { userId, date } = req.query;
    let query = `
        SELECT a.*, u.username, u.wage 
        FROM attendance a 
        JOIN users u ON a.user_id = u.id 
    `;
    let params = [];
    let conditions = [];

    if (userId) {
        conditions.push("a.user_id = ?");
        params.push(userId);
    }
    if (date) {
        conditions.push("a.date = ?");
        params.push(date);
    }

    if (conditions.length > 0) {
        query += " WHERE " + conditions.join(" AND ");
    }

    query += " ORDER BY a.date DESC";

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

module.exports = router;
