const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'backend/database.sqlite');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    console.log("Checking DB at", dbPath);

    db.all("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'", (err, rows) => {
        if (err) {
            console.error("Error checking tables:", err);
            return;
        }
        if (rows.length === 0) {
            console.log("Tasks table DOES NOT EXIST. Creating it now...");
            db.run(`CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                description TEXT,
                staff_id INTEGER,
                room_id INTEGER,
                type TEXT,
                status TEXT DEFAULT 'PENDING',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                completed_at TEXT,
                FOREIGN KEY(staff_id) REFERENCES users(id),
                FOREIGN KEY(room_id) REFERENCES rooms(id)
            )`, (err) => {
                if (err) console.error("Creation failed:", err);
                else console.log("Tasks table created successfully.");
            });
        } else {
            console.log("Tasks table EXISTS.");
            db.all("PRAGMA table_info(tasks)", (err, info) => {
                console.log("Schema:", info);
            });
        }
    });
});
