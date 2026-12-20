import { api, parse } from "@/server/http";
import { reportStatusSchema } from "@/lib/validators";
import * as reports from "@/server/reports";

export const PATCH = api<{ id: string }>(async (u, req, { id }) => reports.setReportStatus(u, id, (await parse(req, reportStatusSchema)).status));
