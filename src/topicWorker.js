// Onderwerpherkenning in een Web Worker.
// Zet tekst om in embeddings (betekenisvectoren) met multilingual-e5-small en vergelijkt een
// transcriptvenster met de voorbeeldzinnen uit onderwerpen.json. Alles draait lokaal:
// het model en de ONNX-runtime komen van onze eigen server, nooit van internet.
//
// Berichten in:  { type: "init", subpoints: [{ examples: string[] }], device: "wasm" | "auto" }
//                { type: "analyse", id, text }
//                { type: "analyseMany", id, texts: string[] }
// Berichten uit: { type: "status", stage: "loading" | "ready", device }
//                { type: "scores", id, scores: number[] }   (één score per subpunt, zelfde volgorde)
//                { type: "scores", id, scores: number[][] } (bij analyseMany: per tekst zo'n rij)
//                { type: "error", id?, message }
import { env, pipeline } from "@huggingface/transformers";

const MODEL_ID = "Xenova/multilingual-e5-small";
const here = new URL("./", self.location.href).href;

// Nooit iets van Hugging Face of een CDN ophalen: alleen bestanden naast deze worker.
env.allowRemoteModels = false;
env.allowLocalModels = true;
// Als pad zonder domein (bijv. "/models/"): transformers.js v4 slaat bij een volledige http-URL de
// controle "bestaat tokenizer_config.json?" over en laadt dan geen tokenizer.
env.localModelPath = new URL("models/", here).pathname;
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = here + "transformers-ort/";
// Alleen echte fouten loggen (geen waarschuwingen over welke bewerking op CPU of GPU draait).
env.backends.onnx.logLevel = "error";

let extractor = null;
let device = null;
let exampleVectors = []; // per subpunt een lijst vectoren

function post(type, data) {
  self.postMessage(Object.assign({ type }, data));
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

// e5 is getraind met een voorvoegsel. Voor "lijkt deze tekst op die tekst" gebruik je "query: " aan
// beide kanten. De vectoren zijn genormaliseerd, dus cosine similarity = inproduct.
async function embed(texts) {
  const output = await extractor(texts.map((text) => "query: " + text), { pooling: "mean", normalize: true });
  const [count, size] = output.dims;
  return Array.from({ length: count }, (_unused, index) => output.data.slice(index * size, (index + 1) * size));
}

async function hasWebGpu() {
  try {
    return Boolean(self.navigator.gpu && await self.navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

// "auto": eerst WebGPU proberen, bij een fout terugvallen op WASM (CPU). "wasm": altijd CPU.
// Een proefzin controleert of het model op dat apparaat echt draait. Let op: bij een test gaf het
// q8-model op WebGPU wel resultaat, maar met duidelijk verkeerde scores. Daarom is "wasm" de standaard.
async function loadModel(preference) {
  const candidates = preference !== "wasm" && (await hasWebGpu()) ? ["webgpu", "wasm"] : ["wasm"];
  let lastError;
  for (const candidate of candidates) {
    try {
      extractor = await pipeline("feature-extraction", MODEL_ID, { dtype: "q8", device: candidate, session_options: { logSeverityLevel: 3 } });
      await embed(["test"]);
      device = candidate;
      return;
    } catch (error) {
      lastError = error;
      console.warn("[onderwerpen] laden op " + candidate + " mislukt:", error);
      extractor = null;
    }
  }
  throw lastError;
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

async function init(subpoints, preference) {
  try {
    post("status", { stage: "loading" });
    if (!extractor) await loadModel(preference);
    // Voorbeeldzinnen één keer omzetten bij het opstarten; daarna alleen nog het venster per analyse.
    const allExamples = subpoints.flatMap((subpoint) => subpoint.examples);
    const vectors = [];
    for (let start = 0; start < allExamples.length; start += 16) {
      vectors.push(...await embed(allExamples.slice(start, start + 16)));
    }
    let offset = 0;
    exampleVectors = subpoints.map((subpoint) => {
      const own = vectors.slice(offset, offset + subpoint.examples.length);
      offset += subpoint.examples.length;
      return own;
    });
    post("status", { stage: "ready", device });
  } catch (error) {
    post("error", { message: errorText(error) });
  }
}

// Per subpunt de hoogste overeenkomst met één van zijn voorbeeldzinnen.
function scoresFor(vector) {
  return exampleVectors.map((examples) => examples.reduce((best, example) => Math.max(best, dot(vector, example)), -1));
}

async function analyse(id, text) {
  try {
    const [windowVector] = await embed([text]);
    post("scores", { id, scores: scoresFor(windowVector) });
  } catch (error) {
    post("error", { id, message: errorText(error) });
  }
}

// Meerdere teksten tegelijk (bijv. de alinea's van het meegestuurde document): per tekst een rij scores.
async function analyseMany(id, texts) {
  try {
    const scores = [];
    for (let start = 0; start < texts.length; start += 16) {
      for (const vector of await embed(texts.slice(start, start + 16))) scores.push(scoresFor(vector));
    }
    post("scores", { id, scores });
  } catch (error) {
    post("error", { id, message: errorText(error) });
  }
}

// Analyses één voor één uitvoeren, zodat de documentvergelijking en de live herkenning het model
// nooit tegelijk gebruiken.
let queue = Promise.resolve();
function enqueue(task) {
  queue = queue.then(task, task);
}

self.addEventListener("message", (event) => {
  const message = event.data;
  if (message.type === "init") void init(message.subpoints, message.device);
  else if (message.type === "analyse") enqueue(() => analyse(message.id, message.text));
  else if (message.type === "analyseMany") enqueue(() => analyseMany(message.id, message.texts));
});
