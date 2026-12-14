// Lo que comparten la Oficina, PDG y María al entregar trabajo: los números de Daniela para decidir con datos y las
// piezas que van al calendario de UP. db puede ser la sesión de la dueña (RLS) o la de servicio con owner: en ese caso
// todo se lee y se escribe filtrando por esa dueña.
import { textoNumeros, extraerPiezas, avisoPiezas } from "../oficina-chat/logic.mjs";

const filtro = (owner?: string | null) => (q: any) => owner ? q.eq("owner_id", owner) : q;
const conDuena = (owner?: string | null) => (f: any) => owner ? { ...f, owner_id: owner } : f;

// Search Console (28 días), lo publicado con UP (60 días) con sus métricas y los últimos posts medidos.
export async function leerNumeros(db: any, owner: string | null = null) {
  const de = filtro(owner);
  const dias = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const [s, d, det, pub, met, posts] = await Promise.all([
    de(db.from("search_console_sitios").select("site_url,nombre")),
    de(db.from("search_console_dias").select("site_url,clics,impresiones,posicion").gte("fecha", dias(28))),
    de(db.from("search_console_detalle").select("site_url,tipo,clave,clics,impresiones").eq("tipo", "busqueda").gte("fecha", dias(28))).order("clics", { ascending: false }).limit(200),
    de(db.from("up_piezas").select("id,red,texto").eq("estado", "publicado").gte("fecha", dias(60))).limit(100),
    de(db.from("up_metricas").select("pieza_id,impresiones,reacciones,dia").gte("dia", dias(60))).order("dia").limit(500),
    de(db.from("metric_posts").select("plataforma,texto,metricas,publicado")).order("publicado", { ascending: false }).limit(5),
  ]);
  // El detalle viene por día: se suma por búsqueda.
  const suma = new Map<string, any>();
  for (const x of det.data || []) {
    const k = `${x.site_url}|${x.clave}`;
    const a = suma.get(k) ?? { site_url: x.site_url, tipo: x.tipo, clave: x.clave, clics: 0, impresiones: 0 };
    a.clics += x.clics || 0; a.impresiones += x.impresiones || 0; suma.set(k, a);
  }
  return textoNumeros({ sitios: s.data, dias: d.data, detalle: [...suma.values()], publicadas: pub.data, metricas: met.data, posts: posts.data });
}

// Lo que el agente dejó como PIEZA va al calendario de UP, en el día pedido o el siguiente que tenga lugar para esa red.
export async function guardarPiezas(db: any, piezas: any[], owner: string | null = null) {
  const de = filtro(owner), con = conDuena(owner);
  const guardadas: any[] = [], fallidas: any[] = [];
  for (const p of piezas) {
    const formato = p.contenido.formato;
    try {
      let lista = false;
      for (let i = 0; i < 30 && !lista; i++) {
        const fecha = new Date(Date.parse(`${p.fecha}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
        const { data: dias, error } = await de(db.from("up_calendario").select("id,redes,formato_instagram").eq("fecha", fecha).eq("salteado", false)).limit(1);
        if (error) throw new Error(error.message);
        let dia = dias?.[0];
        if (!dia) {
          const r = await db.from("up_calendario").insert(con({ fecha, tema_semana: "De la oficina", tema_dia: p.tema, redes: [p.red], formato_instagram: p.red === "instagram" ? formato : "ninguno" })).select("id,redes,formato_instagram").single();
          if (r.error) throw new Error(r.error.message);
          dia = r.data;
        }
        const { data: hay, error: eH } = await db.from("up_piezas").select("id,estado,texto").eq("calendario_id", dia.id).eq("red", p.red).maybeSingle();
        if (eH) throw new Error(eH.message);
        // Si ya hay algo escrito para esa red ese día, se pasa al siguiente: lo de Daniela no se pisa.
        if (hay && (hay.texto || !["pendiente", "falta_info", "error"].includes(hay.estado))) continue;
        const cambios: any = {};
        if (!dia.redes.includes(p.red)) cambios.redes = [...dia.redes, p.red];
        if (p.red === "instagram" && dia.formato_instagram !== formato) cambios.formato_instagram = formato;
        if (Object.keys(cambios).length) {
          const r = await db.from("up_calendario").update(cambios).eq("id", dia.id);
          if (r.error) throw new Error(r.error.message);
        }
        const fila = { texto: p.texto, contenido: p.contenido, estado: "pendiente", pregunta: null, motivo_revision: null };
        const r = hay
          ? await db.from("up_piezas").update(fila).eq("id", hay.id)
          : await db.from("up_piezas").insert(con({ ...fila, calendario_id: dia.id, fecha, red: p.red }));
        if (r.error) throw new Error(r.error.message);
        guardadas.push({ red: p.red, formato, fecha });
        lista = true;
      }
      if (!lista) fallidas.push({ red: p.red, formato, error: "no había lugar en los próximos 30 días" });
    } catch (e) {
      console.error("salida: no se pudo guardar la pieza", (e as Error).message);
      fallidas.push({ red: p.red, formato, error: (e as Error).message });
    }
  }
  return { aviso: avisoPiezas(guardadas, fallidas), guardadas };
}

// Saca las piezas del texto, las guarda y suma el aviso de lo que quedó de verdad.
export async function conPiezas(db: any, texto: string, autor: string, hoy: string, owner: string | null = null) {
  const { texto: sin, piezas } = extraerPiezas(texto, autor, hoy);
  if (!piezas.length) return texto;
  const { aviso } = await guardarPiezas(db, piezas, owner);
  return [sin, aviso].filter(Boolean).join("\n\n");
}
