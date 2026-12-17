import { openBroker, queue } from './broker.js';
import jwt from 'jsonwebtoken';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';

const app = express();
app.use((req, res, next) => {
    res.on('finish', () => {
        if (req.path !== '/health') console.log(req.method, req.route?.path || '/', res.statusCode);
    });
    next();
});
app.use(cors());
app.use(express.json());

const mongoUrl = process.env.MONGO_URL || 'mongodb://localhost:27017';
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

const Log = mongoose.model('Log', new mongoose.Schema({
    logId: { type: String, required: true, unique: true },
    timestamp: { type: Date, required: true },
    importedAt: { type: Date, default: Date.now, index: true },
    level: { type: String, enum: ['INFO', 'WARN', 'ERROR'], required: true },
    url: String, correlationId: String, serviceName: String, message: String,
    method: String, statusCode: Number, durationMs: Number
}, { versionKey: false }));

let importing = false;
app.post('/logs', async (req, res) => {
    if (importing) return res.status(409).json({ error: 'Import in progress' });
    importing = true;
    let connection;
    let imported = 0;
    try {
        const broker = await openBroker();
        connection = broker.connection;
        const { channel } = broker;
        const { messageCount } = await channel.checkQueue(queue);
        for (let i = 0; i < messageCount; i++) {
            const delivery = await channel.get(queue, { noAck: false });
            if (!delivery) break;
            try {
                const data = JSON.parse(delivery.content.toString());
                const record = new Log({ ...data, _id: undefined, importedAt: new Date() });
                await record.validate();
                const result = await Log.updateOne({ logId: record.logId },
                    { $setOnInsert: record.toObject() }, { upsert: true });
                imported += result.upsertedCount;
            } catch (error) {
                channel.nack(delivery, false, true);
                throw error;
            }
            channel.ack(delivery);
        }
        await connection.close();
        connection = undefined;
        res.json({ imported });
    } catch (error) {
        console.error('Import failed', error.name);
        res.status(503).json({ error: 'Import interrupted', imported });
    } finally {
        if (connection) await connection.close().catch(() => {});
        importing = false;
    }
});

function utcDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value) ? day : null;
}

app.get('/logs/:datumOd/:datumDo', async (req, res, next) => {
    const from = utcDay(req.params.datumOd);
    const end = utcDay(req.params.datumDo);
    if (!from || !end || from > end) return res.status(400).json({ error: 'Invalid date range' });
    end.setUTCDate(end.getUTCDate() + 1);
    try {
        res.json(await Log.find({ importedAt: { $gte: from, $lt: end } }, '-_id')
            .sort({ importedAt: 1, _id: 1 }).lean());
    } catch (error) {
        next(error);
    }
});

app.delete('/logs', async (req, res, next) => {
    try {
        const result = await Log.deleteMany({});
        res.json({ deleted: result.deletedCount });
    } catch (error) {
        next(error);
    }
});

app.use((error, req, res, next) => {
    console.error('Logging service error', error.name);
    res.status(error.status || 500).json({ error: 'Request failed' });
});

await mongoose.connect(mongoUrl, { dbName: 'logging', maxPoolSize: 5, serverSelectionTimeoutMS: 3000 });
await Log.init();
app.listen(8007, '0.0.0.0', () => console.log('Logging service started on 8007'));
