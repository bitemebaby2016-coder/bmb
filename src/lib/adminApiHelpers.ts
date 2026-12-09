import { supabase } from './supabase'
import { handleRpcError, logAndReturn, AdminApiResult, StructuredError } from './structuredError'

export interface PaginationParams {
  page: number
  pageSize: number
}

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export async function paginatedQuery<T>(
  queryBuilder: any,
  params: PaginationParams,
  source: string
): Promise<AdminApiResult<PaginatedResult<T>>> {
  const { page, pageSize } = params
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const { data, error, count } = await queryBuilder.range(from, to)

  if (error) {
    return handleRpcError(error, 'paginatedQuery', source, {
      data: [],
      total: 0,
      page,
      pageSize,
      hasMore: false,
    })
  }

  return {
    data: {
      data: data || [],
      total: count || 0,
      page,
      pageSize,
      hasMore: (data?.length || 0) === pageSize,
    },
    error: null,
  }
}

export async function singleQuery<T>(
  queryBuilder: any,
  source: string,
  operation: string = 'singleQuery'
): Promise<AdminApiResult<T | null>> {
  const { data, error } = await queryBuilder.single()

  if (error) {
    return handleRpcError(error, operation, source, null)
  }

  return { data, error: null }
}

export async function maybeSingleQuery<T>(
  queryBuilder: any,
  source: string,
  operation: string = 'maybeSingleQuery'
): Promise<AdminApiResult<T | null>> {
  const { data, error } = await queryBuilder.maybeSingle()

  if (error) {
    return handleRpcError(error, operation, source, null)
  }

  return { data, error: null }
}

export async function rpcCall<T>(
  rpcName: string,
  params: Record<string, any>,
  source: string,
  fallbackData: T | null = null
): Promise<AdminApiResult<T>> {
  const { data, error } = await supabase.rpc(rpcName, params)

  if (error) {
    return handleRpcError(error, rpcName, source, fallbackData)
  }

  return { data: data as T, error: null }
}

export async function storageUpload(
  bucket: string,
  path: string,
  file: File | Blob,
  options?: { upsert?: boolean; contentType?: string },
  source: string = 'storage'
): Promise<AdminApiResult<{ path: string; fullPath: string } | null>> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file, options)

  if (error) {
    return handleRpcError(error, `storage.upload ${bucket}/${path}`, source, null)
  }

  return { data: { path: data.path, fullPath: data.fullPath }, error: null }
}

export async function storageDelete(
  bucket: string,
  paths: string[],
  source: string = 'storage'
): Promise<AdminApiResult<boolean>> {
  const { data, error } = await supabase.storage.from(bucket).remove(paths)

  if (error) {
    return handleRpcError(error, `storage.delete ${bucket}`, source, false)
  }

  return { data: true, error: null }
}

export async function storageGetSignedUrl(
  bucket: string,
  path: string,
  expiresIn: number,
  source: string = 'storage'
): Promise<AdminApiResult<string | null>> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn)

  if (error) {
    return handleRpcError(error, `storage.signedUrl ${bucket}/${path}`, source, null)
  }

  return { data: data.signedUrl, error: null }
}

export function createAdminApiWrapper<TArgs extends any[], TResult>(
  source: string,
  operation: string,
  fn: (...args: TArgs) => Promise<AdminApiResult<TResult>>
) {
  return async (...args: TArgs): Promise<AdminApiResult<TResult>> => {
    try {
      return await fn(...args)
    } catch (error) {
      return logAndReturn(error, operation, source, null as TResult | null)
    }
  }
}

// Re-export from structuredError for convenience
export { logAndReturn }
export type { AdminApiResult, StructuredError }