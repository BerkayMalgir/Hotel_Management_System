const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

const dbPath = path.resolve(__dirname, 'backend/database.sqlite');
const db = new sqlite3.Database(dbPath);

const logins = [
    { u: 'staff', p: 'staff123' },
    { u: 'john', p: 'john123' },
    { u: 'staf', p: 'staff123' } // Testing the typo hypothesis
];

db.serialize(() => {
    logins.forEach(creds => {
        db.get('SELECT * FROM users WHERE username = ?', [creds.u], (err, row) => {
            if (err) console.error(err);
            if (!row) {
                console.log(`User '${creds.u}': NOT FOUND`);
            } else {
                bcrypt.compare(creds.p, row.password, (err, res) => {
                    console.log(`User '${creds.u}' password '${creds.p}' match: ${res}`);
                });
            }
        });
    });
});
