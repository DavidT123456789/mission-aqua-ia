import { GoogleGenAI } from "@google/genai";
import { readBoundedJsonObject } from "../../shared/apiHelpers";
import { FALLBACK_PROTOTYPE_DATA_URI } from "../../shared/fallbackPrototype";
import { GEMINI_TIMEOUT_MS } from "../../shared/evaluateIdea";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: Record<string, string | undefined>;
}) {
  const fallbackImageUrl = FALLBACK_PROTOTYPE_DATA_URI;

  const parsedBody = await readBoundedJsonObject(request);
  if (parsedBody.ok === false) {
    return new Response(JSON.stringify({ error: parsedBody.error }), {
      status: parsedBody.status,
      headers: JSON_HEADERS,
    });
  }

  const rawTitle = parsedBody.data.title;
  const rawDescription = parsedBody.data.description;

  if (typeof rawTitle !== "string" || typeof rawDescription !== "string") {
    return new Response(JSON.stringify({ error: "Titre ou description manquant." }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const title = Array.from(rawTitle.trim()).slice(0, 120).join("");
  const description = Array.from(rawDescription.trim()).slice(0, 600).join("");
  if (!title || !description) {
    return new Response(JSON.stringify({ error: "Titre ou description manquant." }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({ imageUrl: fallbackImageUrl, isFallback: true }),
      { headers: JSON_HEADERS }
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: GEMINI_TIMEOUT_MS,
        retryOptions: {
          attempts: 1,
        },
      },
    });
    const imageModel = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: {
        parts: [
          {
            text: `A futuristic, high-tech, eco-friendly invention called "${title}". Description: ${description}. Style: 3D render, clean, bright, emerald and cyan colors, professional product design, white background, high quality. No text in the image.`,
          },
        ],
      },
      config: {
        abortSignal: request.signal,
      },
    });

    let imageUrl: string | null = null;
    const parts = imageModel.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || "image/png";
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (imageUrl) {
      return new Response(JSON.stringify({ imageUrl, isFallback: false }), {
        headers: JSON_HEADERS,
      });
    }

    return new Response(
      JSON.stringify({ imageUrl: fallbackImageUrl, isFallback: true }),
      { headers: JSON_HEADERS }
    );
  } catch (error) {
    console.error("Image generation failed, using fallback image:", error);
    return new Response(
      JSON.stringify({ imageUrl: fallbackImageUrl, isFallback: true }),
      { headers: JSON_HEADERS }
    );
  }
}
