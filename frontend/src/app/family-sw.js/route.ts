import { serviceWorkerResponse } from "@/lib/pwa/service-worker";

/** Service worker for the family app (ChaseCare Family). See lib/pwa/service-worker. */
export function GET() {
  return serviceWorkerResponse("family");
}
