import { ok, withAuth } from "@/lib/api";
import { runBatch } from "@/lib/services/cohortService";

export const POST = withAuth(async () => ok(await runBatch()), ["ADMIN"]);
