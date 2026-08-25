// İsteğe bağlı RPC okumaları. RPC_URL tanımlıysa Blockscout'un veremediği
// iki şeyi doğrudan kontrattan okuruz: gerçek owner() değeri ve vesting cliff'i.
// Tanımlı değilse kontroller 'unknown' döner — uydurmayız.

const SELECTORS = {
  owner: '0x8da5cb5b', // owner()
  start: '0xbe9a6555', // start()
  cliff: '0x13d033c0', // cliff()
  cliffDuration: '0xa1a0e1d4', // cliffDuration()
  totalBurned: '0xd89135cd', // totalBurned()
  // Bankr CreatorVesting bunları kullanır (zincirde doğrulandı: cliffEnd()
  // PACK vesting'inde 1789162285 = 2026-09-11 döner, cliff() revert eder).
  cliffEnd: '0x9130297b', // cliffEnd()
  CLIFF: '0xb87592f2', // CLIFF() — sabit süre (saniye)
  unlockTime: '0x251c1aa3', // unlockTime()
  releaseTime: '0xb91d4001', // releaseTime()
};

// EIP-1967: proxy'lerin implementation adresini tuttuğu standart depolama yuvası.
const EIP1967_IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

async function rpcRequest(rpcUrl, method, params) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error || !json.result || json.result === '0x') return null;
  return json.result;
}

const ethCall = (rpcUrl, to, data) => rpcRequest(rpcUrl, 'eth_call', [{ to, data }, 'latest']);
const getStorageAt = (rpcUrl, addr, slot) =>
  rpcRequest(rpcUrl, 'eth_getStorageAt', [addr, slot, 'latest']);

// Explorer ABI vermezse son çare: bytecode'daki fonksiyon dispatcher'ını tara.
// Solidity dispatcher'ı her public fonksiyon için `PUSH4 <selector>` (0x63…)
// içerir; bilinen yetki selector'larını bu kalıpla ararız.
const CODE_SELECTORS = {
  critical: {
    'mint(address,uint256)': '40c10f19',
    'mint(uint256)': 'a0712d68',
    'upgradeTo(address)': '3659cfe6',
    'upgradeToAndCall(address,bytes)': '4f1ef286',
    'pause()': '8456cb59',
    'unpause()': '3f4ba83a',
    'blacklist(address)': 'f9f92be4',
    'setBlacklist(address,bool)': '153b0d1e',
    'setMaxWallet(uint256)': '5d0044ca',
    'setMaxTx(uint256)': 'bc337182',
    'setTaxRate(uint256)': 'c6d69a30',
    'setFees(uint256,uint256)': '0b78f9c0',
    'setTradingEnabled(bool)': 'c2e5ec04',
  },
  ownership: {
    'owner()': '8da5cb5b',
    'transferOwnership(address)': 'f2fde38b',
  },
};

function scanBytecode(code) {
  const hex = code.toLowerCase();
  const found = (table) =>
    Object.entries(table)
      .filter(([, sel]) => hex.includes(`63${sel}`))
      .map(([name]) => name);
  return { critical: found(CODE_SELECTORS.critical), ownership: found(CODE_SELECTORS.ownership) };
}

const toAddress = (hex) => (hex ? `0x${hex.slice(-40)}` : null);
const toNumber = (hex) => (hex ? Number(BigInt(hex)) : null);

export async function readOnchain(address, { rpcUrl = process.env.RPC_URL, lockers = [] } = {}) {
  if (!rpcUrl) return {};
  const out = {};

  const owner = await ethCall(rpcUrl, address, SELECTORS.owner).catch(() => null);
  if (owner) out.owner = toAddress(owner);

  // Explorer proxy'yi işaretlememiş olsa bile slot doluysa bu bir proxy'dir.
  const implSlot = await getStorageAt(rpcUrl, address, EIP1967_IMPL_SLOT).catch(() => null);
  if (implSlot && BigInt(implSlot) !== 0n) out.proxyImplementation = toAddress(implSlot);

  // ABI'siz durumlar için bytecode taraması.
  const code = await rpcRequest(rpcUrl, 'eth_getCode', [address, 'latest']).catch(() => null);
  if (code && code.length > 2) out.codeScan = scanBytecode(code);

  const burned = await ethCall(rpcUrl, address, SELECTORS.totalBurned).catch(() => null);
  if (burned) out.totalBurned = BigInt(burned).toString();

  // Vesting kontratlarından cliff tarihini çıkarmaya çalışırız. Kontrat
  // arayüzleri değişken; bilinen getter'ları sırayla deneriz.
  const read = (to, sel) => ethCall(rpcUrl, to, sel).then(toNumber).catch(() => null);
  for (const locker of lockers) {
    let cliffAt =
      (await read(locker, SELECTORS.cliffEnd)) ??
      (await read(locker, SELECTORS.cliff)) ??
      (await read(locker, SELECTORS.unlockTime)) ??
      (await read(locker, SELECTORS.releaseTime));
    if (!cliffAt) {
      const start = await read(locker, SELECTORS.start);
      const dur =
        (await read(locker, SELECTORS.cliffDuration)) ?? (await read(locker, SELECTORS.CLIFF));
      if (start && dur) cliffAt = start + dur;
    }
    // Süre sabitleri yanlışlıkla tarih sanılmasın: 2020'den eski değerler elenir.
    if (cliffAt && cliffAt > 1_600_000_000) {
      out.cliffAt = out.cliffAt ? Math.min(out.cliffAt, cliffAt) : cliffAt;
    }
  }
  return out;
}
