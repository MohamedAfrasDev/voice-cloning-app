// Stands in for the speech model (port 3103) and for audio storage (port 3104)
// during e2e runs. The model returns a short silent WAV file; storage keeps
// objects in memory, speaking just enough of the S3 protocol for the app.
import http from "node:http";

const SPEECH_PORT = 3103;
const STORAGE_PORT = 3104;

/** A valid WAV file with `seconds` of silence. */
function silentWav(seconds = 0.5) {
  const sampleRate = 8000;
  const samples = Math.floor(sampleRate * seconds);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples * 2, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples * 2, 40);
  return Buffer.concat([header, Buffer.alloc(samples * 2)]);
}

const generated = [];
// How long the model takes to answer; tests raise it to see the waiting state.
let delayMs = 0;

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${SPEECH_PORT}`);

    if (req.method === "POST" && url.pathname === "/generate") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      generated.push(JSON.parse(raw));
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      res.writeHead(200, { "content-type": "audio/wav" });
      res.end(silentWav());
      return;
    }

    if (req.method === "POST" && url.pathname === "/__test/delay") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      delayMs = Number(JSON.parse(raw).ms) || 0;
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
      return;
    }

    if (req.method === "GET" && url.pathname === "/__test/requests") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(generated));
      return;
    }

    res.writeHead(404).end();
  })
  .listen(SPEECH_PORT, () =>
    console.log(`fake speech server on ${SPEECH_PORT}`),
  );

// Path-style S3: /<bucket>/<key>
const objects = new Map();

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${STORAGE_PORT}`);
    const key = decodeURIComponent(url.pathname);

    if (req.method === "PUT") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(key, {
        body: Buffer.concat(chunks),
        type: req.headers["content-type"] ?? "application/octet-stream",
      });
      res.writeHead(200, { etag: '"fake"' }).end();
      return;
    }

    if (req.method === "GET" || req.method === "HEAD") {
      const object = objects.get(key);
      if (!object) {
        res.writeHead(404, { "content-type": "application/xml" });
        res.end(
          '<?xml version="1.0"?><Error><Code>NoSuchKey</Code><Message>missing</Message></Error>',
        );
        return;
      }
      res.writeHead(200, {
        "content-type": object.type,
        "content-length": object.body.length,
      });
      res.end(req.method === "GET" ? object.body : undefined);
      return;
    }

    if (req.method === "DELETE") {
      objects.delete(key);
      res.writeHead(204).end();
      return;
    }

    res.writeHead(404).end();
  })
  .listen(STORAGE_PORT, () =>
    console.log(`fake storage server on ${STORAGE_PORT}`),
  );
