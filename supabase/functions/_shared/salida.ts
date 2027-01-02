// Lo que comparten la Oficina, PDG y María para trabajar: los números de Daniela, así deciden con datos. db puede ser la
// sesión de la dueña (RLS) o la de servicio con owner: en ese caso todo se lee filtrando por esa dueña.
import { textoNumeros } from "../oficina-chat/logic.mjs";

const filtro = (owner?: string | null) => (q: any) => owner ? q.eq("owner_id", owner) : q;

// Lo que marcó como publicado en UP (60 días) y los últimos posts medidos.
export async function leerNumeros(db: any, owner: string | null = null) {
  const de = filtro(owner);
  const dias = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const [pub, posts] = await Promise.all([
    de(db.from("up_salidas").select("red,texto").not("publicada_at", "is", null).gte("fecha", dias(60))).limit(100),
    de(db.from("metric_posts").select("plataforma,texto,metricas,publicado")).order("publicado", { ascending: false }).limit(5),
  ]);
  return textoNumeros({ publicadas: pub.data, posts: posts.data });
}
