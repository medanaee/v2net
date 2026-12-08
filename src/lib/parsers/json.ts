import { ConfigItem, ProtocolType } from '../../types/config';

/**
 * Safely encode UTF-8 string to base64 (for synthesizing vmess:// and ss:// links).
 */
function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Scan arbitrary mixed text (containing share links, comments, chat text, and JSON)
 * and extract every valid top-level JSON object or array block.
 */
export function extractJsonBlocks(rawText: string): { value: unknown; start: number; end: number }[] {
  const results: { value: unknown; start: number; end: number }[] = [];
  const len = rawText.length;
  let i = 0;

  while (i < len) {
    const ch = rawText[i];
    if (ch !== '{' && ch !== '[') {
      i++;
      continue;
    }

    const start = i;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let j = i; j < len; j++) {
      const c = rawText[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }

      if (c === '"') {
        inString = true;
      } else if (c === '{' || c === '[') {
        depth++;
      } else if (c === '}' || c === ']') {
        depth--;
        if (depth === 0) {
          end = j;
          break;
        }
        if (depth < 0) {
          break;
        }
      }
    }

    if (end !== -1) {
      const slice = rawText.slice(start, end + 1);
      try {
        const value = JSON.parse(slice);
        results.push({ value, start, end: end + 1 });
        i = end + 1;
        continue;
      } catch {
        // Not valid JSON (e.g. "[tag]" in text); keep scanning from next char
      }
    }

    i = start + 1;
  }

  return results;
}

function buildShareLink(item: Omit<ConfigItem, 'raw'>): string {
  const remark = encodeURIComponent(item.name || item.address);

  if (item.protocol === 'shadowsocks') {
    const userinfo = utf8ToBase64(`${item.type || 'aes-256-gcm'}:${item.secret || ''}`);
    return `ss://${userinfo}@${item.address}:${item.port}#${remark}`;
  }

  if (item.protocol === 'vmess') {
    const payload: Record<string, string | number> = {
      v: '2',
      ps: item.name || item.address,
      add: item.address,
      port: String(item.port),
      id: item.uuid || '',
      aid: '0',
      scy: 'auto',
      net: item.network || 'tcp',
      type: item.headerType || 'none',
      host: item.host || '',
      path: item.path || '',
      tls: item.tls === 'tls' ? 'tls' : '',
      sni: item.sni || '',
      alpn: item.alpn || '',
      fp: item.fp || '',
    };
    return `vmess://${utf8ToBase64(JSON.stringify(payload))}`;
  }

  if (item.protocol === 'trojan') {
    const params = new URLSearchParams();
    if (item.network && item.network !== 'tcp') params.set('type', item.network);
    if (item.tls) params.set('security', item.tls);
    if (item.sni) params.set('sni', item.sni);
    if (item.host) params.set('host', item.host);
    if (item.path) params.set('path', item.path);
    if (item.alpn) params.set('alpn', item.alpn);
    if (item.fp) params.set('fp', item.fp);
    if (item.mode) params.set('mode', item.mode);
    const qs = params.toString();
    return `trojan://${encodeURIComponent(item.secret || '')}@${item.address}:${item.port}${qs ? `?${qs}` : ''}#${remark}`;
  }

  // vless
  const params = new URLSearchParams();
  params.set('encryption', item.encryption || 'none');
  params.set('security', item.tls || 'none');
  params.set('type', item.network || 'tcp');
  if (item.headerType && item.headerType !== 'none') params.set('headerType', item.headerType);
  if (item.host) params.set('host', item.host);
  if (item.path) params.set('path', item.path);
  if (item.sni) params.set('sni', item.sni);
  if (item.alpn) params.set('alpn', item.alpn);
  if (item.fp) params.set('fp', item.fp);
  if (item.pbk) params.set('pbk', item.pbk);
  if (item.sid) params.set('sid', item.sid);
  if (item.flow) params.set('flow', item.flow);
  if (item.mode) params.set('mode', item.mode);
  if (item.extra) params.set('extra', JSON.stringify(item.extra));
  return `vless://${encodeURIComponent(item.uuid || '')}@${item.address}:${item.port}?${params.toString()}#${remark}`;
}

function finalizeConfig(base: Omit<ConfigItem, 'raw'>): ConfigItem {
  return {
    ...base,
    raw: buildShareLink(base),
  };
}

/**
 * Parse NapsternetV / v2rayNG `v2rayProfile` JSON object.
 * configType: 1 = VMess, 3 = Shadowsocks, 5 = VLESS, 6 = Trojan
 */
function parseV2rayProfile(
  profile: Record<string, any>,
  fallbackName: string | undefined,
  groupId: string,
  makeId: () => string
): ConfigItem[] {
  // If v2rayJson is embedded and non-empty, try parsing it as Xray JSON first
  if (typeof profile.v2rayJson === 'string' && profile.v2rayJson.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(profile.v2rayJson);
      const fromJson = parseJsonValueToConfigs(parsed, groupId, makeId, profile.remarks || fallbackName);
      if (fromJson.length > 0) return fromJson;
    } catch {
      // fall through to structured fields
    }
  }

  const address = String(profile.server || '').trim();
  const port = parseInt(String(profile.serverPort ?? ''), 10);
  if (!address || !Number.isFinite(port) || port <= 0) return [];

  const name = String(profile.remarks || fallbackName || address).trim();
  const cfgType = Number(profile.configType);

  let protocol: ProtocolType | null = null;
  if (cfgType === 1) protocol = 'vmess';
  else if (cfgType === 3) protocol = 'shadowsocks';
  else if (cfgType === 5) protocol = 'vless';
  else if (cfgType === 6) protocol = 'trojan';

  if (!protocol) return [];

  const network = String(profile.network || 'tcp').trim() || 'tcp';
  const headerType = String(profile.headerType || 'none').trim() || 'none';
  const security = String(profile.security || (protocol === 'trojan' ? 'tls' : 'none')).trim() || 'none';
  const host = String(profile.host || '').trim();
  const path = String(profile.path || '').trim();
  const sni = String(profile.sni || '').trim() || (security === 'tls' ? host : '');
  const alpn = String(profile.alpn || '').trim();
  const fp = String(profile.fingerPrint || profile.fp || '').trim();
  const pbk = String(profile.publicKey || profile.pbk || '').trim();
  const sid = String(profile.shortId || profile.sid || '').trim();
  const flow = String(profile.flow || '').trim();
  const mode = String(profile.xhttpMode || profile.mode || '').trim();

  if (protocol === 'shadowsocks') {
    const method = String(profile.method || 'aes-256-gcm').trim();
    const secret = String(profile.password || '').trim();
    return [
      finalizeConfig({
        id: makeId(),
        groupId,
        name,
        protocol: 'shadowsocks',
        address,
        port,
        secret,
        type: method,
        status: 'untested',
        realDelay: null,
        downloadSpeed: null,
        uploadSpeed: null,
      }),
    ];
  }

  if (protocol === 'vmess') {
    const uuid = String(profile.password || profile.id || '').trim();
    if (!uuid) return [];
    return [
      finalizeConfig({
        id: makeId(),
        groupId,
        name,
        protocol: 'vmess',
        address,
        port,
        uuid,
        network,
        headerType,
        host,
        path,
        tls: security,
        sni,
        alpn,
        fp,
        status: 'untested',
        realDelay: null,
        downloadSpeed: null,
        uploadSpeed: null,
      }),
    ];
  }

  if (protocol === 'trojan') {
    const secret = String(profile.password || '').trim();
    if (!secret) return [];
    return [
      finalizeConfig({
        id: makeId(),
        groupId,
        name,
        protocol: 'trojan',
        address,
        port,
        secret,
        network,
        headerType,
        host,
        path,
        tls: security,
        sni,
        alpn,
        fp,
        mode,
        status: 'untested',
        realDelay: null,
        downloadSpeed: null,
        uploadSpeed: null,
      }),
    ];
  }

  // VLESS
  const uuid = String(profile.password || profile.id || '').trim();
  if (!uuid) return [];
  const methodStr = String(profile.method || '').trim();
  const encryption = methodStr && methodStr !== 'none' ? methodStr : undefined;

  return [
    finalizeConfig({
      id: makeId(),
      groupId,
      name,
      protocol: 'vless',
      address,
      port,
      uuid,
      network,
      headerType,
      host,
      path,
      tls: security,
      sni,
      alpn,
      pbk,
      sid,
      fp,
      flow,
      mode,
      encryption,
      status: 'untested',
      realDelay: null,
      downloadSpeed: null,
      uploadSpeed: null,
    }),
  ];
}

/**
 * Parse a single Xray/V2Ray outbound object into a ConfigItem.
 */
function parseXrayOutbound(
  outbound: Record<string, any>,
  fallbackName: string | undefined,
  groupId: string,
  makeId: () => string
): ConfigItem | null {
  const protoRaw = String(outbound.protocol || '').toLowerCase();
  if (
    protoRaw !== 'vless' &&
    protoRaw !== 'vmess' &&
    protoRaw !== 'trojan' &&
    protoRaw !== 'shadowsocks'
  ) {
    return null;
  }

  const settings = outbound.settings || {};
  const stream = outbound.streamSettings || {};
  const netRaw = String(stream.network || 'tcp').toLowerCase();
  const network = netRaw === 'raw' ? 'tcp' : netRaw;
  const security = String(stream.security || 'none').toLowerCase();

  let host = '';
  let path = '';
  let headerType = 'none';
  let mode = '';
  let extra: Record<string, any> | undefined;

  if (network === 'ws' && stream.wsSettings) {
    path = String(stream.wsSettings.path || '');
    host = String(stream.wsSettings.host || stream.wsSettings.headers?.Host || '');
  } else if (network === 'grpc' && stream.grpcSettings) {
    path = String(stream.grpcSettings.serviceName || '');
  } else if ((network === 'h2' || network === 'http') && stream.httpSettings) {
    path = String(stream.httpSettings.path || '');
    const h = stream.httpSettings.host;
    host = Array.isArray(h) ? String(h[0] || '') : String(h || '');
  } else if (network === 'xhttp' && stream.xhttpSettings) {
    path = String(stream.xhttpSettings.path || '');
    host = String(stream.xhttpSettings.host || '');
    mode = String(stream.xhttpSettings.mode || '');
    if (stream.xhttpSettings.extra && typeof stream.xhttpSettings.extra === 'object') {
      extra = stream.xhttpSettings.extra;
    }
  } else if (network === 'tcp') {
    const hdr = stream.rawSettings?.header || stream.tcpSettings?.header;
    if (hdr?.type === 'http') {
      headerType = 'http';
      const reqPath = hdr.request?.path;
      path = Array.isArray(reqPath) ? String(reqPath[0] || '/') : String(reqPath || '/');
      const reqHost = hdr.request?.headers?.Host;
      host = Array.isArray(reqHost) ? String(reqHost[0] || '') : String(reqHost || '');
    }
  }

  let sni = '';
  let alpn = '';
  let fp = '';
  let pbk = '';
  let sid = '';

  if (security === 'tls' && stream.tlsSettings) {
    sni = String(stream.tlsSettings.serverName || '');
    fp = String(stream.tlsSettings.fingerprint || '');
    if (Array.isArray(stream.tlsSettings.alpn)) {
      alpn = stream.tlsSettings.alpn.join(',');
    }
  } else if (security === 'reality' && stream.realitySettings) {
    sni = String(stream.realitySettings.serverName || '');
    fp = String(stream.realitySettings.fingerprint || '');
    pbk = String(stream.realitySettings.publicKey || '');
    sid = String(stream.realitySettings.shortId || '');
  }

  if (protoRaw === 'vless' || protoRaw === 'vmess') {
    const vnext = Array.isArray(settings.vnext) ? settings.vnext[0] : null;
    const user = Array.isArray(vnext?.users) ? vnext.users[0] : null;
    if (!vnext?.address || !vnext?.port || !user?.id) return null;

    const address = String(vnext.address);
    const port = Number(vnext.port);
    const name = String(fallbackName || outbound.tag || address);

    if (protoRaw === 'vmess') {
      return finalizeConfig({
        id: makeId(),
        groupId,
        name,
        protocol: 'vmess',
        address,
        port,
        uuid: String(user.id),
        network,
        headerType,
        host,
        path,
        tls: security,
        sni: sni || host,
        alpn,
        fp,
        status: 'untested',
        realDelay: null,
        downloadSpeed: null,
        uploadSpeed: null,
      });
    }

    const enc = String(user.encryption || '').trim();
    return finalizeConfig({
      id: makeId(),
      groupId,
      name,
      protocol: 'vless',
      address,
      port,
      uuid: String(user.id),
      network,
      headerType,
      host,
      path,
      tls: security,
      sni: sni || host,
      alpn,
      pbk,
      sid,
      fp,
      flow: String(user.flow || ''),
      mode,
      extra,
      encryption: enc && enc !== 'none' ? enc : undefined,
      status: 'untested',
      realDelay: null,
      downloadSpeed: null,
      uploadSpeed: null,
    });
  }

  if (protoRaw === 'trojan' || protoRaw === 'shadowsocks') {
    const server = Array.isArray(settings.servers) ? settings.servers[0] : null;
    if (!server?.address || !server?.port) return null;

    const address = String(server.address);
    const port = Number(server.port);
    const name = String(fallbackName || outbound.tag || address);

    if (protoRaw === 'shadowsocks') {
      return finalizeConfig({
        id: makeId(),
        groupId,
        name,
        protocol: 'shadowsocks',
        address,
        port,
        secret: String(server.password || ''),
        type: String(server.method || 'aes-256-gcm'),
        status: 'untested',
        realDelay: null,
        downloadSpeed: null,
        uploadSpeed: null,
      });
    }

    return finalizeConfig({
      id: makeId(),
      groupId,
      name,
      protocol: 'trojan',
      address,
      port,
      secret: String(server.password || ''),
      network,
      headerType,
      host,
      path,
      tls: security,
      sni: sni || host,
      alpn,
      fp,
      mode,
      extra,
      status: 'untested',
      realDelay: null,
      downloadSpeed: null,
      uploadSpeed: null,
    });
  }

  return null;
}

/**
 * Recursively convert any parsed JSON value (single object, array, NapsternetV wrapper,
 * v2rayProfile, full Xray config, or bare Xray outbound) into ConfigItem[].
 */
export function parseJsonValueToConfigs(
  value: unknown,
  groupId: string,
  makeId: () => string,
  fallbackName?: string
): ConfigItem[] {
  if (Array.isArray(value)) {
    const out: ConfigItem[] = [];
    for (const item of value) {
      out.push(...parseJsonValueToConfigs(item, groupId, makeId, fallbackName));
    }
    return out;
  }

  if (!value || typeof value !== 'object') {
    return [];
  }

  const obj = value as Record<string, any>;

  // 1. NapsternetV wrapper: { name, type: "V2RAY", v2rayProfile: { ... } }
  if (obj.v2rayProfile && typeof obj.v2rayProfile === 'object') {
    return parseV2rayProfile(
      obj.v2rayProfile,
      typeof obj.name === 'string' ? obj.name : fallbackName,
      groupId,
      makeId
    );
  }

  // 2. Direct v2rayProfile object: { configType, server, serverPort, ... }
  if (obj.configType !== undefined && obj.server && obj.serverPort !== undefined) {
    return parseV2rayProfile(obj, fallbackName, groupId, makeId);
  }

  // 3. Full Xray/V2Ray JSON config: { outbounds: [...] }
  if (Array.isArray(obj.outbounds)) {
    const out: ConfigItem[] = [];
    const remarks = typeof obj.remarks === 'string' ? obj.remarks : fallbackName;
    for (const ob of obj.outbounds) {
      if (ob && typeof ob === 'object') {
        const parsed = parseXrayOutbound(ob, remarks, groupId, makeId);
        if (parsed) out.push(parsed);
      }
    }
    return out;
  }

  // 4. Bare Xray outbound object: { protocol, settings, streamSettings? }
  if (typeof obj.protocol === 'string' && obj.settings && typeof obj.settings === 'object') {
    const parsed = parseXrayOutbound(obj, fallbackName, groupId, makeId);
    if (parsed) return [parsed];
  }

  return [];
}
