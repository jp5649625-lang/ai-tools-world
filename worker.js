export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ai" && request.method === "POST") {
      try {
        const { prompt } = await request.json();

        if (!prompt || typeof prompt !== "string") {
          return Response.json(
            { error: "Escribe una solicitud." },
            { status: 400 }
          );
        }

        const result = await env.AI.run(
          "@cf/meta/llama-3.1-8b-instruct",
          {
            messages: [
              {
                role: "system",
                content: "Eres un asistente creativo de AI Tools World. Responde de forma útil y clara."
              },
              {
                role: "user",
                content: prompt.slice(0, 3000)
              }
            ]
          }
        );

        return Response.json(result);
      } catch (error) {
        return Response.json(
          { error: "No se pudo generar el contenido. Inténtalo de nuevo." },
          { status: 500 }
        );
      }
    }

    return env.ASSETS.fetch(request);
  }
};
