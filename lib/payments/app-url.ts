const LOCAL_DEVELOPMENT_URL = "http://localhost:3000";

export function getAppBaseUrl(): string {
  const configuredUrl =
    process.env.APP_BASE_URL ||
    (process.env.NODE_ENV === "production" ? "" : process.env.NEXT_PUBLIC_APP_URL || LOCAL_DEVELOPMENT_URL);

  if (!configuredUrl) {
    throw new Error("APP_BASE_URL is required in production");
  }

  let url: URL;
  try {
    url = new URL(configuredUrl.replace(/\/+$/, ""));
  } catch {
    throw new Error("APP_BASE_URL must be a valid absolute URL");
  }

  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("APP_BASE_URL must use HTTP or HTTPS and must not contain credentials");
  }

  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("APP_BASE_URL must contain only the application origin, without a path, query, or fragment");
  }

  if (process.env.NODE_ENV === "production") {
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:") {
      throw new Error("APP_BASE_URL must use HTTPS in production");
    }
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.startsWith("127.") ||
      hostname === "[::1]"
    ) {
      throw new Error("APP_BASE_URL must not use localhost in production");
    }
  }

  return url.origin;
}

export function createPaystackResultCallbackUrl(reference: string): string {
  if (!reference.trim()) {
    throw new Error("A payment reference is required to build the Paystack callback URL");
  }

  const callbackUrl = new URL("/payment/result", getAppBaseUrl());
  callbackUrl.searchParams.set("ref", reference);
  callbackUrl.searchParams.set("provider", "PAYSTACK");
  return callbackUrl.toString();
}
