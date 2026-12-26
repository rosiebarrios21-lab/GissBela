// Prueba de seguridad y logica de ventas (npm run probar-ventas). Crea y borra sus propios datos de prueba.
import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import dotenv from "dotenv"
dotenv.config({ quiet: true })

const URL = process.env.VITE_SUPABASE_URL
const PUB = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const svc = createClient(URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const nuevo = () => createClient(URL, PUB, { auth: { persistSession: false } })

let ok = 0, mal = 0
const check = (nombre, cond, extra = "") => {
  if (cond) ok++
  else mal++
  console.log(`${cond ? "OK  " : "FALLA"} ${nombre}${extra ? " -> " + extra : ""}`)
}

const usuarios = []
async function crearUsuario(admin) {
  const email = `prueba-ventas-${randomBytes(4).toString("hex")}@example.com`
  const password = randomBytes(18).toString("base64url")
  const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  usuarios.push(data.user.id)
  if (admin) {
    const r = await svc.from("administradores").insert({ user_id: data.user.id })
    if (r.error) throw r.error
  }
  const c = nuevo()
  const s = await c.auth.signInWithPassword({ email, password })
  if (s.error) throw s.error
  return c
}

let marcaId, prodA, prodB, prodC, prodD, clienteId
const ventas = []
try {
  // Datos de prueba propios
  const m = await svc.from("marcas").insert({ nombre: `ZZ Prueba ${randomBytes(3).toString("hex")}` }).select().single()
  marcaId = m.data.id
  const ps = await svc
    .from("productos")
    .insert([
      { nombre: "ZZ Prod A", marca_id: marcaId, precio_compra: 1000, precio_minorista: 5000, precio_mayorista: 4000, stock: 5 },
      { nombre: "ZZ Prod B", marca_id: marcaId, precio_compra: 2000, precio_minorista: 9000, precio_mayorista: 8000, stock: 1 },
    ])
    .select()
  ;[prodA, prodB] = ps.data
  const stock = async () => {
    const { data } = await svc.from("productos").select("id,stock").in("id", [prodA.id, prodB.id])
    return Object.fromEntries(data.map((p) => [p.id, p.stock]))
  }

  const anon = nuevo()
  const comun = await crearUsuario(false)
  const admin = await crearUsuario(true)
  const items = [
    { producto_id: prodA.id, cantidad: 3, precio_unitario: 5000 },
    { producto_id: prodB.id, cantidad: 4, precio_unitario: 8500 },
  ]
  const venta = (c, extra = {}) =>
    c.rpc("registrar_venta", { p_items: items, p_tipo_precio: "minorista", p_metodo_pago: "efectivo", ...extra })

  // --- anon y usuario comun
  for (const [quien, c] of [["anon", anon], ["no admin", comun]]) {
    const r1 = await c.from("clientes").select("id")
    check(`${quien} no ve clientes`, !!r1.error || r1.data.length === 0)
    const r2 = await c.from("clientes").insert({ nombre: "X" })
    check(`${quien} no crea clientes`, !!r2.error)
    const r3 = await venta(c)
    check(`${quien} no registra ventas`, !!r3.error, r3.error?.message)
    const r4 = await c.from("ventas").select("id")
    check(`${quien} no ve ventas`, !!r4.error || r4.data.length === 0)
  }
  check("stock intacto tras intentos no autorizados", JSON.stringify(await stock()) === JSON.stringify({ [prodA.id]: 5, [prodB.id]: 1 }))

  // --- admin: clientes
  const c1 = await admin.from("clientes").insert({ nombre: "ZZ Cliente Prueba", ruc_ci: "80012345-6", telefono: "0981 000000" }).select().single()
  clienteId = c1.data?.id
  check("admin crea cliente", !!clienteId, c1.error?.message)
  const c2 = await admin.from("clientes").insert({ nombre: "Otro", ruc_ci: " 80012345-6 " })
  check("RUC repetido rechazado", c2.error?.code === "23505", c2.error?.code)

  // --- admin: venta con cliente
  const v1 = await venta(admin, { p_cliente_id: clienteId, p_cliente_nombre: "ignorado", p_descuento: 4000 })
  check("admin registra venta", typeof v1.data === "number", v1.error?.message)
  ventas.push(v1.data)
  const { data: vd } = await admin.from("ventas").select("*, venta_items(*)").eq("id", v1.data).single()
  check("subtotal calculado en la base", vd.subtotal === 3 * 5000 + 4 * 8500, String(vd.subtotal))
  check("total = subtotal - descuento", vd.total === vd.subtotal - 4000)
  check("toma nombre y RUC del cliente guardado", vd.cliente_nombre === "ZZ Cliente Prueba" && vd.cliente_ruc_ci === "80012345-6")
  check("items con descripcion y marca", vd.venta_items.length === 2 && vd.venta_items.every((i) => i.descripcion.includes("ZZ Prueba")))
  const itemB = vd.venta_items.find((i) => i.producto_id === prodB.id)
  check("descuenta solo el stock disponible", itemB.stock_descontado === 1, String(itemB.stock_descontado))
  check("stock descontado (A 5->2, B 1->0)", JSON.stringify(await stock()) === JSON.stringify({ [prodA.id]: 2, [prodB.id]: 0 }))

  // --- venta sin nombre
  const v2 = await admin.rpc("registrar_venta", {
    p_items: [{ producto_id: prodA.id, cantidad: 1, precio_unitario: 4000 }],
    p_tipo_precio: "mayorista",
    p_metodo_pago: "transferencia",
    p_con_envio: true,
    p_costo_envio: 15000,
    p_direccion_envio: "  Barrio Prueba  ",
  })
  ventas.push(v2.data)
  const { data: v2d } = await admin.from("ventas").select("cliente_nombre,cliente_ruc_ci,total,con_envio,costo_envio,direccion_envio").eq("id", v2.data).single()
  check("venta sin nombre", v2d.cliente_nombre === null && v2d.cliente_ruc_ci === null)
  check("envio se suma al total", v2d.con_envio && v2d.costo_envio === 15000 && v2d.total === 4000 + 15000, String(v2d.total))
  check("direccion de envio guardada", v2d.direccion_envio === "Barrio Prueba")
  const { data: v1e } = await admin.from("ventas").select("con_envio,costo_envio").eq("id", v1.data).single()
  check("sin envio el costo es 0", v1e.con_envio === false && v1e.costo_envio === 0)

  // --- validaciones
  const e1 = await venta(admin, { p_descuento: 999999999 })
  check("descuento mayor al subtotal rechazado", !!e1.error, e1.error?.message)
  const e2 = await admin.rpc("registrar_venta", { p_items: [items[0], items[0]], p_tipo_precio: "minorista", p_metodo_pago: "efectivo" })
  check("producto repetido rechazado", !!e2.error, e2.error?.message)
  const e3 = await admin.rpc("registrar_venta", { p_items: [], p_tipo_precio: "minorista", p_metodo_pago: "efectivo" })
  check("venta vacia rechazada", !!e3.error)
  const e4 = await admin.rpc("registrar_venta", { p_items: [{ ...items[0], cantidad: 0 }], p_tipo_precio: "minorista", p_metodo_pago: "efectivo" })
  check("cantidad 0 rechazada", !!e4.error)
  const e6 = await venta(admin, { p_con_envio: true, p_costo_envio: -1 })
  check("costo de envio negativo rechazado", !!e6.error, e6.error?.message)
  const e5 = await venta(admin, { p_metodo_pago: "bitcoin" })
  check("metodo de pago invalido rechazado", !!e5.error)

  // --- la API no permite saltarse la funcion
  const d1 = await admin.from("ventas").insert({ tipo_precio: "minorista", subtotal: 1, total: 1, metodo_pago: "efectivo" })
  check("insert directo en ventas bloqueado", !!d1.error, d1.error?.code)
  const d2 = await admin.from("ventas").update({ total: 1 }).eq("id", v1.data)
  check("modificar total bloqueado", !!d2.error, d2.error?.code)
  const d3 = await admin.from("ventas").delete().eq("id", v1.data).select()
  check("borrar venta bloqueado", !!d3.error || d3.data.length === 0)
  const d4 = await admin.from("venta_items").update({ precio_unitario: 1 }).eq("venta_id", v1.data)
  check("modificar items bloqueado", !!d4.error)

  // --- anular
  const a1 = await admin.rpc("anular_venta", { p_venta_id: v1.data })
  check("admin anula venta", !a1.error, a1.error?.message)
  check("anular devuelve lo descontado (A 1->4, B 0->1)", JSON.stringify(await stock()) === JSON.stringify({ [prodA.id]: 4, [prodB.id]: 1 }), JSON.stringify(await stock()))
  const a2 = await admin.rpc("anular_venta", { p_venta_id: v1.data })
  check("anular dos veces rechazado", !!a2.error)
  const a3 = await comun.rpc("anular_venta", { p_venta_id: v2.data })
  check("no admin no puede anular", !!a3.error)

  // --- tonos: stock por tono
  const pc = await admin
    .from("productos")
    .insert({ nombre: "ZZ Labial C", marca_id: marcaId, precio_compra: 1000, precio_minorista: 20000, precio_mayorista: 15000, stock: 0 })
    .select()
    .single()
  prodC = pc.data
  const ts = await admin
    .from("producto_tonos")
    .insert([
      { producto_id: prodC.id, nombre: "Nude", stock: 2, orden: 0 },
      { producto_id: prodC.id, nombre: "Coral", stock: 0, orden: 1 },
    ])
    .select()
  check("admin crea tonos", !ts.error && ts.data.length === 2, ts.error?.message)
  const [nude, coral] = ts.data ?? []
  const stockC = async () => (await svc.from("productos").select("stock").eq("id", prodC.id).single()).data.stock
  const stockTono = async (id) => (await svc.from("producto_tonos").select("stock").eq("id", id).single()).data.stock
  check("stock del producto = suma de tonos", (await stockC()) === 2)
  const tonoRep = await admin.from("producto_tonos").insert({ producto_id: prodC.id, nombre: " nude " })
  check("tono repetido rechazado", tonoRep.error?.code === "23505", tonoRep.error?.code)
  const sinTono = await admin.rpc("registrar_venta", {
    p_items: [{ producto_id: prodC.id, cantidad: 1, precio_unitario: 20000 }],
    p_tipo_precio: "minorista", p_metodo_pago: "efectivo",
  })
  check("producto con tonos exige elegir tono", !!sinTono.error, sinTono.error?.message)
  const tonoAjeno = await admin.rpc("registrar_venta", {
    p_items: [{ producto_id: prodA.id, tono_id: nude.id, cantidad: 1, precio_unitario: 5000 }],
    p_tipo_precio: "minorista", p_metodo_pago: "efectivo",
  })
  check("tono de otro producto rechazado", !!tonoAjeno.error, tonoAjeno.error?.message)
  const vt = await admin.rpc("registrar_venta", {
    p_items: [
      { producto_id: prodC.id, tono_id: nude.id, cantidad: 3, precio_unitario: 20000 },
      { producto_id: prodC.id, tono_id: coral.id, cantidad: 1, precio_unitario: 20000 },
    ],
    p_tipo_precio: "minorista", p_metodo_pago: "efectivo",
  })
  check("venta con dos tonos del mismo producto", typeof vt.data === "number", vt.error?.message)
  ventas.push(vt.data)
  const { data: vtItems } = await admin.from("venta_items").select("descripcion,tono_id,stock_descontado").eq("venta_id", vt.data)
  const itNude = vtItems?.find((i) => i.tono_id === nude.id)
  check("el comprobante lleva el tono", !!itNude && itNude.descripcion.endsWith("- Tono Nude"), itNude?.descripcion)
  check("descuenta del tono lo disponible (Nude 2->0)", itNude?.stock_descontado === 2 && (await stockTono(nude.id)) === 0)
  check("stock del producto sigue la suma (0)", (await stockC()) === 0)
  const av = await admin.rpc("anular_venta", { p_venta_id: vt.data })
  check("anular devuelve al tono (Nude 0->2, Coral 0)", !av.error && (await stockTono(nude.id)) === 2 && (await stockTono(coral.id)) === 0)
  check("anular actualiza el stock del producto (2)", (await stockC()) === 2)
  const anonTonos = await anon.from("producto_tonos").select("id, nombre, orden").eq("producto_id", prodC.id)
  check("anonimo lee los nombres de los tonos", !anonTonos.error && anonTonos.data.length === 2, anonTonos.error?.message)
  const anonStock = await anon.from("producto_tonos").select("stock").limit(1)
  check("anonimo no lee el stock de los tonos", !!anonStock.error)
  const comunTono = await comun.from("producto_tonos").insert({ producto_id: prodC.id, nombre: "Hack" })
  check("no admin no crea tonos", !!comunTono.error)

  // --- la marca comodin "Sin marca" no va al comprobante
  const { data: sinMarca } = await svc.from("marcas").select("id").ilike("nombre", "sin marca").maybeSingle()
  if (sinMarca) {
    const pd = await svc
      .from("productos")
      .insert({ nombre: "ZZ Prod Sin Marca", marca_id: sinMarca.id, precio_compra: 1, precio_minorista: 1000, precio_mayorista: 900, stock: 0 })
      .select()
      .single()
    prodD = pd.data
    const vd = await admin.rpc("registrar_venta", {
      p_items: [{ producto_id: prodD.id, cantidad: 1, precio_unitario: 1000 }],
      p_tipo_precio: "minorista", p_metodo_pago: "efectivo",
    })
    ventas.push(vd.data)
    const { data: itD } = await admin.from("venta_items").select("descripcion").eq("venta_id", vd.data).single()
    check('comprobante sin "Sin marca"', itD?.descripcion === "ZZ Prod Sin Marca", itD?.descripcion)
  }

  // --- reporte de ventas: una venta nueva suma exactamente lo esperado y al anularla se descuenta
  const rep = async () => (await admin.rpc("reporte_ventas")).data?.periodos
  const r0 = await rep()
  const vr = await admin.rpc("registrar_venta", {
    p_items: [{ producto_id: prodA.id, cantidad: 2, precio_unitario: 5000 }],
    p_tipo_precio: "minorista", p_metodo_pago: "efectivo",
    p_descuento: 1000, p_con_envio: true, p_costo_envio: 3000,
  })
  ventas.push(vr.data)
  const { data: itR } = await admin.from("venta_items").select("costo_unitario").eq("venta_id", vr.data).single()
  check("la venta guarda el costo de compra", Number(itR?.costo_unitario) === 1000, itR)
  const r1 = await rep()
  const dif = (k, campo) => Number(r1[k][campo]) - Number(r0[k][campo])
  for (const k of ["hoy", "semana", "mes", "total"]) {
    check(`reporte ${k}: vendido +9000, costo +2000, ganancia +7000, envios +3000, 1 venta`,
      dif(k, "vendido") === 9000 && dif(k, "costo") === 2000 && dif(k, "ganancia") === 7000 &&
      dif(k, "envios") === 3000 && dif(k, "ventas") === 1 && dif(k, "unidades") === 2,
      { vendido: dif(k, "vendido"), costo: dif(k, "costo"), ganancia: dif(k, "ganancia") })
  }
  const r1Hoy = (await admin.rpc("reporte_ventas")).data
  check("reporte trae 30 dias", r1Hoy?.dias?.length === 30, r1Hoy?.dias?.length)
  // --- filtros del reporte (la venta de prueba: efectivo, minorista, con envio, marca de prueba)
  const repF = async (args) => (await admin.rpc("reporte_ventas", args)).data?.periodos
  const hoyPy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date())
  // Antes de la venta de prueba no hay nada de la marca de prueba
  const marcaF = await repF({ p_marca_id: marcaId })
  const locF = await repF({ p_entrega: "local", p_marca_id: marcaId })
  const mayF = await repF({ p_tipo_precio: "mayorista", p_marca_id: marcaId })
  const conFiltro = async (args, nombre, espera) => {
    const a0 = await repF({ ...args, p_hasta: hoyPy })
    const base = await repF({ p_hasta: hoyPy })
    // el rango hasta hoy es igual al total sin filtros
    if (!args.p_metodo_pago && !args.p_tipo_precio && !args.p_entrega)
      check("reporte rango hasta hoy = total", Number(base.rango.vendido) === Number(base.total.vendido))
    check(nombre, espera(a0.rango), a0.rango)
  }
  await conFiltro({}, "reporte con rango trae el periodo rango", (r) => Number(r.vendido) >= 9000)
  const sinEf = await repF({ p_metodo_pago: "transferencia" })
  const sinEf0 = Number(r0.total.vendido)
  check("reporte por metodo excluye la venta en efectivo", Number(sinEf.total.vendido) <= sinEf0, sinEf.total)
  const manana = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
  const malo = await admin.rpc("reporte_ventas", { p_desde: manana, p_hasta: hoyPy })
  check("reporte rechaza desde > hasta", !!malo.error, malo.error?.message)

  await admin.rpc("anular_venta", { p_venta_id: vr.data })
  // Diferencia con la venta de prueba activa y ya anulada
  const marcaA = await repF({ p_marca_id: marcaId })
  check("reporte por marca: descuento proporcional, sin envio",
    Number(marcaF.total.vendido) - Number(marcaA.total.vendido) === 9000 &&
    Number(marcaF.total.ganancia) - Number(marcaA.total.ganancia) === 7000 &&
    Number(marcaF.total.envios) === 0,
    { vendido: Number(marcaF.total.vendido) - Number(marcaA.total.vendido), envios: marcaF.total.envios })
  const locA = await repF({ p_entrega: "local", p_marca_id: marcaId })
  check("reporte 'retira en el local' excluye la venta con envio", Number(locF.total.ventas) === Number(locA.total.ventas))
  const mayA = await repF({ p_tipo_precio: "mayorista", p_marca_id: marcaId })
  check("reporte mayorista excluye la venta minorista", Number(mayF.total.ventas) === Number(mayA.total.ventas))
  const r2 = await rep()
  check("venta anulada no cuenta en el reporte", Number(r2.total.vendido) === Number(r0.total.vendido) && Number(r2.total.ventas) === Number(r0.total.ventas))
  const repComun = await comun.rpc("reporte_ventas")
  check("no admin no ve el reporte", !!repComun.error, repComun.error?.message)
  const repAnon = await anon.rpc("reporte_ventas")
  check("anon no ve el reporte", !!repAnon.error, repAnon.error?.message)

  // --- borrar cliente conserva la venta
  const b1 = await admin.from("clientes").delete().eq("id", clienteId)
  const { data: v1b } = await admin.from("ventas").select("cliente_id,cliente_nombre").eq("id", v1.data).single()
  check("borrar cliente conserva datos en la venta", !b1.error && v1b.cliente_id === null && v1b.cliente_nombre === "ZZ Cliente Prueba")
  clienteId = null
} finally {
  if (ventas.length) await svc.from("ventas").delete().in("id", ventas.filter(Boolean))
  if (clienteId) await svc.from("clientes").delete().eq("id", clienteId)
  if (prodA) await svc.from("productos").delete().in("id", [prodA.id, prodB.id, prodC?.id, prodD?.id].filter(Boolean))
  if (marcaId) await svc.from("marcas").delete().eq("id", marcaId)
  for (const id of usuarios) await svc.auth.admin.deleteUser(id)
  const quedan = await svc.from("productos").select("id", { count: "exact", head: true })
  console.log(`\n${ok} OK, ${mal} fallas. Productos en la base: ${quedan.count}`)
}
