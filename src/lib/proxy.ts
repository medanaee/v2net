import { invoke } from '@tauri-apps/api/core';
import { ConfigItem, CustomRoutingRule } from '../types/config';

/** Serialize proxy start calls so rapid right-clicks cannot overlap. */
let startChain: Promise<unknown> = Promise.resolve();

export const startProxyWithConfig = async (
  item: ConfigItem,
  localPort: number,
  systemProxyMode: string,
  tunMode: boolean,
  sudoPassword?: string,
  allowLan = false,
  customRules: CustomRoutingRule[] = [],
  tunMtu = 9000
) => {
  const run = () =>
    invoke('start_proxy', {
      target: {
        id: item.id,
        test_url: '',
        test_type: '',
        protocol: item.protocol,
        address: item.address,
        port: item.port,
        uuid: item.uuid,
        secret: item.secret,
        method: item.type, // Map type to method for ss
        network: item.network,
        header_type: item.headerType,
        path: item.path,
        host: item.host,
        sni: item.sni,
        tls: item.tls,
        alpn: item.alpn,
        pbk: item.pbk,
        sid: item.sid,
        fp: item.fp,
        flow: item.flow,
        mode: item.mode,
        extra: item.extra,
        encryption:
          item.encryption ||
          (item.raw && item.raw.startsWith('vless://')
            ? (() => {
                try {
                  return new URL(item.raw.replace('vless://', 'http://')).searchParams.get('encryption') || undefined;
                } catch {
                  return undefined;
                }
              })()
            : undefined),
      },
      localPort,
      systemProxyMode,
      tunMode,
      tunMtu,
      allowLan,
      customRules,
      sudoPassword,
    });

  const next = startChain.then(run, run);
  startChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
};
