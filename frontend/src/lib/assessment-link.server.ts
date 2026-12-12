import "server-only";
import { randomBytes } from "node:crypto";

/** A new secret link code (32 characters, 192 random bits). */
export const newLinkToken = () => randomBytes(24).toString("base64url");
