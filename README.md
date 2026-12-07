# Voz Transcriber

Een lokale webinterface en CLI om audio te transcriberen met `@desert-ant-labs/voz` en te herkennen wie er sprak met `@desert-ant-labs/who`. De HTML-pagina staat in `index.html`; de CSS, browserlogica en lokale server staan in `src/server.ts`.

De opname, transcriptie en sprekerherkenning draaien in de browser; audio wordt niet naar een eigen server gestuurd. Voz gebruikt de compatibele WebAssembly/CPU-modus om problemen met WebGPU-shaders te vermijden. Dit kan langzamer zijn en vraagt relatief veel geheugen. De browser downloadt de modellen bij het eerste gebruik en bewaart ze waar mogelijk in cache. Who kan licentie- of gebruiksmetadata naar Desert Ant Labs sturen.

## Publiceren op GitHub Pages

Er staat een demo klaar op [daphnebruggeman.github.io/DesertAntsTesting](https://daphnebruggeman.github.io/DesertAntsTesting/).

De workflow in `.github/workflows/pages.yml` bouwt en publiceert de statische app bij iedere push naar `main`. Schakel in de GitHub-repository onder **Settings → Pages** de publicatiebron **GitHub Actions** in. Na de eerste workflow-run staat de app op de Pages-URL van de repository.

Test de Pages-build lokaal met `npm.cmd run build:pages`; de statische bestanden komen in `dist/pages`. De gepubliceerde WASM-bestanden zijn samen ongeveer 200 MB, al downloadt de browser die niet allemaal tegelijk. De eerste modeldownload kan ook groot zijn.

GitHub Pages gebruikt HTTPS, zodat de browser microfoontoegang kan geven. Gebruik een recente browser; ondersteuning voor scherm-/tabbladaudio hangt af van de browser. Who wordt gedistribueerd onder de [Desert Ant Labs Source-Available License](https://license.desertant.com/); lees de voorwaarden na bij commercieel gebruik.

## Vereisten

* Node.js 20 of nieuwer
* npm
* Een microfoon; computergeluid opnemen is optioneel

## Installatie

Gebruik in PowerShell op Windows `npm.cmd` (PowerShell kan het `npm`-script blokkeren):

```
npm.cmd install
```

## Webinterface

Start de lokale server:

```
npm.cmd start
```

Open http://127.0.0.1:3000 in je browser, geef toegang tot je microfoon en klik op Start opname. Zet vóór het starten desgewenst **Neem ook computergeluid op** aan. De browser vraagt dan om een tabblad of scherm te delen; kies een bron en schakel audio delen in. Beschikbaarheid hangt af van de browser en het gekozen tabblad/scherm. Klik op Stoppen en transcriberen wanneer je klaar bent. Houd het PowerShell-venster open terwijl je de app gebruikt; druk op Ctrl+C in dat venster om de server te stoppen. Transcriptie en sprekerherkenning draaien lokaal in de browser.

De browser vraagt toestemming voor de microfoon en, als je computergeluid kiest, voor schermdeling. Audio en toegevoegde documenten worden lokaal verwerkt en niet naar een transcriptie-API gestuurd.

Je kunt vóór de opname één Word-document (`.docx`), PDF of tekstbestand (`.txt`) toevoegen als context. De tekst wordt lokaal naar Markdown omgezet en samen met de transcriptie opgenomen in de gekopieerde of gedownloade `.md`-uitvoer. De documentinhoud wordt niet gebruikt om de spraakherkenning te sturen of te corrigeren. PDF's moeten selecteerbare tekst bevatten; scans en afbeeldingen worden niet met OCR uitgelezen.

Er staan standaard vier workshoprollen klaar: Privacy officer, Burger, Use case houder en Innovation scout. Vink de rollen aan die meedoen en pas de namen aan of voeg zelf rollen toe. Er moeten minstens twee rollen aangevinkt zijn en iedere rol heeft een naam nodig; anders kun je de opname niet starten. De gekozen labels worden gekoppeld in de volgorde waarin sprekers voor het eerst aan het woord komen. Je kunt vóór het starten ook een microfoon kiezen. De namen verschijnen in de transcriptie en in de gekopieerde tekst. Je kunt de tekst per zin bewerken; Kopieer Markdown neemt de wijzigingen mee. De sprekerlabels volgen de volgorde waarin Who sprekers voor het eerst hoort; de herkenning geeft geen zekerheid over iemands identiteit. Diarisatie is in bèta, dus bij opnames met veel ruis, overlappende spraak en vergelijkbare stemmen kunnen labels onjuist zijn. Een woord zonder duidelijke spreker-match wordt gemarkeerd als Onbekend.

## Opdrachtregelinterface

De CLI is nog steeds beschikbaar:

```
npm.cmd run cli -- ".\audio.wav"
```

## Gebruikte API

Dit project volgt het Node-gebruik van Voz zoals beschreven in `docs/models/voz.md` en `packages/voz-node/README.md`:

* `Voz.load()` laadt Voz met `onnxruntime-web` in de browser; de CLI gebruikt `onnxruntime-node`.
* `voz.transcribe(input, { onProgress })` transcribeert de opname lokaal en rapporteert de voortgang.
* `result.words` bevat items van de vorm `{ text, start, end }`, met tijden in seconden.
* `Who.load()` en `who.diarize(input)` in de browser bepalen lokaal de spreekbeurten; de woordtijdstempels van Voz worden aan die beurten gekoppeld.

## Onderwerpherkenning (lokaal embeddingmodel)

Tijdens de workshop herkent de app welke checklist-onderwerpen al besproken zijn. Onderwerpen, subpunten, voorbeeldzinnen, trefwoorden, vervolgvragen en de instellingen (zoals de drempel) staan in `onderwerpen.json`. Na een wijziging is herladen van de pagina genoeg.

Het embeddingmodel `Xenova/multilingual-e5-small` draait in een eigen Web Worker en wordt **alleen lokaal** geladen: er wordt niets van Hugging Face of een CDN opgehaald. Zet de modelbestanden daarom zelf in de map `models/` in de projectmap (deze map staat in `.gitignore`, het model is ~135 MB):

```
models/
└── Xenova/
    └── multilingual-e5-small/
        ├── config.json
        ├── tokenizer.json
        ├── tokenizer_config.json
        ├── special_tokens_map.json
        └── onnx/
            └── model_quantized.onnx      (de q8-versie, ~118 MB)
```

Je downloadt ze eenmalig van https://huggingface.co/Xenova/multilingual-e5-small/tree/main (map `onnx/` voor het modelbestand). In Git Bash kan dat zo:

```
d=models/Xenova/multilingual-e5-small; mkdir -p $d/onnx
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model_quantized.onnx; do
  curl -L --fail -o "$d/$f" "https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/$f"
done
```

Ontbreekt het model, dan werkt de rest van de app gewoon; het startscherm meldt dan dat de onderwerpherkenning niet beschikbaar is. Voor de GitHub Pages-build wordt `models/` alleen meegekopieerd als de map lokaal bestaat.

### Hoe de herkenning werkt

1. Tijdens de opname komt er live tekst binnen, als segmenten `{ tekst, start, eind, spreker }`. De spreker is live altijd `null`: Who werkt op de hele opname. Waar de tekst vandaan komt:
   * **Live transcriptie aan (Voxtral):** de stukjes tekst van Voxtral worden gebundeld tot segmenten, per zin of na ~4 seconden. Dit is de snelste bron. De tijden zijn een schatting van Voxtral.
   * **Live transcriptie uit of niet beschikbaar:** elke ~15 seconden gaat het nieuwste stuk audio naar Voz (in dezelfde worker als de eindtranscriptie; ze wachten op elkaar). Op een gewone laptop is dat trager dan realtime, dus dan wordt een deel van de audio overgeslagen. Valt Voxtral halverwege uit, dan neemt Voz het vanaf dat moment over.
2. De segmenten van de laatste ~30 seconden vormen samen een venster. Er is hooguit één analyse per ~5 seconden; komt er tijdens een analyse nieuwe tekst bij, dan wordt daarna alleen het nieuwste venster geanalyseerd.
3. Het venster en alle voorbeeldzinnen krijgen het voorvoegsel `query: ` en worden omgezet in embeddings. Per subpunt telt de hoogste cosine similarity met een van zijn voorbeeldzinnen.
4. Een subpunt is **geraakt** als het in minstens `minVensters` vensters boven de `drempel` scoorde. Staat er een trefwoord (regex) in het venster, dan ligt de drempel voor dat subpunt `trefwoordMarge` lager.
5. Een onderwerp is **aangeraakt** bij één geraakt subpunt en **besproken** vanaf `besprokenFractie` (2/3) van de subpunten. Een handmatig gekozen stand blijft staan totdat je zelf weer *Automatisch* kiest. Het moment waarop een onderwerp besproken werd, bepaalt (net als voorheen het vinkje) hoe de download in gesprekken wordt verdeeld.

### Meegestuurd document

Stuur je bij stap 2 een document mee, dan wordt het vóór de workshop vergeleken met de subpunten. Ook dit gebeurt lokaal, met hetzelfde model.

1. Het document wordt opgeknipt in alinea's. Kopjes worden bij de alinea eronder gevoegd, en lange alinea's worden per zin gebundeld tot ~60 woorden. Er worden maximaal 400 stukken vergeleken.
2. Elk stuk wordt vergeleken met de voorbeeldzinnen. Een subpunt **staat in document** als één stuk aan twee eisen voldoet:
   * het scoort boven de drempel;
   * het steekt minstens `documentMarge` boven het gemiddelde van dat stuk uit.

   De tweede eis is nodig, omdat e5 een alinea tegen bijna elk subpunt hoog scoort.
3. Het resultaat zie je op twee plekken:
   * **Bij "Klaar om te starten?":** bijvoorbeeld "3 van 100 subpunten staan er al in".
   * **Op het workshopscherm:** per onderwerp ("1 in document"), en bij de vervolgvragen. Daar staan de vragen met het label *staat in document* onderaan hun groep. Wijs je zo'n vraag met de muis aan, dan zie je de alinea waarop het gebaseerd is.

"Staat in document" is iets anders dan *besproken*. Het telt niet mee voor de stand van een onderwerp en ook niet voor de download. Met `?debug=1` zie je in de console een tabel met per subpunt de score, hoeveel die boven het gemiddelde uitsteekt en de beste alinea.

### Instellingen in `onderwerpen.json`

| Instelling | Standaard | Betekenis |
| --- | --- | --- |
| `apparaat` | `"wasm"` | `"wasm"` (CPU) of `"auto"` (eerst WebGPU). Bij een test gaf het q8-model op WebGPU verkeerde scores; WASM was juist en snel (~50 ms per analyse). |
| `drempel` | `0.85` | e5 geeft altijd hoge scores (bij tests 0,78–0,88). Irrelevante praat kwam tot ~0,846, relevante vanaf ~0,856. |
| `trefwoordMarge` | `0.03` | Zoveel lager ligt de drempel bij een trefwoordhit. |
| `minVensters` | `2` | Aantal vensters boven de drempel voordat een subpunt telt. Vensters overlappen, dus één duidelijke zin kan in twee opeenvolgende vensters voorkomen. |
| `besprokenFractie` | `0.666` | Deel van de subpunten dat geraakt moet zijn (0,666 in plaats van 0,667, anders telt 2 van 3 niet). |
| `vensterSeconden` | `30` | Lengte van het glijdende venster. |
| `analyseIntervalSeconden` | `5` | Minimale tijd tussen twee analyses. |
| `documentDrempel` | gelijk aan `drempel` | Optioneel. Drempel voor de vergelijking met het meegestuurde document. |
| `documentMarge` | `0.045` | Optioneel. Hoeveel een subpunt boven het gemiddelde van een alinea moet uitsteken om als "staat in document" te tellen. Lager = meer markeringen, ook meer onterechte. |
| `liveFragmentSeconden` | `15` | Hoeveel nieuwe audio er minstens moet zijn voordat Voz een live fragment transcribeert (alleen als Voxtral niet draait). |

### Kalibreren en testen

Open de app met `?debug=1` (bijvoorbeeld http://127.0.0.1:3000/?debug=1) en open de console van de browser (F12):

* `[onderwerpen] venster 1:05–1:35` – per venster de tekst en een tabel met de score, de gebruikte drempel, of er een trefwoord was en hoeveel vensters er al boven de drempel zaten, per subpunt.
* `onderwerpanalyse: 52 ms` – de rekentijd van een analyse (`console.time`).
* `live-transcriptie #3 (15 s audio): 9000 ms` – hoe lang Voz over een live fragment deed. Is dat langer dan het fragment zelf, dan loopt Voz achter en wordt oudere audio overgeslagen (dat staat er dan bij).

Tip: neem een stukje gesprek op waarin je bewust één onderwerp bespreekt, en kijk welke scores relevante en irrelevante subpunten krijgen. Leg de drempel daartussen. Meer en gevarieerdere voorbeeldzinnen (zoals mensen echt praten) maken het verschil groter.

## Live transcriptie (experimenteel)

Op de startpagina kun je **Live transcriptie** aanzetten. De app gebruikt dan [Voxtral Mini 4B Realtime](https://huggingface.co/mistralai/Voxtral-Mini-4B-Realtime-2602) (Apache 2.0) via transformers.js op de videokaart (WebGPU). De tekst verschijnt tijdens de opname; na het afronden draait alleen nog de sprekerherkenning.

* Het model wordt geladen zodra de optie aan staat, dus al vóór de workshop. De keuze wordt onthouden, zodat het model bij een volgend bezoek automatisch (uit de browsercache) laadt.
* De eerste keer wordt ongeveer 2,8 GB gedownload (q4f16-variant). Daarna komt het uit de cache, maar het klaarzetten op de videokaart gebeurt bij elke paginalading.
* Vereist een browser en laptop met WebGPU en voldoende videogeheugen. Zonder WebGPU, of als het model bij het afronden nog niet klaar is, valt de app terug op de gewone transcriptie (Voz).
* Haalt de videokaart geen real time, dan loopt de live tekst achter; het opnamescherm toont hoeveel. Na het afronden wordt die achterstand eerst ingehaald.
* Tijden per woord zijn geschat uit het tempo van het model (80 ms per stap) en zijn dus bij benadering. Lange gesprekken worden per 4 minuten verwerkt; op die grenzen kan een woord wegvallen.
* De ONNX Runtime-bestanden van transformers.js worden door de eigen server geleverd (`/transformers-ort/`), niet via een CDN. Het model zelf wordt van huggingface.co gedownload.
