import { api, parse } from "@/server/http";
import { createReportSchema } from "@/lib/validators";
import * as reports from "@/server/reports";

export const POST = api(async (u, req) => reports.createReport(u, await parse(req, createReportSchema)));
