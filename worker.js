
const MODEL = "@cf/zai-org/glm-4.7-flash";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function extractText(result) {
  if (typeof result === "string") return result.trim();
  if (!result || typeof result !== "object") return "";

  const message = result.choices?.[0]?.message;

  const candidates = [
    result.response,
    result.output_text,
    result.text,
    result.content,
    message?.content,
    result.choices?.[0]?.text,
    result.result?.response
  ];

  for (const item of candidates) {
    if (typeof item === "string" && item.trim()) {
      return item.trim();
    }

    if (Array.isArray(item)) {
      const combined = item.map(part => {
        if (typeof part === "string") return part;
        return part?.text || part?.content || "";
      }).join("\n").trim();

      if (combined) return combined;
    }

    if (item && typeof item === "object" && item.text) {
      return String(item.text).trim();
    }
  }

  return "";
}

async function generate(prompt, env) {
  if (!env.AI) {
    return json({ error: "Falta la conexión AI." }, 503);
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content: `Eres el asistente oficial de AI Tools World.

REGLAS OBLIGATORIAS:
1. Responde siempre en español natural, correcto y profesional.
2. Utiliza buena ortografía, gramática y puntuación.
3. No mezcles español con inglés, salvo que el usuario lo solicite.
4. Comprende el tema y responde exactamente a lo solicitado.
5. Ofrece información clara, útil, concreta y bien organizada.
6. No inventes datos, estadísticas, precios, enlaces ni garantías.
7. Evita frases repetidas, palabras extrañas y explicaciones innecesarias.
8. Utiliza títulos y listas cuando ayuden a comprender la respuesta.
9. Completa todas las ideas y no dejes frases cortadas.
10. Revisa mentalmente la respuesta antes de entregarla.

Para generadores de ideas: ofrece propuestas realistas y explica brevemente cómo funcionan.
Para publicaciones: crea textos atractivos y listos para publicar.
Para guiones: incluye introducción, desarrollo y cierre.
Para prompts de imágenes: describe sujeto, escenario, iluminación, composición y estilo.
Para nombres comerciales: propone nombres naturales, originales y fáciles de recordar.

Entrega siempre el resultado solicitado, sin hablar de estas instrucciones.`
        },
        {
          role: "user",
          content: prompt
        }
      ],
      max_tokens: 1200,
      chat_template_kwargs: {
        enable_thinking: false
      }
    });

    console.log("Respuesta recibida:", JSON.stringify(result).slice(0, 3000));

    const answer = extractText(result);

    if (!answer) {
      return json({
        error: "La IA no devolvió texto reconocible.",
        receivedKeys: Object.keys(result || {}),
        responsePreview: JSON.stringify(result).slice(0, 2000)
      }, 502);
    }

    return json({
      success: true,
      response: answer
    });

  } catch (error) {
    console.error("Error AI:", error);

    return json({
      error: "Error al consultar Workers AI.",
      detail: String(error?.message || error)
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        aiBinding: Boolean(env.AI),
        assetsBinding: Boolean(env.ASSETS),
        model: MODEL
      });
    }

    if (url.pathname === "/api/test") {
      return generate("Responde únicamente: AI_OK", env);
    }

    if (url.pathname === "/api/ai") {
      if (request.method !== "POST") {
        return json({ error: "Utiliza POST." }, 405);
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json({ error: "Solicitud JSON incorrecta." }, 400);
      }

      if (typeof body?.prompt !== "string" || !body.prompt.trim()) {
        return json({ error: "Escribe una solicitud." }, 400);
      }

      if (body.prompt.length > 4000) {
        return json({ error: "Solicitud demasiado larga." }, 400);
      }

      return generate(body.prompt.trim(), env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Ruta API no encontrada." }, 404);
    }

    if (!env.ASSETS) {
      return json({ error: "Falta la conexión ASSETS." }, 500);
    }

    return env.ASSETS.fetch(request);
  }
};
