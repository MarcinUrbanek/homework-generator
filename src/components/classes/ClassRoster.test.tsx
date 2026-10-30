// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ClassRoster from "./ClassRoster";

const classId = "00000000-0000-4000-8000-000000000001";
const studentA = {
  studentId: "00000000-0000-4000-8000-00000000000a",
  email: "ala@example.test",
  joinedAt: "2026-10-01T09:00:00.000Z",
};
const studentB = {
  studentId: "00000000-0000-4000-8000-00000000000b",
  email: "bartek@example.test",
  joinedAt: "2026-10-02T09:00:00.000Z",
};
const deleteUrlA = `/api/classes/${classId}/members/${studentA.studentId}`;

let container: HTMLDivElement | undefined;
let root: Root | undefined;

function jsonResponse(status: number, body: unknown) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) });
}

function stubFetch(deleteResponse: () => Promise<unknown>) {
  const fetchMock = vi.fn((input: string, init?: RequestInit) => {
    if (init?.method === "DELETE") return deleteResponse();
    if (input === `/api/classes/${classId}/members`) return jsonResponse(200, { members: [studentA, studentB] });
    return Promise.reject(new Error(`Unexpected request ${input}`));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderRoster(): Promise<void> {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<ClassRoster classId={classId} classTitle="Matematyka 4A" />);
  });
  await flush();
}

function buttonByText(text: string, scope: ParentNode = document.body): HTMLButtonElement {
  const button = [...scope.querySelectorAll("button")].find((candidate) => candidate.textContent.includes(text));
  if (!(button instanceof HTMLButtonElement)) throw new Error(`Expected button "${text}"`);
  return button;
}

function rowFor(email: string): HTMLLIElement | undefined {
  return [...(container?.querySelectorAll("li") ?? [])].find((row) => row.textContent.includes(email));
}

function dialog(): HTMLElement | null {
  return document.body.querySelector('[role="alertdialog"]');
}

async function click(element: HTMLElement): Promise<void> {
  act(() => {
    element.click();
  });
  await flush();
}

async function openDialogFor(email: string): Promise<HTMLElement> {
  const row = rowFor(email);
  if (!row) throw new Error(`Expected row for ${email}`);
  await click(buttonByText("Usuń z klasy", row));
  const openDialog = dialog();
  if (!openDialog) throw new Error("Expected confirmation dialog");
  return openDialog;
}

afterEach(() => {
  if (root !== undefined) {
    act(() => {
      root?.unmount();
    });
  }
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ClassRoster", () => {
  it("lists the class members with a remove button for each", async () => {
    stubFetch(() => jsonResponse(200, {}));
    await renderRoster();

    expect(rowFor(studentA.email)).toBeDefined();
    expect(rowFor(studentB.email)).toBeDefined();
    expect(container?.querySelectorAll("li button")).toHaveLength(2);
  });

  it("asks for confirmation before removing and sends nothing on cancel", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, {}));
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);

    expect(openDialog.textContent).toContain("Usunąć ucznia z klasy?");
    expect(openDialog.textContent).toContain(studentA.email);
    expect(openDialog.textContent).toContain("Matematyka 4A");

    await click(buttonByText("Anuluj", openDialog));

    expect(dialog()).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
    expect(rowFor(studentA.email)).toBeDefined();
  });

  it("sends the DELETE for the confirmed student and removes only that row without reloading", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, { removed: { classId, studentId: studentA.studentId } }));
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE");
    expect(deleteCalls).toHaveLength(1);
    expect(deleteCalls[0][0]).toBe(deleteUrlA);
    expect(rowFor(studentA.email)).toBeUndefined();
    expect(rowFor(studentB.email)).toBeDefined();
    expect(container?.querySelector('[role="status"]')?.textContent).toBe(`Usunięto ${studentA.email} z klasy.`);
    expect(container?.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows the Polish server message and keeps the row when removal fails", async () => {
    stubFetch(() =>
      jsonResponse(500, {
        error: {
          code: "PERSISTENCE_FAILURE",
          message: "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie później.",
        },
      }),
    );
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    expect(container?.querySelector('[role="alert"]')?.textContent).toBe(
      "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie później.",
    );
    const row = rowFor(studentA.email);
    expect(row).toBeDefined();
    if (!row) return;
    expect(buttonByText("Usuń z klasy", row).disabled).toBe(false);
  });

  it("keeps the row and shows a connection message when the request cannot be sent", async () => {
    stubFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    expect(container?.querySelector('[role="alert"]')?.textContent).toBe(
      "Nie udało się połączyć z serwerem. Spróbuj ponownie.",
    );
    expect(rowFor(studentA.email)).toBeDefined();
  });

  it("drops the row with a neutral notice when the student was already removed", async () => {
    stubFetch(() =>
      jsonResponse(404, { error: { code: "MEMBER_NOT_FOUND", message: "Ten uczeń nie należy już do tej klasy." } }),
    );
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    expect(rowFor(studentA.email)).toBeUndefined();
    expect(container?.querySelector('[role="status"]')?.textContent).toBe("Ten uczeń nie należy już do tej klasy.");
    expect(container?.querySelector('[role="alert"]')).toBeNull();
  });

  it("returns focus to the row button when the dialog is cancelled", async () => {
    stubFetch(() => jsonResponse(200, {}));
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Anuluj", openDialog));

    const row = rowFor(studentA.email);
    if (!row) throw new Error("Expected row to stay");
    expect(document.activeElement).toBe(buttonByText("Usuń z klasy", row));
  });

  it("moves focus to the roster heading after a successful removal", async () => {
    stubFetch(() => jsonResponse(200, { removed: { classId, studentId: studentA.studentId } }));
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    expect(document.activeElement?.textContent).toBe("Uczniowie");
  });

  it("uses the removal fallback, not the connection message, when the server answers with a non-JSON page", async () => {
    stubFetch(() =>
      Promise.resolve({ ok: false, status: 502, json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected <")) }),
    );
    await renderRoster();

    const openDialog = await openDialogFor(studentA.email);
    await click(buttonByText("Usuń z klasy", openDialog));

    expect(container?.querySelector('[role="alert"]')?.textContent).toBe(
      "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie.",
    );
    expect(rowFor(studentA.email)).toBeDefined();
  });

  it("reports a roster that cannot be loaded without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(undefined));
    await renderRoster();

    expect(container?.querySelector('[role="alert"]')?.textContent).toBe("Nie udało się pobrać listy uczniów.");
  });
});
