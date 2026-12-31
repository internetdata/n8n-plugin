# Changelog

What each release changed for you, newest first. Each line is a commit's summary, linked to its full description and diff.

## 0.3.1 - 2026-12-31

### Fixes

- Start an added **Timeout** at 0, which waits as long as without it. Adding one to a lookup by AS or domain cut its wait from 10 seconds to 2.5 ([`f46fb83`](https://github.com/internetdata/n8n-plugin/commit/f46fb83b3eb8fd805c228a89c02ba7d772d83421), [`22e3b9e`](https://github.com/internetdata/n8n-plugin/commit/22e3b9e78a6904e725df4e614ff16fe0a4b5f47f))

## 0.3.0 - 2026-12-29

### Features

- Start a new node on **API Key**, so it asks for a credential. On None an answer never says whether an address is a VPN's, and nothing told you so. A node already in a workflow keeps the setting it had ([`68ce95a`](https://github.com/internetdata/n8n-plugin/commit/68ce95adbe26c2e968db9f9b92d4c441d3dd9d94))

## 0.2.0 - 2026-12-23

### Features

- Fail a lookup that gets no answer in 2.5 seconds, or 10 for an AS or a domain, with a **Timeout** option to change it ([`bca52d3`](https://github.com/internetdata/n8n-plugin/commit/bca52d3aa27cadf8a90d88df53a6e5bf6b9e617c))

### Fixes

- Fail an item whose address field is empty, or holds `myip` or a domain, on its own: each was answered for something other than the visitor, or stopped the node ([`57f7450`](https://github.com/internetdata/n8n-plugin/commit/57f74500e83ed3503c4e8d9cacc140e8cfafbb5c))
- Send an answer past your quota to the error output when that's on ([`bca52d3`](https://github.com/internetdata/n8n-plugin/commit/bca52d3aa27cadf8a90d88df53a6e5bf6b9e617c))

## 0.1.7 - 2026-12-15

### Fixes

- Say a paid plan answers more fields, not every field ([`6f90332`](https://github.com/internetdata/n8n-plugin/commit/6f90332c764b1afbcfacc1bd89e2911661d33173))

## 0.1.6 - 2026-12-07

### Fixes

- README: a spent quota fails the lookup, with no answer to carry on with ([`b637c82`](https://github.com/internetdata/n8n-plugin/commit/b637c82f4a1f1c829f220daf6cdb0d94eff74877))

## 0.1.5 - 2026-12-03

### Fixes

- A free key answers the basics on its quota, and a paid plan every field ([`a9c541e`](https://github.com/internetdata/n8n-plugin/commit/a9c541ec2c33f99abbec34f30c50cc0f688fc5b0))

## 0.1.4 - 2026-12-02

### Fixes

- Name the node in its User-Agent, internetdata-n8n/<version> ([`5d35851`](https://github.com/internetdata/n8n-plugin/commit/5d35851621da98bf378fe962bd9f9a4e60233307))

## 0.1.3 - 2026-11-29

### Fixes

- Fail a capped answer, and headline a refusal with the API's own words ([`ea30bde`](https://github.com/internetdata/n8n-plugin/commit/ea30bdebe8ed28f94a9a2604d5713deddaaa303a))

## 0.1.2 - 2026-11-29

### Fixes

- Say what a lookup with no key answers: no company or abuse contact ([`a51e7f6`](https://github.com/internetdata/n8n-plugin/commit/a51e7f6461a75230ddc27010d2c0268e9b7270a2))

## 0.1.1 - 2026-11-28

### Fixes

- The node and the README list the fields a lookup with no key answers, and put the rest under a paid plan or a free key's full answers ([`1cf25d2`](https://github.com/internetdata/n8n-plugin/commit/1cf25d22324cf13c4c352a8a7c311d9c02400829))

## 0.1.0 - 2026-11-22

### Features

- Look up an IP address, an AS or a domain in InternetData from n8n workflows, with no key on the free plan ([`0df0315`](https://github.com/internetdata/n8n-plugin/commit/0df031516ef69d5e37ae67077fa366688468bd93))
