// Stands in for Resend during e2e runs. It records what the app sends so tests
// can read the verification and reset links, and it never leaves the machine.
import http from "node:http";

const PORT = 3101;
const outbox = [];

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

    if (req.method === "POST" && url.pathname === "/emails") {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        const message = JSON.parse(raw);
        outbox.push({
          to: [].concat(message.to)[0],
          subject: message.subject,
          text: message.text,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ id: `fake-${outbox.length}` }));
      });
      return;
    }

    if (req.method === "GET" && url.pathname === "/outbox") {
      const to = url.searchParams.get("to");
      const rows = to ? outbox.filter((m) => m.to === to) : outbox;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(rows));
      return;
    }

    res.writeHead(404).end();
  })
  .listen(PORT, () => console.log(`fake mail server on ${PORT}`));
