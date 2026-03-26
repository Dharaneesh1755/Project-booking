# Ticket Booking System - Presentation Abstraction

## Slide 1: Project Abstract

**Title:** Integrated Multi-Modal Travel Booking System for Tamil Nadu

**Summary:**
*   **Objective:** To develop a unified platform for searching and booking Flights, Trains, and Buses across Tamil Nadu.
*   **Problem Statement:** Travelers often need to visit multiple websites to book different modes of transport.
*   **Solution:** A single-window application ("Tamil Travels") that aggregates inventory and provides a seamless booking experience.
*   **Scope:** Covers all major cities in Tamil Nadu with simulated real-time checks for availability and pricing.

---

## Slide 2: Technical Abstraction (System Design)

**1. Unified Booking Model (Database Level)**
*   **Concept:** Polymorphic design to handle different transport modes uniformly.
*   **Implementation:** A single `bookings` table serves as the ledger for all trips.
*   **Key Field:** `mode` ('flight', 'train', 'bus') discriminates the type of trip.
*   **Benefit:** Simplifies history retrieval, payment processing, and cancellations (one logic for all modes).

**2. Service Layer Abstraction (API Level)**
*   **Concept:** The frontend is agnostic to the complexity of the underlying data sources.
*   **Implementation:** `GET /api/search` endpoint acts as a facade.
*   **Workflow:**
    *   Frontend sends: `{ source, destination, date }`
    *   Backend: Queries `flights`, `trains`, and `buses` tables in parallel.
    *   Response: Aggregated list of options sorted by time/price.

---

## Slide 3: Key Features & Capabilities

*   **Smart Search:** Autocomplete for cities and date validation.
*   **Secure Payments:** Integrated payment gateway simulation with transaction tracking.
*   **Booking Management:** Real-time status updates (Pending -> Confirmed -> Cancelled).
*   **Responsive UI:** Modern, clean interface designed for ease of use.

---

## Slide 4: System Diagrams (DFD)

**DFD Level 0: Context Diagram**

```mermaid
graph LR
    User[Passive Traveler] -- 1. Search & Book Request --> System((Travel Booking System))
    System -- 2. Ticket & Status --> User
    
    System -- 3. Payment Request --> PG[External Payment Gateway]
    PG -- 4. Transaction Confirmation --> System
```

**DFD Level 1: Process Decomposition**

```mermaid
graph TD
    %% Entities
    User[User]
    PG[Payment Gateway]
    
    %% Processes
    P1((1.0 Search))
    P2((2.0 Authenticate))
    P3((3.0 Book Ticket))
    P4((4.0 Process Payment))
    
    %% Data Stores
    D1[(Inventory DB)]
    D2[(Users DB)]
    D3[(Bookings DB)]
    
    %% Relationships
    User -- Search Criteria --> P1
    P1 <--> D1
    P1 -- Trip Options --> User
    
    User -- Login Creds --> P2
    P2 <--> D2
    P2 -- Session Token --> User
    
    User -- Selection --> P3
    P3 -- Check Auth --> P2
    P3 -- Create Record --> D3
    P3 -- Pending Details --> P4
    
    P4 -- Amount --> PG
    PG -- Success/Fail --> P4
    P4 -- Update Status --> D3
    P4 -- Receipt --> User
```

---

## Slide 5: Database Design (Data Dictionary)

### Table: Users
| Field Name | Constraints | Data Type (Size) | Description |
| :--- | :--- | :--- | :--- |
| `id` | PK, AUTOINCREMENT | INTEGER | Unique identifier for the user |
| `username` | UNIQUE, NOT NULL | TEXT (255) | User's login username |
| `password` | NOT NULL | TEXT (Hash) | Securely hashed password |

### Table: Bookings
| Field Name | Constraints | Data Type (Size) | Description |
| :--- | :--- | :--- | :--- |
| `id` | PK, AUTOINCREMENT | INTEGER | Unique booking reference number |
| `user_id` | FK (Ref Users) | INTEGER | ID of the user who made the booking |
| `mode` | NOT NULL | TEXT (20) | Transport mode ('flight', 'train', 'bus') |
| `trip_id` | NOT NULL | TEXT (50) | ID of the specific trip/schedule |
| `status` | DEFAULT 'pending' | TEXT (20) | Current state (pending/confirmed/cancelled) |
| `price` | NOT NULL | REAL | Total cost of the booking |
| `created_at` | - | TEXT (Datetime) | Timestamp of booking creation |

### Table: Payments
| Field Name | Constraints | Data Type (Size) | Description |
| :--- | :--- | :--- | :--- |
| `id` | PK, AUTOINCREMENT | INTEGER | Unique payment transaction ID |
| `booking_id` | FK (Ref Bookings)| INTEGER | Linked booking ID |
| `amount` | NOT NULL | REAL | Amount paid |
| `transaction_id`| UNIQUE | TEXT (100) | Gateway transaction reference |
| `status` | DEFAULT 'success' | TEXT (20) | Payment status |

### Table: Flights / Trains / Buses (Inventory)
*(Common structure for inventory tables)*
| Field Name | Constraints | Data Type (Size) | Description |
| :--- | :--- | :--- | :--- |
| `id` | PK, AUTOINCREMENT | INTEGER | Unique trip identifier |
| `from_city` | NOT NULL | TEXT (50) | Departure city source |
| `to_city` | NOT NULL | TEXT (50) | Arrival city destination |
| `dep_time` | NOT NULL | TEXT (Datetime) | Departure time |
| `price` | NOT NULL | REAL | Cost per ticket |
| `operator` | - | TEXT (100) | Name of the airline/operator |

