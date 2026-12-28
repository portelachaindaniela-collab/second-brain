// Lo que comparten la Oficina, PDG y María para trabajar: los números de Daniela, así deciden con datos. db puede ser la
// sesión de la dueña (RLS) o la de servicio con owner: en ese caso todo se lee filtrando por esa dueña.
import { textoNumeros } from "../oficina-chat/logic.mjs";

const filtro = (owner?: string | null) => (q: any) => owner ? q.eq("owner_id", owner) : q;

// Search Console (28 días), lo que marcó como publicado en UP (60 días) y los últimos posts medidos.
export async function leerNumeros(db: any, owner: string | null = null) {
  const de = filtro(owner);
  const dias = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const [s, d, det, pub, posts] = await Promise.all([
    de(db.from("search_console_sitios").select("site_url,nombre")),
    de(db.from("search_console_dias").select("site_url,clics,impresiones,posicion").gte("fecha", dias(28))),
    de(db.from("search_console_detalle").select("site_url,tipo,clave,clics,impresiones").eq("tipo", "busqueda").gte("fecha", dias(28))).order("clics", { ascending: false }).limit(200),
    de(db.from("up_salidas").select("red,texto").not("publicada_at", "is", null).gte("fecha", dias(60))).limit(100),
    de(db.from("metric_posts").select("plataforma,texto,metricas,publicado")).order("publicado", { ascending: false }).limit(5),
  ]);
  // El detalle viene por día: se suma por búsqueda.
  const suma = new Map<string, any>();
  for (const x of det.data || []) {
    const k = `${x.site_url}|${x.clave}`;
    const a = suma.get(k) ?? { site_url: x.site_url, tipo: x.tipo, clave: x.clave, clics: 0, impresiones: 0 };
    a.clics += x.clics || 0; a.impresiones += x.impresiones || 0; suma.set(k, a);
  }
  return textoNumeros({ sitios: s.data, dias: d.data, detalle: [...suma.values()], publicadas: pub.data, posts: posts.data });
}
