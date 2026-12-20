import { api, parse } from "@/server/http";
import { createMeetingSchema } from "@/lib/validators";
import * as hub from "@/server/roomHub";

export const GET = api<{ id: string }>((u, _req, { id }) => hub.meetings(u.id, id));
export const POST = api<{ id: string }>(async (u, req, { id }) => hub.createMeeting(u, id, await parse(req, createMeetingSchema)));
