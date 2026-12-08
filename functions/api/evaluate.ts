import { readBoundedJsonObject } from "../../shared/apiHelpers";
import {
  classifyEvaluateError,
  evaluateStudentIdea,
  validateIdeaInput,
} from "../../shared/evaluateIdea";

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
  const parsedBody = await readBoundedJsonObject(request, { invalidJsonCode: "INVALID_JSON" });
  if (parsedBody.ok === false) {
    const payload = parsedBody.code
      ? { error: parsedBody.error, code: parsedBody.code }
      : { error: parsedBody.error };
    return new Response(JSON.stringify(payload), {
      status: parsedBody.status,
      headers: JSON_HEADERS,
    });
  }

  const validation = validateIdeaInput(parsedBody.data.idea);
  if (validation.ok === false) {
    return new Response(
      JSON.stringify({ error: validation.error, code: "INVALID_INPUT" }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error: "Le service d'évaluation IA n'est pas configuré sur le serveur.",
        code: "SERVICE_UNAVAILABLE",
      }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  try {
    const data = await evaluateStudentIdea(apiKey, validation.idea, request.signal);
    return new Response(JSON.stringify(data), { headers: JSON_HEADERS });
  } catch (error: unknown) {
    console.error("Gemini evaluation error:", error);
    const classified = classifyEvaluateError(error);
    return new Response(
      JSON.stringify({ error: classified.error, code: classified.code }),
      { status: classified.status, headers: JSON_HEADERS }
    );
  }
}
