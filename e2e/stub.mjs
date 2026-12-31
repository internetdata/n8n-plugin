// A stand-in for the API, served as api.internetdata.io inside the e2e's own Docker network, for
// what prod can't be made to answer on demand: a key's answer past its organization's lookups with
// every field, a spent day without a key, a key refused for its quota, an AS that takes 4 seconds and an
// answer that never comes. A full answer echoes the request's user agent.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';

const BASICS = {
    location: { country: 'SE', country_name: 'Sweden' },
    asn: { asn: 9009, name: 'M247 Europe SRL' },
    is_tor: false,
    is_relay: false,
    is_anycast: false,
};

const server = createServer({ key: readFileSync('/certs/key.pem'), cert: readFileSync('/certs/cert.pem') }, (req, res) => {
    const keyed = (req.headers.authorization ?? '').startsWith('Bearer ');
    if (req.url === '/9.9.9.9') {
        return; // never answered
    }
    if (req.url === '/asn/AS64500') {
        setTimeout(() => answer(res, 200, { asn: 64500, name: 'Slow' }), 4000);
        return;
    }
    let status = 200;
    let body;
    if (req.url === '/146.70.116.130' && keyed) {
        body = { ip: '146.70.116.130', ...BASICS, cap_reached: true };
    } else if (req.url === '/1.1.1.1' && keyed) {
        body = { ip: '1.1.1.1', ...BASICS, is_vpn: false, user_agent: req.headers['user-agent'] };
    } else if (req.url === '/8.8.8.8' && !keyed) {
        status = 429;
        body = { error: 'lookups without an API key are used up for today; a free key answers on: https://app.internetdata.io/auth/signup' };
    } else if (req.url === '/8.8.4.4' && keyed) {
        status = 429;
        body = { error: 'your organization has used all its lookups for this period' };
    } else {
        status = 404;
        body = { error: 'not in the stand-in' };
    }
    answer(res, status, body);
});

function answer(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

server.listen(443);
