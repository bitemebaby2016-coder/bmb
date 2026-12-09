// ============================================
// Bite Me Baby Admin API — OCR Documents (Phase 2 Cost Intelligence)
// DB-backed via SECURITY DEFINER/INVOKER RPC (migration 233) — RLS enforced.
// Approval writes price history only — never PO/GRN/WAVG (Owner §4).
// ============================================
import { supabase } from './supabase'
import { rpcCall, logAndReturn, AdminApiResult } from './adminApiHelpers'
import type { ApprovalLine, OcrDocStatus, OcrDocType, OcrDocument, OcrFields } from './ocr/types'

export type { OcrDocument, OcrDocStatus, OcrDocType, OcrFields, ApprovalLine }

export interface OcrCreateInput {
  docType: OcrDocType
  storagePath: string | null
  imageMime: string | null
  ocrRaw: unknown
  ocrFields: OcrFields
  modelUsed: string | null
  promptVersion: string | null
  contentHash: string | null
  tenantId: string | null
  branchId: string | null
}

const SOURCE = 'bmbAdminApi_ocr'

export async function createOcrDocument(input: OcrCreateInput): Promise<OcrDocument | null> {
  try {
    const result = await rpcCall<OcrDocument>(
      'ocr_create_document',
      {
        p_doc_type: input.docType,
        p_storage_path: input.storagePath,
        p_image_mime: input.imageMime,
        p_ocr_raw: input.ocrRaw ?? null,
        p_ocr_fields: input.ocrFields ?? {},
        p_model_used: input.modelUsed,
        p_prompt_version: input.promptVersion,
        p_content_hash: input.contentHash,
        p_tenant_id: input.tenantId,
        p_branch_id: input.branchId,
      },
      SOURCE,
      null
    )
    return result.data
  } catch (error) {
    logAndReturn(error, 'createOcrDocument', SOURCE, null)
    return null
  }
}

export async function listOcrDocuments(status?: OcrDocStatus, limit = 50): Promise<OcrDocument[]> {
  try {
    const result = await rpcCall<OcrDocument[]>(
      'ocr_list_documents',
      { p_status: status ?? null, p_limit: limit, p_offset: 0 },
      SOURCE,
      []
    )
    return result.data || []
  } catch (error) {
    logAndReturn(error, 'listOcrDocuments', SOURCE, [])
    return []
  }
}

export async function getOcrDocument(id: string): Promise<OcrDocument | null> {
  try {
    const result = await rpcCall<OcrDocument>(
      'ocr_get_document',
      { p_id: id },
      SOURCE,
      null
    )
    return result.data
  } catch (error) {
    logAndReturn(error, 'getOcrDocument', SOURCE, null)
    return null
  }
}

export async function approveOcrDocument(
  id: string,
  lines: ApprovalLine[],
  matchedSupplierId: string | null,
  note: string,
): Promise<OcrDocument | null> {
  try {
    const result = await rpcCall<OcrDocument>(
      'ocr_approve_document',
      { p_id: id, p_lines: lines, p_matched_supplier_id: matchedSupplierId, p_note: note },
      SOURCE,
      null
    )
    return result.data
  } catch (error) {
    logAndReturn(error, 'approveOcrDocument', SOURCE, null)
    return null
  }
}

export async function rejectOcrDocument(id: string, note: string): Promise<OcrDocument | null> {
  try {
    const result = await rpcCall<OcrDocument>(
      'ocr_reject_document',
      { p_id: id, p_note: note },
      SOURCE,
      null
    )
    return result.data
  } catch (error) {
    logAndReturn(error, 'rejectOcrDocument', SOURCE, null)
    return null
  }
}