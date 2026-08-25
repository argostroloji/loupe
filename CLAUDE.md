# Loupe — proje bağlamı

Robinhood Chain (id 4663) için token muayene aracı. "Look before you ape."
Çıktı: sekiz zincir üstü kontrol + tek bir mücevher berraklık derecesi (FL/VVS/VS/SI/I).

## Neden var

Robinhood Chain 1 Temmuz 2026'da açıldı. GoPlus, RugCheck, honeypot.is gibi güvenlik
araçları 4663'ü indekslemiyor. Bankr varsayılan olarak bu zincire deploy ediyor ve
kullanıcıları cümle yazarak alım yapıyor — yani kör alıyorlar. Loupe araya giren kontrol.

Hedef: `BankrBot/skills` deposuna PR ile girmek (klasör: `skills/robinhood-token-check/`),
oradan hem Bankr kullanıcılarına hem ekibine ulaşmak.

## Mimari

```
src/constants.js   Zincir adresleri, AMM/kilit/cüzdan sınıflandırma ipuçları, yetki fonksiyon listeleri
src/sources.js     Blockscout + Dexscreener istemcileri (anahtarsız, salt-okunur)
src/rpc.js         İsteğe bağlı eth_call: owner() ve vesting cliff. RPC_URL yoksa atlanır
src/checks.js      Sekiz kontrol. shape() ham veriyi normalize eder, her kontrol {id,title,status,detail,evidence} döner
src/grade.js       Ceza puanları → berraklık derecesi, tavan kurallarıyla
src/report.js      inspect() = ağdan; buildReport() = ham veriden (fixture testleri için)
bin/loupe.js       CLI
api/check.js       Tek serverless uç nokta. ?deep=1 → tam kanıt (x402 / token gate buraya)
fixtures/pack.json 25 Ağu 2026'da çekilmiş gerçek PACK verisi — ağsız test için
card/              Paylaşılabilir rapor kartı (mücevher sertifikası formatı, clarity plot)
```

## Değişmez kurallar

1. **`unknown` asla `clean` değildir.** Veri gelmediyse raporda "unknown" görünür.
   Sahte temizlik bu üründe en tehlikeli hata.
2. **Asla "scam", "rug", "fraud" deme.** Kod, bakiye ve tarih raporlarız; kusur
   derecesi veririz. Hem hukuken savunulabilir hem de projeler kendi kartlarını
   paylaşabilsin diye.
3. **EIP-7702 cüzdanları kontrat değildir.** Explorer `is_contract: true` der ama
   bunlar kullanıcı cüzdanı. Havuz sanıp yoğunlaşmadan düşersen balinayı kaçırırsın
   (PACK'te %5.84'lük cüzdan tam olarak böyle görünüyor).
4. **Yapısal hasar dereceyi kilitler.** Doğrulanmamış kontrat, mint fonksiyonu veya
   canlı admin key varsa puan ne olursa olsun derece `I`.
5. Kullanıcıya giden metinler İngilizce, kod yorumları Türkçe.
6. **Merkezî ihraçlı varlıklar derecelendirilmez.** USDG/WETH/SUSHI gibi
   stablecoin ve köprü varlıklarda mint/pause/upgrade tasarım gereğidir;
   `CENTRAL_ISSUERS` (constants.js, küratörlü — heuristikle genişletme,
   sahte bridgeMint ile oyulur) eşleşirse derece `N/A`, kontroller yine
   raporlanır. Kalibrasyon: `node scripts/calibrate.js`.
7. **Geçici explorer arızası derece değiştiremez.** Bytecode-kaynaklı
   notlar yapısal çarpan almaz (canlıda CASHCAT SI→I düşmüştü); kontrat
   verisi gelmezse inspect bir kez daha dener.

## Test

```bash
npm test                                      # 20 birim/regresyon testi, ağsız
npm run demo                                  # fixture, ağ gerektirmez
node bin/loupe.js 0x0145AcbcceFbEd6F303C420bEeaaAc72E905430b   # canlı
RPC_URL=https://rpc.mainnet.chain.robinhood.com node bin/loupe.js 0x…
```

Fixture çıktısı referans: PACK → **VVS**, skor 84, havuz rezervi %8.3, en büyük
cüzdan %5.84, cliff 2026-09-11. Fixture `now` alanı sabittir (1787607085000) —
çıktı zamanla kaymaz. Kontrol mantığını değiştirdiğinde bu sayılar değişiyorsa
nedenini bil; `test/grade.test.js` bu sayıları kilitler.

## Dayanıklılık katmanları (canlıda ölçülüp eklendi)

- Robinhood Blockscout **aralıklı 500 atar** (~her iki istekten biri):
  `getJson` 3 retry + backoff yapar; doğrulama `addresses` ucundan yedeklenir;
  ABI hiç gelmezse RPC `eth_getCode` + PUSH4 selector taraması devreye girer
  (sonucu `note` olur, asla `clean` değil). Veri yokluğu suçlama da değildir —
  explorer çöktüğünde `unknown` basılır, "unverified/severe" değil.
- **Proxy tespiti**: Blockscout `proxy_type`/`implementations` + EIP-1967 slot
  okuması. Yükseltilebilir proxy = canlı admin key → `severe` → derece `I`.
  EIP-1167 klonlarında implementation ABI'si çekilip taranır.
- **Bankr CreatorVesting** `cliff()` değil `cliffEnd()` (0x9130297b) kullanır —
  zincirde doğrulandı; `rpc.js` bilinen getter'ları sırayla dener.
- Dexscreener `tokens/v1` bazen havuzların çoğunu vermez; `search` ile birleşir.
- Holder listesi 3 sayfa (150 kayıt) taranır.

## Bilinen sabitler

- Chain 4663 · public RPC `https://rpc.mainnet.chain.robinhood.com` · explorer `robinhoodchain.blockscout.com`
- Uniswap v4 PoolManager `0x8366a39CC670B4001A1121B8F6A443A643e40951` (havuzdaki token burada durur)
- PositionManager `0x58daec3116aae6D93017bAAea7749052E8a04fA7`
- Bankr launch ücret dağılımı: toplam %1.75 — kurucu %0.665, LP %0.285, Bankr %0.475, BNKR buyback %0.2375, Doppler %0.0875

## Sıradaki işler

- [x] Test dosyası (`test/grade.test.js`, 20 test) — fixture sayılarını kilitler
- [x] Proxy tespiti (explorer + EIP-1967 slot) ve bytecode selector taraması
- [x] Holder sayfalama, Dexscreener birleştirme, explorer retry/yedekleri
- [x] `deep=1` tutarlılığı: beta'da ücretsiz, `DEEP_ACCESS=x402` ile 402
- [ ] Canlı testte eşikleri kalibre et (10-20 token: temiz, şüpheli, ölü karışık)
- [ ] Honeypot/transfer vergisi kontrolü — `eth_call` ile simülasyon (şu an eksik)
- [ ] `catalog.json` şemasını BankrBot/skills'te merge edilmiş bir skill'den doğrula
- [ ] Halka açık sayfa: yeni launch akışı + otomatik kart üretimi (OG image)
- [ ] x402 ödeme doğrulaması (facilitator entegrasyonu; kapı hazır)
- [ ] BankrBot/skills PR
- [ ] Launch planı: API'yi Vercel'e al → $LOUPE'yi Bankr'dan launch et →
      kendi clarity kartını launch anında paylaş (zincir: Robinhood = tam kapsama)
