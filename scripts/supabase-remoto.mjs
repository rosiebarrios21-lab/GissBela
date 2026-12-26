// Ejecuta un comando de la Supabase CLI contra la base remota (SUPABASE_BD de .env)
// sin mostrar la contrasena en pantalla.
// Ejemplos:
//   npm run db:push -- --dry-run
//   npm run db:types
//   node scripts/supabase-remoto.mjs db advisors
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"

dotenv.config({ quiet: true })
const url = process.env.SUPABASE_BD
if (!url) {
  console.error("Falta SUPABASE_BD en .env")
  process.exit(1)
}

const cli = fileURLToPath(new URL("../node_modules/supabase/dist/supabase.js", import.meta.url))
const args = [...process.argv.slice(2), `--remote=${url}`]
const r = spawnSync(process.execPath, [cli, ...args], {
  stdio: ["inherit", "pipe", "pipe"],
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
const ocultar = (s) => String(s ?? "").split(url).join("postgresql://***")
if (r.error) console.error(r.error.message)
process.stdout.write(ocultar(r.stdout))
process.stderr.write(ocultar(r.stderr))
process.exit(r.status ?? 1)
