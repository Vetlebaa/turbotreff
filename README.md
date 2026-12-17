# Turbotreff 🏁

**Spill nå:** https://vetlebaa.github.io/turbotreff/

Et bilspill for flere spillere. Det vises på TV-en via **AirPlay-skjermspeiling** fra en iPhone, og telefonene til deltakerne er rattene.

- **Moderator-telefonen** åpner *Start på TV-en*, speiles til Apple TV og styrer innstillinger, start og pause.
- **Spillerne** scanner QR-koden på TV-en (eller skriver inn den firesifrede koden), velger kjøretøy, lakk og striper, og trykker *Klar*.

## Kom i gang

### Alternativ A – kjør serveren på en Mac/PC på samme Wi-Fi (anbefalt)
```bash
cd bilspill
npm install
npm start
```
Serveren skriver ut en adresse, for eksempel `http://192.168.1.23:3000`. Åpne den på moderator-telefonen og trykk **Start på TV-en**. Kontrollerne snakker med TV-en via WebSocket på det lokale nettet, så forsinkelsen blir svært lav.

### Alternativ B – uten egen server (GitHub Pages, Netlify o.l.)
Last opp innholdet i `public/` til et vanlig statisk webhotell. Når siden ikke finner den medfølgende serveren, kobler telefonene seg direkte til hverandre med WebRTC (PeerJS). Da trengs internettilgang for selve oppkoblingen via den gratis tjenesten 0.peerjs.com.

### Vise på TV-en
1. Snu moderator-telefonen sidelengs.
2. Åpne Kontrollsenter → **Skjermspeiling** → velg Apple TV.
3. Tips: Velg *Del → Legg til på Hjem-skjerm* for fullskjerm uten Safari-menyer.

## Kontroller (telefon)
| Knapp | Funksjon |
|---|---|
| ◀ ▶ | Styr (du kan skli fingeren mellom knappene) |
| GASS / BREMS | Bremser du fra stillestående, rygger du |
| SLADD | Hold inne mens du svinger: krappere sving og raskere oppfylling av boost |
| ⚡ Boost | Lagrer opptil 3 ladninger. Fylles sakte av seg selv, raskere når du sladder |
| Våpen | Brukes når du har plukket opp en mysterieboks |

Du kan også slå på *Automatisk gass* i garasjen.

## Kjøretøy
| | Sterk på | Svak på |
|---|---|---|
| **Racerbil** | Asfalt (høyest toppfart) | Sand, gjørme, gress |
| **Rallybil** | Grus, is, snø – sladder godt | – (allsidig) |
| **Buggy** | Sand og grus | Gjørme |
| **Monstertruck** | Gjørme, gress, snø; tung og dytter andre | Treg på asfalt |
| **Motorsykkel** | Akselerasjon og styring | Lett å dytte, dårlig i sand og gjørme |
| **Svevebil** | Samme fart på alt underlag | Glipper i svingene |

Underlagene er asfalt, grus, sand, gjørme, gress (utenfor banen), is og snø.

## Våpen (mysteriebokser)
- **Rakett** – går etter bilen rett foran deg. Den du treffer, spinner ut i noen sekunder.
- **Oljesøl** – legges bak deg og gjør det glatt for dem som kommer etter.
- **Skjold** – beskytter mot alle våpen i 8 sekunder.
- **Boost-påfyll** – fyller opp alle boost-ladningene.
- **Bytt plass** – bytter plass med førstemann. Dukker opp høyst én gang per løp, og bare for dem som ligger langt bak.

Hvilket våpen du får, avhenger av plasseringen din. De som ligger bak, får oftere raketter.

## Baner
| Bane | Lengde | Underlag |
|---|---|---|
| Strandsprinten | Kort | Asfalt, sand, våt sand |
| Bykjøret | Kort | Asfalt, grus på byggeplassen |
| Ørkenrallyet | Middels | Sand, grus, litt asfalt |
| Myrskogen | Middels | Gjørme, grus, gress |
| Fjellpasset | Lang | Snø, blankis, asfalt |
| Storløpet | Lang | Litt av alt |

## Spillmoduser (velges av moderatoren)
- **Vanlig løp** – ett løp.
- **Grand Prix** – 2 til 6 løp på forskjellige baner, med poeng 10-8-6-5-4-3-2-1.
- **Utslag** – de 1 til 3 siste i hvert løp ryker ut, og de beste går videre helt til én står igjen.

Moderatoren kan også velge antall runder (1–9), antall datastyrte førere (0–7) og deres nivå, og slå våpen av eller på. Når første bil har gått i mål, har resten 25 sekunder på seg.

## Filer
- `server.js` – liten Node-server som serverer sidene og videresender meldinger
- `public/host.html`, `js/host.js` – TV/moderator
- `public/play.html`, `js/play.js` – kontroller
- `public/js/game.js` – fysikk, våpen, AI og løpslogikk (kjører på TV-telefonen)
- `public/js/render.js` – 2,5D-grafikk
- `public/js/tracks.js` – banene (enkelt å lage nye: kontrollpunkter + underlag per strekning)
- `public/js/net.js` – WebSocket med reserveløsning via PeerJS
