// Robinhood Chain (id 4663) — bilinen altyapı adresleri.
// Bunlar "holder" listesinde çıktığında cüzdan değil, protokol kasası sayılır.

export const CHAIN_ID = 4663;

export const BLOCKSCOUT = 'https://robinhoodchain.blockscout.com';
export const DEXSCREENER = 'https://api.dexscreener.com';
export const DEXSCREENER_CHAIN = 'robinhood';

// Uniswap v4 + altyapı. Havuzdaki token bakiyesi PoolManager'da durur.
export const AMM_ADDRESSES = new Map(
  Object.entries({
    '0x8366a39cc670b4001a1121b8f6a443a643e40951': 'Uniswap v4 PoolManager',
    '0x58daec3116aae6d93017baaea7749052e8a04fa7': 'Uniswap v4 PositionManager',
    '0x8876789976decbfcbbbe364623c63652db8c0904': 'UniversalRouter',
    '0x000000000022d473030f116ddee9f6b43ac78ba3': 'Permit2',
    '0xf3334192d15450cdd385c8b70e03f9a6bd9e673b': 'StateView',
    '0x8dc178efb8111bb0973dd9d722ebeff267c98f94': 'Quoter',
  })
);

export const BURN_ADDRESSES = new Set([
  '0x0000000000000000000000000000000000000000',
  '0x000000000000000000000000000000000000dead',
]);

// EIP-7702 ile yükseltilmiş cüzdanlar explorer'da "contract" görünür ama
// bunlar kullanıcı cüzdanıdır. Yoğunlaşma hesabında cüzdan sayılmalı.
export const SMART_WALLET_HINTS = [
  'simple7702account',
  '7702',
  'smartaccount',
  'safe',
];

// Kilit / vesting izleri — isimden yakalanabilenler.
export const LOCKER_HINTS = ['lock', 'vesting', 'vest', 'timelock', 'escrow'];

// ABI'de görüldüğünde yetki anlamına gelen fonksiyonlar.
export const AUTHORITY_FUNCTIONS = {
  critical: [
    'mint',
    'upgradeTo',
    'upgradeToAndCall',
    'setImplementation',
    'blacklist',
    'setBlacklist',
    'addToBlacklist',
    'setTaxRate',
    'setFees',
    'setFee',
    'pause',
    'unpause',
    'withdrawLiquidity',
    'emergencyWithdraw',
    // Bankr tarzı launch kontratlarında görülen limit yetkileri: maxWallet /
    // maxTx sonradan kısılabiliyorsa satış fiilen engellenebilir (honeypot etkisi).
    'setMaxWallet',
    'setMaxTx',
    'setMaxTransaction',
    'setLimits',
    'setExempt',
    'setExemptions',
    'setTradingEnabled',
    'setTrading',
  ],
  ownership: [
    'owner',
    'transferOwnership',
    'renounceOwnership',
    'setOwner',
    'admin',
    'changeAdmin',
  ],
};
