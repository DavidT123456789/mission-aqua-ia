import {
  readBoundedJsonObject,
  sleep,
  timingSafeStringEqual,
} from "../../shared/apiHelpers";
import { DEV_ANSWERS } from "../../shared/devAnswers";

const FAILURE_DELAY_MS = 300;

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
  const rawDevPassword = env.DEV_PASSWORD?.trim();
  const expectedPassword =
    rawDevPassword && rawDevPassword !== "MY_DEV_PASSWORD" ? rawDevPassword : "";

  if (!expectedPassword) {
    return new Response(
      JSON.stringify({ error: "Mode enseignant non configuré sur le serveur." }),
      {
        status: 503,
        headers: JSON_HEADERS,
      }
    );
  }

  const parsedBody = await readBoundedJsonObject(request);
  if (parsedBody.ok === false) {
    return new Response(JSON.stringify({ error: parsedBody.error }), {
      status: parsedBody.status,
      headers: JSON_HEADERS,
    });
  }

  const { password } = parsedBody.data;
  const isValid =
    typeof password === "string" && (await timingSafeStringEqual(password, expectedPassword));

  if (!isValid) {
    await sleep(FAILURE_DELAY_MS);
    return new Response(JSON.stringify({ error: "Mot de passe incorrect." }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  return new Response(JSON.stringify({ answers: DEV_ANSWERS }), {
    headers: JSON_HEADERS,
  });
}
