import { api } from "@/server/http";
import * as social from "@/server/social";

export const GET = api<{ username: string }>((u, _req, { username }) => social.publicProfile(u.id, username));
