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

// An answer past the organization's lookups with every field carries `cap_reached: true` and the basics
// alone. It fails the item, so a workflow built on the other fields never runs on without them.
const CAPPED = 'Your organization\'s lookups with every field are used up, so this answer has the basics';
const CAPPED_DESCRIPTION = 'They reset with the day on a free key. On a paid plan, raise the overage cap in ' +
    'Billing. The answer\'s basics are in the item\'s result when Continue On Fail is on.';

type Resource = 'ip' | 'asn' | 'domain';

export class InternetData implements INodeType {
    description: INodeTypeDescription = {
        displayName: 'InternetData',
        name: 'internetData',
        icon: { light: 'file:internetdata.svg', dark: 'file:internetdata.svg' },
        group: ['transform'],
        version: [1],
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
            {
                displayName: 'Authentication',
                name: 'authentication',
                type: 'options',
                options: [
                    {
                        name: 'None',
                        value: 'none',
                        description: 'No key needed to try it. An IP answers its country, AS, hostname, ' +
                            'Tor, relays, anycast and bogon',
                    },
                    {
                        name: 'API Key',
                        value: 'apiKey',
                        description: 'A paid plan or a free key\'s full answers',
                    },
                ],
                default: 'none',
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
        ],
    };

    async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
        const items = this.getInputData();
        const out: INodeExecutionData[] = [];
        for (let i = 0; i < items.length; i++) {
            const resource = this.getNodeParameter('resource', i) as Resource;
            const value = (this.getNodeParameter(resource, i) as string).trim();
            if (value === '') {
                throw new NodeOperationError(this.getNode(), 'Nothing to look up', { itemIndex: i });
            }
            const options: IHttpRequestOptions = {
                method: 'GET',
                url: BASE_URL + lookupPath(resource, value),
                headers: { 'User-Agent': USER_AGENT },
                json: true,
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
                    out.push({ json: { error: CAPPED, result: answer }, pairedItem: { item: i } });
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
