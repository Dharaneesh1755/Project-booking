const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, '../database.sqlite');
const db = new sqlite3.Database(dbPath);

const OPERATORS = {
    flight: ['IndiGo', 'Air India', 'SpiceJet'],
    train: ['Southern Railway', 'Tejas Express', 'Shatabdi Exp', 'Vaigai Exp'],
    bus: ['TNSTC', 'KPN Travels', 'Parveen Travels', 'SRS Travels', 'IntrCity SmartBus']
};

const adminPassword = 'admin123';
const operatorPassword = 'operator123';

const adminHash = bcrypt.hashSync(adminPassword, 8);
const operatorHash = bcrypt.hashSync(operatorPassword, 8);

db.serialize(() => {
    console.log("Creating/Updating admin and operator accounts...");

    // 1. Create super-admin account
    db.run("INSERT OR REPLACE INTO users (username, password, role, service_type) VALUES (?, ?, ?, ?)",
        ['alltravels', adminHash, 'admin', 'all'],
        function(err) {
            if (err) console.error("Error creating super-admin:", err.message);
            else console.log("Super-admin 'alltravels' created/updated.");
        }
    );

    // 2. Create operator accounts
    const allOperators = [...OPERATORS.flight, ...OPERATORS.train, ...OPERATORS.bus];
    
    allOperators.forEach(op => {
        const username = op.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
        db.run("INSERT OR REPLACE INTO users (username, password, role, service_type) VALUES (?, ?, ?, ?)",
            [username, operatorHash, 'operator', op],
            function(err) {
                if (err) console.error(`Error creating operator ${op}:`, err.message);
                else console.log(`Operator account for '${op}' (${username}) created/updated.`);
            }
        );
    });
});

db.close();
