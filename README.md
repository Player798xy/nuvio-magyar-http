# 🇭🇺 Magyar HTTP Streams — Nuvio & Stremio Addon (`v2.8.0`)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPlayer798xy%2Fnuvio-magyar-http&env=TMDB_API_KEY&envDescription=Ingyenes%20TMDB%20API%20kulcs%20a%20film%2Fsorozat%20katal%C3%B3gusokhoz&envLink=https%3A%2F%2Fwww.themoviedb.org%2Fsettings%2Fapi)
[![Zero Proxy](https://img.shields.io/badge/Zero_Proxy-0_Bájt_Videó_Forgalom-brightgreen?style=for-the-badge)](#3-miért-zero-proxy-és-okos-vercel-edge-cache)
[![Magyar Feliratok](https://img.shields.io/badge/Magyar_Feliratok-OpenSubtitles_HU-blue?style=for-the-badge)](#5-magyar-feliratok-és-webes-kapcsoló)
[![Élő TV](https://img.shields.io/badge/Élő_TV-162_Adó_%2B_EPG-red?style=for-the-badge)](#4-élő-tv-162-magyar-csatorna--valós-idejű-epg)
[![Katalógusok](https://img.shields.io/badge/Katalógusok-Magyar_TV_%2B_11_VOD-orange?style=for-the-badge)](#7-katalógusok-felfedezés--kezdőképernyő)
[![Licenc](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

> ## ⛔ NYILVÁNOS SZERVER LEÁLLÍTVA / PUBLIC HOSTING DISCONTINUED
>
> **Magyarul:** A fejlesztő **többé nem hosztol nyilvános publikus szervert** — a korábbi központi Render / Vercel linkek véglegesen leállításra kerültek.  
> A projekt nyílt forráskódú (**MIT licenc**): **bárki szabadon nyithat magának saját ingyenes Vercelt** az alábbi gombbal, vagy futtathatja otthon saját gépen (**Docker / Node.js / Termux**) kizárólag saját használatra!
>
> **English:** All public hosted instances (`onrender.com`, `vercel.app`) have been **permanently shut down**. The author no longer hosts any public server. This repository remains open-source (MIT) — anyone is free to deploy their **own private Vercel instance** or **self-host** via Docker / Node.js.

Közvetlen **Direct HTTP** magyar szinkronos és feliratos film-, sorozat-, mese- és élő TV-streamek **Nuvio** és **Stremio** lejátszókhoz — **torrent (P2P), Real-Debrid előfizetés és videó proxy nélkül (`Zero Proxy`)!**

- **Élő TV kompatibilitás:** Nuvio-ban teljesen működik (és PC-s Stremión is jó), Stremio Androidon jelenleg nem megy a sima HTTP / relatív `.ts` szegmensek miatt.

---

## ✨ Újdonságok a `v2.8.0` kiadásban

- **📺 Külön TV típus — „Magyar TV” katalógus:** Az élő adások már nem a *Filmek* alatt vannak. A Nuvio / Stremio Felfedezésben: **TV → Magyar TV → műfaj** (Összes, Országos & Kereskedelmi, Film & Sorozat, Ismeretterjesztő & Doksi, Sport, Zene & Életmód, Rajzfilm & Gyerek, Helyi & Városi TV-k).
- **🎛️ Katalógus-kapcsolók:** A konfigurátorban külön **be/ki kapcsoló** van a *Film & Sorozat* és a *TV* katalógusokhoz. Bekapcsolt csoportnál minden katalógus megtalálható a Felfedezésben, a **bepipáltak pedig sávként a kezdőképernyőn** is megjelennek. Ha mindent kikapcsolsz, az addon egyetlen katalógust sem ad.
- **📡 Saját M3U listák:** Legfeljebb 5 saját IPTV lista. Az azonos csatornák **egy csatornaként** jelennek meg (azonos link, `tvg-id` vagy név alapján), a lista linkje plusz forrásként kerül mellé — **ugyanaz a link sosem szerepel kétszer**. Lásd: [4b. Saját M3U listák](#-4b-saját-m3u-listák).
- **🔗 Halott linkek kiszűrése:** A szerver félóránként ellenőrzi az élő linkeket. A nem működők eltűnnek, a működők **gyorsaság szerint** rendeződnek; a konfigurátor kiírja, hány link él egy listából.
- **🗓️ Műsorújság a saját listából:** A lista `url-tvg` XMLTV műsorújsága tartalékként szolgál ott, ahol a `port.hu` nem ad műsort.
- **🧹 Beépített lista:** Az „RTL Klub” duplikátum összevonva az RTL-lel.
- **✅ Automata tesztek:** `npm test` (Node beépített tesztfuttatója, új függőség nélkül); a korábbi végpont-ellenőrzés: `npm run verify`.

## ✨ Újdonságok a `v2.7.0` kiadásban

- **📝 Magyar Feliratok (`subtitles` resource) + Ki/Be Kapcsoló:** OpenSubtitles v3 (`hun`) + TMDB→IMDb feloldás magyar `.srt` feliratokkal filmekhez és sorozatokhoz. A saját példányod `/configure` oldalán **külön kapcsolóval ki- vagy bekapcsolható** (`subtitles: true / false`).
- **📺 Valós Idejű Élő TV Műsorújság (EPG):** A `port.hu` műsoradatai alapján a csatorna adatlapján (`/meta`) és forrásválasztójában (`/stream`) azonnal látható a **Most** és **Következő** műsor címe és időpontja.
- **🧹 162 Ellenőrzött Élő Adó (halott csatornák & tartalékok kiszűrve):** A végleg leállt adók (`Sopron TV`, `Viasat Nature`) és a hibás tartalék szerverek eltávolításával kizárólag működő élő streamek jelennek meg.
- **⚡ Párhuzamosított Scraperek & Okos Edge CDN Cache:** Gyorsabb keresés (`Videa`, `Indavideo`, `MeseKincstár`, `OnlineFilmek`, `Sorozatok.net`, `Meta`) és Vercel Edge (`s-maxage`) gyorsítótárazás a minimális szerverterhelésért.
- **📱 Mobilra Optimalizált Webes Konfigurátor (`/configure`):** Javított reszponzív mobilos felület, külön felirat-kapcsoló, működő `Nuvio Telepítés` és `Link másolása` gombok, átlátható listák és élő stream/sorozat tesztelő.

---

## 🚀 1. Saját Ingyenes Vercel Indítása (1 kattintás) — vagy Self-Host

Mivel publikus szerver már nincs, **30 másodperc alatt csinálhatsz magadnak saját privát Vercelt** ingyenesen:

1. Kattints ide:  
   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPlayer798xy%2Fnuvio-magyar-http&env=TMDB_API_KEY&envDescription=Ingyenes%20TMDB%20API%20kulcs%20a%20film%2Fsorozat%20katal%C3%B3gusokhoz&envLink=https%3A%2F%2Fwww.themoviedb.org%2Fsettings%2Fapi)
2. Jelentkezz be a saját GitHub / Vercel fiókoddal, adj neki egy tetszőleges projektnevet, add meg a **`TMDB_API_KEY`** értékét (ingyenes kulcs: <https://www.themoviedb.org/settings/api>), és nyomj a **Deploy** gombra.
3. Kész is! Megkapod a saját privát címedet (pl. `https://sajat-neved.vercel.app`):
   - **Konfigurátor:** `https://<sajat-domain>/configure`
   - **Manifest URL:** `https://<sajat-domain>/manifest.json`

*(Ha az összes forrást el akarod érni beleértve a VOE / HDMozi / DMDAMedia streameket is, vagy otthoni NAS/Docker szerveren futtatnád, használd a lentebbi **Docker / Node.js Self-Host útmutatót**!)*

---

## 🌐 2. Melyik forrás működik saját Vercelen és melyikhez kell Self-Host?

A kiegészítő **13 magyar VOD streaming forrást** tartalmaz. Mivel a saját **Vercel szerver** egy felhőalapú adatközpontban fut, és a kiegészítő **nem használ videó proxyt** (`Zero Proxy`), egyes fájlmegosztók viselkedése eltér a felhőben és otthoni interneten (**Self-Host**):

### 📊 Teljes 13-Forrásos Kompatibilitási Táblázat

| # | Forrás neve | Típus | ☁️ Publikus Vercel | 🏠 Saját gépen (Self-Host) | Technikai magyarázat & Megjegyzés |
| :-: | :--- | :--- | :-: | :-: | :--- |
| **1** | **🎥 Videa (`videa`)** | Film & Sorozat | ✅ **100%** | ✅ **100%** | Natív `_xt` RC4 XML + `fcode` dekódolás. Közvetlen `1080p/720p/480p` MP4 tokenek (nem IP-kötöttek). |
| **2** | **📺 JobbMintATV (`jobbmintatv`)** | Film & Sorozat | ✅ **100%** | ✅ **100%** | Videa MP4, Indavideo és fix-felbontású **OK.ru HLS (`1080p/720p`)** streamek akadásmentesen. |
| **3** | **🍿 Filmezek (`filmezek`)** | Film & Sorozat | ✅ **100%** | ✅ **100%** | Gyors JSON keresés + közvetlen Videa MP4 és **OK.ru HLS (`1080p/720p`)** sávok. |
| **4** | **🎞️ Filmvilág2 (`filmvilag2`)** | Film | ✅ **100%** | ✅ **100%** | A `katalog.estranky.cz` adatbázisból kinyert Videa, Indavideo és OK.ru streamek. |
| **5** | **🧸 MeseKincstár (`mesefilm`)** | Mese & Anime | ✅ **100%** | ✅ **100%** | `mesekincstar.tv` Videa/Indavideo beágyazások szigorú cím-, évszám- és hossz-ellenőrzéssel. |
| **6** | **🎈 Videakid (`videakid`)** | Mese & Családi | ✅ **100%** | ✅ **100%** | Gyerekbarát Videa RC4 direkt MP4 streamek (`Magyar népmesék`, klasszikus rajzfilmek). |
| **7** | **📼 Indavideo (`indavideo`)** | Film, Sorozat & Mese | ✅ **100%** | ✅ **100%** | AMFPHP JSON API + dinamikus `filesh` tokenek minden `*.indavideo.hu` aldomainről. |
| **8** | **🔴 MédiaKlikk (`mediaklikk`)** | Klasszikusok & Élő TV | ✅ **95%** *(VOD 100%)* | ✅ **100%** | **Magyar népmesék + Süsü + MTVA klasszikusok & élő adások** *(Hivatalos MTVA CDN adás).* |
| **9** | **🎬 NetMozi (`netmozi`)** | Film & Sorozat | ✅ **100%** *(0 Proxy)* | ✅ **100%** *(+VOE 1080p)* | Közvetlen Mindjart bypass + Vercelen is működő tárhelyek (`vTube`, `StreamRuby`, `LuluVid`, `MixDrop`, `Vidmoly`). |
| **10** | **🎞️ OnlineFilmek (`onlinefilmek`)** | Film & Sorozat | ⚡ **Részleges** *(Videa/OK)* | ✅ **100%** *(+VOE 1080p)* | DooPlayer v2 AJAX API. A Videa/OK.ru tükrök Vercelen is mennek, a **VOE** tükrök IP-kötés miatt Self-Hoston. |
| **11** | **📂 Sorozatok.net (`sorozatoknet`)** | Sorozat | ⚡ **Részleges** *(Videa/OK)* | ✅ **100%** *(+VOE 1080p)* | `d.sorozatok.net` `hunter` JS dekódolás. A **VOE** epizódok Self-Hoston mennek teljes sebességgel. |
| **12** | **🔥 HDMozi (`hdmozi`)** | Film & Sorozat | ❌ *Cloudflare tiltás* | ✅ **100%** *(1080p HLS)* | AES-128-CBC `rpmshare` 1080p HLS dekódolás. A Cloudflare blokkolja az AWS/Vercel adatközponti IP-ket, otthonról hibátlan. |
| **13** | **💿 DMDAMedia (`dmdamedia`)** | Film & Sorozat | ❌ *Cloudflare tiltás* | ✅ **100%** | A `dmdamedia.hu` tűzfala tiltja a felhős szervereket; saját gépen (Self-Host) azonnal működik. |

---

## ⚡ 3. Miért Zero Proxy és Okos Vercel Edge Cache?

1. **Nulla videó/stream proxy (`0 Bájt` Vercel videó-sávszélesség):**  
   A szerver kizárólag a közvetlen CDN/MP4/HLS URL-eket adja át a lejátszónak (a `/proxy/hls` végpont is már csak tiszta HTTP `302 Redirect`), így egyetlen video-szegmens sem terheli a Vercel `10 GB`-os Fast Origin Transfer keretét.
2. **VOE CDN IP-kötés védelem:**  
   A VOE videómegosztó a generált tokenbe beleégeti a lekérő gép IP-címét (`&i=IP`). Felhős Vercel futtatásnál az IP-kötött VOE streamek automatikusan ki vannak kapcsolva (hogy ne jelenjenek meg hibásan lejátszhatatlan linkek), míg saját hálózaton (Self-Host) automatikusan engedélyezettek.
3. **Okos Edge CDN (`s-maxage`) gyorsítótárazás:**  
   A `/manifest.json`, `/catalog`, `/meta`, `/subtitles`, `/stream`, `/api/episodes` és `/api/search` végpontok `Cache-Control` `s-maxage` + `stale-while-revalidate` fejlécekkel futnak (a tokenes `mediaklikk-live-` kivételével, ami `private, max-age=60`), így többszáz felhasználónál is gyors marad és minimálisra csökkenti a Vercel Function hívásokat.
4. **OK.ru 5 másodpercenkénti akadás javítása (`JobbMintATV`, `Filmezek`):**  
   Fix felbontású HLS lejátszási listák (`.../fn/track.m3u8` és `.../video/index.m3u8`) kinyerése, ahol a `.ts` szeletek korlátozás nélkül töltődnek le.

---

## 📺 4. Élő TV (162 Magyar Csatorna) & Valós Idejű EPG

A kiegészítő **162 ellenőrzött élő magyar televíziócsatornát** szolgáltat közvetlen HLS (`.m3u8`) formátumban, **valós idejű `port.hu` műsorújsággal (EPG)**:

- **📡 Valós Idejű EPG a csatorna adatlapján és forrásválasztójában:**  
  Amikor rákattintasz egy csatornára a Nuvio/Stremio appban, a leírásban és a stream választóban rögtön látod a **📺 Most** és **⏭️ Következő** műsor címét és időpontját (`60` perces csatornánkénti lusta cache).
- **🧹 Dead-Channel & Backup Tisztítás:**  
  A halott `Sopron TV` (`5982`) és `Viasat Nature` (`9848`), valamint a `403/404`/timeout hibás tartalék szerver-URL-ek kiszűrve.
- **🚀 Közvetlen Európai Gerinchálózat (`88.212.7.14`) & GradeTV Direct + MTVA CDN:**  
  Nincs `120` perces időlimit és egyetlen bájt sem megy át a Vercelen.
- **🎨 Egyedi HD Borítókép, Logó és Külső Lejátszó Listák (`/playlist.xspf`, `/playlist.m3u`):**  
  Minden adóhoz egyedi artwork tartozik, a weboldalon pedig VLC `.xspf` és Kodi/TiviMate `.m3u` lista is letölthető.
- **📺 Megjelenés a Nuvio / Stremio appban:**  
  Felfedezés → **TV → Magyar TV** → műfaj szerint (a 6 kategória a műfaj-választóban). A konfigurátorban bepipált kategóriák sávként a kezdőképernyőn is megjelennek.
- **🔗 Linkellenőrzés:**  
  A szerver félóránként végigpróbálja az élő linkeket: a nem működők kimaradnak a forrásokból, a működők válaszidő szerint rendeződnek (`⚡ Válaszidő: 28 ms`). A hivatalos MTVA adás mindig elöl marad, az ismert lassú tartalék szerver a végére kerül. Egy csatorna csak akkor rejtődik el, ha **minden** linkje halott. Ha a linkek nagy része halottnak tűnik (pl. a szerver hálózatáról nem érhetők el a magyar adások), a szerver nem rejt el semmit, csak rendez.

### 📋 Elérhető Élő Csatornák Kategóriánként (Összesen 162 Adó):
- **🔴 Országos & Kereskedelmi (`28` adó):** RTL, TV2, M1, Duna, Super TV2, RTL Kettő, RTL Három, RTL Gold, RTL Otthon, ATV, ATV Spirit, Hír TV, Dikh TV, Viasat 3, Viasat 6, Prime, Izaura TV stb.
- **🎬 Film & Sorozat (`24` adó):** Film+, Mozi+, Cool TV, AMC, Moziverzum, HBO 1–3, Film4, TV4, Story4, Film Mánia, AXN Spin, Magyar Mozi TV, Moziklub, Sorozat+, Sorozatklub stb.
- **🌍 Ismeretterjesztő & Doksi (`14` adó):** National Geographic, Nat Geo Wild, Discovery Channel, Animal Planet, ID, Spektrum, Spektrum Home, History, Viasat Explore, Viasat History, HGTV, Food Network, Travel Channel, The Fishing & Hunting.
- **⚽ Sport, Zene & Életmód (`20` adó):** M4 Sport, Sport 1, Sport 2, Spíler 1, Spíler 2, Arena4, Match 4, EuroSport 1, TV Paprika, Sláger TV, Muzsika TV, Zenebutik, Life TV, PVTV, Kincsem Park stb.
- **🧸 Rajzfilm & Gyerek (`8` adó):** Disney Channel, Minimax, Nickelodeon, Nick Jr., Nicktoons, TV2 Kids, JimJam, Kölyökklub.
- **📍 Helyi & Városi TV-k (`68` adó):** Debrecen TV, Fehérvár TV, Tisza TV, Szeged TV, Nyíregyházi TV, Kecskeméti TV, Eger TV, Szolnok TV, Gyöngyösi TV, Kapos TV stb. *(A konfigurátorban egy kattintással kikapcsolható a "Helyi nélkül" gombbal.)*

### 📡 4b. Saját M3U listák

A konfigurátor *03 Katalógusok → 📡 TV csatornaforrások* részében:

- **Beépített csatornák (162 adó)** be/ki kapcsoló — kikapcsolva csak a saját listák csatornái maradnak.
- **+ M3U lista hozzáadása** — legfeljebb **5** lista, mindegyik saját **névvel**, **be/ki kapcsolóval**, **„Sáv”** pipával és **Ellenőrzés / ↻ Frissítés** gombbal.
  - **Név:** üresen hagyva GitHub / GitLab linknél a **repó neve** (pl. `…/SilverHalo56942/huntv/…` → `huntv`), máskor a fájl neve. A név jelenik meg a forrásoknál (`📺 [HU] RTL — huntv`), és ez a lista új csatornáinak műfaja is (ha a lista nem ad `group-title` csoportokat).
  - **Sáv:** bepipálva a lista *új* csatornái külön sávként (`📺 <lista neve>`) a kezdőképernyőn.
  - **Ellenőrzés:** csatornaszám, hány azonos a beépítettel, hány új, hány link működik, és betöltődött-e a lista műsorújsága.
- **Párosítás:** egy listabeli csatorna akkor azonos egy beépítettel, ha (1) ugyanaz a stream link, (2) ugyanaz a `tvg-id`, vagy (3) pontosan ugyanaz a név (a `HD/SD` végződés nélkül). Laza hasonlóságot nem fogad el, így pl. az *Eurosport 2* nem olvad össze az *EuroSport1*-gyel.
- **Frissítés:** a lista óránként a háttérben frissül (`M3U_REFRESH_MINUTES`), kézzel a ↻ gombbal azonnal. Ha a letöltés nem sikerül, a korábbi változat marad érvényben.
- **Műsorújság:** a lista fejlécében megadott XMLTV (`#EXTM3U url-tvg="…"`, gzip is) 6 óránként frissül, és ott ad műsort, ahol a `port.hu` nem.
- **Biztonság:** a szerver csak `http(s)` linket tölt le, belső hálózati címet nem (átirányításnál sem), max. 2 MB-os listát 8 mp alatt. Saját hálózati listához (pl. NAS) Self-Hoston: `M3U_ALLOW_PRIVATE_HOSTS=1`.

---

## 📝 5. Magyar Feliratok és Webes Kapcsoló

- **Forrás:** OpenSubtitles v3 közvetlen HTTP feliratok (Zero Proxy), TMDB ID → IMDb ID automatikus feloldással (`src/subtitles.js`).
- **Nyelvszűrés:** Kizárólag **magyar (`hun`)** feliratok filmekhez és sorozatokhoz.
- **Webes Ki/Be Kapcsoló (`/configure`):** A *CH 01 — Felbontás & Felirat Szűrő* szekcióban egy kattintással kikapcsolható (`subtitles=false` a generált config URL-ben), ilyenkor a `manifest.json`-ban sem jelenik meg a `subtitles` resource és a felirat végpont azonnal üres listát ad vissza.

---

## ⚠️ 6. Hogyan szűri ki a kiegészítő a rossz közösségi videókat?

A közösségi videómegosztóknál (`Videa`, `Indavideo`, `Videakid`) **3 lépcsős validáció** fut:
1. **Cím-, folytatás- és évszám-ellenőrzés (`±1 év`)**
2. **Játékidő (Runtime) ellenőrzés (`±10 perc` + `4%` PAL DVD korrekció)**
3. **`⚠️ [Lehet nem jó a videó!]` jelölés**, miközben az igazolt évszámú és kurátori források mindig előre kerülnek.

---

## 🔄 7. Katalógusok (Felfedezés & Kezdőképernyő)

- **Film & Sorozat (11 katalógus):** *MédiaKlikk Klasszikusok*, *Heti Trendi Filmek/Sorozatok*, *Friss Mozifilmek*, *Magyar Filmek/Sorozatok*, *Legjobbra értékelt filmek*, *Netflix HU*, *Max / HBO*, *Disney+ HU*, *SkyShowtime*, *Apple TV+*, *Prime Video* — ISO naptári heti rotációval és garantált HD poszterekkel.
- **TV:** a **Magyar TV** katalógus (csak Felfedezés, műfajokkal) + a bepipált élő TV kategóriák és saját listák sávjai.
- **Két kapcsoló a konfigurátorban:** *Film & Sorozat katalógusok* és *TV katalógus*. Kikapcsolt csoportból egy katalógus sem kerül az addonba (config: `vodCatalogs` / `liveCatalogs`).
- **Felfedezés vs. kezdőképernyő:** bekapcsolt csoportnál minden katalógus megtalálható a Felfedezésben; a kezdőképernyőn csak a **bepipáltak** kapnak sávot. (A nem bepipáltak kötelező műfaj-szűrővel kerülnek a manifestbe — ezeket a Stremio / Nuvio nem teszi ki a kezdőképernyőre.)

---

## 🏠 8. Self-Host Telepítési Útmutató (mind a 13 forrás 100%-os feloldásához!)

Ha szeretnéd, hogy a **HDMozi**, **DMDAMedia**, **OnlineFilmek (VOE)**, **Sorozatok.net (VOE)** és **NetMozi (extra VOE tükrök)** is a saját otthoni IP-címeddel működjön:

### A) Docker & Docker Compose (Ajánlott — Multi-Arch `amd64` + `arm64`, Watchtower támogatással)

1. Töltsd le a [`docker-compose.yml`](docker-compose.yml) fájlt (vagy másold ki a tartalmát):
```bash
curl -O https://raw.githubusercontent.com/Player798xy/nuvio-magyar-http/main/docker-compose.yml
```
2. Írd be a saját **`TMDB_API_KEY`** kulcsodat a fájlba (ingyenes: <https://www.themoviedb.org/settings/api>).
3. Indítás:
```bash
# Normál indítás (ha már van Watchtowered vagy kézzel frissítesz):
docker compose up -d

# Indítás beépített automata frissítéssel (Watchtower 6 óránként frissíti az új GHCR buildet):
docker compose --profile auto-update up -d
```
Kézi frissítés bármikor Watchtower nélkül: `docker compose pull && docker compose up -d`

**Környezeti változók (opcionális)** — a [`docker-compose.yml`](docker-compose.yml)-ben kikommentelt példaként is megtalálod őket:

| Változó | Alapérték | Mire jó |
| :--- | :--- | :--- |
| `TMDB_API_KEY` | – | **Kötelező** a TMDB-alapú film/sorozat katalógusokhoz, kereséshez és adatlapokhoz. Ingyenes kulcs: <https://www.themoviedb.org/settings/api>. Nélküle az élő TV és a források működnek, a TMDB-s katalógusok üresek. |
| `PORT` | `7000` | A szerver portja. |
| `HOST_URL` | – | Nyilvános cím, ha a szerver nem tudja kitalálni (pl. reverse proxy mögött). |
| `ACCESS_KEY` | – | Privát mód: minden végpont csak a `/p/<ACCESS_KEY>/` előtaggal érhető el. |
| `STATS_KEY` | – | Védett `/api/stats` statisztika oldal kulcsa. |
| `NETMOZI_REMOTE` | ki | Csak felhős VPS-en kapcsold be (otthoni IP-n maradjon kikapcsolva). |
| `M3U_REFRESH_MINUTES` | `60` | Saját M3U listák automatikus frissítése (perc, min. 5). |
| `M3U_ALLOW_PRIVATE_HOSTS` | ki | `1`: saját M3U lista / műsorújság helyi hálózatról is (pl. NAS). |
| `LIVE_CHECK` | be | `0`: kikapcsolja az élő linkek ellenőrzését (nincs elrejtés és rendezés). |
| `LIVE_CHECK_MINUTES` | `30` | Az élő linkek ellenőrzésének gyakorisága (perc, min. 5). |
| `LOG_LEVEL` | `info` | Naplózási szint: `error`, `warn`, `info` vagy `debug` (pl. `warn`: csak a problémák a Docker logban). |
| `CF_ANALYTICS_TOKEN` | – | Saját Cloudflare Web Analytics token a konfigurátor oldalhoz. Nélküle az oldal nem tölt be külső analitikát. |

Vagy egyetlen `docker run` paranccsal:
```bash
docker run -d --name nuvio-magyar-http -p 7000:7000 \
  -e TMDB_API_KEY=<a-te-kulcsod> \
  --label com.centurylinklabs.watchtower.enable=true \
  --restart unless-stopped \
  ghcr.io/player798xy/nuvio-magyar-http:latest
```

### B) PC / Mac / Linux (Node.js v18+)
```bash
git clone https://github.com/Player798xy/nuvio-magyar-http.git
cd nuvio-magyar-http
npm install
TMDB_API_KEY=<a-te-kulcsod> npm start
```
Az addon elérhető lesz a `http://127.0.0.1:7000/manifest.json` (valamint a helyi hálózati IP-címeden) keresztül. Ellenőrzéshez: `npm test` (automata tesztek, hálózat nélkül), `npm run lint` (ESLint), `npm run typecheck` (JSDoc típusellenőrzés a `// @ts-check` fájlokra) és `npm run verify` (végpont-ellenőrzés élő forrásokkal, `scripts/verify.js`; GitHubon éjszakánként is fut, ehhez a repó `TMDB_API_KEY` titkos változója kell).

### C) Android telefon / TV Box (Termux)
```bash
pkg update -y && pkg install -y nodejs git
git clone https://github.com/Player798xy/nuvio-magyar-http.git
cd nuvio-magyar-http
npm install
npm start
```
*(Port: `7000`, felülbírálható a `PORT` környezeti változóval.)*

---

## 📣 9. Saját Vercel & Docker Megjegyzés

A projekt szabadon klónozható és telepíthető bármilyen saját Vercel, Render, Docker vagy otthoni Node.js környezetbe privát használatra. Nyilvános központi példányt a fejlesztő nem üzemeltet.

---

## 🛠️ 10. Projekt Struktúra

- [`server.js`](server.js) — Belépési pont: létrehozza az Express alkalmazást, és sorrendben felcsatolja a middleware-t és az útvonal-modulokat.
- [`src/server/`](src/server/) — HTTP réteg: `middleware.js` (CORS, privát előtag, leállított publikus host, statikus fájlok), `request.js` (közös kérés-segédek), `cache-control.js` (gyorsítótár-szabályok), `routes/addon.js` (manifest, katalógus, adatlap, felirat, stream), `routes/live.js` (lejátszási listák, csatornaképek), `routes/api.js` (konfigurátor API-k), `routes/pages.js` (oldalak, stats, health).
- [`src/addon.js`](src/addon.js) — Addon konfiguráció-kezelő (`parseConfig`, forrás/felbontás/katalógus/`subtitles` kapcsoló), manifest generátor, párhuzamos scraper futtató és EPG stream-formázás.
- [`src/subtitles.js`](src/subtitles.js) — Magyar OpenSubtitles v3 feliratkereső és TMDB → IMDb ID feloldó.
- [`src/epg.js`](src/epg.js) — Valós idejű `port.hu` műsorújság (EPG) feloldó és memória-cache.
- [`src/catalog-shelves.js`](src/catalog-shelves.js) — Katalógus-definíciók (manifest katalógusok, Magyar TV, kezdőképernyős sávok) és a heti rotációs VOD polcok tartalma (TMDB).
- [`src/meta-search.js`](src/meta-search.js) — Keresés és adatlapok (VOD, MédiaKlikk Klasszikusok, EPG-dúsított élő TV metaadatok).
- [`data/live-tv.json`](data/live-tv.json) — A beépített élő TV adatai: 6 kategória, 162 csatorna a linkjeivel, ellenőrzött felbontások. Csatornát javítani / hozzáadni itt kell; a formátumot induláskor az [`src/channel-data.js`](src/channel-data.js), az adathibákat (pl. két csatorna ugyanazzal a linkkel) a `tests/channel-data.test.js` ellenőrzi.
- [`src/scrapers/onlinestream.js`](src/scrapers/onlinestream.js) — A beépített élő TV csatornák kezelője: stream-feloldás közvetlen EU CDN és tartalék-szűréssel.
- [`src/livetv.js`](src/livetv.js) — Saját M3U listák letöltése, feldolgozása és párosítása a beépített csatornákkal; az összevont csatornalista (katalógus, adatlap, források).
- [`src/livecheck.js`](src/livecheck.js) — Élő linkek ellenőrzése, halott linkek kiszűrése, gyorsaság szerinti rendezés.
- [`src/xmltv.js`](src/xmltv.js) — Saját listák XMLTV műsorújsága (`url-tvg`), darabonkénti (stream) feldolgozással.
- [`src/netguard.js`](src/netguard.js) — Védelem a felhasználó által megadott linkek letöltésénél (csak nyilvános `http(s)` címek, korlátozott méret).
- [`src/scrapers/`](src/scrapers/) — A 13 magyar forrás-modul (`videa.js`, `jobbmintatv.js`, `filmezek.js`, `filmvilag.js`, `mesefilm.js`, `videakid.js`, `indavideo.js`, `mediaklikk.js`, `netmozi.js`, `onlinefilmek.js`, `sorozatok_net.js`, `hdmozi.js`, `dmdamedia.js`).
- [`public/index.html`](public/index.html) — Mobilbarát webes konfigurátor (HTML); stílus: [`public/assets/configurator.css`](public/assets/configurator.css), logika: [`public/assets/configurator.js`](public/assets/configurator.js) (tartalom-alapú `?v=` verzióval szolgálva).
- [`tests/`](tests/) — Automata tesztek (`npm test`, hálózat nélkül): konfiguráció, M3U feldolgozás és párosítás, csatornaadatok, linkellenőrzés, műsorújság, HTTP-szabályzás, szerver-bekötés, valamint a scraperek cím/év/játékidő/epizód-egyeztetése HTML-mintákkal (`tests/fixtures/`).
- [`src/types.js`](src/types.js) — A Stremio protokoll objektumainak JSDoc típusai (`npm run typecheck`).
- [`scripts/verify.js`](scripts/verify.js) — Végpont-, EPG-, felirat-, Zero-Proxy és VOD ellenőrző script élő forrásokkal (`npm run verify`).
- [`vercel.json`](vercel.json) — Európai (`fra1` Frankfurt) Serverless routing és statikus cache szabályok.

---

## ⚖️ 11. Jogi Nyilatkozat és Felelősségkizárás (Legal Disclaimer)

> **⚠️ FONTOS FIGYELMEZTETÉS – KÉRJÜK, OLVASD EL HASZNÁLAT ELŐTT!**

1. **Nem hosztolunk semmilyen tartalmat (No Hosting of Media):**
   Ez a projekt és a hozzá tartozó szerver **nem tárol, nem hosztol, nem tölt fel, nem streamel és nem terjeszt** semmilyen videófájlt, médiaállományt vagy szerzőiek által védett tartalmat. A kiegészítő kizárólag egy automatizált technikai keresőmotor (indexelő eszköz), amely az interneten már nyilvánosan elérhető, harmadik fél által üzemeltetett weboldalakon (*Videa, Indavideo, OK.ru, MédiaKlikk stb.*) található hivatkozásokat gyűjti össze.
2. **Külső szolgáltatókért való felelősség kizárása:**
   A fejlesztőnek nincs semmilyen ráhatása vagy ellenőrzése a külső weboldalakon elérhető tartalmakra, azok minőségére, pontosságára, elérhetőségére vagy jogszerűségére. Minden megtalált videóért és adatért kizárólag az adott külső tárhelyszolgáltató és a tartalom feltöltője felelős.
3. **Garancia és felelősség teljes kizárása („AS IS”):**
   A szoftver kizárólag **oktatási, tanulmányi és hobbi-fejlesztési célból** készült, és **„AHOGY VAN” (`AS IS`)** állapotban kerül közreadásra, bármiféle kifejezett vagy hallgatólagos garancia nélkül. **A fejlesztő semmilyen felelősséget nem vállal** a szoftver működési hibáiért, pontatlan találatokért, leállásokért, adatvesztésért, illetve semmilyen közvetlen vagy közvetett kárért vagy jogi következményért, amely a kiegészítő használatából ered.
4. **Felhasználói felelősség:**
   A kiegészítőt mindenki **kizárólag saját felelősségére** használja. A felhasználó köteles betartani a saját országában érvényes jogszabályokat, valamint az érintett harmadik fél weboldalak felhasználási feltételeit.

### 🌐 English Summary (Disclaimer)
- **No Content Hosted:** This repository and addon **do not host, store, upload, or distribute** any video files or copyrighted media. It functions strictly as a client/server-side metadata and link scraper (similar to a search engine) that indexes publicly accessible URLs on third-party websites.
- **No Liability ("AS IS"):** This project is provided strictly for **educational and personal research purposes** on an **"AS IS"** basis without warranties of any kind. The author/developer assumes **zero responsibility or liability** for any bugs, errors, broken streams, inaccurate matches, third-party content, misuse, or any damages arising from the use of this software. Use entirely at your own risk.
