// Next.js inlines this public flag in both the client and server builds.
export const demosEnabled = process.env.NEXT_PUBLIC_SG_DISABLE_DEMO !== "1";
