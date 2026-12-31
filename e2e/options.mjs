// Holds the Timeout option to a default of 0, the wait each resource has without it: n8n saves an added option's default.
import { createRequire, Module } from 'node:module';

const load = Module._load;
// n8n brings its own n8n-workflow, so none is installed here.
Module._load = (name, ...rest) => name === 'n8n-workflow' ? { NodeConnectionTypes: { Main: 'main' } } : load(name, ...rest);
const { InternetData } = createRequire(import.meta.url)('../dist/nodes/InternetData/InternetData.node.js');

const { properties } = new InternetData().description;
const defaults = properties.find((property) => property.name === 'options').options
    .filter((option) => option.name === 'timeout').map((option) => option.default);
const ok = defaults.length === 1 && defaults[0] === 0;
console.log(`${ok ? 'ok' : 'FAIL'}: an added Timeout starts at ${defaults}`);
process.exitCode = ok ? 0 : 1;
