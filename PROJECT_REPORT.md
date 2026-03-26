# Travel Booking System - Project Report

## Executive Summary
This report outlines the development of a comprehensive multi-modal travel booking platform. The system now facilitates searching, booking, and payment processing for **Flights**, **Trains**, and **Buses** within Tamil Nadu, replacing the legacy event-based architecture.

## 1. System Architecture
### Technology Stack
-   **Backend**: Node.js with Express.js
-   **Database**: SQLite (Relational Data Model)
-   **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+)
-   **Authentication**: Session-based auth with bcrypt password hashing

## 2. Database Schema Design (Full Structure)
The following schema is implemented in SQLite.

### 2.1 Users & Authentication
```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT
);
```

### 2.2 Transport Modes (Inventory)
**Table: flights**
*(Stores flight schedule and inventory)*
```sql
CREATE TABLE flights (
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
);
```

**Table: trains**
*(Stores train schedule and inventory)*
```sql
CREATE TABLE trains (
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
);
```

**Table: buses**
*(Stores bus schedule and inventory)*
```sql
CREATE TABLE buses (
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
);
```

### 2.3 Bookings & Payments
**Table: bookings**
*(Central booking ledger for all modes)*
```sql
CREATE TABLE bookings (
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
    trip_id TEXT,
    status TEXT DEFAULT 'pending', -- 'pending', 'confirmed', 'cancelled'
    passenger_name TEXT,
    passenger_age INTEGER,
    passenger_gender TEXT,
    passenger_id_type TEXT,
    passenger_id_number TEXT,
    created_at TEXT
);
```

**Table: payments**
*(Transaction history linked to bookings)*
```sql
CREATE TABLE payments (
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
);
```

### 2.4 Entity-Relationship Diagram
```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : makes
    USERS ||--o{ PAYMENTS : pays
    BOOKINGS ||--o| PAYMENTS : "paid via"

    USERS {
        int id PK
        string username
        string password
    }

    BOOKINGS {
        int id PK
        int user_id FK
        string mode
        string status
        string trip_id
        float price
        int quantity
    }

    PAYMENTS {
        int id PK
        int booking_id FK
        int user_id FK
        float amount
        string status
        string transaction_id
    }

    FLIGHTS {
        int id PK
        string flight_number
        string from_city
        string to_city
    }

    TRAINS {
        int id PK
        string train_number
        string from_city
        string to_city
    }

    BUSES {
        int id PK
        string operator
        string from_city
        string to_city
    }
```

### 2.5 Data Flow Diagram
```mermaid
graph TD
    User((User))

    subgraph "Travel Booking System"
        direction TB
        
        %% Processes
        SearchProcess[Search Service<br/>/api/search, /api/cities]
        AuthProcess[Authentication Service<br/>/api/login, /api/signup]
        BookingProcess[Booking Service<br/>/api/book]
        PaymentProcess[Payment Service<br/>/api/pay]
        HistoryProcess[Booking Management<br/>/api/bookings, /api/cancel]

        %% Data Stores & External
        SearchEngine[[Search Engine Logic]]
        DB_Users[(Database: Users)]
        DB_Bookings[(Database: Bookings)]
        DB_Payments[(Database: Payments)]
    end

    %% --- Relationships ---

    %% 1. Search Flow
    User -->|1. Enter Source/Dest/Date| SearchProcess
    SearchProcess -->|2. Query Availability| SearchEngine
    SearchEngine -->|3. Return Trip Options| SearchProcess
    SearchProcess -->|4. Display Results| User
    
    %% 2. Authentication Flow
    User -->|5. Sign Up / Login Details| AuthProcess
    AuthProcess -->|6. Validate/Store User| DB_Users
    DB_Users -->|7. User Record| AuthProcess
    AuthProcess -->|8. Session/Cookie| User

    %% 3. Booking Flow
    User -->|9. Select Trip & Details| BookingProcess
    BookingProcess -->|10. Store Booking (Pending)| DB_Bookings
    DB_Bookings -->|11. Confirmation| BookingProcess
    BookingProcess -->|12. Booking ID| User

    %% 4. Payment Flow
    User -->|13. Payment Info| PaymentProcess
    PaymentProcess -->|14. Fetch Booking| DB_Bookings
    PaymentProcess -->|15. Record Transaction| DB_Payments
    PaymentProcess -->|16. Update Booking Status (Confirmed)| DB_Bookings
    DB_Payments -->|17. Success| PaymentProcess
    PaymentProcess -->|18. Transaction Receipt| User

    %% 5. History & Cancellation
    User -->|19. Request History| HistoryProcess
    HistoryProcess -->|20. Query User Bookings| DB_Bookings
    DB_Bookings -->|21. Return List| HistoryProcess
    HistoryProcess -->|22. Show Bookings| User
    
    User -->|23. Request Cancellation| HistoryProcess
    HistoryProcess -->|24. Update Status (Cancelled)| DB_Bookings
    DB_Bookings -->|25. Confirm Update| HistoryProcess
    HistoryProcess -->|26. Cancellation Success| User
```

## 3. Backend Implementation
### API Endpoints
#### Booking Management
-   `POST /api/book`: Initializes a booking with `pending` status.
-   `POST /api/cancel`: Cancels an existing booking.
-   `GET /api/bookings`: Retrieves user's booking history.
-   `GET /api/pending-bookings`: Retrieves unpaid bookings.

#### Payment Processing
-   `POST /api/pay`:
    -   Validates booking existence and status.
    -   Records payment transaction.
    -   Updates booking status to `confirmed`.
    -   Returns a unique `transaction_id`.

#### Search Engine
-   `GET /api/search`: Dynamic search based on `source`, `destination`, `date`, and `mode`.
-   `GET /api/cities`: Provides autocomplete data for cities (airports/railway stations).

## 4. Frontend Implementation
### User Interface Enhancements
-   **Payment Gateway (`payment.html`)**: A dedicated, secure-looking page for processing payments with mock validation.
-   **My Bookings (`bookings.html`)**:
    -   **Status Badges**: Visual indicators for 'Pending', 'Confirmed', and 'Cancelled'.
    -   **Action Buttons**: 'Pay Now' for pending bookings, 'Cancel' for confirmed ones.
-   **Search Interface (`index.html`)**: Unified search bar for all modes of transport.

## 5. Future Scope
-   **Real-time Availability**: Integration with live GDS APIs.
-   **Seat Selection**: Interactive seat maps for buses/flights.
-   **Admin Dashboard**: For managing schedules and viewing revenue reports.
