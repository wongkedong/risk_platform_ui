import { httpClient } from '@risk-platform/shared-ui';

export interface CaptchaResult {
  captchaId: string;
  imageBase64: string;
  expiresInSeconds: number;
}

export interface LoginPayload {
  username: string;
  password: string;
  captchaId: string;
  captchaCode: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface PortalUser {
  userId: string;
  username: string;
  orgId: string;
  adminFlag: string;
  status: number;
  admin: boolean;
}

export interface PortalRole {
  roleId: string;
  roleName: string;
}

export interface PortalMenuNode {
  moduleId: string;
  moduleName: string;
  parentModuleId: string | null;
  groupId: string | null;
  sysId: string | null;
  moduleType: string | null;
  order: number | null;
  icon: string | null;
  permissionTag: string | null;
  showFlag: string | null;
  urlPath: string | null;
  routerUrl: string | null;
  componentUrl: string | null;
  workspace?: 'BUSINESS' | 'ADMIN' | 'COMMON' | string;
  children: PortalMenuNode[];
}

export interface PortalProfile {
  user: PortalUser;
  roles: PortalRole[];
  permissions: string[];
  menus: PortalMenuNode[];
  workspaces?: string[];
  menusByWorkspace?: Record<string, PortalMenuNode[]>;
}

export interface CapabilityModule {
  moduleId: string;
  name: string;
  version: string;
  requiredModules: string[];
  enabled: boolean;
}

export interface CapabilitiesResponse {
  modules: CapabilityModule[];
  total: number;
}

export interface BizDateView {
  bizDate: string | null;
  sysDate: string | null;
  jxuSysDate: string | null;
}

export interface DownloadRecord {
  taskId: string;
  taskType: string | null;
  source: string | null;
  name: string | null;
  functionCode: string | null;
  fileType: string | null;
  status: string | null;
  fileName: string | null;
  resultFile: string | null;
  reusltFile: string | null;
  fileSize: string | null;
  totalRows: number | null;
  totalDataSize: number | null;
  currentProgress: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DownloadPage {
  records: DownloadRecord[];
  items?: DownloadRecord[];
  list?: DownloadRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CancelDownloadResult {
  taskId: string;
  cancelled: boolean;
  status: string;
}

export function fetchCaptcha(): Promise<CaptchaResult> {
  return httpClient.get<CaptchaResult>('/api/v1/auth/captcha', {
    auth: false,
    retryOnUnauthorized: false,
  });
}

export function login(payload: LoginPayload): Promise<TokenResponse> {
  return httpClient.post<TokenResponse>('/api/v1/auth/login', payload, {
    auth: false,
    retryOnUnauthorized: false,
  });
}

export function logout(): Promise<{ loggedOut: boolean }> {
  return httpClient.post<{ loggedOut: boolean }>('/api/v1/auth/logout', {});
}

export function changePassword(
  oldPassword: string,
  newPassword: string,
): Promise<{ changed: boolean }> {
  return httpClient.post<{ changed: boolean }>('/api/v1/auth/password', {
    oldPassword,
    newPassword,
  });
}

export function fetchProfile(): Promise<PortalProfile> {
  return httpClient.get<PortalProfile>('/api/v1/platform/profile');
}

export function fetchCapabilities(): Promise<CapabilitiesResponse> {
  return httpClient.get<CapabilitiesResponse>('/api/v1/platform/capabilities');
}

export function fetchBizDate(): Promise<BizDateView> {
  return httpClient.get<BizDateView>('/api/v1/platform/biz-date');
}

export function advanceBizDate(targetDate: string): Promise<BizDateView> {
  return httpClient.post<BizDateView>('/api/v1/platform/biz-date/advance', { targetDate });
}

export function fetchDownloads(page = 1, pageSize = 10): Promise<DownloadPage> {
  return httpClient.get<DownloadPage>('/api/v1/platform/downloads', {
    params: { page, pageSize },
  });
}

export function cancelDownload(taskId: string): Promise<CancelDownloadResult> {
  return httpClient.post<CancelDownloadResult>(
    `/api/v1/platform/downloads/${encodeURIComponent(taskId)}/cancel`,
    {},
  );
}

export function pageDownloadRecords(page: DownloadPage | null | undefined): DownloadRecord[] {
  if (!page) {
    return [];
  }
  if (Array.isArray(page.records)) {
    return page.records;
  }
  if (Array.isArray(page.items)) {
    return page.items;
  }
  if (Array.isArray(page.list)) {
    return page.list;
  }
  return [];
}
