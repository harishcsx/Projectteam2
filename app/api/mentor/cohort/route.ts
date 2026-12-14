import { ok, withAuth } from "@/lib/api";
import { getCohort } from "@/lib/services/cohortService";

export const GET = withAuth(async () => ok(await getCohort()), ["MENTOR", "ADMIN"]);
