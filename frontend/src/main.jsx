import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { services } from './config';
import './style.css';

function api(service) {
    return `http://${window.location.hostname}:${service.port}`;
}

let token = '';

async function request(url, options = {}) {
    const headers = { ...options.headers, Authorization: `Bearer ${token}` };
    const response = await fetch(url, { ...options, headers });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.dispatchEvent(new CustomEvent('auth-error', { detail: body.error || 'Authentication failed' }));
        }
        throw new Error(body.error || `Request failed (${response.status})`);
    }
    if (response.status === 204) return null;
    return response.json();
}

function ResourcePage({ service, resource }) {
    const [records, setRecords] = useState([]);
    const [values, setValues] = useState({});
    const [choices, setChoices] = useState({});
    const [editing, setEditing] = useState(null);
    const [related, setRelated] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const url = `${api(service)}/${resource.name}`;

    function clearForm() {
        const empty = {};
        for (const field of resource.fields) empty[field.name] = '';
        setValues(empty);
        setEditing(null);
    }

    async function load() {
        setError('');
        try {
            setRecords(await request(url));
            const options = {};
            for (const field of resource.fields) {
                if (field.relation) {
                    const [serviceName, resourceName] = field.relation.split('/');
                    const source = services.find(item => item.name === serviceName);
                    options[field.name] = await request(`${api(source)}/${resourceName}`);
                }
            }
            setChoices(options);
        } catch (error) {
            setError(error.message);
        }
    }

    useEffect(() => {
        clearForm();
        load();
    }, []);

    async function save(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        setMessage('');
        const body = {};
        for (const field of resource.fields) {
            body[field.name] = field.type === 'integer' ? Number(values[field.name]) : values[field.name];
        }
        try {
            await request(editing ? `${url}/${editing}` : url, {
                method: editing ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            setMessage(editing ? 'Record updated.' : 'Record created.');
            clearForm();
            setRelated(null);
            await load();
        } catch (error) { setError(error.message); }
        finally { setBusy(false); }
    }

    async function edit(id) {
        try {
            const record = await request(`${url}/${id}`);
            setValues(record);
            setEditing(id);
            setError('');
            setMessage('');
        } catch (error) { setError(error.message); }
    }

    async function remove(id) {
        if (!window.confirm('Delete this record?')) return;
        setBusy(true);
        try {
            await request(`${url}/${id}`, { method: 'DELETE' });
            if (editing === id) clearForm();
            setRelated(null);
            setMessage('Record deleted.');
            await load();
        } catch (error) { setError(error.message); }
        finally { setBusy(false); }
    }

    async function showRelated(id) {
        setError('');
        setRelated(null);
        try {
            const data = await request(`${url}/${id}/${resource.related}`);
            setRelated(data);
        } catch (error) { setError(error.message); }
    }

    function fieldLabel(name) {
        return name.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
    }

    function recordLabel(record) {
        return record.name || record.description || record.reason || [record.date, record.time].filter(Boolean).join(' ') || record.id;
    }

    function displayValue(record, field) {
        if (field.relation) {
            const match = (choices[field.name] || []).find(item => item.id === record[field.name]);
            if (match) return recordLabel(match);
        }
        return record[field.name];
    }

    return <>
        <header className="page-header"><div><p className="eyebrow">{service.title}</p><h1>{fieldLabel(resource.name)}</h1></div><a href={`${api(service)}/openapi.json`} target="_blank" rel="noreferrer">OpenAPI ↗</a></header>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status">{message}</p>}
        <section className="panel"><h2>{editing ? 'Edit record' : 'Add record'}</h2>
            <form onSubmit={save}>
                <div className="fields">{resource.fields.map(field => <label key={field.name}>{fieldLabel(field.name)}
                    {field.relation ? <select required value={values[field.name] || ''} onChange={event => setValues({...values, [field.name]: event.target.value})}>
                        <option value="">Select a record</option>
                        {values[field.name] && !(choices[field.name] || []).some(item => item.id === values[field.name]) && <option value={values[field.name]}>{values[field.name]} (missing record)</option>}
                        {(choices[field.name] || []).map(item => <option key={item.id} value={item.id}>{recordLabel(item)} ({item.id.slice(0, 8)})</option>)}
                    </select> : <input required type={field.type === 'integer' ? 'number' : field.name === 'date' ? 'date' : field.name === 'time' ? 'time' : field.name === 'email' ? 'email' : 'text'} placeholder={String(field.example)} value={values[field.name] ?? ''} onChange={event => setValues({...values, [field.name]: event.target.value})}/>}
                </label>)}</div>
                <div className="actions"><button disabled={busy} type="submit">{editing ? 'Save changes' : 'Create record'}</button>{editing && <button type="button" className="secondary" onClick={clearForm}>Cancel</button>}</div>
            </form>
        </section>
        <section className="panel"><div className="section-header"><h2>Records ({records.length})</h2><button className="secondary" onClick={load}>Refresh</button></div>
            {records.length === 0 ? <p className="muted">No records yet. Add one using the form above.</p> : <div className="table-wrap"><table><thead><tr>{resource.fields.map(field => <th key={field.name}>{fieldLabel(field.name)}</th>)}<th>Actions</th></tr></thead><tbody>
                {records.map(record => <tr key={record.id}>{resource.fields.map(field => <td key={field.name}>{displayValue(record, field)}</td>)}<td className="row-actions"><button className="secondary" onClick={() => edit(record.id)}>Edit</button><button className="danger" disabled={busy} onClick={() => remove(record.id)}>Delete</button>{resource.related && <button className="secondary" onClick={() => showRelated(record.id)}>View {resource.related}</button>}</td></tr>)}
            </tbody></table></div>}
        </section>
        {related !== null && <section className="panel"><div className="section-header"><h2>Related {resource.related}</h2><button className="secondary" onClick={() => setRelated(null)}>Close</button></div><p className="muted">Returned through a backend-to-backend request.</p><pre>{JSON.stringify(related, null, 2)}</pre></section>}
    </>;
}

function Dashboard() {
    const [selected, setSelected] = useState(0);
    const [resourceIndex, setResourceIndex] = useState(0);
    const service = services[selected];
    const resource = service.resources[resourceIndex];
    return <div className="layout"><aside><div className="brand">🐾 PawConnect<small>Shelter management</small></div><nav>{services.map((item, index) => <div key={item.name} className="nav-group"><span>{item.title}</span>{item.resources.map((res, i) => <button key={res.name} className={selected === index && resourceIndex === i ? 'active' : ''} onClick={() => {setSelected(index); setResourceIndex(i);}}>{res.name}</button>)}</div>)}</nav></aside><main><ResourcePage key={`${service.name}/${resource.name}`} service={service} resource={resource}/></main></div>;
}

function App() {
    const [loggedIn, setLoggedIn] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [toast, setToast] = useState('');

    useEffect(() => {
        function authError(event) {
            token = '';
            setLoggedIn(false);
            setToast(event.detail);
        }
        window.addEventListener('auth-error', authError);
        return () => window.removeEventListener('auth-error', authError);
    }, []);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 6000);
        return () => clearTimeout(timer);
    }, [toast]);

    async function login(event) {
        event.preventDefault();
        try {
            const response = await fetch(`http://${window.location.hostname}:8004/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Login failed');
            token = data.token;
            setPassword('');
            setToast('');
            setLoggedIn(true);
        } catch (error) {
            setToast(error.message);
        }
    }

    return <>
        {loggedIn ? <><button className="logout" onClick={() => { token = ''; setLoggedIn(false); }}>Log out</button><Dashboard/></> :
            <section className="panel login-panel"><h1>PawConnect login</h1>
                <form onSubmit={login}>
                    <label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} required/></label>
                    <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
                    <button type="submit">Log in</button>
                </form>
            </section>}
        {toast && <div className="auth-toast" role="alert">{toast}<button onClick={() => setToast('')} aria-label="Dismiss">×</button></div>}
    </>;
}

createRoot(document.getElementById('root')).render(<App/>);
