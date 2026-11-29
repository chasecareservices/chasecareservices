import { serviceWorkerResponse } from "@/lib/pwa/service-worker";

/** Service worker for the care worker app (My ChaseCare). See lib/pwa/service-worker. */
export function GET() {
  return serviceWorkerResponse("worker");
}
