export const localLogoutCookie = "arch90-local-signed-out";

export function ownerEmail() {
  return process.env.ARCH90_OWNER_EMAIL?.trim().toLowerCase();
}

export function googleLoginConfigured() {
  return Boolean(
    process.env.AUTH_SECRET?.length &&
    process.env.AUTH_GOOGLE_ID &&
    process.env.AUTH_GOOGLE_SECRET &&
    ownerEmail(),
  );
}

export function localDevelopmentAccess() {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL &&
    process.env.ARCH90_ALLOW_UNAUTHENTICATED_DEV === "1"
  );
}
