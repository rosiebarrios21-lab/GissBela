// Prueba las reglas de acceso (RLS) contra la base real.
// Crea dos usuarios temporales (un admin y uno comun), verifica que cada uno
// pueda hacer solo lo que corresponde, y al final borra todo lo que creo.
// Uso: npm run probar-seguridad
//      npm run probar-seguridad -- --conservar-admin <archivo>   (deja el admin de prueba y guarda sus datos)
import { randomBytes } from "node:crypto"
import { writeFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import dotenv from "dotenv"

dotenv.config({ quiet: true })
const URL_SB = process.env.VITE_SUPABASE_URL
const PUBLICA = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const SECRETA = process.env.SUPABASE_SECRET_KEY
const opts = { auth: { autoRefreshToken: false, persistSession: false } }
const admin = createClient(URL_SB, SECRETA, opts)

const idx = process.argv.indexOf("--conservar-admin")
const archivoAdmin = idx > -1 ? process.argv[idx + 1] : null

let fallas = 0
function check(nombre, ok, detalle = "") {
  console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${!ok && detalle ? ` -> ${detalle}` : ""}`)
  if (!ok) fallas++
}

const sufijo = randomBytes(4).toString("hex")
const pass = () => randomBytes(18).toString("base64url")
const usuarios = {
  admin: { email: `prueba-admin-${sufijo}@example.com`, password: pass() },
  comun: { email: `prueba-comun-${sufijo}@example.com`, password: pass() },
}
const creados = []
const marcasCreadas = []
const fotosCreadas = []

async function clienteLogueado({ email, password }) {
  const c = createClient(URL_SB, PUBLICA, opts)
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw error
  return c
}

const png1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
)

try {
  // ---------- preparacion ----------
  for (const [rol, u] of Object.entries(usuarios)) {
    const { data, error } = await admin.auth.admin.createUser({ ...u, email_confirm: true })
    if (error) throw error
    u.id = data.user.id
    creados.push(u.id)
    if (rol === "admin") {
      const { error: e2 } = await admin.from("administradores").insert({ user_id: u.id })
      if (e2) throw e2
    }
  }
  const anon = createClient(URL_SB, PUBLICA, opts)
  const comun = await clienteLogueado(usuarios.comun)
  const adm = await clienteLogueado(usuarios.admin)

  // ---------- anonimo ----------
  {
    // Catalogo publico: solo columnas para el cliente
    const r = await anon.from("marcas").select("*")
    check("anonimo no lee todas las columnas de marcas", !!r.error, JSON.stringify(r.data))
    const p = await anon.from("productos").select("*")
    check("anonimo no lee todas las columnas de productos", !!p.error)
    const cat = await anon
      .from("productos")
      .select("id, nombre, descripcion, foto_path, precio_minorista, precio_mayorista, marca:marcas(nombre)")
      .limit(3)
    check("anonimo lee el catalogo (columnas publicas)", !cat.error && cat.data.length > 0, cat.error?.message)
    for (const col of ["precio_compra", "stock", "margen_minorista", "creado_en"]) {
      const x = await anon.from("productos").select(col).limit(1)
      check(`anonimo no lee productos.${col}`, !!x.error)
    }
    // Sobre un id inexistente: sin permiso de escritura da error igual, y no toca datos reales
    const up = await anon.from("productos").update({ precio_minorista: 1 }).eq("id", -1)
    check("anonimo no modifica productos", !!up.error)
    const del = await anon.from("productos").delete().eq("id", -1)
    check("anonimo no borra productos", !!del.error)
    for (const t of ["clientes", "ventas", "venta_items"]) {
      const x = await anon.from(t).select("id").limit(1)
      check(`anonimo no lee ${t}`, !!x.error || x.data.length === 0)
    }
    const i = await anon.from("marcas").insert({ nombre: `anon-${sufijo}` })
    check("anonimo no crea marcas", !!i.error)
    const a = await anon.from("administradores").select("*")
    check("anonimo no lee administradores", !!a.error || a.data.length === 0)
    const s = await anon.storage.from("productos").upload(`anon-${sufijo}.png`, png1x1, { contentType: "image/png" })
    check("anonimo no sube fotos", !!s.error)
  }

  // ---------- admin ----------
  let marcaId, productoId
  {
    const es = await adm.from("administradores").select("user_id")
    check("admin ve solo su fila de administradores", es.data?.length === 1 && es.data[0].user_id === usuarios.admin.id)

    const m = await adm.from("marcas").insert({ nombre: `Marca Prueba ${sufijo}` }).select().single()
    check("admin crea marca", !m.error, m.error?.message)
    marcaId = m.data?.id
    if (marcaId) marcasCreadas.push(marcaId)

    const dup = await adm.from("marcas").insert({ nombre: `  marca prueba ${sufijo.toUpperCase()} ` })
    check("marca duplicada (mayusculas/espacios) rechazada", dup.error?.code === "23505", dup.error?.code)

    const foto = `prueba-${sufijo}.png`
    const up = await adm.storage.from("productos").upload(foto, png1x1, { contentType: "image/png" })
    check("admin sube foto", !up.error, up.error?.message)
    if (!up.error) fotosCreadas.push(foto)

    const txt = await adm.storage.from("productos").upload(`prueba-${sufijo}.txt`, Buffer.from("hola"), { contentType: "text/plain" })
    check("bucket rechaza archivos que no son imagen", !!txt.error)
    if (!txt.error) fotosCreadas.push(`prueba-${sufijo}.txt`)

    const p = await adm
      .from("productos")
      .insert({
        nombre: `Producto Prueba ${sufijo}`,
        descripcion: "Creado por la prueba de seguridad",
        marca_id: marcaId,
        precio_compra: 100000,
        precio_minorista: 150000,
        precio_mayorista: 130000,
        stock: 5,
        foto_path: foto,
      })
      .select("*, marca:marcas(nombre)")
      .single()
    check("admin crea producto", !p.error, p.error?.message)
    productoId = p.data?.id
    check("producto trae nombre de marca", p.data?.marca?.nombre === `Marca Prueba ${sufijo}`)

    const neg = await adm.from("productos").insert({
      nombre: "Negativo", marca_id: marcaId, precio_compra: -1, precio_minorista: 1, precio_mayorista: 1,
    })
    check("precio negativo rechazado", neg.error?.code === "23514", neg.error?.code)

    const sinMarca = await adm.from("productos").insert({
      nombre: "Sin marca", precio_compra: 1, precio_minorista: 1, precio_mayorista: 1,
    })
    check("producto sin marca rechazado", !!sinMarca.error)

    const upd = await adm.from("productos").update({ stock: 7 }).eq("id", productoId).select("stock, actualizado_en, creado_en").single()
    check("admin edita producto", upd.data?.stock === 7, upd.error?.message)

    const pub = await fetch(admin.storage.from("productos").getPublicUrl(foto).data.publicUrl)
    check("foto visible por URL publica", pub.status === 200, String(pub.status))

    const borrarMarca = await adm.from("marcas").delete().eq("id", marcaId)
    check("no se borra marca con productos", borrarMarca.error?.code === "23503", borrarMarca.error?.code)

    const hacerseAdmin = await adm.from("administradores").insert({ user_id: usuarios.comun.id })
    check("admin no puede crear otros admins desde el navegador", !!hacerseAdmin.error)
  }

  // ---------- usuario comun (logueado, no admin) ----------
  {
    const r = await comun.from("productos").select("*")
    check("comun no lee productos", !!r.error || r.data.length === 0)
    const m = await comun.from("marcas").select("*")
    check("comun no lee marcas", !!m.error || m.data.length === 0)
    const i = await comun.from("marcas").insert({ nombre: `comun-${sufijo}` })
    check("comun no crea marcas", !!i.error)
    const u = await comun.from("productos").update({ precio_compra: 1 }).eq("id", productoId).select()
    check("comun no edita productos", !!u.error || u.data.length === 0)
    const d = await comun.from("productos").delete().eq("id", productoId).select()
    check("comun no borra productos", !!d.error || d.data.length === 0)
    const a = await comun.from("administradores").insert({ user_id: usuarios.comun.id })
    check("comun no puede hacerse admin", !!a.error)
    const s = await comun.storage.from("productos").upload(`comun-${sufijo}.png`, png1x1, { contentType: "image/png" })
    check("comun no sube fotos", !!s.error)
    if (!s.error) fotosCreadas.push(`comun-${sufijo}.png`)
    const rm = await comun.storage.from("productos").remove([fotosCreadas[0]])
    const sigue = await admin.storage.from("productos").list("", { search: fotosCreadas[0] })
    check("comun no borra fotos", sigue.data?.length === 1, JSON.stringify(rm.data))

    const sigueProducto = await admin.from("productos").select("precio_compra").eq("id", productoId).single()
    check("producto intacto tras intentos del comun", sigueProducto.data?.precio_compra === 100000)
  }

  // ---------- configuracion del catalogo ----------
  // Las escrituras reponen el mismo valor: si algo fallara, no cambia ningun dato real.
  {
    const leida = await anon.from("configuracion").select("*").single()
    check("anonimo lee la configuracion", !leida.error, leida.error?.message)
    const lema = leida.data?.lema ?? null
    const ua = await anon.from("configuracion").update({ lema }).eq("id", true).select("id")
    check("anonimo no edita la configuracion", !!ua.error || ua.data.length === 0)
    const uc = await comun.from("configuracion").update({ lema }).eq("id", true).select("id")
    check("comun no edita la configuracion", !!uc.error || uc.data.length === 0)
    const ud = await adm.from("configuracion").update({ lema }).eq("id", true).select("id")
    check("admin edita la configuracion", !ud.error && ud.data.length === 1, ud.error?.message)
    const ins = await adm.from("configuracion").insert({ id: false })
    check("no se crean filas nuevas de configuracion", !!ins.error)
    const del = await adm.from("configuracion").delete().eq("id", false)
    check("no se borra la configuracion", !!del.error)
  }

  // ---------- admin borra ----------
  {
    const d = await adm.from("productos").delete().eq("id", productoId).select()
    check("admin borra producto", d.data?.length === 1, d.error?.message)
    const dm = await adm.from("marcas").delete().eq("id", marcaId).select()
    check("admin borra marca sin productos", dm.data?.length === 1, dm.error?.message)
    if (dm.data?.length === 1) marcasCreadas.length = 0
    const df = await adm.storage.from("productos").remove(fotosCreadas)
    check("admin borra fotos", !df.error && df.data.length >= 1, df.error?.message)
    if (!df.error) fotosCreadas.length = 0
  }
} catch (e) {
  fallas++
  console.error("ERROR inesperado:", e.message ?? e)
} finally {
  // ---------- limpieza ----------
  if (fotosCreadas.length) await admin.storage.from("productos").remove(fotosCreadas)
  if (marcasCreadas.length) {
    await admin.from("productos").delete().in("marca_id", marcasCreadas)
    await admin.from("marcas").delete().in("id", marcasCreadas)
  }
  for (const id of creados) {
    if (archivoAdmin && id === usuarios.admin.id) continue
    await admin.auth.admin.deleteUser(id)
  }
  if (archivoAdmin && usuarios.admin.id) {
    writeFileSync(archivoAdmin, JSON.stringify(usuarios.admin))
    console.log(`Admin de prueba conservado (datos en ${archivoAdmin}).`)
  }
  console.log(fallas ? `\n${fallas} prueba(s) fallaron.` : "\nTodas las pruebas pasaron. Datos de prueba eliminados.")
  process.exit(fallas ? 1 : 0)
}
