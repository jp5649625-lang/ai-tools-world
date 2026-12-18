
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

// Extrae texto de diferentes formatos de respuesta
function getText(value) {
  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value
      .map(item => getText(item))
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  if (value && typeof value === "object") {
    if (typeof value.text === "string") {
      return value.text.trim();
    }

    if (typeof value.content === "string") {
      return value.content.trim();
    }

    if (Array.isArray(value.content)) {
      return getText(value.content);
    }
  }

  return "";
}

function extractAnswer(result) {
  const candidates = [
    result?.response,
    result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.text,
    result?.output_text,
    result?.text,
    result?.result?.response,
    result?.result?.choices?.[0]?.message?.content,
    result?.content
  ];

  for (const candidate of candidates) {
    const answer = getText(candidate);

    if (answer) {
      return answer;
    }
  }

  return "";
}

async function generate(prompt, env) {
  if (!env.AI) {
    return json({
      error: "El binding AI no está conectado."
    }, 503);
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content:
            "Eres el asistente creativo de AI Tools World. " +
            "Responde en español cuando el usuario escriba en español. " +
            "Genera respuestas originales, claras y útiles. " +
            "No devuelvas una respuesta vacía."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      max_tokens: 700
    });

    const answer = extractAnswer(result);

    if (!answer) {
      console.error(
        "Workers AI devolvió un formato inesperado:",
        JSON.stringify(result).slice(0, 2000)
      );

      return json({
        error: "La IA respondió, pero no encontramos el texto.",
        receivedKeys: Object.keys(result || {}),
        responsePreview: JSON.stringify(result).slice(0, 1200)
      }, 502);
    }

    return json({
      success: true,
      model: MODEL,
      response: answer
    });

  } catch (error) {
    console.error("Error de Workers AI:", error);

    return json({
      error: "Falló la solicitud a Workers AI.",
      detail: String(error?.message || error).slice(0, 500)
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Comprobar conexión del Worker y binding
    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        aiBinding: Boolean(env.AI),
        assetsBinding: Boolean(env.ASSETS),
        model: MODEL
      });
    }

    // Prueba real de generación de IA
    if (url.pathname === "/api/test") {
      if (request.method !== "GET") {
        return json({ error: "Utiliza GET." }, 405);
      }

      return generate(
        "Responde únicamente con este texto: AI_OK",
        env
      );
    }

    // API utilizada por index.html
    if (url.pathname === "/api/ai") {
      if (request.method !== "POST") {
        return json({ error: "Utiliza POST." }, 405);
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json({ error: "JSON no válido." }, 400);
      }

      const prompt = body?.prompt;

      if (
        typeof prompt !== "string" ||
        !prompt.trim()
      ) {
        return json({ error: "Escribe una solicitud." }, 400);
      }

      if (prompt.length > 4000) {
        return json({ error: "La solicitud es demasiado larga." }, 400);
      }

      return generate(prompt.trim(), env);
    }

    // Otras rutas API
    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Ruta API no encontrada." }, 404);
    }

    // Mostrar la web
    if (!env.ASSETS) {
      return json({
        error: "Falta la conexión ASSETS."
      }, 500);
    }

    return env.ASSETS.fetch(request);
  }
};
