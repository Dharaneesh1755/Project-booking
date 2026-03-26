const cities = require('../data/tn_cities');

function getDistance(city1, city2) {
    const R = 6371; // Radius of the earth in km
    const dLat = deg2rad(city2.lat - city1.lat);
    const dLon = deg2rad(city2.lon - city1.lon);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(deg2rad(city1.lat)) * Math.cos(deg2rad(city2.lat)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c; // Distance in km
    return d;
}

function deg2rad(deg) {
    return deg * (Math.PI / 180);
}

const OPERATORS = {
    flight: ['IndiGo', 'Air India', 'SpiceJet'],
    train: ['Southern Railway', 'Tejas Express', 'Shatabdi Exp', 'Vaigai Exp'],
    bus: ['TNSTC', 'KPN Travels', 'Parveen Travels', 'SRS Travels', 'IntrCity SmartBus']
};

class SearchEngine {
    constructor() {
        this.cities = cities;
    }

    getCities() {
        return this.cities;
    }

    search(fromCode, toCode, date, mode) {
        const fromCity = this.cities.find(c => c.code === fromCode);
        const toCity = this.cities.find(c => c.code === toCode);

        if (!fromCity || !toCity) return [];

        const distance = getDistance(fromCity, toCity);
        const results = [];

        if (mode === 'flight' && fromCity.airport && toCity.airport) {
            results.push(...this.generateFlights(fromCity, toCity, distance, date));
        }

        if (mode === 'train' && fromCity.train && toCity.train) {
            results.push(...this.generateTrains(fromCity, toCity, distance, date));
        }

        if (mode === 'bus' && fromCity.bus && toCity.bus) {
            results.push(...this.generateBuses(fromCity, toCity, distance, date));
        }

        return results;
    }

    generateFlights(from, to, dist, date) {
        const results = [];
        const baseSpeed = 800; // km/h
        const basePrice = 2500 + (dist * 4); // Basic pricing model

        // Generate 3-5 flights
        const count = 3 + Math.floor(Math.random() * 3);

        for (let i = 0; i < count; i++) {
            const op = OPERATORS.flight[Math.floor(Math.random() * OPERATORS.flight.length)];
            const durationHrs = (dist / baseSpeed) + 0.75; // +45 mins for takeoff/landing
            const depHour = 6 + Math.floor(Math.random() * 14); // 6 AM to 8 PM
            const depMin = [0, 15, 30, 45][Math.floor(Math.random() * 4)];

            const depDate = new Date(date);
            depDate.setHours(depHour, depMin);

            const arrDate = new Date(depDate.getTime() + durationHrs * 60 * 60 * 1000);

            results.push({
                id: `FL-${from.code}-${to.code}-${Math.floor(Math.random() * 1000)}`,
                mode: 'flight',
                operator: op,
                number: `${op.substring(0, 2).toUpperCase()}-${100 + Math.floor(Math.random() * 900)}`,
                from: from.name,
                to: to.name,
                depTime: depDate.toISOString(),
                arrTime: arrDate.toISOString(),
                duration: `${Math.floor(durationHrs)}h ${Math.round((durationHrs % 1) * 60)}m`,
                price: Math.round(basePrice * (0.8 + Math.random() * 0.4)),
                seats: 20 + Math.floor(Math.random() * 100),
                availableClasses: ['Economy', 'Business', 'First Class']
            });
        }
        return results;
    }

    generateTrains(from, to, dist, date) {
        const results = [];
        const baseSpeed = 70; // km/h
        const basePrice = 150 + (dist * 1.5);

        const count = 2 + Math.floor(Math.random() * 3);

        for (let i = 0; i < count; i++) {
            const op = OPERATORS.train[Math.floor(Math.random() * OPERATORS.train.length)];
            const durationHrs = dist / baseSpeed;
            const depHour = 5 + Math.floor(Math.random() * 16);

            const depDate = new Date(date);
            depDate.setHours(depHour, Math.random() > 0.5 ? 0 : 30);

            const arrDate = new Date(depDate.getTime() + durationHrs * 60 * 60 * 1000);

            results.push({
                id: `TR-${from.code}-${to.code}-${Math.floor(Math.random() * 1000)}`,
                mode: 'train',
                operator: op,
                number: `${12000 + Math.floor(Math.random() * 5000)}`,
                from: from.name,
                to: to.name,
                depTime: depDate.toISOString(),
                arrTime: arrDate.toISOString(),
                duration: `${Math.floor(durationHrs)}h ${Math.round((durationHrs % 1) * 60)}m`,
                price: Math.round(basePrice * (0.9 + Math.random() * 0.3)),
                seats: 50 + Math.floor(Math.random() * 200)
            });
        }
        return results;
    }

    generateBuses(from, to, dist, date) {
        const results = [];
        const baseSpeed = 50; // km/h
        const basePrice = 300 + (dist * 2);

        const count = 4 + Math.floor(Math.random() * 4);

        for (let i = 0; i < count; i++) {
            const op = OPERATORS.bus[Math.floor(Math.random() * OPERATORS.bus.length)];
            const type = Math.random() > 0.5 ? 'A/C Sleeper' : 'Non-A/C Seater';
            const durationHrs = dist / baseSpeed;
            const depHour = 18 + Math.floor(Math.random() * 6); // Night buses mostly

            const depDate = new Date(date);
            depDate.setHours(depHour % 24, [0, 15, 30, 45][Math.floor(Math.random() * 4)]);

            const arrDate = new Date(depDate.getTime() + durationHrs * 60 * 60 * 1000);

            results.push({
                id: `BS-${from.code}-${to.code}-${Math.floor(Math.random() * 1000)}`,
                mode: 'bus',
                operator: op,
                type: type,
                from: from.name,
                to: to.name,
                depTime: depDate.toISOString(),
                arrTime: arrDate.toISOString(),
                duration: `${Math.floor(durationHrs)}h ${Math.round((durationHrs % 1) * 60)}m`,
                price: Math.round(basePrice * (type.includes('A/C') ? 1.5 : 1)),
                seats: 10 + Math.floor(Math.random() * 30)
            });
        }
        return results;
    }
}

module.exports = new SearchEngine();
