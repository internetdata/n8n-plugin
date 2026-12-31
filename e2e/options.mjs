// Holds the Timeout option to the wait each resource has without it, since n8n fills in an added option's default.
import { createRequire, Module } from 'node:module';

const load = Module._load;
// n8n brings its own n8n-workflow, so none is installed here.
Module._load = (name, ...rest) => name === 'n8n-workflow' ? { NodeConnectionTypes: { Main: 'main' } } : load(name, ...rest);
const { InternetData } = createRequire(import.meta.url)('../dist/nodes/InternetData/InternetData.node.js');

const { properties } = new InternetData().description;
const timeouts = properties.find((property) => property.name === 'options').options.filter((option) => option.name === 'timeout');
let failed = 0;
for (const [resource, wait] of [['ip', 2500], ['asn', 10_000], ['domain', 10_000]]) {
    const shown = timeouts.filter((option) => option.displayOptions?.show['/resource'].includes(resource) ?? true);
    const ok = shown.length === 1 && shown[0].default === wait;
    failed += ok ? 0 : 1;
    console.log(`${ok ? 'ok' : 'FAIL'}: Timeout added to a lookup by ${resource} starts at ${shown.map((option) => option.default)}`);
}
process.exitCode = failed === 0 ? 0 : 1;
