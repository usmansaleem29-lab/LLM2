import { MODELS, DEFAULT_MODEL } from "../../../lib/models";

export const runtime = "nodejs";
export const maxDuration = 60;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT =
  "You are a helpful, friendly AI assistant. Answer clearly and accurately. " +
  "Use Markdown for formatting and fenced code blocks for code. " +
  "If you are unsure about something, say so instead of guessing.";

function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return jsonError(
      "Server is missing GROQ_API_KEY. Add it in your environment variables.",
      500
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.");
  }

  const { messages, model } = body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return jsonError("`messages` must be a non-empty array.");
  }

  // Keep only valid roles, cap history length and message size.
  const cleaned = messages
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 12000) }));

  if (cleaned.length === 0) {
    return jsonError("No valid messages provided.");
  }

  const chosenModel = MODELS.some((m) => m.id === model) ? model : DEFAULT_MODEL;

  let upstream;
  try {
    upstream = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: chosenModel,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...cleaned],
        stream: true,
        temperature: 0.7,
        max_completion_tokens: 4096,
      }),
      signal: req.signal,
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    return jsonError("Could not reach the Groq API.", 502);
  }

  if (!upstream.ok || !upstream.body) {
    let message = `Groq API error (${upstream.status}).`;
    try {
      const data = await upstream.json();
      if (data?.error?.message) message = data.error.message;
    } catch {
      // ignore parse errors
    }
    if (upstream.status === 429) {
      message =
        "Rate limit reached on the free Groq tier. Wait a moment and try again, or switch model.";
    }
    return jsonError(message, upstream.status);
  }

  // Convert Groq's SSE stream into a plain text stream of tokens.
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();
  let buffer = "";

  const stream = new ReadableStream({
    async pull(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          let enqueued = false;
          for (const raw of lines) {
            const line = raw.trim();
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (data === "[DONE]") {
              controller.close();
              return;
            }
            try {
              const json = JSON.parse(data);
              const delta = json.choices?.[0]?.delta?.content;
              if (delta) {
                controller.enqueue(encoder.encode(delta));
                enqueued = true;
              }
            } catch {
              // ignore malformed chunk
            }
          }
          if (enqueued) return;
        }
      } catch (err) {
        controller.error(err);
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Model": chosenModel,
    },
  });
}
