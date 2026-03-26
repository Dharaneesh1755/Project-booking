const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, '../database.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database ' + dbPath, err.message);
    } else {
        console.log('Connected to the SQLite database.');
    }
});

db.serialize(() => {
    // Users table
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT DEFAULT 'user',
            service_type TEXT DEFAULT 'all'
        )
    `);

    // Bookings table - Flexible schema for any trip type
    // db.run("DROP TABLE IF EXISTS bookings"); // Commented out to prevent data loss on restart, but beneficial for dev
    db.run(`
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            mode TEXT,
            operator TEXT,
            from_city TEXT,
            to_city TEXT,
            dep_time TEXT,
            arr_time TEXT,
            price REAL,
            quantity INTEGER,
            seat_numbers TEXT,
            trip_id TEXT,
            status TEXT DEFAULT 'pending',
            passenger_name TEXT,
            passenger_age INTEGER,
            passenger_gender TEXT,
            passenger_id_type TEXT,
            passenger_id_number TEXT,
            created_at TEXT
        )
    `);

    // Safely add seat_numbers column if it doesn't exist in older DBs
    db.run("ALTER TABLE bookings ADD COLUMN seat_numbers TEXT", (err) => {});
    db.run("ALTER TABLE bookings ADD COLUMN refund_status TEXT DEFAULT 'none'", (err) => {});
    db.run("ALTER TABLE bookings ADD COLUMN refund_amount REAL", (err) => {});
    db.run("ALTER TABLE bookings ADD COLUMN refund_requested_date TEXT", (err) => {});
    db.run("ALTER TABLE bookings ADD COLUMN refund_processing_date TEXT", (err) => {});
    db.run("ALTER TABLE bookings ADD COLUMN refund_completed_date TEXT", (err) => {});
    
    // Safely add role columns to users
    db.run("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'", (err) => {});
    db.run("ALTER TABLE users ADD COLUMN service_type TEXT DEFAULT 'all'", (err) => {});

    // Payments table
    db.run(`
        CREATE TABLE IF NOT EXISTS payments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            booking_id INTEGER,
            user_id INTEGER,
            amount REAL,
            payment_method TEXT,
            transaction_id TEXT,
            status TEXT DEFAULT 'success',
            created_at TEXT,
            FOREIGN KEY(booking_id) REFERENCES bookings(id),
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    `);

    // Flights table
    db.run(`
        CREATE TABLE IF NOT EXISTS flights (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            flight_number TEXT,
            operator TEXT,
            from_city TEXT,
            to_city TEXT,
            dep_time TEXT,
            arr_time TEXT,
            duration TEXT,
            price REAL,
            seats_available INTEGER
        )
    `);

    // Trains table
    db.run(`
        CREATE TABLE IF NOT EXISTS trains (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            train_number TEXT,
            operator TEXT,
            from_city TEXT,
            to_city TEXT,
            dep_time TEXT,
            arr_time TEXT,
            duration TEXT,
            price REAL,
            seats_available INTEGER
        )
    `);

    // Buses table
    db.run(`
        CREATE TABLE IF NOT EXISTS buses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            operator TEXT,
            bus_type TEXT,
            from_city TEXT,
            to_city TEXT,
            dep_time TEXT,
            arr_time TEXT,
            duration TEXT,
            price REAL,
            seats_available INTEGER
        )
    `);

    // Drop old events table if it exists to clean up
    db.run("DROP TABLE IF EXISTS events");

    // Ensure admin user exists
    db.get("SELECT id FROM users WHERE username = 'admin'", (err, row) => {
        if (!row) {
            const bcrypt = require('bcryptjs');
            const hash = bcrypt.hashSync('admin', 8);
            db.run("INSERT INTO users (username, password, role) VALUES (?, ?, 'admin')", ['admin', hash]);
        }
    });

    console.log("Database initialized successfully!");
});

module.exports = db;