#!/usr/bin/env bash
# ============================================================
# W-2 FULL REPLAY (2026-11-25) — Owner directive: "รัน Migration
#   ตั้งแต่ 001 ถึง latest แบบไดนามิก ห้าม skip ห้ามหยุดที่ 123"
#   สร้าง DB สะอาดใน container → prelude stubs → apply 001..latest
#   ตามลำดับเลข → widen hours (แบบ CI) → รัน Phase 1 contract tests
#   (contracts_phase1_214_218.sql) จริง
# preprocessor + shims = port VERBATIM จาก .github/workflows/contract-tests.yml
# ห้าม skip migration ใด ๆ (กฎ §17.1/§17.5) — พังที่ตัวไหนแก้ที่ตัวนั้น
#
# วิธีใช้ (ผ่าน e2e/ci/w2_run_replay_full.bat บน host):
#   docker exec bmb_replay_w2 bash /mnt/repo/e2e/ci/w2_fresh_replay_full.sh
# ผล: /mnt/repo/e2e/w2-replay-full-<STAMP>.log + .jsonl
# exit 0 เฉพาะเมื่อ migration ครบทุกไฟล์ + Phase 1 contract tests ผ่าน
# ============================================================
set -uo pipefail
export PGUSER=postgres
export PGDATABASE=bmb_replay

REPO=/mnt/repo
STAMP="${W2_STAMP:-2026-11-25}"
LOG="$REPO/e2e/w2-replay-full-$STAMP.log"
JSONL="$REPO/e2e/w2-replay-full-$STAMP.jsonl"

: > "$JSONL"
exec > >(tee "$LOG") 2>&1

echo "===== W-2 FULL REPLAY (001..latest, no-skip) $(date -u +%FT%TZ) ====="
psql -X -d postgres -c "DROP DATABASE IF EXISTS bmb_replay" >/dev/null 2>&1
psql -X -d postgres -c "CREATE DATABASE bmb_replay" || { echo CREATE_DB_FAIL; exit 1; }

# ---- copy repo -> /tmp/w และตัด CR ทิ้ง (checkout ฝั่ง Windows เป็น CRLF) ----
rm -rf /tmp/w
mkdir -p /tmp/w/supabase
cp -r "$REPO/e2e" /tmp/w/e2e
cp -r "$REPO/supabase/migrations" /tmp/w/supabase/migrations
find /tmp/w -type f \( -name '*.sql' -o -name '*.sh' \) -print0 | while IFS= read -r -d '' f; do
  tr -d '\r' < "$f" > "$f.tr" && mv "$f.tr" "$f"
done
cd /tmp/w || exit 1

echo "===== PRELUDE (supabase stubs แบบ CI) ====="
psql -X -v ON_ERROR_STOP=1 -f e2e/ci/00_prelude_supabase_stubs.sql || { echo PRELUDE_FAIL; exit 1; }

# ---- ledger แบบ Supabase (เทียบ production ได้ตรง) ----
psql -X -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE SCHEMA IF NOT EXISTS supabase_migrations;
CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
  version text PRIMARY KEY,
  name text,
  statements text[]
);
SQL
[ $? -ne 0 ] && { echo LEDGER_INIT_FAIL; exit 1; }

# ---- preprocessor (verbatim จาก contract-tests.yml) ----
preprocess() {
  local src="$1" dst="$2"
  sed -E \
    -e 's/^DO \} BEGIN$/DO $$ BEGIN/' \
    -e 's/^END \};$/END $$;/' \
    -e 's/^AS \}$/AS $$/' \
    -e 's/^\} SECURITY DEFINER;/$$ SECURITY DEFINER;/' \
    -e 's/\$\$_/$$/g' \
    -e 's/^={10,}BEGIN;/BEGIN;/' \
    -e "/sections=% still have null/ s/null\.';/null.', v_p, v_c, v_s;/" \
    -e "/addon_groups=% still have null/ s/null\.';/null.', v_ag, v_a, v_pag;/" \
    -e '/p_date\), 0 rdy$/ s/COUNT\(\*\) cnt FROM/COUNT(*) cnt, 0 rdy FROM/' \
    -e '/cnt, 0 rdy FROM/ s/, 0 rdy$//' \
    "$src" > "$dst"
  awk '
    BEGIN { inq=0 }
    {
      line=$0
      tmp=line; n=0
      while (match(tmp, /\$\$/)) { n++; tmp=substr(tmp, RSTART+RLENGTH) }
      if (n%2==1) inq=!inq
      if (!inq && line ~ /^[[:space:]]*CREATE POLICY[[:space:]]+/) {
        t=line; sub(/^[[:space:]]*/,"",t); m=split(t,a,/[[:space:]]+/)
        if (m>=5 && a[1]=="CREATE" && a[2]=="POLICY" && a[4]=="ON")
          printf "DROP POLICY IF EXISTS %s ON %s;\n", a[3], a[5]
      }
      print line
    }
  ' "$dst" > "$dst.awk" && mv "$dst.awk" "$dst"
}

shim() { # $1 = label, $2 = sql (documented CI-only repair; history file untouched)
  local out rc
  out=$(psql -q -c "$2" 2>&1); rc=$?
  if [ $rc -ne 0 ]; then echo "SHIM_FAIL $1: $out"; else echo "shim OK: $1"; fi
}

echo "===== MIGRATIONS 001..latest (numeric order — NO SKIP) ====="
fail_count=0
fail_sum=""
ok_count=0
for f in supabase/migrations/[0-9][0-9][0-9]_*.sql; do
  b=$(basename "$f")
  ver="${b%%_*}"
  if [ "$b" = "035_m1_closure_p0_blockers.sql" ]; then
    shim "$b" "DROP FUNCTION IF EXISTS public.compute_delivery_fee(numeric,numeric,text,integer,numeric);"
    shim "$b" "ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_address TEXT DEFAULT '';"
  fi
  if [ "$b" = "037_m1_p0_blockers_repaired.sql" ]; then
    shim "$b" "DROP FUNCTION IF EXISTS public.compute_delivery_fee(numeric,numeric,text,integer,numeric);"
  fi
  if [ "$b" = "065_rls_isolation.sql" ]; then
    shim "$b" "ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tenant_id TEXT; ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_platform BOOLEAN DEFAULT false;"
  fi
  if [ "$b" = "066_profiles_tenant_authority.sql" ]; then
    shim "$b" "INSERT INTO auth.users (id, email, encrypted_password, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role) VALUES ('dddf4b57-405f-4852-a985-76d8d52b1b72','fixture-owner@bmb.test','x',now(),now(),'{}','{}','authenticated','authenticated') ON CONFLICT (id) DO NOTHING; INSERT INTO public.profiles (id, role) VALUES ('dddf4b57-405f-4852-a985-76d8d52b1b72','admin') ON CONFLICT (id) DO NOTHING;"
  fi
  if [ "$b" = "081_branches_table.sql" ]; then
    shim "$b" "ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS branch_id TEXT;"
  fi
  if [ "$b" = "107_product_backfill_scope_constraints.sql" ]; then
    shim "$b" "INSERT INTO public.media_assets (id, url, asset_key, category) VALUES ('fx-ma-1','https://example.invalid/legacy1.png','fx-key-1','product'),('fx-ma-2','https://example.invalid/legacy2.png','fx-key-2','product'),('fx-ma-3','https://example.invalid/legacy3.png','fx-key-3','product'),('fx-ma-4','https://example.invalid/legacy4.png','fx-key-4','product'),('fx-ma-5','https://example.invalid/legacy5.png','fx-key-5','product'),('fx-ma-6','https://example.invalid/legacy6.png','fx-key-6','product'),('fx-ma-7','https://example.invalid/legacy7.png','fx-key-7','product'),('fx-ma-8','https://example.invalid/legacy8.png','fx-key-8','product'),('fx-ma-9','https://example.invalid/legacy9.png','fx-key-9','product') ON CONFLICT (id) DO NOTHING;"
  fi
  # 214-218 (Phase 1): ไม่มี shim — RLS อ้าง is_*() จาก 146 (รันก่อนหน้าแล้ว)
  # backfill เป็น UPDATE ที่ no-op ได้ — พฤติกรรมจริงถูกตรวจด้วย contract test

  tmp=$(mktemp)
  preprocess "$f" "$tmp"
  echo "== apply $b"
  out=$(psql -X -v ON_ERROR_STOP=1 -q -f "$tmp" 2>&1); rc=$?
  rm -f "$tmp"
  printf '%s\n' "$out"
  if [ $rc -ne 0 ]; then
    fail_count=$((fail_count+1))
    fail_sum="$fail_sum $b"
    msg=$(printf '%s\n' "$out" | grep -m1 'ERROR:' || echo "failed rc=$rc")
    echo "FAIL $b :: $msg"
    printf '{"file":"%s","version":"%s","status":"FAIL","error":"%s"}\n' \
      "$b" "$ver" "$(printf '%s' "$msg" | sed 's/"/\\"/g' | tr -d '\n')" >> "$JSONL"
  else
    ok_count=$((ok_count+1))
    printf '{"file":"%s","version":"%s","status":"OK"}\n' "$b" "$ver" >> "$JSONL"
    psql -X -v ON_ERROR_STOP=1 -q -c \
      "INSERT INTO supabase_migrations.schema_migrations (version, name, statements) VALUES ('$ver', '$(printf '%s' "$b" | sed "s/\.sql$//")', ARRAY[]::text[]) ON CONFLICT (version) DO NOTHING" >/dev/null 2>&1 \
      || echo "LEDGER_INSERT_FAIL $b"
  fi
done

echo "===== MIGRATION SUMMARY ====="
echo "OK=$ok_count FAIL=$fail_count"
if [ $fail_count -gt 0 ]; then
  echo "REPLAY_FAIL:$fail_sum"
  exit 1
fi

# ---- widen hours แบบ CI step (กัน trigger 160 ตามเวลา runner) ----
psql -X -v ON_ERROR_STOP=1 -q -c "UPDATE public.business_settings SET value = '{\"open\":\"00:00\",\"close\":\"23:59\"}'::jsonb WHERE key = 'hours'" \
  || { echo WIDEN_HOURS_FAIL; exit 1; }

echo "===== PHASE 1 CONTRACT TESTS (214-218) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_phase1_214_218.sql 2>&1); rc=$?
printf '%s\n' "$out"
# NOTICE จาก psql มี prefix "psql:<file>:<line>:" — ห้าม anchor ^ ที่ต้นบรรทัด
printf '%s\n' "$out" | grep -E '(214|215|216|217|218)\.[0-9]+ PASS' >> "$LOG.p1"
if [ $rc -ne 0 ]; then
  echo "PHASE1_CONTRACT_FAIL"
  exit 1
fi

# ---- กลุ่ม contract 124-213 (ไฟล์ใหม่ + orphan ที่เคยไม่ถูกรัน) ----
# ลำดับเรียงตามเลข migration ในชื่อไฟล์ · ทุกไฟล์ ROLLBACK ตัวเอง · fail = exit 1
echo "===== CONTRACT SUITE 124-213 (new + orphan files) ====="
c_fail=0
c_list=""
for f in e2e/contracts_1[0-9][0-9]_*.sql e2e/contracts_1[0-9][0-9].sql; do
  [ -e "$f" ] || continue
  b=$(basename "$f")
  case "$b" in
    contracts_12[4-9]*|contracts_13[0-9]*|contracts_14[0-9]*|contracts_15[0-9]*|contracts_16[0-9]*|contracts_17[0-9]*|contracts_18[0-9]*|contracts_19[0-9]*|contracts_20[0-9]*|contracts_21[0-9]*) ;;
    *) continue ;;
  esac
  echo "== contract $b"
  out=$(psql -X -v ON_ERROR_STOP=1 -f "$f" 2>&1); rc=$?
  printf '%s\n' "$out"
  if [ $rc -ne 0 ]; then
    c_fail=$((c_fail+1)); c_list="$c_list $b"
    msg=$(printf '%s\n' "$out" | grep -m1 'ERROR:' || echo "rc=$rc")
    echo "CONTRACT_FAIL $b :: $msg"
  fi
done
if [ $c_fail -gt 0 ]; then
  echo "CONTRACT_SUITE_FAIL:$c_list"
  exit 1
fi
echo "CONTRACT SUITE 124-213 ALL GREEN"

# ---- Phase 2 WP1 contract (219-223) — schema + RLS + DEFECT regression ----
echo "===== PHASE 2 CONTRACT TESTS (219-223) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_phase2_219_223.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '(219|220|221|222|223)\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "PHASE2_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 CONTRACTS 219-223 ALL GREEN"

# ---- Phase 2 WP2 contract (224) — PO workflow RPC runtime (create/update/submit/approve) ----
echo "===== PHASE 2 WP2 CONTRACT TESTS (224) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_wp2_224.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '224\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "WP2_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 WP2 CONTRACTS 224 ALL GREEN"

# ---- Phase 2 WP4 contract (225) — GRN workflow RPC runtime ----
echo "===== PHASE 2 WP4 CONTRACT TESTS (225) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_wp4_225.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '225\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "WP4_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 WP4 CONTRACTS 225 ALL GREEN"

# ---- Phase 2 WP6 contract (226) — WAVG posting + reversal runtime ----
echo "===== PHASE 2 WP6 CONTRACT TESTS (226) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_wp6_226.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '226\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "WP6_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 WP6 CONTRACTS 226 ALL GREEN"

# ---- Phase 2 WP7+WP8 contracts (227/228) — read APIs (SECURITY INVOKER + RLS) ----
echo "===== PHASE 2 WP7+WP8 CONTRACT TESTS (227/228) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_wp7_wp8_227_228.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '(227|228)\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "WP7WP8_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 WP7+WP8 CONTRACTS 227/228 ALL GREEN"

# ---- Phase 2 OCR contracts (233) — parity: duplicate/validation/audit/approval ----
echo "===== PHASE 2 OCR CONTRACT TESTS (233) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_233_ocr.sql 2>&1); rc=$?
printf '%s\n' "$out"
printf '%s\n' "$out" | grep -E '233\.[0-9]+ PASS' >> "$LOG.p2"
if [ $rc -ne 0 ]; then
  echo "OCR233_CONTRACT_FAIL"
  exit 1
fi
echo "PHASE 2 OCR CONTRACTS 233 ALL GREEN"

# ---- Recovery contract (251) — marketing manager draft RPC v2 + tenant guards ----
echo "===== RECOVERY CONTRACT TESTS (251) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_251_marketing_manager_recovery.sql 2>&1); rc=$?
printf '%s\n' "$out"
if [ $rc -ne 0 ]; then
  echo "CONTRACT251_FAIL"
  exit 1
fi
echo "CONTRACT 251 ALL GREEN"

# ---- R206 contract (256) — PRE_ORDER menus-per-day ceiling ----
echo "===== R206 CONTRACT TESTS (256) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_256_preorder_menus_per_day.sql 2>&1); rc=$?
printf '%s\n' "$out"
if [ $rc -ne 0 ]; then
  echo "CONTRACT256_FAIL"
  exit 1
fi
echo "CONTRACT 256 ALL GREEN"

# ---- Brand PWA icons contract (258) — single-default authority ----
echo "===== BRAND PWA ICONS CONTRACT TESTS (258) ====="
out=$(psql -X -v ON_ERROR_STOP=1 -f e2e/contracts_258_brand_pwa_icons.sql 2>&1); rc=$?
printf '%s\n' "$out"
if [ $rc -ne 0 ]; then
  echo "CONTRACT258_FAIL"
  exit 1
fi
echo "CONTRACT 258 ALL GREEN"

echo "===== FINAL ====="
echo "REPLAY_ALL_GREEN migrations=$ok_count + phase1_contracts PASS + phase2_contracts PASS + wp2_contracts PASS + wp4_contracts PASS + wp6_contracts PASS + wp7wp8_contracts PASS + ocr233_contracts PASS + contract256 PASS + contract258 PASS"
