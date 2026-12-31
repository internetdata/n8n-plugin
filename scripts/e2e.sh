#!/bin/bash

# Builds, lints and scans the node in a container, then runs it inside n8n's own image
# against https://api.internetdata.io: the keyless lookups always, and with
# INTERNETDATA_KEY set a keyed lookup, a bad address and a bad key. Then against
# a stand-in served as api.internetdata.io on a network of the run's own, for
# what prod can't be made to answer: a capped answer, a spent day, a refused key and a slow AS. Every
# install, build and lint runs in a container: the dev dependencies are n8n's.
#
# n8n's lint looks for package.json from the file upwards and stops one level
# short of the root, so the repo is mounted two levels deep, never at /app. The
# scan runs with peers on: the repo's legacy-peer-deps would drop its n8n-workflow. It runs no
# install script, since ssh2's optional native build hangs. The workflows run two at a time.

set -euo pipefail

NODE_IMAGE="node:24.15.0-bookworm"
N8N_IMAGE="n8nio/n8n:3.7.6"
PKG="n8n-nodes-internetdata"

main() {
    cd "$(dirname "$0")/.."
    local repo live
    repo="$(pwd)"
    HOME_DIR="$(mktemp -d)"
    NET="n8n-e2e-$$"
    N8N_ARGS=()
    trap cleanup EXIT
    docker run --rm --memory 6g --cpus 4 -e CI=true -v "$repo":/work/n8n-plugin \
        -v "$repo/.git":/work/n8n-plugin/.git:ro -w /work/n8n-plugin \
        "$NODE_IMAGE" sh -c 'npm ci --ignore-scripts --no-audit --no-fund && npm run build && npm run lint &&
            node e2e/options.mjs &&
            npm_config_legacy_peer_deps=false npm_config_ignore_scripts=true \
            npx -y @n8n/scan-community-package@0.45.4 /work/n8n-plugin'
    live=(run_workflow "$repo" "$HOME_DIR/keyless" keyless e2eKeyless0001)
    if [ -n "${INTERNETDATA_KEY:-}" ]; then
        both "${live[*]}" "run_workflow $repo $HOME_DIR/keyed keyed e2eKeyed000001"
    else
        echo "skipped: keyed, INTERNETDATA_KEY is unset"
        "${live[@]}"
    fi
    stand_in "$repo" "$HOME_DIR"
    both "run_workflow $repo $HOME_DIR/stub stub e2eStub0000001" "run_workflow $repo $HOME_DIR/spent stub-spent e2eStubSpent01"
    both "run_workflow $repo $HOME_DIR/nokey stub-nokey e2eStubNoKey01" "run_workflow $repo $HOME_DIR/refused stub-refused e2eStubRefused1"
}

# Runs two workflows side by side, and fails when either does.
both() {
    local pid failed=0
    $1 > "$HOME_DIR/first.log" 2>&1 &
    pid=$!
    $2 || failed=1
    wait "$pid" || failed=1
    cat "$HOME_DIR/first.log"
    return "$failed"
}

cleanup() {
    docker rm -f "$NET-api" > /dev/null 2>&1 || true
    docker network rm "$NET" > /dev/null 2>&1 || true
    rm -rf "$HOME_DIR"
}

# Starts e2e/stub.mjs as api.internetdata.io on its own network, under a
# certificate made for the run, which n8n is then told to trust.
stand_in() {
    local repo="$1" home="$2"
    mkdir -p "$home/certs"
    docker run --rm -v "$home/certs":/certs "$NODE_IMAGE" openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
        -subj /CN=api.internetdata.io -addext subjectAltName=DNS:api.internetdata.io \
        -keyout /certs/key.pem -out /certs/cert.pem 2> /dev/null
    chmod 644 "$home/certs/key.pem" "$home/certs/cert.pem"
    docker network create "$NET" > /dev/null
    docker run -d --rm --name "$NET-api" --network "$NET" --network-alias api.internetdata.io \
        -v "$home/certs":/certs:ro -v "$repo/e2e":/e2e:ro "$NODE_IMAGE" node /e2e/stub.mjs > /dev/null
    N8N_ARGS=(--network "$NET" -e NODE_EXTRA_CA_CERTS=/certs/cert.pem -v "$home/certs":/certs:ro)
}

# n8n 3 makes its encryption key on a home's first start, and import:credentials
# fails "No active encryption key found" without one, N8N_ENCRYPTION_KEY or not:
# so a workflow with credentials first starts n8n once, until its editor is up
# (the earlier "n8n ready on" comes before the key).
FIRST_START='first_start() {
    n8n start > /tmp/start.log 2>&1 & pid=$!
    i=0
    until grep -q "Editor is now accessible" /tmp/start.log; do
        i=$((i + 1))
        [ "$i" -le 120 ] || { cat /tmp/start.log; return 1; }
        sleep 1
    done
    kill "$pid" && wait "$pid" || true
};'

# Runs e2e/<kind>.json in a fresh n8n home with the package installed where n8n
# installs community nodes, then holds its output to e2e/check.mjs.
run_workflow() {
    local repo="$1" home="$2" kind="$3" id="$4"
    rm -rf "$home/n8n"
    mkdir -p "$home/n8n/nodes/node_modules/$PKG"
    chmod -R 777 "$home/n8n"
    local steps="n8n import:workflow --input=/home/node/.n8n/nodes/node_modules/$PKG/e2e/$kind.json"
    if [ "$kind" != "keyless" ]; then
        steps="first_start && printf '%s' \"\$CREDS\" > /tmp/creds.json &&
            n8n import:credentials --input=/tmp/creds.json && $steps"
    fi
    # A workflow a node stops still prints its run, and exits 1.
    steps="$steps && { n8n execute --id=$id --rawOutput > /home/node/.n8n/$kind.out || true; }"
    docker run --rm --memory 4g --cpus 4 --entrypoint sh -e N8N_DIAGNOSTICS_ENABLED=false "${N8N_ARGS[@]}" \
        -e CREDS="$(credentials "$kind")" -v "$home/n8n":/home/node/.n8n \
        -v "$repo":"/home/node/.n8n/nodes/node_modules/$PKG":ro "$N8N_IMAGE" -c "$FIRST_START $steps"
    docker run --rm -v "$repo/e2e":/e2e:ro -v "$home/n8n":/out:ro "$NODE_IMAGE" \
        node /e2e/check.mjs "/out/$kind.out" "$kind" "$(jq -r .version package.json)"
}

# The keyed workflow's two credentials: the key under test, and one that is not.
# The stand-in's workflows take only the second: the stand-in reads any key.
credentials() {
    if [ "${1:-}" != "keyed" ]; then
        printf '[{"id":"e2eKey00000002","name":"Not a key","type":"internetDataApi","data":{"apiKey":"not-a-key"}}]'
        return
    fi
    printf '[{"id":"e2eKey00000001","name":"InternetData key","type":"internetDataApi","data":{"apiKey":"%s"}},' \
        "$INTERNETDATA_KEY"
    printf '{"id":"e2eKey00000002","name":"Not a key","type":"internetDataApi","data":{"apiKey":"not-a-key"}}]'
}

main "$@"
