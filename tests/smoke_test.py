"""Run after docker compose up --build -d. Uses Python standard library only."""
import json
import os
import base64
import hmac
import hashlib
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

ports = {'animal': 8001, 'medical': 8002, 'shelter': 8003, 'user': 8004, 'adoption': 8005, 'visit': 8006}
created = []
token = ""

def call(service, path, method='GET', data=None, expected=200, auth=None):
    url = f'http://localhost:{ports[service]}{path}'
    body = json.dumps(data).encode() if data is not None else None
    headers = {'Content-Type': 'application/json'}
    if auth is None: auth = token
    if auth: headers['Authorization'] = 'Bearer ' + auth
    request = Request(url, data=body, method=method, headers=headers)
    try:
        response = urlopen(request, timeout=10)
    except HTTPError as error:
        response = error
    with response:
        raw = response.read()
        assert response.status == expected, (method, url, response.status, raw)
        return json.loads(raw) if raw else None


def create(service, resource, data):
    path = '/' + resource
    call(service, path)
    record = call(service, path, 'POST', data, 201)
    detail = path + '/' + record['id']
    created.append((service, detail))
    assert call(service, detail) == record
    assert any(item['id'] == record['id'] for item in call(service, path))
    assert call(service, detail, 'PUT', data) == record
    call(service, path, 'POST', {}, 400)
    return record['id']


for service in ports:
    for attempt in range(60):
        try:
            call(service, '/health')
            break
        except (URLError, AssertionError, TimeoutError):
            time.sleep(2)
    else:
        raise RuntimeError(f'{service} did not become ready')
    spec = call(service, '/openapi.json')
    for method in ['get', 'post', 'put', 'delete']:
        assert sum(method in path for path in spec['paths'].values()) >= 2

# Read the same local configuration used by Compose.
config = {}
with open('.env') as env_file:
    for line in env_file:
        if '=' in line and not line.startswith('#'):
            key, value = line.strip().split('=', 1)
            config[key] = value
config.update(os.environ)
credentials = {'email': config['LOGIN_EMAIL'], 'password': config['LOGIN_PASSWORD']}
call('user', '/login', 'POST', {**credentials, 'password': ''}, 401)
token = call('user', '/login', 'POST', credentials)['token']
def decode(part):
    return json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4)))
claims = decode(token.split('.')[1])
assert all(key in claims for key in ['sub', 'name', 'iat', 'exp'])
assert claims['exp'] > claims['iat']
def encode(data):
    return base64.urlsafe_b64encode(data).decode().rstrip('=')
expired_claims = {**claims, 'iat': int(time.time()) - 120, 'exp': int(time.time()) - 60}
unsigned = token.split('.')[0] + '.' + encode(json.dumps(expired_claims).encode())
expired = unsigned + '.' + encode(hmac.new(config['JWT_SECRET'].encode(), unsigned.encode(), hashlib.sha256).digest())
resources = {'animal':'animals', 'medical':'vaccinations', 'shelter':'shelters', 'user':'users', 'adoption':'applications', 'visit':'appointments'}
for service, resource in resources.items():
    path = '/' + resource
    call(service, path, expected=401, auth='')
    call(service, path, expected=401, auth='invalid')
    assert 'expired' in call(service, path, expected=401, auth=expired)['error'].lower()
    call(service, path)
print('JWT checks passed on all six services.')

try:
    breed = create('animal', 'breeds', {'name': 'Smoke test breed', 'species': 'Dog'})
    animal = create('animal', 'animals', {'name': 'Smoke test Luna', 'species': 'Dog', 'breedId': breed, 'status': 'available', 'description': 'Test animal'})
    shelter = create('shelter', 'shelters', {'name': 'Smoke test shelter', 'address': 'Maribor', 'capacity': 20})
    create('shelter', 'kennels', {'shelterId': shelter, 'name': 'Test kennel', 'capacity': 4})
    user = create('user', 'users', {'name': 'Smoke test user', 'email': 'test@example.com'})
    preference = create('user', 'preferences', {'userId': user, 'shelterId': shelter, 'species': 'Dog'})
    vaccination = create('medical', 'vaccinations', {'animalId': animal, 'name': 'Rabies', 'date': '2026-12-01'})
    create('medical', 'treatments', {'animalId': animal, 'description': 'Exam', 'date': '2026-12-01'})
    application = create('adoption', 'applications', {'animalId': animal, 'userId': user, 'status': 'pending', 'reason': 'Test application'})
    create('adoption', 'adoptions', {'applicationId': application, 'animalId': animal, 'date': '2026-12-01'})
    slot = create('visit', 'slots', {'shelterId': shelter, 'date': '2026-12-01', 'time': '10:00'})
    appointment = create('visit', 'appointments', {'userId': user, 'shelterId': shelter, 'slotId': slot, 'status': 'booked'})
    assert any(r['id'] == application for r in call('animal', f'/animals/{animal}/applications'))
    assert any(r['id'] == application for r in call('medical', f'/vaccinations/{vaccination}/applications'))
    assert any(r['id'] == appointment for r in call('shelter', f'/shelters/{shelter}/appointments'))
    assert call('user', f'/preferences/{preference}/shelter')['id'] == shelter
    assert call('adoption', f'/applications/{application}/animal')['id'] == animal
    assert call('visit', f'/appointments/{appointment}/shelter')['id'] == shelter
    print('All 12 resources and 6 cross-service requests passed.')
finally:
    for service, path in reversed(created):
        call(service, path, 'DELETE', expected=204)
        call(service, path, expected=404)
print('All test records deleted. Smoke test passed.')
