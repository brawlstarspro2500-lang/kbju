// Приведение JSON-схемы к требованиям строгого режима разных провайдеров.

type Schema = Record<string, unknown>

/** Claude: у каждого объекта additionalProperties: false; без числовых ограничений (min/max). */
export function forClaude(s: Schema): Schema {
  const out: Schema = {}
  for (const [k, v] of Object.entries(s)) {
    if (k === 'minimum' || k === 'maximum') continue
    if (k === 'properties' && v && typeof v === 'object')
      out[k] = Object.fromEntries(Object.entries(v as Record<string, Schema>).map(([pk, pv]) => [pk, forClaude(pv)]))
    else if (k === 'items' && v && typeof v === 'object') out[k] = forClaude(v as Schema)
    else out[k] = v
  }
  if (out.type === 'object') out.additionalProperties = false
  return out
}

/**
 * OpenAI (strict: true): все поля обязательны, необязательные становятся «тип или null»,
 * additionalProperties: false, без min/max.
 */
export function forOpenAI(s: Schema): Schema {
  const out: Schema = {}
  for (const [k, v] of Object.entries(s)) {
    if (k === 'minimum' || k === 'maximum') continue
    if (k === 'items' && v && typeof v === 'object') out[k] = forOpenAI(v as Schema)
    else out[k] = v
  }
  if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
    const req = new Set((s.required as string[] | undefined) ?? [])
    const props: Record<string, Schema> = {}
    for (const [pk, pv] of Object.entries(out.properties as Record<string, Schema>)) {
      const conv = forOpenAI(pv)
      if (!req.has(pk) && typeof conv.type === 'string') conv.type = [conv.type, 'null']
      if (!req.has(pk) && Array.isArray(conv.enum)) conv.enum = [...(conv.enum as unknown[]), null]
      props[pk] = conv
    }
    out.properties = props
    out.required = Object.keys(props)
    out.additionalProperties = false
  }
  return out
}
