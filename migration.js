const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

console.log("Running migration on", dbPath);

db.serialize(() => {
    const commands = [
        "ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'",
        "ALTER TABLE users ADD COLUMN service_type TEXT",
        "ALTER TABLE bookings ADD COLUMN refund_status TEXT DEFAULT 'none'",
        "ALTER TABLE bookings ADD COLUMN refund_amount REAL DEFAULT 0",
        "ALTER TABLE bookings ADD COLUMN refund_date TEXT"
    ];

    commands.forEach(cmd => {
        db.run(cmd, function(err) {
            if (err) {
                console.log("Column likely exists or error:", err.message);
            } else {
                console.log("Success executing:", cmd);
            }
        });
    });

    const hash = bcrypt.hashSync('admin', 8);
    db.run("INSERT INTO users (username, password, role, service_type) VALUES (?, ?, ?, ?)", 
        ['admin', hash, 'admin', 'all'], 
        function(err) {
            if (err) {
                console.log("Admin user insert error (likely exists):", err.message);
            } else {
                console.log("Admin user created successfully!");
            }
        }
    );
});
