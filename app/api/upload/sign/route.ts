import crypto from "node:crypto";
import { z } from "zod";
import { ok, parseBody, withAuth } from "@/lib/api";

const Body = z.object({ kind: z.enum(["avatar", "resume"]) });

/** Signed Cloudinary upload params. Degrades gracefully: { enabled: false } when not configured. */
export const POST = withAuth(async (req, { user }) => {
  const { kind } = await parseBody(req, Body);
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) return ok({ enabled: false as const });
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `skillscope/${kind}s`;
  const public_id = `${user.id}-${timestamp}`;
  const toSign = `folder=${folder}&public_id=${public_id}&timestamp=${timestamp}`;
  const signature = crypto.createHash("sha1").update(toSign + secret).digest("hex");
  return ok({
    enabled: true as const,
    cloudName: cloud,
    apiKey: key,
    timestamp,
    folder,
    publicId: public_id,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloud}/${kind === "resume" ? "raw" : "image"}/upload`,
  });
});
