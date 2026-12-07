# Voz Transcriber

**Live versie:** [daphnebruggeman.github.io/afstudeerproject](https://daphnebruggeman.github.io/afstudeerproject/)

> De live versie draait volledig in je browser, net als de lokale versie. Opnames, transcripties en documenten gaan ook online niet naar een server.

## Waarom dit project

Bij workshops over privacy en DPIA's praten verschillende rollen met elkaar: een privacy officer, een burger, een use case houder en een innovation scout. Het gesprek vastleggen en daarna uitwerken kost veel tijd. Tegelijk wil je tijdens de workshop weten welke onderwerpen al besproken zijn en welke vragen nog openstaan.

Deze app neemt de workshop op, maakt er een transcriptie met sprekers van en houdt tijdens het gesprek een checklist met DPIA-onderwerpen bij. Omdat het om gevoelige gesprekken gaat, is de belangrijkste eis: **workshopdata verlaat de laptop nooit**. Opname, transcriptie, sprekerherkenning en onderwerpherkenning draaien allemaal lokaal in de browser.

## Vereisten

* Node.js 20 of nieuwer, met npm
* Een recente browser (Chrome of Edge). Voor live transcriptie: een browser en laptop met WebGPU en voldoende videogeheugen.
* Een microfoon. Computergeluid opnemen is optioneel.
* Voor onderwerpherkenning: het embeddingmodel in de map `models/` (zie [Model installeren](#model-installeren)).

## Opstarten

### Installeren

Gebruik in PowerShell op Windows `npm.cmd` in plaats van `npm`: PowerShell kan het `npm`-script blokkeren.

```
npm.cmd install
```

### Model installeren

Het embeddingmodel voor de onderwerpherkenning (`Xenova/multilingual-e5-small`, ~135 MB) staat niet in Git. Download het eenmalig in de map `models/`. In Git Bash kan dat zo:

```
d=models/Xenova/multilingual-e5-small; mkdir -p $d/onnx
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model_quantized.onnx; do
  curl -L --fail -o "$d/$f" "https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/$f"
done
```

Daarna ziet de map er zo uit:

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

Ontbreekt het model, dan werkt de rest van de app gewoon. Het startscherm meldt dan dat de onderwerpherkenning niet beschikbaar is.

### Starten

```
npm.cmd start
```

Open http://127.0.0.1:3000 in je browser. Houd het PowerShell-venster open zolang je de app gebruikt; met Ctrl+C stop je de server.

### Online zetten (GitHub Pages)

De workflow in `.github/workflows/pages.yml` bouwt en publiceert de app bij iedere push naar `main`. Zet daarvoor in de repository onder **Settings → Pages** de bron op **GitHub Actions**.

Lokaal testen kan met `npm.cmd run build:pages`; de bestanden komen in `dist/pages`. De map `models/` gaat alleen mee als die bestaat. De workflow downloadt het embeddingmodel daarom zelf voordat hij bouwt (en bewaart het in de cache van GitHub Actions). Het model komt zo naast de app op GitHub Pages te staan. De WASM-bestanden zijn samen ongeveer 200 MB, al downloadt de browser ze niet allemaal tegelijk. GitHub Pages gebruikt HTTPS, zodat de browser microfoontoegang kan geven.

### Opdrachtregel (CLI)

Een audiobestand transcriberen zonder webinterface:

```
npm.cmd run cli -- ".\audio.wav"
```

## Hoe het werkt

De app heeft drie schermen:

1. **Workshop voorbereiden.** Kies de rollen die meedoen, voeg eventueel een document toe (bijvoorbeeld een DPIA in wording) en kies een microfoon. Onder *Klaar om te starten?* zie je of alles gereed is. Klik daarna op **Workshop opnemen**.
2. **Workshop.** Tijdens de opname zie je de checklist met onderwerpen, die automatisch bijwerkt, en de vervolgvragen voor wat nog niet besproken is. Staat live transcriptie aan, dan verschijnt de tekst meteen. Je kunt de opname pauzeren. Met **Gesprek afronden** stop je.
3. **Downloaden.** De transcriptie wordt gemaakt en per onderwerp in gesprekken verdeeld. Kies welke gesprekken je wilt, als PDF of Markdown, samen of als losse bestanden. Met **Workshop verwijderen** wis je alles weer (AVG).

Alles gebeurt op de laptop. Audio en documenten gaan niet naar een server of transcriptie-API. Alleen de modellen worden bij het eerste gebruik gedownload; de browser bewaart ze daarna in de cache. Who kan licentie- of gebruiksmetadata naar Desert Ant Labs sturen.

De HTML staat in `index.html`. De CSS, de browserlogica en de lokale server staan in `src/server.ts`, de onderwerpherkenning in `src/topics.js` en `src/topicWorker.js`.

## De onderdelen

### Rollen

Er staan standaard vier rollen klaar: Privacy officer, Burger, Use case houder en Innovation scout. Vink aan wie meedoet, pas namen aan of voeg rollen toe. Er moeten minstens twee rollen aangevinkt zijn en iedere rol heeft een naam nodig.

De namen worden gekoppeld in de volgorde waarin sprekers voor het eerst aan het woord komen. De herkenning geeft dus geen zekerheid over iemands identiteit.

### Contextdocument

Je kunt vóór de opname één Word-document (`.docx`), PDF of tekstbestand (`.txt`) toevoegen. De tekst wordt lokaal naar Markdown omgezet en komt mee in de download. Het document stuurt de spraakherkenning niet. Wel vergelijkt de onderwerpherkenning het vooraf met de subpunten (zie [Meegestuurd document](#meegestuurd-document)). PDF's moeten selecteerbare tekst bevatten; scans worden niet met OCR uitgelezen.

### Transcriptie (Voz) en sprekerherkenning (Who)

Na het afronden transcribeert [Voz](https://www.npmjs.com/package/@desert-ant-labs/voz) de opname. [Who](https://www.npmjs.com/package/@desert-ant-labs/who) bepaalt wie er sprak. Beide draaien in de browser.

* Voz gebruikt de WebAssembly/CPU-modus om problemen met WebGPU-shaders te vermijden. Dat kan langzamer zijn en vraagt relatief veel geheugen.
* Sprekerherkenning (diarisatie) is in bèta. Bij ruis, door elkaar praten of vergelijkbare stemmen kunnen labels onjuist zijn. Een woord zonder duidelijke spreker krijgt het label *Onbekend*.
* Who valt onder de [Desert Ant Labs Source-Available License](https://license.desertant.com/). Lees de voorwaarden na bij commercieel gebruik.

Gebruikte API:

* `Voz.load()` laadt Voz met `onnxruntime-web` in de browser; de CLI gebruikt `onnxruntime-node`.
* `voz.transcribe(input, { onProgress })` transcribeert lokaal en meldt de voortgang.
* `result.words` bevat items `{ text, start, end }`, met tijden in seconden.
* `Who.load()` en `who.diarize(input)` bepalen de spreekbeurten; de woordtijden van Voz worden daaraan gekoppeld.

### Computergeluid opnemen

Zet vóór het starten **Neem ook het geluid van de laptop op** aan, bijvoorbeeld bij een online vergadering. De browser vraagt dan om een tabblad of scherm te delen; zet daarbij audio delen aan. Of dit werkt, hangt af van de browser en het gekozen tabblad of scherm.

### Live transcriptie (experimenteel)

Met **Live transcriptie** op de startpagina gebruikt de app [Voxtral Mini 4B Realtime](https://huggingface.co/mistralai/Voxtral-Mini-4B-Realtime-2602) (Apache 2.0) via transformers.js op de videokaart (WebGPU). De tekst verschijnt tijdens de opname; na het afronden draait alleen nog de sprekerherkenning.

* De eerste keer wordt ongeveer 2,8 GB gedownload (q4f16, de kleinste variant). Daarna komt het model uit de cache.
* De eerste keer is ook trager doordat de videokaart moet opwarmen. Open de app daarom vóór een echte workshop één keer met live transcriptie aan.
* Het model laadt zodra de optie aan staat, dus al vóór de workshop. De keuze wordt onthouden.
* Haalt de videokaart geen real time, dan loopt de live tekst achter; het opnamescherm toont hoeveel. Op laptops helpt het om de oplader erin te doen en een snelle energiestand te kiezen.
* Zonder WebGPU, of als het model bij het afronden nog niet klaar is, valt de app terug op Voz.
* Woordtijden zijn geschat uit het tempo van het model (80 ms per stap). Lange gesprekken worden per 4 minuten verwerkt; op die grenzen kan een woord wegvallen.
* De ONNX Runtime-bestanden komen van de eigen server (`/transformers-ort/`), niet van een CDN. Het model zelf wordt van huggingface.co gedownload.

### Onderwerpherkenning

Tijdens de workshop herkent de app welke onderwerpen al besproken zijn. Onderwerpen, subpunten, voorbeeldzinnen, trefwoorden, vervolgvragen en instellingen staan in `onderwerpen.json`. Na een wijziging is herladen van de pagina genoeg.

Het embeddingmodel draait in een eigen Web Worker en wordt **alleen lokaal** geladen, uit `models/`. Er wordt niets van Hugging Face of een CDN opgehaald.

#### Hoe de herkenning werkt

1. Tijdens de opname komt er live tekst binnen als segmenten `{ tekst, start, eind, spreker }`. De spreker is live altijd `null`, omdat Who op de hele opname werkt. De tekst komt van:
   * **Voxtral, als live transcriptie aan staat.** De stukjes tekst worden gebundeld per zin of per ~4 seconden. Dit is de snelste bron.
   * **Voz, als live transcriptie uit staat of niet beschikbaar is.** Elke ~15 seconden gaat het nieuwste stuk audio naar Voz. Op een gewone laptop is dat trager dan real time, dus dan wordt een deel van de audio overgeslagen. Valt Voxtral halverwege uit, dan neemt Voz het over.
2. De segmenten van de laatste ~30 seconden vormen samen een venster. Er is hooguit één analyse per ~5 seconden.
3. Het venster en alle voorbeeldzinnen worden omgezet in embeddings (betekenisvectoren, met het voorvoegsel `query: `). Per subpunt telt de hoogste overeenkomst (cosine similarity) met een van zijn voorbeeldzinnen.
4. Een subpunt is **geraakt** als het in minstens `minVensters` vensters boven de `drempel` scoorde. Staat er een trefwoord (regex) in het venster, dan ligt de drempel `trefwoordMarge` lager.
5. Een onderwerp is **aangeraakt** bij één geraakt subpunt en **besproken** vanaf `besprokenFractie` (2/3) van de subpunten. Een handmatig gekozen stand blijft staan totdat je weer *Automatisch* kiest. Het moment waarop een onderwerp besproken werd, bepaalt hoe de download in gesprekken wordt verdeeld.

#### Meegestuurd document

Stuur je een document mee, dan wordt het vóór de workshop vergeleken met de subpunten, lokaal en met hetzelfde model.

1. Het document wordt opgeknipt in alinea's. Kopjes worden bij de alinea eronder gevoegd, en lange alinea's worden per zin gebundeld tot ~60 woorden. Er worden maximaal 400 stukken vergeleken.
2. Een subpunt **staat in document** als één stuk aan twee eisen voldoet:
   * het scoort boven de drempel;
   * het steekt minstens `documentMarge` boven het gemiddelde van dat stuk uit.

   De tweede eis is nodig, omdat e5 een alinea tegen bijna elk subpunt hoog scoort.
3. Het resultaat zie je op twee plekken:
   * **Bij *Klaar om te starten?*:** bijvoorbeeld "3 van 100 subpunten staan er al in".
   * **Op het workshopscherm:** per onderwerp ("1 in document"), en bij de vervolgvragen. Vragen met het label *staat in document* staan onderaan hun groep. Wijs je zo'n vraag met de muis aan, dan zie je de alinea waarop het gebaseerd is.

"Staat in document" is iets anders dan *besproken*. Het telt niet mee voor de stand van een onderwerp en ook niet voor de download.

#### Instellingen in `onderwerpen.json`

| Instelling | Standaard | Betekenis |
| --- | --- | --- |
| `apparaat` | `"wasm"` | `"wasm"` (CPU) of `"auto"` (eerst WebGPU). Bij een test gaf het q8-model op WebGPU verkeerde scores; WASM was juist en snel (~50 ms per analyse). |
| `drempel` | `0.85` | e5 geeft altijd hoge scores (bij tests 0,78–0,88). Irrelevante praat kwam tot ~0,846, relevante vanaf ~0,856. |
| `trefwoordMarge` | `0.03` | Zoveel lager ligt de drempel als er een trefwoord in de tekst staat. |
| `minVensters` | `2` | Aantal vensters boven de drempel voordat een subpunt telt. Vensters overlappen, dus één duidelijke zin kan in twee opeenvolgende vensters voorkomen. |
| `besprokenFractie` | `0.666` | Deel van de subpunten dat geraakt moet zijn (0,666 in plaats van 0,667, anders telt 2 van 3 niet). |
| `vensterSeconden` | `30` | Lengte van het glijdende venster. |
| `analyseIntervalSeconden` | `5` | Minimale tijd tussen twee analyses. |
| `documentDrempel` | gelijk aan `drempel` | Optioneel. Drempel voor de vergelijking met het meegestuurde document. |
| `documentMarge` | `0.045` | Optioneel. Hoeveel een subpunt boven het gemiddelde van een alinea moet uitsteken om als "staat in document" te tellen. Lager geeft meer markeringen, maar ook meer onterechte. |
| `liveFragmentSeconden` | `15` | Hoeveel nieuwe audio er minstens moet zijn voordat Voz een live fragment transcribeert (alleen als Voxtral niet draait). |

#### Kalibreren en testen

Open de app met `?debug=1` (bijvoorbeeld http://127.0.0.1:3000/?debug=1) en open de console van de browser (F12):

* `[onderwerpen] venster 1:05–1:35`: per venster de tekst en een tabel per subpunt. Daarin staan de score, de gebruikte drempel, of er een trefwoord was en hoeveel vensters er al boven de drempel zaten.
* `[onderwerpen] document vergeleken`: per subpunt de score, hoeveel die boven het gemiddelde uitsteekt en de beste alinea.
* `onderwerpanalyse: 52 ms`: de rekentijd van een analyse.
* `live-transcriptie #3 (15 s audio): 9000 ms`: hoe lang Voz over een live fragment deed. Duurt dat langer dan het fragment zelf, dan loopt Voz achter en wordt oudere audio overgeslagen.

Tip: neem een stukje gesprek op waarin je bewust één onderwerp bespreekt, en kijk welke scores relevante en irrelevante subpunten krijgen. Leg de drempel daartussen. Meer en gevarieerdere voorbeeldzinnen, zoals mensen echt praten, maken het verschil groter.

### Downloaden

Na het afronden verdeelt de app de transcriptie in gesprekken per onderwerp, op basis van het moment waarop een onderwerp besproken werd.

* Je kiest welke gesprekken je meeneemt, en of het contextdocument meegaat.
* De download kan als PDF of Markdown, samen in één bestand of als losse bestanden.
* De bestanden worden op de laptop gemaakt en niets wordt geüpload.
* Met **Workshop verwijderen** wis je de opname en transcriptie uit de app.
