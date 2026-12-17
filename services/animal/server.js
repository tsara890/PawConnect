import { createLogger } from './logger.js';
import jwt from 'jsonwebtoken';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const app = express();
const { logRequest, remoteGet } = createLogger('animal');
app.use(logRequest);
// Allow cross-origin requests (frontend 3000 -> Animal Service 8001)
app.use(cors());
// Converst JSON request bodies -> JS objects you can get through req.body
app.use(express.json());

const mongoUrl = process.env.MONGO_URL || 'mongodb://localhost:27017';
const remoteUrl = process.env.REMOTE_URL || 'http://localhost:8005';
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

// Convert the MongoDB id to the public API id.
function publicRecord(record) {
    const result = record.toObject();
    result.id = result._id;
    delete result._id;
    return result;
}

// Check the input before Mongoose can convert values to another type
// Example: with Mongoose schema, 123 -> "123" could be a valid name
// Unexpected additional fields are silently discarded -> we want to reject the req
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

// Animals
const animalsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    name: { type: String, required: true },
    species: { type: String, required: true },
    breedId: { type: String, required: true },
    status: { type: String, required: true },
    description: { type: String, required: true },
}, { versionKey: false, collection: 'animals' });
const Animals = mongoose.model('Animals', animalsSchema);
const animalsFields = {"name": "string", "species": "string", "breedId": "string", "status": "string", "description": "string"};

app.get('/animals', async (req, res, next) => {
    try {
        const records = await Animals.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/animals/:id', async (req, res, next) => {
    try {
        const record = await Animals.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/animals', async (req, res, next) => {
    try {
        if (!validBody(req.body, animalsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Animals.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/animals/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, animalsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Animals.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/animals/:id', async (req, res, next) => {
    try {
        const record = await Animals.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Breeds
const breedsSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    name: { type: String, required: true },
    species: { type: String, required: true },
}, { versionKey: false, collection: 'breeds' });
const Breeds = mongoose.model('Breeds', breedsSchema);
const breedsFields = {"name": "string", "species": "string"};

app.get('/breeds', async (req, res, next) => {
    try {
        const records = await Breeds.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/breeds/:id', async (req, res, next) => {
    try {
        const record = await Breeds.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/breeds', async (req, res, next) => {
    try {
        if (!validBody(req.body, breedsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Breeds.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/breeds/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, breedsFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Breeds.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/breeds/:id', async (req, res, next) => {
    try {
        const record = await Breeds.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Call a service implemented by the other member.
app.get('/animals/:id/applications', async (req, res, next) => {
    try {
        const record = await Animals.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        const response = await remoteGet(req, `${remoteUrl}/applications`, '/applications');
        if (response.status === 401) return res.status(401).json(await response.json());
        if (response.status === 404) return res.status(404).json({ error: 'Related record not found' });
        if (!response.ok) return res.status(502).json({ error: 'Remote service unavailable' });
        const data = await response.json();
        res.json(data.filter(item => item.animalId === record._id));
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
    await mongoose.connect(mongoUrl, { dbName: 'animal', maxPoolSize: 5, serverSelectionTimeoutMS: 3000 });
    app.listen(8001, '0.0.0.0', () => {
        console.log('animal service started on 8001');
    });
}

start().catch(error => {
    console.error('Service error', error.name);
    process.exit(1);
});
