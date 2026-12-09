import { writeAuditLog, pushAuditLogServer, AuditAction } from './auditLog'

export interface StructuredError {
  code: string
  message: string
  context?: Record<string, any>
  severity: 'low' | 'medium' | 'high' | 'critical'
  timestamp: string
  source: string
}

export interface AdminApiResult<T> {
  data: T | null
  error: StructuredError | null
}

export function createStructuredError(
  code: string,
  message: string,
  context: Record<string, any> = {},
  severity: 'low' | 'medium' | 'high' | 'critical' = 'medium',
  source: string = 'unknown'
): StructuredError {
  return {
    code,
    message,
    context,
    severity,
    timestamp: new Date().toISOString(),
    source,
  }
}

export function handleAdminApiError<T>(
  error: any,
  operation: string,
  source: string,
  fallbackData: T | null = null
): AdminApiResult<T> {
  const structuredError = createStructuredError(
    error?.code || 'UNKNOWN_ERROR',
    error?.message || String(error),
    { operation, originalError: error },
    'high',
    source
  )

  writeAuditLog({
    action: 'admin_dashboard_view' as AuditAction,
    entity_type: 'admin_api_error',
    entity_id: null,
    description: `${source}: ${operation} failed - ${structuredError.message}`,
    metadata: structuredError,
  })

  return { data: fallbackData, error: structuredError }
}

export function handleRpcError<T>(
  error: any,
  rpcName: string,
  source: string,
  fallbackData: T | null = null
): AdminApiResult<T> {
  return handleAdminApiError(error, `RPC ${rpcName}`, source, fallbackData)
}

export function handleStorageError<T>(
  error: any,
  operation: string,
  source: string,
  fallbackData: T | null = null
): AdminApiResult<T> {
  return handleAdminApiError(error, `Storage ${operation}`, source, fallbackData)
}

export function logAndReturn<T>(
  error: any,
  operation: string,
  source: string,
  fallbackData: T | null = null
): AdminApiResult<T> {
  return handleAdminApiError(error, operation, source, fallbackData)
}

export async function logAndThrow(error: any, operation: string, source: string): Promise<never> {
  const structuredError = createStructuredError(
    error?.code || 'UNKNOWN_ERROR',
    error?.message || String(error),
    { operation },
    'critical',
    source
  )

  writeAuditLog({
    action: 'admin_dashboard_view' as AuditAction,
    entity_type: 'admin_api_error',
    entity_id: null,
    description: `${source}: ${operation} failed - ${structuredError.message}`,
    metadata: structuredError,
  })

  throw error
}