import { ConfigItem } from '../../types/config';
import { parseVMess, vmessToXrayOutbound } from './vmess';
import { parseVLess, vlessToXrayOutbound } from './vless';
import { parseTrojan, trojanToXrayOutbound } from './trojan';
import { parseShadowsocks, shadowsocksToXrayOutbound } from './shadowsocks';
import { extractJsonBlocks, parseJsonValueToConfigs } from './json';

export function parseSingleConfig(line: string, groupId: string, index: number): ConfigItem | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const id = `cfg_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 7)}`;

  if (trimmed.startsWith('vmess://')) {
    return parseVMess(trimmed, groupId, id);
  }
  if (trimmed.startsWith('vless://')) {
    return parseVLess(trimmed, groupId, id);
  }
  if (trimmed.startsWith('trojan://')) {
    return parseTrojan(trimmed, groupId, id);
  }
  if (trimmed.startsWith('ss://')) {
    return parseShadowsocks(trimmed, groupId, id);
  }

  return null;
}

/** Share-link scheme starts; each link runs until whitespace or the next scheme. */
const SHARE_SCHEME_RE = /(?:vmess|vless|trojan|ss):\/\//gi;

export function parseBatchConfigs(rawText: string, groupId: string): ConfigItem[] {
  const configs: ConfigItem[] = [];
  const seen = new Set<string>();
  let index = 0;

  const makeId = () => {
    const id = `cfg_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 7)}`;
    index += 1;
    return id;
  };

  // 1. Extract embedded JSON blocks (single objects, arrays, NapsternetV/v2rayProfile, Xray JSON)
  const jsonBlocks = extractJsonBlocks(rawText);
  const consumedSpans: Array<[number, number]> = [];
  const jsonEntries: Array<{ pos: number; items: ConfigItem[] }> = [];

  for (const block of jsonBlocks) {
    const items = parseJsonValueToConfigs(block.value, groupId, makeId);
    if (items.length > 0) {
      consumedSpans.push([block.start, block.end]);
      jsonEntries.push({ pos: block.start, items });
    }
  }

  const isInsideConsumedSpan = (pos: number) =>
    consumedSpans.some(([s, e]) => pos >= s && pos < e);

  // 2. Extract share links outside consumed JSON config blocks
  const starts: number[] = [];
  for (const match of rawText.matchAll(SHARE_SCHEME_RE)) {
    if (match.index !== undefined && !isInsideConsumedSpan(match.index)) {
      starts.push(match.index);
    }
  }

  const linkEntries: Array<{ pos: number; item: ConfigItem }> = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const limit = i + 1 < starts.length ? starts[i + 1] : rawText.length;
    const chunk = rawText.slice(start, limit);
    // Also stop at whitespace / wrappers before the next scheme.
    const stop = chunk.search(/[\s<>"'`]/);
    let link = (stop === -1 ? chunk : chunk.slice(0, stop)).trim();
    // Strip trailing punctuation often glued on in chats / markdown.
    link = link.replace(/[),.;:!?\]]+$/g, '');
    if (!link) continue;

    const item = parseSingleConfig(link, groupId, index);
    if (item) {
      index += 1;
      linkEntries.push({ pos: start, item });
    }
  }

  // 3. Merge in original text order and deduplicate
  const combined: Array<{ pos: number; items: ConfigItem[] }> = [
    ...linkEntries.map((e) => ({ pos: e.pos, items: [e.item] })),
    ...jsonEntries,
  ].sort((a, b) => a.pos - b.pos);

  for (const entry of combined) {
    for (const item of entry.items) {
      const dedupeKey = item.raw.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      configs.push(item);
    }
  }

  return configs;
}

export function configToXrayOutbound(config: ConfigItem): object {
  switch (config.protocol) {
    case 'vmess':
      return vmessToXrayOutbound(config);
    case 'vless':
      return vlessToXrayOutbound(config);
    case 'trojan':
      return trojanToXrayOutbound(config);
    case 'shadowsocks':
      return shadowsocksToXrayOutbound(config);
    default:
      return { protocol: 'freedom', settings: {} };
  }
}
