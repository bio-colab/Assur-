import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const routes = new Map([
  ["/", "01_map_3d/assur-3d-map-verified.html"],
  ["/assur-3d-map-verified.html", "01_map_3d/assur-3d-map-verified.html"],
  ["/report.html", "03_research_report/assur-german-excavations-1903-1914.html"],
]);
createServer((req, res) => {
  const name = routes.get(req.url.split("?")[0]);
  if (!name) return res.writeHead(404).end();
  try {
    const bytes = readFileSync(new URL("../" + name, import.meta.url));
    res
      .writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      })
      .end(bytes);
  } catch {
    res.writeHead(500).end("Run npm run build");
  }
}).listen(8765, "127.0.0.1", () => console.log("http://127.0.0.1:8765/"));
