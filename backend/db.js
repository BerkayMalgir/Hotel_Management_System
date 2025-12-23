const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database ' + dbPath + ': ' + err.message);
    } else {
        console.log('Connected to the SQLite database at: ' + dbPath);
        initDb();
    }
});

function initDb() {
    db.serialize(() => {
        // Users Table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT DEFAULT 'customer', -- 'super_admin', 'staff', 'customer'
            wage REAL DEFAULT 0
        )`);

        // Attempt to add 'wage' column if it doesn't exist (for migration)
        db.run("ALTER TABLE users ADD COLUMN wage REAL DEFAULT 0", (err) => {
            // Ignore error if column already exists
        });

        // Rooms Table
        db.run(`CREATE TABLE IF NOT EXISTS rooms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            type TEXT,
            price REAL,
            occupancyStatus TEXT DEFAULT 'AVAILABLE', -- AVAILABLE, OCCUPIED
            cleaningStatus TEXT DEFAULT 'CLEAN',      -- CLEAN, NEEDS_CLEANING
            maintenanceStatus TEXT DEFAULT 'OK'       -- OK, OUT_OF_ORDER
        )`);

        // Bookings Table
        db.run(`CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            room_id INTEGER,
            start_date TEXT,
            end_date TEXT,
            paymentStatus TEXT DEFAULT 'PENDING',     -- PENDING, PAID
            isCheckedIn INTEGER DEFAULT 0,            -- 0 = false, 1 = true
            isCheckedOut INTEGER DEFAULT 0,           -- 0 = false, 1 = true
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(room_id) REFERENCES rooms(id)
        )`);

        // Attendance Table
        db.run(`CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            date TEXT,  -- YYYY-MM-DD
            clock_in TEXT, -- ISO String
            clock_out TEXT, -- ISO String
            break_start TEXT, -- ISO String
            break_end TEXT, -- ISO String
            total_hours REAL DEFAULT 0,
            earnings REAL DEFAULT 0,
            status TEXT DEFAULT 'ABSENT', -- ABSENT, WORKING, ON_BREAK, COMPLETED
            FOREIGN KEY(user_id) REFERENCES users(id)
        )`);

        // Tasks Table
        db.run(`CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            description TEXT,
            staff_id INTEGER,
            room_id INTEGER,
            type TEXT,                -- CLEANING, MAINTENANCE, OTHER
            status TEXT DEFAULT 'PENDING', -- PENDING, COMPLETED, IN_PROGRESS
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            completed_at TEXT,
            FOREIGN KEY(staff_id) REFERENCES users(id),
            FOREIGN KEY(room_id) REFERENCES rooms(id)
        )`);

        // Seed Users
        const saltRounds = 10;
        const users = [
            { user: 'admin', pass: 'admin123', role: 'super_admin', wage: 0 },
            { user: 'staff', pass: 'staff123', role: 'staff', wage: 15.0 }, // Example wage
            { user: 'john', pass: 'john123', role: 'customer', wage: 0 }
        ];

        users.forEach(u => {
            db.get("SELECT * FROM users WHERE username = ?", [u.user], (err, row) => {
                if (!row) {
                    bcrypt.hash(u.pass, saltRounds, (err, hash) => {
                        if (err) return console.error(err);
                        db.run("INSERT INTO users (username, password, role, wage) VALUES (?, ?, ?, ?)", [u.user, hash, u.role, u.wage], (err) => {
                            if (err) console.error(err);
                            else console.log(`Seeded user: ${u.user} (${u.role})`);
                        });
                    });
                }
            });
        });

        // Seed Rooms
        db.get("SELECT count(*) as count FROM rooms", (err, row) => {
            if (row && row.count === 0) {
                const rooms = [
                    { name: 'Room 101', type: 'Single', price: 50 },
                    { name: 'Room 102', type: 'Double', price: 80 },
                    { name: 'Room 201', type: 'Suite', price: 150 },
                    { name: 'Room 202', type: 'Suite', price: 160 },
                    { name: 'Room 303', type: 'Single', price: 55 },
                ];
                const stmt = db.prepare("INSERT INTO rooms (name, type, price) VALUES (?, ?, ?)");
                rooms.forEach(room => {
                    stmt.run(room.name, room.type, room.price);
                });
                stmt.finalize();
                console.log("Seeded initial rooms");
            }
        });
    });
}

module.exports = db;
