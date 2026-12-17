import { createLogger } from './logger.js';
import jwt from 'jsonwebtoken';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const app = express();
const { logRequest, remoteGet } = createLogger('user');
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

// Login uses a configured staff account, separate from managed user records.
app.post('/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!process.env.LOGIN_EMAIL || !process.env.LOGIN_PASSWORD ||
        email !== process.env.LOGIN_EMAIL || password !== process.env.LOGIN_PASSWORD) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = jwt.sign({ sub: email, name: process.env.LOGIN_NAME || 'Staff' },
        jwtSecret, { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '1h' });
    res.json({ token });
});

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

// Users
const usersSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    name: { type: String, required: true },
    email: { type: String, required: true },
}, { versionKey: false, collection: 'users' });
const Users = mongoose.model('Users', usersSchema);
const usersFields = {"name": "string", "email": "string"};

app.get('/users', async (req, res, next) => {
    try {
        const records = await Users.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/users/:id', async (req, res, next) => {
    try {
        const record = await Users.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/users', async (req, res, next) => {
    try {
        if (!validBody(req.body, usersFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Users.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/users/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, usersFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Users.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/users/:id', async (req, res, next) => {
    try {
        const record = await Users.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Preferences
const preferencesSchema = new mongoose.Schema({
    _id: { type: String, default: randomUUID },
    userId: { type: String, required: true },
    shelterId: { type: String, required: true },
    species: { type: String, required: true },
}, { versionKey: false, collection: 'preferences' });
const Preferences = mongoose.model('Preferences', preferencesSchema);
const preferencesFields = {"userId": "string", "shelterId": "string", "species": "string"};

app.get('/preferences', async (req, res, next) => {
    try {
        const records = await Preferences.find();
        res.json(records.map(publicRecord));
    } catch (error) {
        next(error);
    }
});

app.get('/preferences/:id', async (req, res, next) => {
    try {
        const record = await Preferences.findById(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.post('/preferences', async (req, res, next) => {
    try {
        if (!validBody(req.body, preferencesFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Preferences.create(req.body);
        res.status(201).json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.put('/preferences/:id', async (req, res, next) => {
    try {
        if (!validBody(req.body, preferencesFields)) {
            return res.status(400).json({ error: 'Invalid fields' });
        }
        const record = await Preferences.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.json(publicRecord(record));
    } catch (error) {
        next(error);
    }
});

app.delete('/preferences/:id', async (req, res, next) => {
    try {
        const record = await Preferences.findByIdAndDelete(req.params.id);
        if (!record) return res.status(404).json({ error: 'Record not found' });
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

// Call a service implemented by the other member.
app.get('/preferences/:id/shelter', async (req, res, next) => {
    try {
        const record = await Preferences.findById(req.params.id);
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
    await mongoose.connect(mongoUrl, { dbName: 'user', maxPoolSize: 5, serverSelectionTimeoutMS: 3000 });
    app.listen(8004, '0.0.0.0', () => {
        console.log('user service started on 8004');
    });
}

start().catch(error => {
    console.error('Service error', error.name);
    process.exit(1);
});
