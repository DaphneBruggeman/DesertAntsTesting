// Onderwerpherkenning in een Web Worker.
// Zet tekst om in embeddings (betekenisvectoren) met multilingual-e5-small en vergelijkt een
// transcriptvenster met de voorbeeldzinnen uit onderwerpen.json. Alles draait lokaal:
// het model en de ONNX-runtime komen van onze eigen server, nooit van internet.
//
// Berichten in:  { type: "init", subpoints: [{ examples: string[] }] }
//                { type: "analyse", id, text }
// Berichten uit: { type: "status", stage: "loading" | "ready", device }
//                { type: "scores", id, scores: number[] }   (één score per subpunt, zelfde volgorde)
//                { type: "error", id?, message }
import { env, pipeline } from "@huggingface/transformers";

const MODEL_ID = "Xenova/multilingual-e5-small";
const here = new URL("./", self.location.href).href;

// Nooit iets van Hugging Face of een CDN ophalen: alleen bestanden naast deze worker.
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = here + "models/";
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = here + "topic-ort/";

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

// Eerst WebGPU proberen, bij een fout terugvallen op WASM (CPU). Een proefzin controleert of het
// model op dat apparaat echt draait: sommige gekwantiseerde bewerkingen werken niet op elke GPU.
async function loadModel() {
  const candidates = (await hasWebGpu()) ? ["webgpu", "wasm"] : ["wasm"];
  let lastError;
  for (const candidate of candidates) {
    try {
      extractor = await pipeline("feature-extraction", MODEL_ID, { dtype: "q8", device: candidate });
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

async function init(subpoints) {
  try {
    post("status", { stage: "loading" });
    if (!extractor) await loadModel();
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

async function analyse(id, text) {
  try {
    const [windowVector] = await embed([text]);
    // Per subpunt de hoogste overeenkomst met één van zijn voorbeeldzinnen.
    const scores = exampleVectors.map((examples) => examples.reduce((best, example) => Math.max(best, dot(windowVector, example)), -1));
    post("scores", { id, scores });
  } catch (error) {
    post("error", { id, message: errorText(error) });
  }
}

self.addEventListener("message", (event) => {
  const message = event.data;
  if (message.type === "init") void init(message.subpoints);
  else if (message.type === "analyse") void analyse(message.id, message.text);
});
