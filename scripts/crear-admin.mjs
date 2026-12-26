// Crea (o habilita) un administrador del panel.
// Uso: npm run crear-admin
//      npm run crear-admin -- --email persona@ejemplo.com
//
// - Si el email no existe, crea el usuario con email confirmado y la contrasena que ingreses.
// - Si ya existe, pregunta si queres cambiarle la contrasena y lo agrega como administrador.
// Usa SUPABASE_SECRET_KEY de .env: correlo solo en tu computadora.
import { createInterface } from "node:readline"
import { createClient } from "@supabase/supabase-js"
import dotenv from "dotenv"

dotenv.config({ quiet: true })
const { VITE_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env
if (!url || !secret) {
  console.error("Faltan VITE_SUPABASE_URL o SUPABASE_SECRET_KEY en .env")
  process.exit(1)
}

const supabase = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function preguntar(texto, { oculto = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (oculto) {
      // Reemplaza lo que se escribe por asteriscos.
      rl._writeToOutput = (s) => {
        if (s.startsWith(texto)) rl.output.write(texto)
        else if (s === "\r\n" || s === "\n") rl.output.write(s)
        else rl.output.write("*".repeat(s.length))
      }
    }
    rl.question(texto, (r) => {
      rl.close()
      if (oculto) process.stdout.write("\n")
      resolve(r.trim())
    })
  })
}

async function pedirContrasena() {
  for (;;) {
    const p1 = await preguntar("Contrasena (minimo 8 caracteres): ", { oculto: true })
    if (p1.length < 8) {
      console.log("Muy corta, proba de nuevo.")
      continue
    }
    const p2 = await preguntar("Repeti la contrasena: ", { oculto: true })
    if (p1 !== p2) {
      console.log("No coinciden, proba de nuevo.")
      continue
    }
    return p1
  }
}

async function buscarUsuarioPorEmail(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const u = data.users.find((x) => x.email?.toLowerCase() === email)
    if (u) return u
    if (data.users.length < 1000) return null
  }
}

const argEmail = process.argv.indexOf("--email")
let email = (argEmail > -1 ? process.argv[argEmail + 1] : await preguntar("Email del administrador: ")) ?? ""
email = email.toLowerCase().trim()
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Email invalido.")
  process.exit(1)
}

try {
  let usuario = await buscarUsuarioPorEmail(email)

  if (!usuario) {
    const password = await pedirContrasena()
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (error) throw error
    usuario = data.user
    console.log(`Usuario creado: ${email}`)
  } else {
    console.log(`El usuario ${email} ya existe.`)
    const cambiar = await preguntar("Queres cambiarle la contrasena? (s/N): ")
    if (cambiar.toLowerCase().startsWith("s")) {
      const password = await pedirContrasena()
      const { error } = await supabase.auth.admin.updateUserById(usuario.id, { password })
      if (error) throw error
      console.log("Contrasena actualizada.")
    }
  }

  const { error } = await supabase
    .from("administradores")
    .upsert({ user_id: usuario.id }, { onConflict: "user_id", ignoreDuplicates: true })
  if (error) throw error

  console.log(`Listo: ${email} es administrador. Ya puede entrar al panel.`)
} catch (e) {
  console.error("Error:", e.message ?? e)
  process.exit(1)
}
