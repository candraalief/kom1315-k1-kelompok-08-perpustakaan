import { getServerSupabaseClient } from "@/lib/supabase-server";
import type { SessionUser } from "./session";

type Actor = Pick<SessionUser, "id" | "role">;
type LoginChannel = "account" | "public";

type EventsByTarget = {
  student:
    | "STUDENT_REGISTERED"
    | "STUDENT_CREATED"
    | "STUDENT_UPDATED"
    | "STUDENT_APPROVED"
    | "STUDENT_REJECTED"
    | "STUDENT_DEACTIVATED"
    | "STUDENT_DELETED"
    | "STUDENT_PASSWORD_CHANGED"
    | "STUDENT_PASSWORD_CLEARED"
    | "STUDENT_PASSWORD_RESET";
  admin:
    | "ADMIN_CREATED"
    | "ADMIN_UPDATED"
    | "ADMIN_DELETED"
    | "ADMIN_PASSWORD_CHANGED";
  public_access: "PUBLIC_PASSWORD_CHANGED";
  book:
    | "BOOK_CREATED"
    | "BOOK_UPDATED"
    | "BOOK_DELETED"
    | "COPIES_ADDED"
    | "COPIES_REMOVED";
  copy: "COPY_REMOVED_ON_RETURN";
  genre: "GENRE_CREATED" | "GENRE_UPDATED" | "GENRE_DELETED";
  transaction: "BORROW_CREATED" | "RETURN_PROCESSED";
  attendance: "ATTENDANCE_RECORDED";
};
type TargetType = keyof EventsByTarget;
type Mutation = {
  [Target in TargetType]: {
    event: EventsByTarget[Target];
    actor?: Actor;
    target: { type: Target; id?: string | number };
    targetStudentId?: number;
    channel?: LoginChannel;
    metrics?: { quantity?: number; damaged?: number; lost?: number };
  };
}[TargetType];

type AuditEvent =
  | { event: "LOGIN_SUCCESS"; channel: LoginChannel; actor: Actor }
  | { event: "LOGIN_FAILURE"; channel: LoginChannel }
  | { event: "LOGOUT"; actor: Actor }
  | Mutation;

export async function recordAuditEvent(entry: AuditEvent) {
  const actor = "actor" in entry ? entry.actor : null;
  const target = "target" in entry ? entry.target : null;

  try {
    const { error } = await getServerSupabaseClient()
      .from("audit_logs")
      .insert({
        event: entry.event,
        channel: "channel" in entry ? entry.channel : null,
        actor_id: actor && actor.role !== "public" ? actor.id : null,
        actor_role: actor?.role ?? null,
        target_type: target?.type ?? null,
        target_id: target?.id == null ? null : String(target.id),
        target_student_id:
          target?.type === "student" && typeof target.id === "number"
            ? target.id
            : "targetStudentId" in entry ? entry.targetStudentId ?? null : null,
        metrics: "metrics" in entry ? entry.metrics : null,
      } as never);

    if (error) console.error("Audit insert failed", entry.event, error.code);
  } catch {
    console.error("Audit writer unavailable", entry.event);
  }
}
