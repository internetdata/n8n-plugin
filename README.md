# [<img src="https://s3.internetdata.io/internetdata-public/brand/mark.svg" alt="InternetData" height="28"/>](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=n8n-plugin) InternetData n8n Node

[![npm](https://img.shields.io/npm/v/n8n-nodes-internetdata)](https://www.npmjs.com/package/n8n-nodes-internetdata)
[![license](https://img.shields.io/github/license/internetdata/n8n-plugin)](LICENSE)

The official [InternetData](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=n8n-plugin) node for [n8n](https://n8n.io).

It looks up an IP address, an AS or a domain in a workflow. No key is needed to try it, and a paid plan answers more fields, at the volume you need ([pricing](https://internetdata.io/pricing?utm_source=readme&utm_medium=referral&utm_campaign=n8n-plugin)).

n8n has verified it: [InternetData on n8n](https://n8n.io/integrations/internetdata/).

## Getting Started

In n8n, open Settings > Community Nodes, choose Install, and enter `n8n-nodes-internetdata`. Then add the InternetData node to a workflow. Self-hosted n8n can also take it with `npm install --legacy-peer-deps n8n-nodes-internetdata` in `~/.n8n/nodes`: without that flag, npm also installs n8n's own `n8n-workflow`, whose native module fails to build in n8n's Docker image.

## Operations

| Resource | Operation | Answers |
|---|---|---|
| IP Address | Look Up | Country, the AS without its type, reverse DNS, Tor, relays, anycast and bogon with no key or a free key; the company, the abuse contact, VPNs, proxies, hosting, bots, carrier, satellite, the service flags, city-level location and the rest with a paid plan |
| Autonomous System | Look Up | The AS's name, country, registry, allocation date and domain with no key or a free key; its type, prefixes, peers, upstreams and the domains it hosts with a paid plan |
| Domain | Look Up | Whether it's registered and which record types it has with no key or a free key; the records, their networks and more with a paid plan |

Each answer is the API's JSON as is, one item per input item. The node is usable as a tool by n8n's AI Agent.

Once your organization's quota is used up, a lookup with a key fails until it resets. A failed lookup carries the API's own message, and with Continue On Fail on, the item holds it as `error` and the workflow carries on. With the node's error output on, the item leaves by that one.

An IP Address field that comes up empty, or holds something that isn't an address, fails its own item and no other. So does a lookup that gets no answer in time, which is 2.5 seconds for an address and 10 for an AS or a domain: the **Timeout** option waits longer, or less, and at 0 it changes nothing. A workflow that guards a form should therefore decide what an item with an `error` means, since it says nothing about the visitor.

## Example Workflow

Paste this into an n8n canvas: a manual trigger, then the InternetData node looking up `8.8.8.8` with no key.

```json
{
  "nodes": [
    {"name": "When clicking 'Execute workflow'", "type": "n8n-nodes-base.manualTrigger", "typeVersion": 1, "position": [0, 0], "parameters": {}},
    {"name": "InternetData", "type": "n8n-nodes-internetdata.internetData", "typeVersion": 1, "position": [220, 0],
     "parameters": {"resource": "ip", "operation": "lookup", "ip": "8.8.8.8"}}
  ],
  "connections": {
    "When clicking 'Execute workflow'": {"main": [[{"node": "InternetData", "type": "main", "index": 0}]]}
  }
}
```

## Credentials

From version 0.3.0, a new node starts on **API Key**. Create an InternetData API credential for it with a key from the [console](https://app.internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=n8n-plugin), with the Lookups permission. A free key, with no card, answers the basics in the table above, and a paid plan answers more. The credential's test checks the key without spending a lookup.

You can set **Authentication** to **None** to try a lookup before you have a key. Such an answer never says whether an address is a VPN or a proxy, so a workflow that decides on either needs a key.

A node you added before 0.3.0 keeps the setting it had, which was None unless you changed it. Open the ones in your older workflows and check.

## Compatibility

Tested with n8n 3.6.4 (`scripts/e2e.sh`, which runs the node inside n8n's own image).

## Development

`scripts/e2e.sh` builds and lints the node and runs its workflows in `e2e/` against the API, all in Docker. With `INTERNETDATA_KEY` set it also runs the keyed one, and three run against a stand-in for the API.

## Other Integrations

There are official InternetData client libraries available for many languages including PHP, Python, Go, Java, and Ruby. See our GitHub at https://github.com/internetdata for more.

## About InternetData

Geolocation, anonymity, ownership, network, service and domain data for any IP address, AS or domain, by API or as databases you download.

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://s3.internetdata.io/internetdata-public/brand/logo-dark.svg"><img src="https://s3.internetdata.io/internetdata-public/brand/logo.svg" alt="InternetData" height="40"/></picture>](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=n8n-plugin)

## License

This project is licensed under the [MIT License](LICENSE).
