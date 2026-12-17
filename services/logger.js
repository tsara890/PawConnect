import { randomUUID } from 'node:crypto';
import { openBroker, exchange, key } from './broker.js';

export function createLogger(serviceName) {
    let channel;
    async function connect() {
        try {
            const broker = await openBroker();
            channel = broker.channel;
            channel.on('return', () => console.error('Unroutable log'));
            channel.once('close', () => {
                channel = undefined;
                broker.connection.close().catch(() => {});
                setTimeout(connect, 3000);
            });
        } catch {
            console.error('RabbitMQ unavailable, retrying in 3s');
            setTimeout(connect, 3000);
        }
    }
    connect();

    function publish(req, message, statusCode, start, url, method = req.method) {
        const entry = {
            logId: randomUUID(), timestamp: new Date().toISOString(),
            level: statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO',
            url: url || req.route?.path || '/unknown',
            correlationId: req.correlationId, serviceName, message, method, statusCode,
            durationMs: Math.round(performance.now() - start)
        };
        try {
            if (!channel) throw new Error();
            channel.publish(exchange, key, Buffer.from(JSON.stringify(entry)),
                { persistent: true, mandatory: true, contentType: 'application/json' },
                error => {
                    if (error) console.error('Log not confirmed', entry.logId);
                });
        } catch {
            console.error('Log publish failed', entry.logId);
        }
    }

    function logRequest(req, res, next) {
        const start = performance.now();
        const id = req.get('X-Correlation-ID');
        req.correlationId = /^[\w:-]{1,128}$/.test(id || '') ? id : randomUUID();
        res.set('X-Correlation-ID', req.correlationId);
        if (req.path !== '/health') {
            res.once('finish', () => {
                const code = res.statusCode;
                const message = code === 401 ? 'Authentication failed'
                    : code === 400 ? 'Validation failed'
                    : code >= 500 ? 'Request failed' : 'HTTP request completed';
                publish(req, message, code, start);
            });
        }
        next();
    }

    async function remoteGet(req, url, route) {
        const start = performance.now();
        try {
            const response = await fetch(url, {
                headers: { Authorization: req.get('Authorization'), 'X-Correlation-ID': req.correlationId },
                signal: AbortSignal.timeout(3000)
            });
            publish(req, 'Remote GET', response.status, start, route, 'GET');
            return response;
        } catch (error) {
            publish(req, 'Remote GET failed', 502, start, route, 'GET');
            throw error;
        }
    }

    return { logRequest, remoteGet };
}
