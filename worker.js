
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Comprobar que el Worker está activo
    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        aiBinding: Boolean(env.AI),
        model: MODEL
      });
    }

    // API de inteligencia artificial
    if (url.pathname === "/api/ai") {

      if (request.method !== "POST") {
        return json(
          { error: "Método no permitido. Utiliza POST." },
          405
        );
      }

      if (!env.AI) {
        return json(
          { error: "El binding AI no está conectado al Worker." },
          503
        );
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json(
          { error: "La solicitud JSON no es válida." },
          400
        );
      }

      const prompt = body?.prompt;

      if (
        typeof prompt !== "string" ||
        prompt.trim().length === 0
      ) {
        return json(
          { error: "Debes escribir una solicitud." },
          400
        );
      }

      if (prompt.length > 4000) {
        return json(
          { error: "La solicitud es demasiado larga." },
          400
        );
      }

      try {
        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content:
                "Eres el asistente creativo de AI Tools World. " +
                "Responde en español cuando el usuario escriba en español. " +
                "Genera contenido original, útil, claro y bien organizado."
            },
            {
              role: "user",
              content: prompt.trim()
            }
          ],
          max_tokens: 700
        });

        const answer = result?.response;

        if (
          typeof answer !== "string" ||
          answer.trim().length === 0
        ) {
          console.error("Respuesta inesperada de Workers AI:", result);

          return json(
            { error: "La inteligencia artificial no devolvió texto." },
            502
          );
        }

        return json({
          success: true,
          response: answer
        });

      } catch (error) {
        console.error("Error de Workers AI:", error);

        return json(
          {
            error: "Error de Workers AI: " +
              String(error?.message || error).slice(0, 350)
          },
          502
        );
      }
    }

    // No permitir que otras rutas API se conviertan en archivos
    if (url.pathname.startsWith("/api/")) {
      return json(
        { error: "Ruta API no encontrada." },
        404
      );
    }

    // Servir nuestra página web
    if (!env.ASSETS) {
      return json(
        { error: "No está configurado el binding ASSETS." },
        500
      );
    }

    return env.ASSETS.fetch(request);
  }
};
