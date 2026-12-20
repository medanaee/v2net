export type ConfigProtocol = 'vmess' | 'vless' | 'trojan' | 'shadowsocks' | 'unknown';

export type ConfigStatus = 'untested' | 'disconnected' | 'working';

export interface ConfigItem {
  id: string;
  groupId: string;
  name: string;
  protocol: ConfigProtocol;
  address: string;
  port: number;
  uuid?: string;
  secret?: string; // password for trojan/ss
  type?: string; // method for shadowsocks or header type
  network?: string; // ws, tcp, grpc, h2, http
  headerType?: string; // none, srtp, utp, wechat-video, dtls
  path?: string;
  host?: string;
  sni?: string;
  tls?: string; // tls, reality, none
  alpn?: string;
  pbk?: string; // publicKey for REALITY
  sid?: string; // shortId for REALITY
  fp?: string; // fingerprint (chrome, firefox, safari, etc.)
  flow?: string; // XTLS flow (xtls-rprx-vision, etc)
  mode?: string; // stream mode for xhttp
  extra?: Record<string, any>; // extra settings for xhttp
  encryption?: string; // vless encryption (e.g. mlkem768x25519plus...)
  raw: string; // Original URL link
  
  // Realtime test results
  status: ConfigStatus;
  testStage?: number; // current passed stages in multi-stage
  realDelay?: number | null; // ms (-1 or null if failed)
  /** ISO 3166-1 alpha-2 of exit IP seen through the config during real-delay */
  countryCode?: string | null;
  downloadSpeed?: number | null; // Bytes/sec or MB/s
  uploadSpeed?: number | null; // Bytes/sec or MB/s
  /** Site Test results: site id → ok / fail; missing key = untested */
  siteResults?: Record<string, boolean | null>;

  // Traffic stats
  trafficToday?: { tx: number; rx: number; date: string };
  trafficTotal?: { tx: number; rx: number };
}

export interface SubscriptionInfo {
  /** Raw summary string from dummy config or header (e.g. "📅 15 Days - 📊 75.66 GB / 250.0 GB") */
  raw?: string;
  /** Remaining days as string or human-readable (e.g. "15 Days" or "15 روز") */
  remainingDays?: string;
  /** Expiration date string (e.g. "2026-09-15") */
  expireDate?: string;
  /** Upload traffic in bytes */
  upload?: number;
  /** Download traffic in bytes */
  download?: number;
  /** Used traffic formatted string (e.g. "75.66 GB") */
  usedTraffic?: string;
  /** Total traffic formatted string (e.g. "250.0 GB") */
  totalTraffic?: string;
  /** Percentage used (0 to 100) */
  percentUsed?: number;
}

export interface Group {
  id: string;
  name: string;
  createdTime: number;
  /** Optional subscription URL. When set, group is read-only (no paste/delete). */
  subscriptionUrl?: string;
  /** Last successful subscription refresh (ms). */
  lastUpdated?: number;
  /** Subscription metadata / info (traffic, expiration, remaining days) */
  subscriptionInfo?: SubscriptionInfo;
}

export function isSubscriptionGroup(group: Group | undefined | null): boolean {
  return !!group?.subscriptionUrl?.trim();
}

export type RoutingAction = 'proxy' | 'direct' | 'block';

export interface CustomRoutingRule {
  id: string;
  pattern: string;
  action: RoutingAction;
  enabled: boolean;
}

export interface CustomRoutingSettings {
  enabled: boolean;
  rules: CustomRoutingRule[];
}

export interface AppSettings {
  theme: 'dark' | 'light';
  language: 'fa' | 'en';
  acrylicBlur: boolean;
  testWorkers: number;
  multiStageTesting: boolean;
  multiStageCount: number;
  testUrls: {
    realDelay: string[];
    selectedRealDelayUrl: string;
    downloadUrl: string;
    uploadUrl: string;
  };
  localPort: number;
  tunMtu: number;
  allowLan: boolean;
  customRouting: CustomRoutingSettings;
  systemProxyMode: 'set' | 'clear' | 'dont_change';
  activeConfigId: string | null;
  showTrafficStats: boolean;
  /** Once true, never show the secondary-sort tip toast again. */
  hasSeenSecondarySortTip: boolean;
  /** Selected site ids from SITE_CATALOG for Site Test (min 1). */
  siteTestSelectedIds: string[];
}
