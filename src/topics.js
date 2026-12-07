// Logica van de live onderwerpherkenning, los van het scherm.
//
// Stroom:  segment binnen -> glijdend venster (laatste ~30 s) -> max. één analyse per ~5 s
//          -> scores per subpunt (van de worker) -> geraakte subpunten -> stand per onderwerp.
//
// Een segment is { tekst, start, eind, spreker }, met tijden in seconden vanaf de start van de opname.

export const TOPIC_STATES = ["open", "aangeraakt", "besproken"];

const DEFAULTS = {
  drempel: 0.85,
  trefwoordMarge: 0.03,
  minVensters: 2,
  besprokenFractie: 0.666,
  vensterSeconden: 30,
  analyseIntervalSeconden: 5,
};

/**
 * @param {object} options
 * @param {Array<{ title: string, subpoints: Array<{ id: string, title: string, keywords: string[] }> }>} options.topics
 * @param {object} [options.settings]  instellingen uit onderwerpen.json
 * @param {(text: string) => Promise<number[]>} options.analyse  geeft per subpunt (platte volgorde) een score
 * @param {(states: ReturnType<typeof topicStates>) => void} [options.onChange]
 * @param {boolean} [options.debug]
 */
export function createTopicTracker({ topics, settings = {}, analyse, onChange = () => {}, debug = false }) {
  const config = Object.assign({}, DEFAULTS, settings);

  // Alle subpunten in één platte lijst; de worker geeft scores in dezelfde volgorde terug.
  const flat = topics.flatMap((topic, topicIndex) => topic.subpoints.map((subpoint) => ({
    topicIndex,
    label: topic.title + " › " + subpoint.title,
    keywords: subpoint.keywords.map((pattern) => {
      try {
        return new RegExp(pattern, "iu");
      } catch {
        console.warn("[onderwerpen] ongeldig trefwoord genegeerd:", pattern);
        return null;
      }
    }).filter(Boolean),
  })));
  const windowHits = flat.map(() => 0);   // aantal vensters boven de drempel
  const touchedAt = flat.map(() => null); // moment (s) waarop het subpunt als geraakt telde
  const discussedAt = topics.map(() => null);

  let segments = [];
  let lastAnalysedEnd = -1;
  let lastRunAt = 0;
  let busy = false;
  let timer = null;
  let stopped = false;

  function addSegment(segment) {
    if (stopped || !segment?.tekst?.trim()) return;
    segments.push(segment);
    schedule();
  }

  // Afknijpen: als er al een analyse loopt of gepland staat, gebeurt er niets extra's.
  // Zodra de lopende klaar is, wordt alleen het dan nieuwste venster geanalyseerd.
  function schedule() {
    if (busy || timer || stopped) return;
    const wait = Math.max(0, lastRunAt + config.analyseIntervalSeconden * 1000 - Date.now());
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, wait);
  }

  function currentWindow() {
    const latestEnd = segments[segments.length - 1].eind;
    const windowStart = latestEnd - config.vensterSeconden;
    segments = segments.filter((segment) => segment.eind >= windowStart);
    return { text: segments.map((segment) => segment.tekst.trim()).join(" "), start: segments[0].start, end: latestEnd };
  }

  async function run() {
    if (!segments.length || stopped) return;
    const view = currentWindow();
    if (view.end === lastAnalysedEnd) return; // niets nieuws sinds de vorige analyse
    busy = true;
    lastRunAt = Date.now();
    lastAnalysedEnd = view.end;
    if (debug) console.time("onderwerpanalyse");
    try {
      const scores = await analyse(view.text);
      if (debug) console.timeEnd("onderwerpanalyse");
      if (!stopped) applyScores(view, scores);
    } catch (error) {
      if (debug) console.timeEnd("onderwerpanalyse");
      console.warn("[onderwerpen] analyse mislukt:", error);
    } finally {
      busy = false;
      // Kwam er tijdens de analyse nieuwe tekst bij? Dan het nieuwste venster als volgende.
      if (segments.length && segments[segments.length - 1].eind !== lastAnalysedEnd) schedule();
    }
  }

  function applyScores(view, scores) {
    const rows = [];
    flat.forEach((subpoint, index) => {
      const keywordHit = subpoint.keywords.some((pattern) => pattern.test(view.text));
      // Een trefwoord is extra bewijs: de drempel voor dit subpunt ligt dan iets lager.
      const threshold = config.drempel - (keywordHit ? config.trefwoordMarge : 0);
      const score = scores[index];
      const hit = score >= threshold;
      if (hit) windowHits[index]++;
      if (hit && touchedAt[index] === null && windowHits[index] >= config.minVensters) touchedAt[index] = view.end;
      if (debug) {
        rows.push({
          subpunt: subpoint.label,
          score: Number(score.toFixed(3)),
          drempel: threshold,
          trefwoord: keywordHit ? "ja" : "",
          vensters: windowHits[index],
          geraakt: touchedAt[index] !== null ? "✓" : "",
        });
      }
    });
    const states = topicStates();
    states.forEach((state, topicIndex) => {
      if (state.auto === "besproken" && discussedAt[topicIndex] === null) discussedAt[topicIndex] = view.end;
      state.discussedAt = discussedAt[topicIndex];
    });
    if (debug) {
      console.groupCollapsed("[onderwerpen] venster " + fmt(view.start) + "–" + fmt(view.end) + " · " + view.text.split(/\s+/).length + " woorden");
      console.log(view.text);
      rows.sort((a, b) => b.score - a.score);
      console.table(rows);
      console.groupEnd();
    }
    onChange(states);
  }

  function topicStates() {
    return topics.map((topic, topicIndex) => {
      const own = flat.map((subpoint, index) => ({ subpoint, index })).filter((entry) => entry.subpoint.topicIndex === topicIndex);
      const touched = own.filter((entry) => touchedAt[entry.index] !== null);
      const total = own.length;
      const fraction = total ? touched.length / total : 0;
      let auto = "open";
      if (total && fraction + 1e-9 >= config.besprokenFractie) auto = "besproken";
      else if (touched.length) auto = "aangeraakt";
      return {
        auto,
        touchedCount: touched.length,
        total,
        // per subpunt (in de volgorde van het onderwerp) of het al geraakt is
        touchedSubpoints: own.map((entry) => touchedAt[entry.index] !== null),
        discussedAt: discussedAt[topicIndex],
      };
    });
  }

  function stop() {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
  }

  return { addSegment, stop, states: topicStates, config };
}

function fmt(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
