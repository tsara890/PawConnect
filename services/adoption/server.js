import { createLogger } from './logger.js';
import jwt from 'jsonwebtoken';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const app = express();
const { logRequest, remoteGet } = createLogger('adoption');
app.use(logRequest);
app.use(cors());
app.use(express.json());

const mongoUrl = process.env.MONGO_URL || 'mongodb://localhost:27017';
const remoteUrl = process.env.REMOTE_URL || 'http://localhost:8001';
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

// Applications
const applicationsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    animalId: { type: String, required: true },
    userId: { type: String, required: true },
    status: { type: String, required: true },
    reason: { type: String, required: true },
}, { versionKey: false, collection: 'applications' });
const Applications = mongoose.model('Applications', applicationsSchema);
const applicationsFields = {"animalId": "string", "userId": "string", "status": "string", "reason": "string"};

app.get('/applications', async (req, res, next) => {
    try {
        const records = await Applications.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/applications/:id', async (req, res, next) => {
    try {
        const record = await Applications.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/applications', async (req, res, next) => {
    try {
        if (!validBody(req.body, applicationsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Applications.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/applications/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, applicationsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Applications.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/applications/:id', async (req, res, next) => {
    try {
        const record = await Applications.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Adoptions
const adoptionsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    applicationId: { type: String, required: true },
    animalId: { type: String, required: true },
    date: { type: String, required: true },
}, { versionKey: false, collection: 'adoptions' });
const Adoptions = mongoose.model('Adoptions', adoptionsSchema);
const adoptionsFields = {"applicationId": "string", "animalId": "string", "date": "string"};

app.get('/adoptions', async (req, res, next) => {
    try {
        const records = await Adoptions.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/adoptions/:id', async (req, res, next) => {
    try {
        const record = await Adoptions.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/adoptions', async (req, res, next) => {
    try {
        if (!validBody(req.body, adoptionsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Adoptions.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/adoptions/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, adoptionsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Adoptions.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/adoptions/:id', async (req, res, next) => {
    try {
        const record = await Adoptions.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Call a service implemented by the other member.
app.get('/applications/:id/animal', async (req, res, next) => {
    try {
        const record = await Applications.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        const response = await remoteGet(req, `${remoteUrl}/animals/${encodeURIComponent(record.animalId)}`, '/animals/:id');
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
    await mongoose.connect(mongoUrl, { dbName: 'adoption', maxPoolSize: 5, serverSelectionTimeoutMS: 3000 });
    app.listen(8005, '0.0.0.0', () => {
        console.log('adoption service started on 8005');
    });
}

start().catch(error => {
    console.error('Service error', error.name);
    process.exit(1);
});
