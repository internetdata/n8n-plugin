// Reads `n8n execute --rawOutput`'s file and holds each node's first item, or its
// error, to what the API answers, printing one line per check and exiting 1 on any miss.
import { readFileSync } from 'node:fs';

const [file, kind, version] = process.argv.slice(2);
const text = readFileSync(file, 'utf8');
// The run's JSON starts and ends at a line's start; a workflow a node stops prints its error after it.
const start = text.indexOf('\n{') + 1;
const runData = JSON.parse(text.slice(start, text.indexOf('\n}', start) + 2)).data.resultData.runData;
let failed = 0;

const CAPPED = "Your organization's lookups with every field are used up, so this answer has the basics";
const SPENT = 'lookups without an API key are used up for today; a free key answers on: https://app.internetdata.io/auth/signup';

const checks = kind === 'keyed' ? [
    // Past its organization's lookups with every field a key's answer fails the item, and the IP node
    // continues on fail, so its item is the error and the basics, which the shared CI key gets late in its day.
    ['IP', (j) => (j.ip === '146.70.116.130' && typeof j.is_vpn === 'boolean') || (j.error === CAPPED && j.result?.ip === '146.70.116.130'), 'a key answers is_vpn, or the capped error and the basics once its full answers are spent'],
    ['Bad IP', (j) => typeof j.error === 'string' && j.error !== '', 'a bad address is an error item'],
    ['Bad key', (j) => /401|invalid API key|Authorization failed/i.test(j.error ?? ''), 'a bad key answers 401'],
] : kind === 'stub' ? [
    ['Capped', (j) => j.error === CAPPED && j.result?.cap_reached === true && j.result?.asn?.asn === 9009, 'a capped answer fails the item, with its basics as the result'],
    ['Full', (j) => j.ip === '1.1.1.1' && j.cap_reached === false && j.error === undefined, 'an answer within the lookups is the item'],
    ['Full', (j) => j.user_agent === `internetdata-n8n/${version}`, 'a lookup names the node and its version, brand first'],
    ['Spent day', (j) => j.error === SPENT, "a spent day without a key is the API's own words"],
    ['Capped, stopping', (j, e) => e?.message === CAPPED, 'without Continue On Fail a capped answer stops the workflow'],
] : kind === 'stub-spent' ? [
    ['Spent day, stopping', (j, e) => e?.message === SPENT, "a spent day stops the workflow under the API's own words"],
] : [
    ['IP', (j) => j.ip === '8.8.8.8' && j.asn?.asn === 15169 && j.is_vpn === undefined, 'keyless IPv4, no is_vpn'],
    ['IPv6', (j) => j.ip === '2606:4700:4700::1111' && j.asn?.asn === 13335, 'keyless IPv6'],
    ['AS', (j) => j.asn === 13335 && typeof j.name === 'string', 'AS13335 by number'],
    ['Domain', (j) => j.domain === 'github.com' && j.is_registered === true, 'github.com is registered'],
];
for (const [node, ok, what] of checks) {
    const run = runData[node]?.[0];
    const json = run?.data?.main?.[0]?.[0]?.json ?? {};
    if (ok(json, run?.error)) {
        console.log(`ok: ${node}: ${what}`);
    } else {
        failed++;
        console.log(`FAIL: ${node}: ${what}: ${JSON.stringify(run?.error?.message ?? json).slice(0, 300)}`);
    }
}
process.exitCode = failed === 0 ? 0 : 1;
