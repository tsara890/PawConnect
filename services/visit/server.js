import { createLogger } from './logger.js';
import jwt from 'jsonwebtoken';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const app = express();
const { logRequest, remoteGet } = createLogger('visit');
app.use(logRequest);
app.use(cors());
app.use(express.json());

const mongoUrl = process.env.MONGO_URL || 'mongodb://localhost:27017';
const remoteUrl = process.env.REMOTE_URL || 'http://localhost:8003';
const openapi = JSON.parse(readFileSync(new URL('./openapi.json', import.meta.url), 'utf8'));

app.get('/openapi.json', (req, res) => {
    res.json(openapi);
});

app.get('/health', async (req, res) => {
    try {
        await mongoose.connection.db.command({ ping: 1 });
        res.json({ status: 'ok' });
    } catch (error) {
        res.status(503).json({ error: 'Database unavailable' });
    }
});

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) throw new Error('JWT_SECRET is required');

function authenticate(req, res, next) {
    const header = req.get('Authorization') || '';
    if (!header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'JWT token required' });
    }
    try {
        req.user = jwt.verify(header.slice(7), jwtSecret, { algorithms: ['HS256'] });
        if (!req.user.sub || !req.user.name || !Number.isInteger(req.user.iat) || !Number.isInteger(req.user.exp)) {
            return res.status(401).json({ error: 'Invalid JWT token' });
        }
        next();
    } catch (error) {
        res.status(401).json({ error: error.name === 'TokenExpiredError' ? 'JWT token expired' : 'Invalid JWT token' });
    }
}

app.use(authenticate);

// Convert the MongoDB identifier to the public API identifier.
function publicRecord(record) {
    const result = record.toObject();
    result.id = result._id;
    delete result._id;
    return result;
}

// Check the input before Mongoose can convert values to another type.
function validBody(body, fields) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
    if (Object.keys(body).length !== Object.keys(fields).length) return false;
    for (const field of Object.keys(fields)) {
        if (fields[field] === 'integer') {
            if (!Number.isInteger(body[field])) return false;
        } else if (typeof body[field] !== 'string' || body[field].trim() === '') {
            return false;
        }
    }
    return true;
}

// Appointments
const appointmentsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    userId: { type: String, required: true },
    shelterId: { type: String, required: true },
    slotId: { type: String, required: true },
    status: { type: String, required: true },
}, { versionKey: false, collection: 'appointments' });
const Appointments = mongoose.model('Appointments', appointmentsSchema);
const appointmentsFields = {"userId": "string", "shelterId": "string", "slotId": "string", "status": "string"};

app.get('/appointments', async (req, res, next) => {
    try {
        const records = await Appointments.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/appointments/:id', async (req, res, next) => {
    try {
        const record = await Appointments.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/appointments', async (req, res, next) => {
    try {
        if (!validBody(req.body, appointmentsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Appointments.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/appointments/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, appointmentsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Appointments.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/appointments/:id', async (req, res, next) => {
    try {
        const record = await Appointments.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Slots
const slotsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    shelterId: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
}, { versionKey: false, collection: 'slots' });
const Slots = mongoose.model('Slots', slotsSchema);
const slotsFields = {"shelterId": "string", "date": "string", "time": "string"};

app.get('/slots', async (req, res, next) => {
    try {
        const records = await Slots.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/slots/:id', async (req, res, next) => {
    try {
        const record = await Slots.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/slots', async (req, res, next) => {
    try {
        if (!validBody(req.body, slotsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Slots.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/slots/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, slotsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Slots.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/slots/:id', async (req, res, next) => {
    try {
        const record = await Slots.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Call a service implemented by the other member.
app.get('/appointments/:id/shelter', async (req, res, next) => {
    try {
        const record = await Appointments.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        const response = await remoteGet(req, `${remoteUrl}/shelters/${encodeURIComponent(record.shelterId)}`, '/shelters/:id');
        if (response.status === 401) return res.status(401).json(await response.json());
        if (response.status === 404) return res.status(404).json({ error: 'Related record not found' });
        if (!response.ok) return res.status(502).json({ error: 'Remote service unavailable' });
        const data = await response.json();
        res.json(data);
    } catch (error) {
        res.status(502).json({ error: 'Could not load related data' });
    }
});

app.use((error, req, res, next) => {
    if (error.status === 400 || error.name === 'ValidationError') {
        return res.status(400).json({ error: 'Invalid input' });
    }
    console.error('Service error', error.name);
    res.status(500).json({ error: 'Server error' });
});

async function start() {
    await mongoose.connect(mongoUrl, { dbName: 'visit', maxPoolSize: 5, serverSelectionTimeoutMS: 3000 });
    app.listen(8006, '0.0.0.0', () => {
        console.log('visit service started on 8006');
    });
}

start().catch(error => {
    console.error('Service error', error.name);
    process.exit(1);
});
