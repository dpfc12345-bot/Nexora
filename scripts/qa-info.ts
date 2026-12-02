/**
 * `pnpm qa:info`
 * 사내 QA용 접속 정보 안내: 이 PC의 사무실 LAN IP, 동료에게 공유할 URL, 서버 상태를 출력한다.
 */
import { networkInterfaces } from 'node:os';
import { isInternalAddress } from '@nexora/shared/network';

const ADMIN_PORT = 5173;
const API_PORT = 4000;

/** 가상 어댑터(WSL, Docker, Hyper-V, VMware, VirtualBox, VPN 등)는 동료가 접근할 수 없으므로 제외 */
const VIRTUAL_ADAPTER =
  /vEthernet|WSL|Docker|Hyper-V|VMware|VirtualBox|Loopback|Tailscale|ZeroTier|vpn|utun|br-|veth/i;

interface Candidate {
  name: string;
  address: string;
}

function lanAddresses(): Candidate[] {
  const out: Candidate[] = [];
  for (const [name, infos] of Object.entries(networkInterfaces())) {
    if (VIRTUAL_ADAPTER.test(name)) continue;
    for (const info of infos ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (!isInternalAddress(info.address) || info.address.startsWith('169.254.')) continue;
      out.push({ name, address: info.address });
    }
  }
  return out;
}

async function probe(url: string): Promise<string> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.ok ? `✔ ${res.status}` : `✖ HTTP ${res.status}`;
  } catch {
    return '✖ 응답 없음';
  }
}

const addresses = lanAddresses();
console.log('\nNEXORA 사내 QA 접속 정보\n');

if (addresses.length === 0) {
  console.log('✖ 사무실 LAN IP를 찾지 못했습니다. 유선/Wi-Fi 연결 상태를 확인하세요.\n');
} else {
  console.log('이 PC의 LAN IP');
  for (const a of addresses) console.log(`  ${a.address.padEnd(16)} (${a.name})`);
  console.log('\n동료에게 공유할 주소 (같은 사무실 네트워크에서만 접속 가능)');
  for (const a of addresses) console.log(`  http://${a.address}:${ADMIN_PORT}/`);
}

console.log('\n서버 상태');
console.log(
  `  API   http://127.0.0.1:${API_PORT}/health   ${await probe(`http://127.0.0.1:${API_PORT}/health`)}`,
);
console.log(
  `  Admin http://127.0.0.1:${ADMIN_PORT}/        ${await probe(`http://127.0.0.1:${ADMIN_PORT}/`)}`,
);
for (const a of addresses) {
  const url = `http://${a.address}:${ADMIN_PORT}/api/health`;
  console.log(`  LAN   ${url.padEnd(38)} ${await probe(url)}`);
}
const apiExposed = addresses.length
  ? (await probe(`http://${addresses[0]!.address}:${API_PORT}/health`)).startsWith('✔')
  : false;
if (apiExposed) {
  console.log(
    `\n⚠ API(${API_PORT})가 LAN IP로 직접 열려 있습니다. apps/api/.env 에서 HOST=127.0.0.1 로 되돌리세요.`,
  );
}

console.log(`
참고
  · 서버 실행:      pnpm dev:qa
  · LAN 접속 불가:  관리자 PowerShell에서 scripts\\windows\\qa-firewall.ps1 -Action Status
  · 자세한 안내:    docs/qa-environment.md
`);
