import { api, HttpError } from "@/server/http";
import * as reports from "@/server/reports";
import * as acc from "@/server/accounts";

/** Platform admins get reports + deletion requests; community admins get the reports of their communities. Everyone else: 403. */
export const GET = api((u) => {
  const h = reports.handleable(u.id);
  if (!h) throw new HttpError(403, "Administrators only");
  return { isPlatformAdmin: h.platform, reports: h.reports, deletions: h.platform ? acc.deletionRequests(u.id) : [] };
});
