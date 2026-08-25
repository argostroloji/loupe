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

// Merkezî ihraçlı varlıklar: stablecoin, köprü varlık, tokenize menkul.
// Mint/pause/upgrade bu sınıfın doğasıdır; berraklık skalası launch
// tokenları için tasarlandı ve bunlara uygulanmaz — derece yerine profil.
export const CENTRAL_ISSUERS = new Map(
  Object.entries({
    '0x5fc5360d0400a0fd4f2af552add042d716f1d168': { class: 'fiat-backed stablecoin', issuer: 'Paxos' },
    '0x5d3a1ff2b6bab83b63cd9ad0787074081a52ef34': { class: 'synthetic dollar', issuer: 'Ethena' },
    '0x492641f648a4986844848e0befe66d14817bce34': { class: 'bridged asset', issuer: 'Chainlink' },
    '0xc6911796042b15d7fa4f6cde69e245ddcd3d9c31': { class: 'bridged asset', issuer: 'Virtuals Protocol' },
    // Orbit köprüsünün beacon-proxy deploy'ları: proxy/mint köprünün doğası.
    '0x0bd7d308f8e1639fab988df18a8011f41eacad73': { class: 'canonical bridged asset', issuer: 'the Robinhood Chain bridge (WETH)' },
    '0x0bb40d7fbae7f0c69bc5910c601987dce697d85f': { class: 'canonical bridged asset', issuer: 'the Robinhood Chain bridge (SUSHI)' },
    '0x1755c2910c126ee1b0cf1e08a307dc9e787285a0': { class: 'canonical bridged asset', issuer: 'the Robinhood Chain bridge (1INCH)' },
    '0x40858070814a57fdf33a613ae84fe0a8b4a874f7': { class: 'yield-bearing wrapper', issuer: 'Maple (syrupUSDG)' },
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
