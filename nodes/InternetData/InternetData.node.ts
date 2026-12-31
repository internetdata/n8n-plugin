import type {
    IDataObject,
    IExecuteFunctions,
    IHttpRequestOptions,
    INodeExecutionData,
    INodeType,
    INodeTypeDescription,
    JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { version } from '../../package.json';

const BASE_URL = 'https://api.internetdata.io';
// Brand first, as every InternetData client names itself, so the API's usage counts the node's lookups.
const USER_AGENT = `internetdata-n8n/${version}`;

// An answer past the organization's quota carries `cap_reached: true` and the basics
// alone. It fails the item, so a workflow built on the other fields never runs on without them.
const CAPPED = 'Your organization\'s quota is used up, so this answer has the basics';
const CAPPED_DESCRIPTION = 'Lookups answer in full again once the quota resets, or on a paid plan once the overage cap ' +
    'is raised in Billing. The answer\'s basics are in the item\'s result when Continue On Fail is on.';

const NOTHING = 'Nothing to look up';

// For an address, long enough for any answer and short enough that a sign-up form waiting on the workflow isn't held
// up. An AS or a domain has more to gather, and no visitor waits on it.
const TIMEOUT_MS = 2500;
const LONG_TIMEOUT_MS = 10_000;

// The API's paths hold more than addresses: `myip` answers for whoever asks, which here is the n8n server, and `abc.de`
// is a domain. What passes this and is no address, the API refuses.
const ADDRESS = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[\da-f.]*:[\da-f.:]*(?:%\S+)?)$/i;

type Resource = 'ip' | 'asn' | 'domain';

const AUTHENTICATIONS = [
    {
        name: 'None',
        value: 'none',
        description: 'No key needed to try it. An IP answers its country, AS, hostname, Tor, relays, ' +
            'anycast and bogon, and never whether it is a VPN',
    },
    {
        name: 'API Key',
        value: 'apiKey',
        description: 'The fields your plan includes',
    },
];

export class InternetData implements INodeType {
    description: INodeTypeDescription = {
        displayName: 'InternetData',
        name: 'internetData',
        icon: { light: 'file:internetdata.svg', dark: 'file:internetdata.svg' },
        group: ['transform'],
        version: [1, 2],
        defaultVersion: 2,
        subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
        description: 'Look up an IP address, an AS or a domain in InternetData',
        defaults: {
            name: 'InternetData',
        },
        inputs: [NodeConnectionTypes.Main],
        outputs: [NodeConnectionTypes.Main],
        usableAsTool: true,
        credentials: [
            {
                name: 'internetDataApi',
                required: true,
                displayOptions: { show: { authentication: ['apiKey'] } },
            },
        ],
        properties: [
            // n8n saves only what differs from a default, so a workflow of version 1 left on None holds no
            // value here, and has to go on finding None.
            {
                displayName: 'Authentication',
                name: 'authentication',
                type: 'options',
                displayOptions: { show: { '@version': [1] } },
                options: AUTHENTICATIONS,
                default: 'none',
            },
            {
                displayName: 'Authentication',
                name: 'authentication',
                type: 'options',
                displayOptions: { show: { '@version': [2] } },
                options: AUTHENTICATIONS,
                default: 'apiKey',
            },
            {
                displayName: 'Resource',
                name: 'resource',
                type: 'options',
                noDataExpression: true,
                options: [
                    { name: 'IP Address', value: 'ip' },
                    { name: 'Autonomous System', value: 'asn' },
                    { name: 'Domain', value: 'domain' },
                ],
                default: 'ip',
            },
            {
                displayName: 'Operation',
                name: 'operation',
                type: 'options',
                noDataExpression: true,
                displayOptions: { show: { resource: ['ip'] } },
                options: [
                    {
                        name: 'Look Up',
                        value: 'lookup',
                        description: 'Look up an IPv4 or IPv6 address',
                        action: 'Look up an IP address',
                    },
                ],
                default: 'lookup',
            },
            {
                displayName: 'Operation',
                name: 'operation',
                type: 'options',
                noDataExpression: true,
                displayOptions: { show: { resource: ['asn'] } },
                options: [
                    {
                        name: 'Look Up',
                        value: 'lookup',
                        description: 'Look up an autonomous system by its number',
                        action: 'Look up an autonomous system',
                    },
                ],
                default: 'lookup',
            },
            {
                displayName: 'Operation',
                name: 'operation',
                type: 'options',
                noDataExpression: true,
                displayOptions: { show: { resource: ['domain'] } },
                options: [
                    {
                        name: 'Look Up',
                        value: 'lookup',
                        description: 'Look up a domain',
                        action: 'Look up a domain',
                    },
                ],
                default: 'lookup',
            },
            {
                displayName: 'IP Address',
                name: 'ip',
                type: 'string',
                required: true,
                default: '',
                placeholder: 'e.g. 8.8.8.8',
                description: 'The IPv4 or IPv6 address to look up',
                displayOptions: { show: { resource: ['ip'] } },
            },
            {
                displayName: 'AS Number',
                name: 'asn',
                type: 'string',
                required: true,
                default: '',
                placeholder: 'e.g. AS15169',
                description: 'The AS number, as AS15169 or 15169',
                displayOptions: { show: { resource: ['asn'] } },
            },
            {
                displayName: 'Domain',
                name: 'domain',
                type: 'string',
                required: true,
                default: '',
                placeholder: 'e.g. example.com',
                description: 'The domain to look up',
                displayOptions: { show: { resource: ['domain'] } },
            },
            {
                displayName: 'Options',
                name: 'options',
                type: 'collection',
                placeholder: 'Add option',
                default: {},
                options: [
                    // Adding an option fills in its default, so each resource has the wait it has without one.
                    {
                        displayName: 'Timeout',
                        name: 'timeout',
                        type: 'number',
                        typeOptions: { minValue: 1 },
                        displayOptions: { show: { '/resource': ['ip'] } },
                        default: TIMEOUT_MS,
                        description: 'How many milliseconds to wait for the answer before the item fails',
                    },
                    {
                        displayName: 'Timeout',
                        name: 'timeout',
                        type: 'number',
                        typeOptions: { minValue: 1 },
                        displayOptions: { show: { '/resource': ['asn', 'domain'] } },
                        default: LONG_TIMEOUT_MS,
                        description: 'How many milliseconds to wait for the answer before the item fails',
                    },
                ],
            },
        ],
    };

    async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
        const items = this.getInputData();
        const out: INodeExecutionData[] = [];
        for (let i = 0; i < items.length; i++) {
            const resource = this.getNodeParameter('resource', i) as Resource;
            // An expression that finds nothing gives null or undefined, whatever the field's type.
            const value = String(this.getNodeParameter(resource, i) ?? '').trim();
            if (value === '') {
                if (this.continueOnFail()) {
                    out.push({ json: { error: NOTHING }, pairedItem: { item: i } });
                    continue;
                }
                throw new NodeOperationError(this.getNode(), NOTHING, { itemIndex: i });
            }
            if (resource === 'ip' && !ADDRESS.test(value)) {
                const message = `"${value}" is not an IP address`;
                if (this.continueOnFail()) {
                    out.push({ json: { error: message }, pairedItem: { item: i } });
                    continue;
                }
                throw new NodeOperationError(this.getNode(), message, { itemIndex: i });
            }
            const wait = resource === 'ip' ? TIMEOUT_MS : LONG_TIMEOUT_MS;
            const timeout = Number(this.getNodeParameter('options.timeout', i, wait));
            const options: IHttpRequestOptions = {
                method: 'GET',
                url: BASE_URL + lookupPath(resource, value),
                headers: { 'User-Agent': USER_AGENT },
                json: true,
                timeout: timeout > 0 ? timeout : wait,
            };
            let answer: IDataObject;
            try {
                answer = this.getNodeParameter('authentication', i) === 'apiKey'
                    ? await this.helpers.httpRequestWithAuthentication.call(this, 'internetDataApi', options)
                    : await this.helpers.httpRequest(options);
            } catch (error) {
                const message = apiMessage(error);
                if (this.continueOnFail()) {
                    out.push({ json: { error: message ?? (error as Error).message }, pairedItem: { item: i } });
                    continue;
                }
                throw new NodeApiError(this.getNode(), error as JsonObject, {
                    itemIndex: i,
                    ...(message === undefined ? {} : { message: message }),
                });
            }
            if (answer.cap_reached === true) {
                if (this.continueOnFail()) {
                    // n8n sends an item to the error output only when it holds nothing beside `error` and `details`.
                    const basics = this.getNode().onError === 'continueErrorOutput' ? 'details' : 'result';
                    out.push({ json: { error: CAPPED, [basics]: answer }, pairedItem: { item: i } });
                    continue;
                }
                throw new NodeOperationError(this.getNode(), CAPPED, {
                    itemIndex: i,
                    description: CAPPED_DESCRIPTION,
                });
            }
            out.push({ json: answer, pairedItem: { item: i } });
        }
        return [out];
    }
}

// The API's own words for a refusal, its body's `error`, which say what to do (add a key, wait, fix the
// address) where n8n's headline for the status alone does not.
function apiMessage(error: unknown): string | undefined {
    const e = error as { response?: { body?: unknown; data?: unknown }; cause?: { response?: { data?: unknown } } };
    for (const body of [e.response?.body, e.response?.data, e.cause?.response?.data]) {
        const parsed = typeof body === 'string' ? safeJson(body) : body;
        const text = (parsed as { error?: unknown } | undefined)?.error;
        if (typeof text === 'string' && text !== '') {
            return text;
        }
    }
    return undefined;
}

function safeJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

function lookupPath(resource: Resource, value: string): string {
    const escaped = encodeURIComponent(value);
    if (resource === 'asn') {
        return `/asn/${escaped}`;
    }
    if (resource === 'domain') {
        return `/domain/${escaped}`;
    }
    return `/${escaped}`;
}
