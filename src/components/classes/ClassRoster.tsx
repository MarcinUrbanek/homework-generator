import { useEffect, useState } from "react";
import { UserMinus } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { classMemberRemovalApiErrorSchema, classMemberRemovalSuccessSchema } from "@/lib/classes/schemas";
import { homeworkApiErrorSchema, homeworkRosterSuccessSchema } from "@/lib/homework/schemas";
import { cn } from "@/lib/utils";
import type { HomeworkRosterMember } from "@/types";

interface ClassRosterProps {
  classId: string;
  classTitle: string;
}

type RosterStatus = "loading" | "ready" | "error";

const REMOVAL_FALLBACK_MESSAGE = "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie.";

function formatJoinedAt(joinedAt: string): string {
  return new Date(joinedAt).toLocaleDateString("pl-PL");
}

export default function ClassRoster({ classId, classTitle }: ClassRosterProps) {
  const [status, setStatus] = useState<RosterStatus>("loading");
  const [members, setMembers] = useState<HomeworkRosterMember[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<HomeworkRosterMember | null>(null);
  const [pendingStudentId, setPendingStudentId] = useState<string | null>(null);
  const [removalError, setRemovalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/classes/${encodeURIComponent(classId)}/members`, {
          signal: controller.signal,
        });
        const value = (await response.json()) as unknown;
        if (controller.signal.aborted) return;
        const roster = homeworkRosterSuccessSchema.safeParse(value);
        if (!response.ok || !roster.success) {
          const failure = homeworkApiErrorSchema.safeParse(value);
          setLoadError(failure.success ? failure.data.error.message : "Nie udało się pobrać listy uczniów.");
          setStatus("error");
          return;
        }
        setMembers(roster.data.members);
        setStatus("ready");
      } catch {
        if (controller.signal.aborted) return;
        setLoadError("Nie udało się pobrać listy uczniów.");
        setStatus("error");
      }
    })();
    return () => {
      controller.abort();
    };
  }, [classId]);

  function dropMember(studentId: string): void {
    setMembers((current) => current.filter((member) => member.studentId !== studentId));
  }

  async function removeMember(member: HomeworkRosterMember): Promise<void> {
    if (pendingStudentId !== null) return;
    setPendingStudentId(member.studentId);
    setRemovalError(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        `/api/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(member.studentId)}`,
        { method: "DELETE" },
      );
      const value = (await response.json()) as unknown;
      if (response.ok && classMemberRemovalSuccessSchema.safeParse(value).success) {
        dropMember(member.studentId);
        setStatusMessage(`Usunięto ${member.email} z klasy.`);
        return;
      }

      const failure = classMemberRemovalApiErrorSchema.safeParse(value);
      if (failure.success && failure.data.error.code === "MEMBER_NOT_FOUND") {
        // Already gone (e.g. removed in another tab): the roster now matches the server.
        dropMember(member.studentId);
        setStatusMessage(failure.data.error.message);
        return;
      }
      setRemovalError(failure.success ? failure.data.error.message : REMOVAL_FALLBACK_MESSAGE);
    } catch {
      setRemovalError("Nie udało się połączyć z serwerem. Spróbuj ponownie.");
    } finally {
      setPendingStudentId(null);
    }
  }

  const headingId = `class-roster-${classId}`;

  return (
    <section aria-labelledby={headingId} className="mt-5 border-t pt-4">
      <h4 id={headingId} className="text-base font-semibold">
        Uczniowie
      </h4>

      {status === "loading" && <p className="text-muted-foreground mt-2 text-sm">Pobieranie uczniów...</p>}
      {status === "error" && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {loadError}
        </p>
      )}
      {status === "ready" && members.length === 0 && (
        <p className="text-muted-foreground mt-2 text-sm">Do tej klasy nie dołączył jeszcze żaden uczeń.</p>
      )}

      {removalError && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {removalError}
        </p>
      )}
      <p role="status" className={cn("text-muted-foreground text-sm", statusMessage && "mt-2")}>
        {statusMessage}
      </p>

      {status === "ready" && members.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {members.map((member) => {
            const pending = pendingStudentId === member.studentId;
            return (
              <li
                key={member.studentId}
                className="flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.email}</p>
                  <p className="text-muted-foreground text-xs">Dołączył(a): {formatJoinedAt(member.joinedAt)}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive min-h-9 w-full sm:w-auto"
                  disabled={pendingStudentId !== null}
                  onClick={() => {
                    setConfirmTarget(member);
                  }}
                >
                  <UserMinus aria-hidden="true" />
                  {pending ? "Usuwanie..." : "Usuń z klasy"}
                  <span className="sr-only"> {member.email}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć ucznia z klasy?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTarget?.email} straci dostęp do klasy „{classTitle}” i jej zadań domowych. Przesłane wyniki i
              komentarze pozostaną widoczne dla Ciebie.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirmTarget) void removeMember(confirmTarget);
              }}
            >
              Usuń z klasy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
