import ExcelJS from 'exceljs'
import { createClient } from '@/lib/supabase/server'
import { getPerfil } from '@/lib/auth'
import { traerTodo } from '@/lib/consultas'
import { calcularHoras, funcionTexto, totalHoras } from '@/lib/estructura'
import { CLASES, estadoSolicitud, fechaHora, motivoTexto } from '@/lib/cambios'
import { DIAS_SEMANA, categoriaCodigo, contraste, diaSemana, estiloCodigo, fechaDia, fechaLarga, horaDe, mapaCodigos, parseMes } from '@/lib/turnos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const argb = (hex) => `FF${String(hex || '#999999').replace('#', '').toUpperCase()}`
const relleno = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(hex) } })
const borde = (estilo, color = 'FFD9DEE7') => ({
  top: { style: estilo, color: { argb: color } },
  left: { style: estilo, color: { argb: color } },
  bottom: { style: estilo, color: { argb: color } },
  right: { style: estilo, color: { argb: color } },
})
const nombreHoja = (t) => t.replace(/[\\/?*[\]:]/g, '-').slice(0, 31)
const NOMBRE_GRUPO = { Conserje: 'Conserjes', Mucama: 'Housekeeping' }
const p2 = (n) => String(n).padStart(2, '0')

function encabezado(fila) {
  fila.font = { bold: true }
  fila.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  fila.eachCell((c) => {
    c.fill = relleno('#E8ECF3')
    c.border = borde('thin')
  })
}

export async function GET(request) {
  const perfil = await getPerfil()
  if (!perfil || perfil.rol !== 'admin') return new Response('No autorizado', { status: 403 })

  const mes = parseMes(new URL(request.url).searchParams.get('mes'))
  const supabase = createClient()

  const [{ data: hoteles }, { data: codigos }, { data: empleados }, asignaciones, turnos, cambios] = await Promise.all([
    supabase.from('hoteles').select('*').order('id'),
    supabase.from('codigos_turno').select('*'),
    supabase.from('perfiles').select('*').or('rol.eq.empleado,grupo.not.is.null').order('legajo', { ascending: true, nullsFirst: false }),
    supabase.from('empleado_hoteles').select('empleado_id,hotel_id'),
    traerTodo(() =>
      supabase.from('v_turnos').select('hotel_id,empleado_id,fecha,codigo,cambiado').gte('fecha', mes.desde).lte('fecha', mes.hasta)
        .order('hotel_id').order('empleado_id').order('fecha')
    ),
    traerTodo(() => supabase.from('v_solicitudes').select('*').order('id')).catch(() => []),
  ])

  const info = mapaCodigos(codigos)
  const lista = hoteles || []
  const todos = empleados || []
  const conHoteles = !asignaciones.error
  const hotelesDe = {}
  ;(asignaciones.data || []).forEach((a) => {
    ;(hotelesDe[a.empleado_id] ||= new Set()).add(a.hotel_id)
  })

  // turnos por hotel: { [hotel]: { 'empleado|fecha': { codigo, cambiado } } }
  const porHotel = {}
  turnos.forEach((t) => {
    if (!t.codigo) return
    ;((porHotel[t.hotel_id] ||= {})[`${t.empleado_id}|${t.fecha}`] = { codigo: t.codigo, cambiado: t.cambiado })
  })

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Turnos'
  wb.created = new Date()
  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)
  const resumenes = []

  // ---------- Una hoja por hotel: tarjetas del hotel arriba y, debajo, conserjes y housekeeping ----------
  for (const h of lista) {
    const mapa = porHotel[h.id] || {}
    const grupos = []
    for (const grupo of ['Conserje', 'Mucama']) {
      const del = todos.filter((e) => {
        const esDelGrupo = grupo === 'Conserje' ? e.grupo === 'Conserje' || (e.grupo === 'Mucama' && e.tambien_conserje) : e.grupo === 'Mucama'
        if (!esDelGrupo) return false
        const tiene = dias.some((d) => mapa[`${e.id}|${fechaDia(mes.clave, d)}`])
        if (!e.activo && !tiene) return false
        return !conHoteles || hotelesDe[e.id]?.has(h.id) || tiene
      })
      if (!del.length) continue
      grupos.push({ grupo, del })
      resumenes.push({ h, grupo, del, mapa })
    }
    if (!grupos.length) continue

    // Indicadores del hotel (suman sus dos grupos; una persona en ambos grupos cuenta una vez)
    const k = { turnos: 0, horas: 0, francos: 0, licencias: 0, cargados: 0, posibles: 0, cambios: 0 }
    const personas = new Set()
    grupos.forEach(({ del }) => {
      del.forEach((e) => {
        personas.add(e.id)
        k.posibles += mes.dias
        dias.forEach((d) => {
          const t = mapa[`${e.id}|${fechaDia(mes.clave, d)}`]
          if (!t) return
          k.cargados += 1
          if (t.cambiado) k.cambios += 1
          const x = info[`${h.id}|${t.codigo}`]
          const cat = categoriaCodigo(t.codigo, x)
          if (cat === 'trabajo') {
            k.turnos += 1
            k.horas += Number(x.horas) || 0
          } else if (cat === 'franco') k.francos += 1
          else if (cat === 'licencia') k.licencias += 1
        })
      })
    })
    const sinCargar = k.posibles - k.cargados

    const ws = wb.addWorksheet(nombreHoja(h.nombre))
    ws.addRow([`${h.nombre} · ${mes.titulo}`]).font = { bold: true, size: 14 }
    ws.addRow([])

    // Tarjetas independientes de este hotel (fila 3 = título, 4 = valor, 5 = detalle)
    const FILA_T = 3
    const tarjetas = [
      { etiqueta: 'Personas', valor: personas.size, nota: 'activas en este hotel', desde: 1, hasta: 2 },
      { etiqueta: 'Turnos asignados', valor: k.turnos, nota: `${k.horas.toLocaleString('es-AR', { maximumFractionDigits: 1 })} hs programadas`, desde: 3, hasta: 7 },
      { etiqueta: 'Francos', valor: k.francos, nota: 'L y FC', desde: 8, hasta: 12 },
      { etiqueta: 'Licencias y ausencias', valor: k.licencias, nota: 'V, E y A', desde: 13, hasta: 17 },
      { etiqueta: 'Días sin cargar', valor: sinCargar, nota: `de ${k.posibles} posibles`, desde: 18, hasta: 22, tono: sinCargar ? 'FFB3261E' : 'FF1B7F4B' },
      { etiqueta: 'Cambios aplicados', valor: k.cambios, nota: 'marcados con *', desde: 23, hasta: 27 },
    ]
    ws.getRow(FILA_T).height = 18
    ws.getRow(FILA_T + 1).height = 34
    ws.getRow(FILA_T + 2).height = 18
    tarjetas.forEach((t) => {
      const color = t.tono || 'FFD9DEE7'
      ;[
        [FILA_T, t.etiqueta, { bold: true, size: 9, color: { argb: 'FF5B667C' } }],
        [FILA_T + 1, t.valor, { bold: true, size: 20 }],
        [FILA_T + 2, t.nota, { size: 9, color: { argb: 'FF5B667C' } }],
      ].forEach(([fila, valor, fuente]) => {
        ws.mergeCells(fila, t.desde, fila, t.hasta)
        const c = ws.getCell(fila, t.desde)
        c.value = valor
        c.font = fuente
        c.alignment = { horizontal: 'center', vertical: 'middle' }
        for (let col = t.desde; col <= t.hasta; col++) {
          const cel = ws.getCell(fila, col)
          cel.fill = relleno('#FFFFFF')
          const lado = { style: 'medium', color: { argb: color } }
          const bd = {}
          if (fila === FILA_T) bd.top = lado
          if (fila === FILA_T + 2) bd.bottom = lado
          if (col === t.desde) bd.left = lado
          if (col === t.hasta) bd.right = lado
          cel.border = bd
        }
      })
    })
    ws.getRow(FILA_T + 3).height = 8
    ws.addRow([])

    for (const { grupo, del } of grupos) {
      ws.addRow([]).height = 6
      const titulo = ws.addRow([`${h.nombre} · ${NOMBRE_GRUPO[grupo]}`])
      titulo.font = { bold: true, size: 12 }
      const cab = ws.addRow(['ID', 'Empleado', ...dias.map((d) => `${d}\n${DIAS_SEMANA[diaSemana(fechaDia(mes.clave, d))]}`), 'Horas'])
      cab.height = 32
      encabezado(cab)

      const horasQueCuentan = (e, c) => {
        const x = info[`${h.id}|${c}`]
        const hs = Number(x?.horas) || 0
        return grupo === 'Conserje' && e.grupo === 'Mucama' && x?.grupo !== 'Conserje' ? 0 : hs
      }
      const porDia = dias.map(() => 0)

      del.forEach((e) => {
        let total = 0
        const celdas = dias.map((d, i) => {
          const t = mapa[`${e.id}|${fechaDia(mes.clave, d)}`]
          if (t) {
            total += Number(info[`${h.id}|${t.codigo}`]?.horas) || 0
            porDia[i] += horasQueCuentan(e, t.codigo)
          }
          return t ? `${t.codigo}${t.cambiado ? '*' : ''}` : ''
        })
        const fila = ws.addRow([e.legajo ?? '', `${e.apellido_nombre}${grupo === 'Conserje' && e.grupo === 'Mucama' ? ' (housekeeping)' : ''}${e.activo ? '' : ' (inactivo)'}`, ...celdas, total])
        const idCelda = fila.getCell(1)
        idCelda.fill = relleno(e.color)
        idCelda.font = { bold: true, color: { argb: argb(contraste(e.color)) } }
        idCelda.alignment = { horizontal: 'center' }
        dias.forEach((d, i) => {
          const t = mapa[`${e.id}|${fechaDia(mes.clave, d)}`]
          const c = fila.getCell(3 + i)
          c.alignment = { horizontal: 'center' }
          c.border = borde(t?.cambiado ? 'medium' : 'thin', t?.cambiado ? 'FF000000' : 'FFD9DEE7')
          if (t) {
            const est = estiloCodigo(info[`${h.id}|${t.codigo}`], t.codigo)
            c.fill = relleno(est.background)
            c.font = { bold: true, color: { argb: argb(est.color) } }
          }
        })
        fila.getCell(3 + dias.length).font = { bold: true }
        fila.getCell(3 + dias.length).alignment = { horizontal: 'center' }
      })

      const pie = ws.addRow(['', 'Horas del día', ...porDia, ''])
      pie.font = { bold: true }
      porDia.forEach((t, i) => {
        const c = pie.getCell(3 + i)
        c.alignment = { horizontal: 'center' }
        c.border = borde('thin')
        if (grupo === 'Conserje') c.fill = relleno(t === 24 ? '#D1FAE5' : t > 24 ? '#FEF3C7' : '#FFE4E6')
      })
      ws.addRow([])
    }

    ws.getColumn(1).width = 6
    ws.getColumn(2).width = 30
    dias.forEach((_, i) => { ws.getColumn(3 + i).width = 5.5 })
    ws.getColumn(3 + dias.length).width = 9
    ws.views = [{ state: 'frozen', xSplit: 2 }]
    ws.addRow(['', 'Un asterisco (*) y el borde grueso marcan un turno modificado por un cambio aceptado.'])
  }

  // ---------- Resumen de cobertura: quién cubre cada hora de cada día (igual que la solapa Resumen) ----------
  for (const { h, grupo, del, mapa } of resumenes) {
    const cods = (codigos || []).filter((c) => c.hotel_id === h.id)
    const trabajan = cods.filter((c) => Number(c.horas) > 0 && c.desde)
    const inicio = trabajan.length ? Math.min(...trabajan.map((c) => Math.floor(horaDe(c.desde)))) : 7
    const fin = trabajan.length ? Math.max(...trabajan.map((c) => horaDe(c.desde) + Number(c.horas))) : inicio + 24
    const cantHoras = Math.max(24, Math.ceil(fin) - inicio)

    // matriz[fecha][hora] = [{ legajo, color, cambiado }]
    const matriz = {}
    del.forEach((e) => {
      dias.forEach((d) => {
        const f = fechaDia(mes.clave, d)
        const t = mapa[`${e.id}|${f}`]
        const c = t ? info[`${h.id}|${t.codigo}`] : null
        if (!c || !(Number(c.horas) > 0) || !c.desde) return
        // Igual que en la pantalla: una persona de housekeeping que cubre como conserje cuenta solo con códigos de conserje
        const prestada = grupo === 'Conserje' && e.grupo === 'Mucama'
        if (c.grupo !== grupo && !(c.grupo === 'Ambos' && !prestada)) return
        const ini = Math.floor(horaDe(c.desde))
        const hasta = horaDe(c.desde) + Number(c.horas)
        for (let hr = ini; hr < hasta; hr++) {
          if (hr < inicio || hr >= inicio + cantHoras) continue
          ;((matriz[f] ||= {})[hr] ||= []).push({ legajo: e.legajo, color: e.color, cambiado: t.cambiado })
        }
      })
    })

    const wr = wb.addWorksheet(nombreHoja(`Res. ${h.nombre} - ${NOMBRE_GRUPO[grupo]}`))
    wr.addRow([`Resumen de cobertura · ${h.nombre} · ${NOMBRE_GRUPO[grupo]} · ${mes.titulo}`]).font = { bold: true, size: 13 }
    const cabR = wr.addRow(['Hora', ...dias.map((d) => `${d}\n${DIAS_SEMANA[diaSemana(fechaDia(mes.clave, d))]}`)])
    cabR.height = 32
    encabezado(cabR)
    for (let i = 0; i < cantHoras; i++) {
      const hr = inicio + i
      const fila = wr.addRow([`${p2(hr % 24)}:00${hr >= 24 ? ' +1' : ''}`, ...dias.map(() => '')])
      fila.getCell(1).font = { bold: true }
      dias.forEach((d, j) => {
        const lista = (matriz[fechaDia(mes.clave, d)]?.[hr] || []).slice().sort((a, b) => a.legajo - b.legajo)
        const c = fila.getCell(2 + j)
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
        c.border = borde('thin')
        if (!lista.length) {
          if (grupo === 'Conserje') c.fill = relleno('#FFE4E6')
          return
        }
        c.value = lista.map((x) => `${x.legajo}${x.cambiado ? '*' : ''}`).join(' ')
        c.font = { bold: true, size: 10 }
        if (lista.length === 1) {
          c.fill = relleno(lista[0].color)
          c.font = { bold: true, size: 10, color: { argb: argb(contraste(lista[0].color)) } }
        } else {
          c.fill = relleno('#E8ECF3')
        }
      })
    }
    wr.getColumn(1).width = 9
    dias.forEach((_, j) => { wr.getColumn(2 + j).width = 6 })
    wr.views = [{ state: 'frozen', xSplit: 1, ySplit: 2 }]
    wr.addRow([])
    wr.addRow(['Referencias (ID – nombre)']).font = { bold: true }
    del.forEach((e) => {
      const fr = wr.addRow([e.legajo ?? '', e.alias || e.apellido_nombre])
      fr.getCell(1).fill = relleno(e.color)
      fr.getCell(1).font = { bold: true, color: { argb: argb(contraste(e.color)) } }
      fr.getCell(1).alignment = { horizontal: 'center' }
    })
    wr.addRow([])
    wr.addRow(['Cada número es el ID de quien cubre esa hora. Un asterisco (*) marca un turno modificado por un cambio aceptado.' + (grupo === 'Conserje' ? ' Las horas sin conserje van en rojo claro.' : '')])
  }

  // ---------- Estructura: todas las personas y sus horas del mes ----------
  const { horas, dias: diasTrab } = calcularHoras(turnos, codigos)
  const est = wb.addWorksheet('Estructura')
  est.addRow([`Estructura · horas de ${mes.titulo}`]).font = { bold: true, size: 13 }
  const cabE = est.addRow(['ID', 'Apellido y nombre', 'Alias', 'Función', 'Hoteles', 'Activo', ...lista.map((h) => `Hs ${h.nombre}`), 'Total hs', 'Días trabajados'])
  cabE.height = 30
  encabezado(cabE)
  todos.forEach((e) => {
    const fila = est.addRow([
      e.legajo ?? '',
      e.apellido_nombre,
      e.alias || '',
      funcionTexto(e),
      lista.filter((h) => hotelesDe[e.id]?.has(h.id)).map((h) => h.nombre).join(' y '),
      e.activo ? 'Sí' : 'No',
      ...lista.map((h) => horas[e.id]?.[h.id] || 0),
      totalHoras(horas[e.id]),
      diasTrab[e.id] || 0,
    ])
    fila.getCell(1).fill = relleno(e.color)
    fila.getCell(1).font = { bold: true, color: { argb: argb(contraste(e.color)) } }
    fila.getCell(1).alignment = { horizontal: 'center' }
    if (!e.activo) fila.font = { color: { argb: 'FF5B667C' } }
  })
  const anchos = [6, 32, 16, 18, 24, 8, ...lista.map(() => 16), 10, 12]
  anchos.forEach((w, i) => { est.getColumn(i + 1).width = w })
  est.views = [{ state: 'frozen', ySplit: 2 }]

  // ---------- Cambios del mes ----------
  const enMes = (f) => f && f >= mes.desde && f <= mes.hasta
  const delMes = cambios.filter((c) => enMes(c.fecha_origen) || enMes(c.fecha_cambiado) || enMes(c.fecha_registro))
  const cam = wb.addWorksheet('Solicitudes')
  cam.addRow([`Solicitudes y avisos · ${mes.titulo}`]).font = { bold: true, size: 13 }
  encabezado(cam.addRow(['Fecha y hora', 'Tipo', 'Motivo', 'Remitente', 'Destinatario', 'Hotel', 'Responsable', 'Turno original', 'Fecha original', 'Reemplazante', 'Turno nuevo', 'Fecha nueva', 'Comentarios', 'Estado', 'Respuesta', 'Observaciones']))
  const { data: dests } = delMes.length ? await supabase.from('v_destinatarios').select('*').in('cambio_id', delMes.map((c) => c.id)) : { data: [] }
  const destDe = {}
  ;(dests || []).forEach((d) => {
    ;(destDe[d.cambio_id] ||= []).push(d)
  })
  const RESP = { aceptada: 'Aceptada', rechazada: 'Rechazada', notificado: 'Notificado' }
  delMes.forEach((c) => {
    const ds = destDe[c.id] || []
    cam.addRow([
      fechaHora(c.creado),
      CLASES[c.clase] || c.clase,
      motivoTexto(c),
      c.remitente,
      c.modo === 'destinatarios' ? ds.map((d) => d.destinatario).join(', ') : c.reemplazante || '',
      c.hotel,
      c.responsable,
      c.turno_origen,
      fechaLarga(c.fecha_origen),
      c.reemplazante || '',
      c.turno_cambiado || '',
      fechaLarga(c.fecha_cambiado),
      c.comentarios || '',
      estadoSolicitud(c, ds)?.texto || c.estado,
      c.clase === 'aviso' ? '' : ds.map((d) => `${d.destinatario}: ${RESP[d.respuesta] || 'Pendiente'}`).join(' | '),
      ds.filter((d) => d.observaciones).map((d) => `${d.destinatario}: ${d.observaciones}`).join(' | '),
    ])
  })
  ;[17, 12, 24, 26, 30, 14, 28, 14, 14, 28, 12, 14, 36, 13, 40, 40].forEach((w, i) => { cam.getColumn(i + 1).width = w })
  cam.views = [{ state: 'frozen', ySplit: 2 }]

  const buffer = await wb.xlsx.writeBuffer()
  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="turnos-${mes.clave}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  })
}
