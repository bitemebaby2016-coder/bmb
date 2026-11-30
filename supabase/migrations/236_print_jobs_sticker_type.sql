-- ============================================================
-- Bite Me Baby — Migration 236: PRINT JOBS — allow job_type 'sticker'
-- Task: Sticker shift row + NOTICE 2 rows + batch-print fix + sticker status
--
-- Why: sticker printing (Bluetooth/Niimbot) was fire-and-forget with NO audit
-- record. Owner wants the order summary page to show which orders already had a
-- sticker printed. print_jobs is the project's audit surface (see m128) — so we
-- extend it with a third job_type 'sticker' instead of inventing a parallel store.
--
-- Guarantees preserved from m128/m129/m158:
--   * state machine requested->sent->acknowledged->printed|failed (unchanged)
--   * deterministic id per (order,type) + ON CONFLICT DO NOTHING (idempotent)
--   * RLS policies (print_jobs_admin_all, print_jobs_staff_all) + grants intact
--   * enqueue_print_job / mark_print_job stay SECURITY DEFINER
-- Physical print is NEVER claimed without an explicit 'printed' mark.
-- ============================================================

-- ---------- 1) widen job_type CHECK (receipt, kitchen_ticket) -> + sticker ----------
ALTER TABLE public.print_jobs DROP CONSTRAINT IF EXISTS print_jobs_job_type_check;
ALTER TABLE public.print_jobs
  ADD CONSTRAINT print_jobs_job_type_check
  CHECK (job_type IN ('receipt', 'kitchen_ticket', 'sticker'));

-- ---------- 2) enqueue_print_job: accept 'sticker' (idempotent, unchanged shape) ----------
CREATE OR REPLACE FUNCTION public.enqueue_print_job(
  p_order_number text,
  p_job_type text,
  p_printer_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id text;
  v_uid uuid := auth.uid();
  v_row public.print_jobs%ROWTYPE;
BEGIN
  IF p_job_type NOT IN ('receipt', 'kitchen_ticket', 'sticker') THEN
    RAISE EXCEPTION 'ERR_INVALID_PRINT_JOB_TYPE';
  END IF;
  IF p_order_number IS NULL OR trim(p_order_number) = '' THEN
    RAISE EXCEPTION 'ERR_MISSING_ORDER';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = p_order_number) THEN
    RAISE EXCEPTION 'ERR_ORDER_NOT_FOUND';
  END IF;

  v_id := 'pj-' || p_order_number || '-' || p_job_type;
  INSERT INTO public.print_jobs (id, order_number, job_type, printer_id, requested_by)
  VALUES (v_id, p_order_number, p_job_type, NULLIF(trim(COALESCE(p_printer_id, '')), ''), v_uid::text)
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_row FROM public.print_jobs WHERE id = v_id;
  RETURN jsonb_build_object(
    'ok', true, 'id', v_row.id, 'status', v_row.status,
    'created_at', v_row.requested_at
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enqueue_print_job FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_print_job TO authenticated, service_role;

-- ---------- CONTRACT NOTES (236) ----------
-- * 'sticker' is a first-class job_type on the SAME audit surface (no new table).
-- * auto-enqueue triggers (m128) still only create receipt/kitchen_ticket rows;
--   the sticker row is enqueued explicitly by the print path (AdminOrders/AdminPos).
-- * mark_print_job (m128) is generic over job_type — no change required.