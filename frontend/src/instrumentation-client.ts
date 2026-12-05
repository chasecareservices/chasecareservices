// Runs in the browser before React starts. See lib/security/trusted-types.ts.
import { SCRIPT_HOSTS, installTrustedTypes } from "@/lib/security/trusted-types";

installTrustedTypes(SCRIPT_HOSTS);
