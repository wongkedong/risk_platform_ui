const ERROR_MESSAGE_MAP: Record<string, string> = {
  // 10xxx common
  '10001': '参数非法',
  '10409': '幂等冲突，请稍后重试',
  // 20xxx model / dialect
  '20001': '模型不存在',
  '20002': 'SQL 安全校验拒绝',
  '20003': '不支持的数据库方言',
  '20004': '模型循环引用',
  // 30xxx ETL
  '30001': 'ETL 读取失败',
  '30002': 'ETL 行数校验不一致',
  '30003': 'ETL 处理校验失败',
  '30004': 'ETL 写入合并失败',
  // 40xxx fin ACL
  '40001': '算法服务不可达',
  '40002': '算法服务返回失败',
  '40003': '算法数据库过程执行失败',
  '40004': '算法服务超时',
  '40005': '算法结果结构不符契约',
  // 50xxx batch ACL
  '50001': '批处理任务受理失败',
  '50002': '批处理状态轮询超时',
  '50003': '批处理取消失败',
  // 70xxx auth
  '70001': '未登录或登录已过期',
  '70002': '访问令牌无效或已过期',
  '70003': '无权限访问该资源',
  '70004': '账号已锁定，请稍后再试',
  '70005': '新密码不能与最近使用过的密码相同',
  // 80xxx cache / 90xxx system
  '80001': '缓存降级',
  '90000': '系统异常',
};

import type { ApiErrorPayload, ErrorDetail } from './types';

export class ApiError extends Error implements ApiErrorPayload {
  readonly code: string;
  readonly traceId: string;
  readonly status?: number;
  readonly path?: string | null;
  readonly details?: ErrorDetail[];
  readonly timestamp?: string;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiError';
    this.code = payload.code;
    this.traceId = payload.traceId ?? '';
    this.status = payload.status;
    this.path = payload.path;
    this.details = payload.details;
    this.timestamp = payload.timestamp;
  }
}

export function createApiError(payload: ApiErrorPayload): ApiError {
  return new ApiError(payload);
}

const SEGMENT_FALLBACK: Record<string, string> = {
  '10': '请求参数或公共校验异常',
  '20': '数据模型或方言服务异常',
  '30': 'ETL 处理异常',
  '40': '算法服务调用异常',
  '50': '异步批处理任务异常',
  '60': '业务处理异常',
  '70': '认证或权限异常',
  '80': '缓存或基础设施异常',
  '90': '系统内部异常',
};

export function resolveErrorMessage(code: string | number | null | undefined, fallback?: string): string {
  if (code === null || code === undefined) {
    return fallback && fallback.trim() ? fallback : '未知错误';
  }
  const key = String(code).trim();
  const mapped = ERROR_MESSAGE_MAP[key];
  if (mapped) {
    return fallback && fallback.trim() && fallback !== mapped ? `${mapped}（${fallback}）` : mapped;
  }
  const segment = SEGMENT_FALLBACK[key.slice(0, 2)];
  if (fallback && fallback.trim()) {
    return fallback;
  }
  if (segment) {
    return `${segment}（错误码 ${key}）`;
  }
  return `请求失败（错误码 ${key}）`;
}

export function getFriendlyErrorMessage(code: string | number | null | undefined, fallback?: string): string {
  return resolveErrorMessage(code, fallback);
}

export function listKnownErrorCodes(): string[] {
  return Object.keys(ERROR_MESSAGE_MAP);
}

export { ERROR_MESSAGE_MAP };
