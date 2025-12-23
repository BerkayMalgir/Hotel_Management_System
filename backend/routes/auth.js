const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const router = express.Router();

// Register (Customer by default)
router.post('/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    bcrypt.hash(password, 10, (err, hash) => {
        if (err) return res.status(500).json({ error: 'Encryption error' });

        db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [username, hash, 'customer'], function (err) {
            if (err) {
                console.error("Registration DB Error:", err); // ADDED LOG
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: 'Username already exists' });
                }
                return res.status(500).json({ error: 'Database error: ' + err.message });
            }
            res.status(201).json({ message: 'User created', userId: this.lastID });
        });
    });
});

// Register Staff (Super Admin Only)
router.post('/staff', (req, res) => {
    if (req.session.role !== 'super_admin' && req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Super Admin access required' });
    }

    const { username, password, wage } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    bcrypt.hash(password, 10, (err, hash) => {
        if (err) return res.status(500).json({ error: 'Encryption error' });

        db.run('INSERT INTO users (username, password, role, wage) VALUES (?, ?, ?, ?)', [username, hash, 'staff', wage || 0], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ message: 'Staff created' });
        });
    });
});

// List Users (Admin Only)
router.get('/users', (req, res) => {
    if (req.session.role !== 'super_admin' && req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }

    const roleArg = req.query.role;
    let query = "SELECT id, username, role, wage FROM users";
    let params = [];

    if (roleArg) {
        query += " WHERE role = ?";
        params.push(roleArg);
    }

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Delete User (Admin Only)
router.delete('/users/:id', (req, res) => {
    if (req.session.role !== 'super_admin' && req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }

    const id = req.params.id;
    // Prevent deleting self
    if (parseInt(id) === req.session.userId) {
        return res.status(400).json({ error: 'Cannot delete yourself' });
    }

    db.run("DELETE FROM users WHERE id = ?", [id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'User deleted' });
    });
});

// Update User (Admin Only)
router.put('/users/:id', (req, res) => {
    if (req.session.role !== 'super_admin' && req.session.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }

    const id = req.params.id;
    const { username, wage, password } = req.body;

    let updates = [];
    let params = [];

    if (username) {
        updates.push("username = ?");
        params.push(username);
    }
    if (wage !== undefined) { // Check for undefined to allow 0 or null wage
        updates.push("wage = ?");
        params.push(wage);
    }

    if (password) {
        bcrypt.hash(password, 10, (err, hash) => {
            if (err) return res.status(500).json({ error: 'Encryption error' });

            let sql = `UPDATE users SET ${updates.length ? updates.join(', ') + ', ' : ''} password = ? WHERE id = ?`;
            let finalParams = [...params, hash, id];

            db.run(sql, finalParams, function (err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(400).json({ error: 'Username already exists' });
                    }
                    return res.status(500).json({ error: err.message });
                }
                if (this.changes === 0) {
                    return res.status(404).json({ error: 'User not found or no changes made' });
                }
                res.json({ message: 'User updated' });
            });
        });
        return; // Exit after handling password update
    }

    // If no password change
    if (updates.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
    }

    let sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;
    params.push(id);

    db.run(sql, params, function (err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(400).json({ error: 'Username already exists' });
            }
            return res.status(500).json({ error: err.message });
        }
        if (this.changes === 0) {
            return res.status(404).json({ error: 'User not found or no changes made' });
        }
        res.json({ message: 'User updated' });
    });
});

// Login
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
        if (err || !user) return res.status(401).json({ error: 'Invalid credentials' });

        bcrypt.compare(password, user.password, (err, match) => {
            if (match) {
                req.session.userId = user.id;
                req.session.username = user.username;
                req.session.role = user.role;
                res.json({ message: 'Login successful', role: user.role });
            } else {
                res.status(401).json({ error: 'Invalid credentials' });
            }
        });
    });
});

// Logout
router.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ message: 'Logged out' });
});

// Me (Check Session)
router.get('/me', (req, res) => {
    if (req.session.userId) {
        res.json({ loggedIn: true, username: req.session.username, role: req.session.role });
    } else {
        res.json({ loggedIn: false });
    }
});

module.exports = router;
