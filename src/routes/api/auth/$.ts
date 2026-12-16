import { createFileRoute } from "@tanstack/react-router";
import { createServerOnlyFn } from "@tanstack/react-start";

function signupError(message: string, status = 400) {
  return Response.json({ message, code: "CAMPUS_SIGNUP_REJECTED" }, { status });
}

const handleAuthRequest = createServerOnlyFn(async (request: Request) => {
  const { auth } = await import("@/lib/auth/server");
  const path = new URL(request.url).pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  // Restrict new accounts to the email/password flow, which is checked against
  // the campus roster before Better Auth is allowed to create a user.
  if (
    path.endsWith("/sign-in/oauth2") ||
    path.endsWith("/sign-in/social") ||
    /\/(oauth2\/callback|callback)\//.test(path)
  ) {
    return signupError(
      "Use the preset institutional name and email with a password to create an account.",
      403,
    );
  }

  if (method === "POST" && path.endsWith("/sign-up/email")) {
    let payload: Record<string, unknown>;
    try {
      const body: unknown = await request.clone().json();
      if (!body || typeof body !== "object" || Array.isArray(body))
        throw new Error("Invalid request.");
      payload = body as Record<string, unknown>;
    } catch {
      return signupError("Enter the preset institutional name, email, and password.");
    }

    const { authorizeCampusSignup, provisionCampusSignup } = await import("@/lib/campus/signup.server");
    let preset;
    try {
      preset = await authorizeCampusSignup(payload);
    } catch (error) {
      return signupError(error instanceof Error ? error.message : "Signup is not allowed.");
    }

    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    const normalizedRequest = new Request(request.url, {
      method: request.method,
      headers,
      body: JSON.stringify({ ...payload, name: preset.name, email: preset.email }),
    });
    const response = await auth.handler(normalizedRequest);
    if (!response.ok) return response;

    try {
      await provisionCampusSignup(preset);
    } catch (error) {
      console.error("[campus-signup] account provisioning failed:", error);
      return signupError(
        "The account was created but could not be linked to its preset record. Contact the campus administrator.",
        500,
      );
    }
    return response;
  }

  return auth.handler(request);
});

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }: { request: Request }) => handleAuthRequest(request),
      POST: ({ request }: { request: Request }) => handleAuthRequest(request),
    },
  },
} as any);
