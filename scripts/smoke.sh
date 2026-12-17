#!/usr/bin/env bash
# Usage: npm run dev (other terminal), then: bash scripts/smoke.sh [base_url]
BASE=${1:-http://localhost:3000}
pass=0; fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1 (expected $2, got $3)"; fail=$((fail+1)); fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
C1=(-H "x-user-id: creator-1" -H "x-user-role: Creator" -H "content-type: application/json")
C2=(-H "x-user-id: creator-2" -H "x-user-role: Creator" -H "content-type: application/json")
R1=(-H "x-user-id: reviewer-1" -H "x-user-role: Reviewer" -H "content-type: application/json")

check "no auth -> 401" 401 "$(code $BASE/api/requests)"
check "invalid body -> 400" 400 "$(code -X POST "${C1[@]}" -d '{"title":""}' $BASE/api/requests)"
check "malformed json -> 400" 400 "$(code -X POST "${C1[@]}" -d '{bad' $BASE/api/requests)"
check "reviewer create -> 403" 403 "$(code -X POST "${R1[@]}" -d '{"title":"t","description":"d"}' $BASE/api/requests)"

RES=$(curl -s -X POST "${C1[@]}" -d '{"title":"Laptop","description":"Need a new laptop"}' $BASE/api/requests)
ID=$(echo "$RES" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "$RES" | grep -q '"status":"Draft"' && check "create defaults Draft" ok ok || check "create defaults Draft" ok bad
echo "$RES" | grep -q '"category":"Other"' && echo "$RES" | grep -q '"priority":"Medium"' && check "create defaults category/priority" ok ok || check "create defaults category/priority" ok bad
check "invalid category -> 400" 400 "$(code -X POST "${C1[@]}" -d '{"title":"t","description":"d","category":"Snacks"}' $BASE/api/requests)"

T="$BASE/api/requests/$ID/transition"
check "reviewer can't see Draft -> 404" 404 "$(code "${R1[@]}" $BASE/api/requests/$ID)"
check "approve Draft by creator -> 403" 403 "$(code -X POST "${C1[@]}" -d '{"action":"approve"}' $T)"
check "other creator submits -> 404" 404 "$(code -X POST "${C2[@]}" -d '{"action":"submit"}' $T)"
check "unknown action -> 400" 400 "$(code -X POST "${C1[@]}" -d '{"action":"fly"}' $T)"
check "submit -> 200" 200 "$(code -X POST "${C1[@]}" -d '{"action":"submit"}' $T)"
check "submit twice -> 409" 409 "$(code -X POST "${C1[@]}" -d '{"action":"submit"}' $T)"
check "creator approves -> 403" 403 "$(code -X POST "${C1[@]}" -d '{"action":"approve"}' $T)"
check "reviewer cancels -> 403" 403 "$(code -X POST "${R1[@]}" -d '{"action":"cancel"}' $T)"
check "approve -> 200" 200 "$(code -X POST "${R1[@]}" -d '{"action":"approve"}' $T)"
check "cancel Approved -> 409" 409 "$(code -X POST "${C1[@]}" -d '{"action":"cancel"}' $T)"
check "reject Approved -> 409" 409 "$(code -X POST "${R1[@]}" -d '{"action":"reject"}' $T)"
check "missing id -> 404" 404 "$(code "${C1[@]}" $BASE/api/requests/nope)"
check "list -> 200" 200 "$(code "${R1[@]}" $BASE/api/requests)"

R2=$(curl -s -X POST "${C1[@]}" -d '{"title":"B","description":"b"}' $BASE/api/requests | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
T2="$BASE/api/requests/$R2/transition"
check "cancel Draft -> 200" 200 "$(code -X POST "${C1[@]}" -d '{"action":"cancel"}' $T2)"
check "submit Cancelled -> 409" 409 "$(code -X POST "${C1[@]}" -d '{"action":"submit"}' $T2)"

check "stats -> 200" 200 "$(code "${C1[@]}" $BASE/api/stats)"
check "stats without auth -> 401" 401 "$(code $BASE/api/stats)"
check "extract status -> 200" 200 "$(code "${C1[@]}" $BASE/api/extract)"
check "reviewer drafts with AI -> 403" 403 "$(code -X POST "${R1[@]}" -d '{"text":"please order a laptop"}' $BASE/api/extract)"

echo "---- $pass passed, $fail failed"; [ $fail -eq 0 ]
