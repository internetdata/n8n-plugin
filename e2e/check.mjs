// Reads `n8n execute --rawOutput`'s file and holds each node's first item, or its
// error, to what the API answers, printing one line per check and exiting 1 on any miss.
import { readFileSync } from 'node:fs';

const [file, kind, version] = process.argv.slice(2);
const text = readFileSync(file, 'utf8');
// The run's JSON starts and ends at a line's start; a workflow a node stops prints its error after it.
const start = text.indexOf('\n{') + 1;
const runData = JSON.parse(text.slice(start, text.indexOf('\n}', start) + 2)).data.resultData.runData;
let failed = 0;

const CAPPED = "Your organization's quota is used up, so this answer has the basics";
const SPENT = 'lookups without an API key are used up for today; a free key answers on: https://app.internetdata.io/auth/signup';

const REFUSED = 'your organization has used all its lookups for this period';

const checks = kind === 'keyed' ? [
    // A free key answers the basics, a paid one is_vpn too. Past its organization's quota a key's answer
    // fails the item, and the IP node continues on fail, so its item is the error and the basics.
    ['IP', (j) => (j.ip === '146.70.116.130' && j.asn?.asn > 0 && j.cap_reached !== true) || (j.error === CAPPED && j.result?.ip === '146.70.116.130'), 'a key answers the basics, or the capped error and the basics past its quota'],
    ['Bad IP', (j) => typeof j.error === 'string' && j.error !== '', 'a bad address is an error item'],
    ['Bad key', (j) => /401|invalid API key|Authorization failed/i.test(j.error ?? ''), 'a bad key answers 401'],
] : kind === 'stub' ? [
    ['Capped', (j) => j.error === CAPPED && j.result?.cap_reached === true && j.result?.asn?.asn === 9009, 'a capped answer fails the item, with its basics as the result'],
    ['Full', (j) => j.ip === '1.1.1.1' && j.is_vpn === false && j.error === undefined, 'an answer within the lookups is the item'],
    ['Full', (j) => j.user_agent === `internetdata-n8n/${version}`, 'a lookup names the node and its version, brand first'],
    ['Spent day', (j) => j.error === SPENT, "a spent day without a key is the API's own words"],
    ['Version 2', (j) => j.ip === '1.1.1.1' && j.error === undefined, 'a new node left as it comes sends its key'],
    ['Version 2, None', (j) => j.error === SPENT, 'a new node set to None sends no key'],
    ['No answer', (j, e, run) => /time/i.test(j.error ?? '') && run.executionTime < 8000, 'an answer that never comes fails the item in 2.5 s, whatever an empty Timeout says'],
    ['No address', (j, e, run) => run.data.main[0].length === 0 && run.data.main[1]?.[0]?.json.error === 'Nothing to look up', 'an item with no address goes to the error output'],
    ['Capped aside', (j, e, run) => run.data.main[0].length === 0 && run.data.main[1]?.[0]?.json.error === CAPPED && run.data.main[1][0].json.details?.cap_reached === true, 'a capped answer goes to the error output, with its basics as the details'],
    ['Each row', (j, e, run) => run.data.main[0].length === 4 && j.error === 'Nothing to look up' && run.data.main[0][2].json.ip === '1.1.1.1', 'a row with no address fails alone, and the others are looked up'],
    ['Each row', (j, e, run) => run.data.main[0][1]?.json.error === '"myip" is not an IP address', "a word the API answers for the caller's own address fails the item"],
    ['Each row', (j, e, run) => run.data.main[0][3]?.json.error === '"abc.de" is not an IP address', 'a domain spelled in hex digits is no address either'],
    ['Capped, stopping', (j, e) => e?.message === CAPPED, 'without Continue On Fail a capped answer stops the workflow'],
] : kind === 'stub-nokey' ? [
    ['Untouched, version 1', (j) => j.error === SPENT, 'a node saved on None by an older release still sends no key'],
    ['Untouched', (j, e) => e?.message === 'Node does not have any credentials set', 'a new node left as it comes asks for a credential'],
] : kind === 'stub-spent' ? [
    ['Spent day, stopping', (j, e) => e?.message === SPENT, "a spent day stops the workflow under the API's own words"],
] : kind === 'stub-refused' ? [
    ['Slow AS', (j, e, run) => j.asn === 64500 && run.executionTime > 3500, 'an AS that takes 4 s is waited for with a Timeout just added'],
    ['Slow AS, Timeout', (j, e, run) => /time/i.test(j.error ?? '') && run.executionTime < 3500, 'and not past one of 1 s'],
    ['Refused, stopping', (j, e) => e?.message === REFUSED, "a refused key stops the workflow under the API's own words"],
    ['Refused, stopping', (j, e) => e?.context?.itemIndex === 1, 'and names the item'],
] : [
    ['IP', (j) => j.ip === '8.8.8.8' && j.asn?.asn === 15169 && j.is_vpn === undefined, 'keyless IPv4, no is_vpn'],
    ['IPv6', (j) => j.ip === '2606:4700:4700::1111' && j.asn?.asn === 13335, 'keyless IPv6'],
    ['AS', (j) => j.asn === 13335 && typeof j.name === 'string', 'AS13335 by number'],
    ['Domain', (j) => j.domain === 'github.com' && j.is_registered === true, 'github.com is registered'],
];
for (const [node, ok, what] of checks) {
    const run = runData[node]?.[0];
    const json = run?.data?.main?.[0]?.[0]?.json ?? {};
    if (run && ok(json, run.error, run)) {
        console.log(`ok: ${node}: ${what}`);
    } else {
        failed++;
        console.log(`FAIL: ${node}: ${what}: ${JSON.stringify(run?.error?.message ?? json).slice(0, 300)}`);
    }
}
process.exitCode = failed === 0 ? 0 : 1;
