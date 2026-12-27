#!/bin/zsh
# Rehearse the real AWS setup on this Mac: no account, no cost. Needs colima, docker and terraform.
# Floci (a stand-in for AWS) runs in its own virtual machine that can't see your files; it's deleted at the end.
set -euo pipefail
FLOCI=floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687 # 2.7.0
HERE=${0:A:h}; export WAYWORD=${HERE:h:h} TF_VAR_alert_email=alerts@example.com TF_IN_AUTOMATION=1
export DOCKER_HOST=unix://$HOME/.colima/rehearsal/docker.sock
T=$(mktemp -d); trap 'rm -rf "$T"; colima delete rehearsal --force --data >/dev/null 2>&1 || true' EXIT
colima status rehearsal >/dev/null 2>&1 || colima start rehearsal --activate=false --mount none --cpus 2 --memory 3 --disk 15 >/dev/null 2>&1
docker rm -f floci >/dev/null 2>&1 || true
docker network inspect wayword-rehearsal >/dev/null 2>&1 || docker network create wayword-rehearsal >/dev/null
docker run -d --name floci --network wayword-rehearsal -p 127.0.0.1:4566:4566 -v /var/run/docker.sock:/var/run/docker.sock \
  -e FLOCI_SERVICES_LAMBDA_DOCKER_NETWORK=wayword-rehearsal -e FLOCI_SERVICES_IAM_ENFORCEMENT_ENABLED=true \
  -e FLOCI_BASE_URL=http://localhost.floci.io:4566 -e FLOCI_HOSTNAME=localhost.floci.io $FLOCI >/dev/null
for i in {1..60}; do curl -sf -m 2 localhost:4566/_floci/health >/dev/null && break; sleep 0.5; done
rsync -a --exclude '*.tfvars' --exclude '*.tfstate*' "$WAYWORD/infra" "$WAYWORD/server" "$T/"
cp "$HERE"/*.mjs "$T/"; cp "$HERE/rehearsal_override.tf" "$T/infra/"
cd "$T/infra"
terraform init -input=false >/dev/null
apply() { terraform plan -input=false -no-color -out=r.plan "$@" >/dev/null; terraform apply -input=false -no-color r.plan | grep 'complete!'; }
echo "Build";              apply
echo "Nothing left over";  terraform plan -input=false -detailed-exitcode >/dev/null && echo "ok   a second plan changes nothing"
echo "Deletion guard";     if terraform plan -destroy -input=false >/dev/null 2>&1; then echo "FAIL could be deleted"; exit 1; else echo "ok   refuses to be deleted"; fi
echo "Accounts and sync";  node "$T/phones.mjs"
echo "Off switch";         node "$T/off.mjs"
echo "Take down";          cp "$HERE/teardown_override.tf.off" teardown_override.tf; apply; apply -destroy
