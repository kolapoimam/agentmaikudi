#!/usr/bin/env bash
# End to end test against a local server started with MOCK_PROVIDER=1.
set -euo pipefail
B=${BASE:-http://localhost:3100}
j() { python3 -c "import sys,json;print(json.load(sys.stdin)$1)"; }

pay() { # name email amount -> ref
  local r; r=$(curl -s -X POST $B/api/pay -H 'content-type: application/json' -d "{\"name\":\"$1\",\"email\":\"$2\",\"amount\":$3}")
  local url; url=$(echo "$r" | j "['url']"); local ref; ref=$(echo "$r" | j "['ref']")
  curl -s -o /dev/null "$url"
  echo "$ref"
}
LOG=${LOG:-/tmp/maikudi.log}
refund() { # email ref -> case id, confirms the emailed code like a customer would
  local id; id=$(curl -s -X POST $B/api/refund -H 'content-type: application/json' -d "{\"email\":\"$1\",\"payment_ref\":\"$2\",\"reason\":\"I changed my mind\"}" | j "['id']")
  sleep 0.3
  local code; code=$(grep -o "code is [0-9]\{6\}" "$LOG" | tail -1 | grep -o "[0-9]\{6\}")
  curl -s -o /dev/null -X POST $B/api/refund/verify -H 'content-type: application/json' -d "{\"id\":\"$id\",\"code\":\"$code\"}"
  echo "$id"
}
wait_final() {
  for i in $(seq 1 40); do
    s=$(curl -s $B/api/case/$1 | j "['case']['status']")
    case "$s" in refunded|rejected|refund_failed|error) echo "$s"; return;; esac
    sleep 0.5
  done
  echo "timeout($s)"
}

R1=$(pay "Ngozi Adebayo-Okonkwo" ngozi@example.com 2000)
echo "payment $R1 -> $(curl -s $B/api/payment/$R1 | j "['status']")"
C1=$(refund ngozi@example.com $R1); echo "happy path: $(wait_final $C1)"
C2=$(refund ngozi@example.com $R1); echo "second refund same payment: $(wait_final $C2)"
R2=$(pay "Tunde" tunde@example.com 1500)
C3=$(refund someone.else@example.com $R2); echo "wrong email: $(wait_final $C3)"
R3=$(pay "Amina" amina@example.com 15000)
C4=$(refund amina@example.com $R3); echo "over cap: $(wait_final $C4)"
C5=$(refund amina@example.com MK-ZZZZZZ); echo "unknown ref: $(wait_final $C5)"
BAD=$(curl -s -X POST $B/api/refund -H 'content-type: application/json' -d '{"email":"amina@example.com","payment_ref":"'$R3'","reason":"test"}' | j "['id']")
echo "wrong code: $(curl -s -X POST $B/api/refund/verify -H 'content-type: application/json' -d '{"id":"'$BAD'","code":"000000"}')"
echo "case left waiting: $(curl -s $B/api/case/$BAD | j "['case']['status']")"
echo "--- steps for happy path"
curl -s $B/api/case/$C1 | python3 -c "import sys,json;d=json.load(sys.stdin);[print(' ',s['kind'],'|',s['title'],'|',(s['detail'] or '').replace(chr(10),' / ')) for s in d['steps']];print('  explanation:',d['case']['explanation'])"
echo "--- steps for over cap"
curl -s $B/api/case/$C4 | python3 -c "import sys,json;d=json.load(sys.stdin);[print(' ',s['kind'],'|',s['title']) for s in d['steps']];print('  explanation:',d['case']['explanation'])"
