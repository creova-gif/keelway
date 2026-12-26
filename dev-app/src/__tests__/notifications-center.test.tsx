import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  clearNotifications,
  getNotificationsSnapshot,
  hasUnreadNotificationGroup,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  pushNotification,
} from "@/lib/notifications";
import { pushToast } from "@/lib/toasts";
import { fetchAgentRuns, fetchRuntimeHealth, fetchVaultStatus } from "@/lib/api";
import { NotificationCenterDrawer } from "@/components/shell/NotificationCenterDrawer";
import { DevAppShell } from "@/components/shell/DevAppShell";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

// The runtime-health probe is module-mocked (not fetch-stubbed) so tests that
// force unreachable/degraded states don't leave in-flight fetches whose
// late resolutions push notifications into the next test's cleared store.
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetchRuntimeHealth: vi.fn(actual.fetchRuntimeHealth), fetchVaultStatus: vi.fn(actual.fetchVaultStatus), fetchAgentRuns: vi.fn(actual.fetchAgentRuns) };
});

const realFetchRuntimeHealth = vi.mocked(fetchRuntimeHealth).getMockImplementation()!;

const STORAGE_KEY = "keelway.notifications.v1";
const OS_PREF_KEY = "keelway.notifications.os.v1";

beforeEach(() => {
  clearNotifications();
  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(OS_PREF_KEY);
  vi.unstubAllGlobals();
  vi.mocked(fetchRuntimeHealth).mockClear().mockImplementation(realFetchRuntimeHealth);
});

describe("notifications store — persistent local history (25.20)", () => {
  it("records items newest-first with unread state and persists to localStorage", () => {
    pushNotification({ kind: "approval", title: "Approval waiting", target: { type: "approvals" } });
    pushNotification({ kind: "error", title: "Runtime unreachable", detail: "read-only" });

    const items = getNotificationsSnapshot();
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe("Runtime unreachable");
    expect(items[1].title).toBe("Approval waiting");
    expect(getUnreadNotificationCount()).toBe(2);

    const persisted = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(persisted).toHaveLength(2);
    expect(persisted[0].kind).toBe("error");
  });

  it("marks single and all notifications read, and clears history", () => {
    const a = pushNotification({ kind: "info", title: "First" });
    pushNotification({ kind: "info", title: "Second" });

    markNotificationRead(a.id);
    expect(getUnreadNotificationCount()).toBe(1);

    markAllNotificationsRead();
    expect(getUnreadNotificationCount()).toBe(0);

    clearNotifications();
    expect(getNotificationsSnapshot()).toHaveLength(0);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toHaveLength(0);
  });

  it("caps history at 100 items, keeping the newest", () => {
    for (let i = 0; i < 105; i += 1) {
      pushNotification({ kind: "info", title: `n${i}` });
    }
    const items = getNotificationsSnapshot();
    expect(items).toHaveLength(100);
    expect(items[0].title).toBe("n104");
    expect(items[99].title).toBe("n5");
  });

  it("bridges every toast into the persistent center with mapped kind", () => {
    pushToast("ok", "P-10 approved — receipt sealed", "seq 12");
    pushToast("danger", "P-10 denied — run aborted");

    const items = getNotificationsSnapshot();
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ kind: "error", title: "P-10 denied — run aborted" });
    expect(items[1]).toMatchObject({ kind: "success", title: "P-10 approved — receipt sealed", detail: "seq 12" });
  });
});

describe("NotificationCenterDrawer — artboard 25.20", () => {
  function seedItems() {
    pushNotification({
      kind: "approval",
      title: "2 new approvals waiting",
      detail: "P-10 gates pending",
      target: { type: "approvals" },
    });
    pushNotification({ kind: "error", title: "API request failed — /v1/tasks", detail: "network error" });
    pushNotification({ kind: "success", title: "Runtime recovered" });
  }

  it("lists notifications with unread markers, filters, and axe-clean markup", async () => {
    seedItems();
    const user = userEvent.setup();
    render(<NotificationCenterDrawer onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Notification center" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    expect(within(dialog).getByText("3 unread")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Unread" }));
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);

    markAllNotificationsRead();
    await user.click(within(dialog).getByRole("button", { name: "Unread" }));
    expect(within(dialog).getByText(/no unread notifications/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "All" }));
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);

    expect(await axe(dialog)).toHaveNoViolations();
  });

  it("opens the notification target and marks the item read on click", async () => {
    seedItems();
    const user = userEvent.setup();
    const onOpenTarget = vi.fn();
    render(<NotificationCenterDrawer onClose={() => {}} onOpenTarget={onOpenTarget} />);

    const approvalRow = screen.getByRole("button", { name: /2 new approvals waiting/i });
    await user.click(approvalRow);

    expect(onOpenTarget).toHaveBeenCalledWith({ type: "approvals" });
    expect(getNotificationsSnapshot()[2].read).toBe(true);
  });

  it("marks read without navigation for targetless items, and supports mark-all + clear", async () => {
    seedItems();
    const user = userEvent.setup();
    render(<NotificationCenterDrawer onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: /runtime recovered/i }));
    expect(getNotificationsSnapshot()[0].read).toBe(true);

    await user.click(screen.getByRole("button", { name: "Mark all read" }));
    expect(getUnreadNotificationCount()).toBe(0);

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.getByText(/no notifications/i)).toBeInTheDocument();
    expect(getNotificationsSnapshot()).toHaveLength(0);
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<NotificationCenterDrawer onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("OS-level notifications — opt-in Web Notifications bridge (25.20)", () => {
  it("reports unsupported honestly when the Notification API is missing", () => {
    render(<NotificationCenterDrawer onClose={() => {}} />);
    const osButton = screen.getByRole("button", { name: /^OS/ });
    expect(osButton).toBeDisabled();
    expect(osButton).toHaveTextContent("OS —");
  });

  it("fires an OS notification only when opted in and permission is granted", () => {
    const ctor = vi.fn();
    vi.stubGlobal(
      "Notification",
      Object.assign(ctor, { permission: "granted", requestPermission: vi.fn() }),
    );

    // Opted out (default): nothing reaches the OS
    pushNotification({ kind: "info", title: "Silent event" });
    expect(ctor).not.toHaveBeenCalled();

    // Opted in + granted: mirrors with a keelway tag
    window.localStorage.setItem(OS_PREF_KEY, "on");
    pushNotification({ kind: "approval", title: "Approval waiting", detail: "P-10 gate" });
    expect(ctor).toHaveBeenCalledTimes(1);
    expect(ctor).toHaveBeenCalledWith(
      "Approval waiting",
      expect.objectContaining({ body: "P-10 gate", tag: expect.stringContaining("keelway-") }),
    );
  });

  it("does not fire when permission is granted but the user opted out", () => {
    const ctor = vi.fn();
    vi.stubGlobal(
      "Notification",
      Object.assign(ctor, { permission: "granted", requestPermission: vi.fn() }),
    );
    window.localStorage.setItem(OS_PREF_KEY, "off");
    pushNotification({ kind: "error", title: "Still in-app only" });
    expect(ctor).not.toHaveBeenCalled();
  });
});

describe("DevAppShell — offline/degraded banner (25.22)", () => {
  const HEALTHY = { status: "ok", version: "1.0.0", environment: "dev", databaseConnected: true };

  it("shows a role=alert banner explaining scope and offers a working Re-check", async () => {
    const health = vi.mocked(fetchRuntimeHealth).mockResolvedValue(null);
    const user = userEvent.setup();
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );

    const banner = await screen.findByTestId("runtime-degraded-banner");
    expect(banner).toHaveAttribute("role", "alert");
    expect(within(banner).getByText(/stay readable/i)).toBeInTheDocument();
    expect(within(banner).getByText(/disabled until it responds/i)).toBeInTheDocument();

    const before = health.mock.calls.length;
    await user.click(within(banner).getByRole("button", { name: /re-check/i }));
    await waitFor(() => {
      expect(health.mock.calls.length).toBe(before + 1);
    });
  });

  it("shows the degraded variant when the runtime answers but the database check fails", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue({ ...HEALTHY, databaseConnected: false });
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );

    const banner = await screen.findByTestId("runtime-degraded-banner");
    expect(within(banner).getByText(/database check failed/i)).toBeInTheDocument();
  });

  it("stays quiet when the runtime probe is healthy", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(HEALTHY);
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );

    await waitFor(() => {
      expect(screen.queryByTestId("runtime-degraded-banner")).not.toBeInTheDocument();
    });
    expect(screen.getByText("workspace")).toBeInTheDocument();
  });
});

describe("DevAppShell — vault status chip (unified status bar)", () => {
  const HEALTHY = { status: "ok", version: "1.0.0", environment: "dev", databaseConnected: true };

  it("shows vault encryption + secret count when the runtime is healthy", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(HEALTHY);
    vi.mocked(fetchVaultStatus).mockResolvedValue({
      workspaceId: "default",
      encryption: "AES-256-GCM",
      storage: "sqlite",
      journalMode: "wal",
      secretsCount: 3,
      totalSecrets: 3,
      latestUpdateAt: "2026-12-10T00:00:00Z",
      closed: false,
    });
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );
    expect(await screen.findByText("vault 3 secrets")).toBeInTheDocument();
  });

  it("hides the vault chip when the runtime is unreachable", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(null);
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );
    await screen.findByTestId("runtime-degraded-banner");
    expect(screen.queryByText(/vault/)).not.toBeInTheDocument();
  });
});

describe("DevAppShell — Bosun mini + live-run count (unified status bar)", () => {
  const HEALTHY = { status: "ok", version: "1.0.0", environment: "dev", databaseConnected: true };

  it("shows live agent-run count and elevates the Bosun glyph to the active run state", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(HEALTHY);
    vi.mocked(fetchAgentRuns).mockResolvedValue([
      { taskId: "t-1", status: "executing_tool", live: true, ended: false, pendingApproval: null, updatedAt: null },
      { taskId: "t-2", status: "completed", live: true, ended: true, pendingApproval: null, updatedAt: null },
    ]);
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );
    expect(await screen.findByText("1 live")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("statusbar-bosun-glyph")).toHaveAttribute("data-state", "executing"),
    );
  });

  it("prefers awaiting_approval over lower-priority live run states", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(HEALTHY);
    vi.mocked(fetchAgentRuns).mockResolvedValue([
      { taskId: "t-1", status: "executing_tool", live: true, ended: false, pendingApproval: null, updatedAt: null },
      { taskId: "t-2", status: "awaiting_approval", live: true, ended: false, pendingApproval: { id: "p-1" }, updatedAt: null },
    ]);
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );
    expect(await screen.findByText("2 live")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("statusbar-bosun-glyph")).toHaveAttribute("data-state", "awaiting_approval"),
    );
  });

  it("renders no glyph and no count when there are no live runs", async () => {
    vi.mocked(fetchRuntimeHealth).mockResolvedValue(HEALTHY);
    vi.mocked(fetchAgentRuns).mockResolvedValue([]);
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );
    await waitFor(() => expect(fetchAgentRuns).toHaveBeenCalled());
    expect(screen.queryByText(/live\b/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("statusbar-bosun-glyph")).not.toBeInTheDocument();
  });
});

describe("DevAppShell — alerts bell + drawer wiring", () => {
  it("shows unread badge on the status-bar alerts button and opens the center", async () => {
    pushNotification({ kind: "system", title: "Test event" });
    const user = userEvent.setup();
    render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}}>
        <div>workspace</div>
      </DevAppShell>,
    );

    const bell = screen.getByRole("button", { name: /notifications, 1 unread/i });
    expect(bell).toHaveAttribute("aria-expanded", "false");

    await user.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Notification center" })).toBeInTheDocument();
    expect(screen.getByText("Test event")).toBeInTheDocument();
  });

  it("routes notification targets through onOpenNotificationTarget", async () => {
    pushNotification({
      kind: "approval",
      title: "Approval waiting",
      target: { type: "approvals" },
    });
    const user = userEvent.setup();
    const onOpenTarget = vi.fn();
    render(
      <DevAppShell
        activeSection="tasks"
        onSelectSection={() => {}}
        onOpenNotificationTarget={onOpenTarget}
      >
        <div>workspace</div>
      </DevAppShell>,
    );

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(screen.getByRole("button", { name: /approval waiting/i }));
    expect(onOpenTarget).toHaveBeenCalledWith({ type: "approvals" });
  });
});

describe("U9 — notification discipline (one wake per need)", () => {
  const task = (id: string, status: "needs_approval" | "running" | "done") => ({
    id,
    title: id,
    status,
    updatedAt: "just now",
  });

  it("repeated queue growth pushes a single approvals wake while unread", async () => {
    const { rerender } = render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}} tasks={[task("t1", "needs_approval")]}>
        <div>workspace</div>
      </DevAppShell>,
    );
    rerender(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}} tasks={[task("t1", "needs_approval"), task("t2", "needs_approval")]}>
        <div>workspace</div>
      </DevAppShell>,
    );
    rerender(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}} tasks={[task("t1", "needs_approval"), task("t2", "needs_approval"), task("t3", "needs_approval")]}>
        <div>workspace</div>
      </DevAppShell>,
    );
    await waitFor(() =>
      expect(
        getNotificationsSnapshot().filter((n) => n.kind === "approval"),
      ).toHaveLength(1),
    );
  });

  it("batches multi-session completions into one wake", async () => {
    const { rerender } = render(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}} tasks={[task("t1", "running"), task("t2", "running"), task("t3", "running")]}>
        <div>workspace</div>
      </DevAppShell>,
    );
    rerender(
      <DevAppShell activeSection="tasks" onSelectSection={() => {}} tasks={[task("t1", "done"), task("t2", "done"), task("t3", "running")]}>
        <div>workspace</div>
      </DevAppShell>,
    );
    await waitFor(() =>
      expect(
        getNotificationsSnapshot().filter((n) => n.group === "session-completions"),
      ).toHaveLength(1),
    );
    const wake = getNotificationsSnapshot().find((n) => n.group === "session-completions")!;
    expect(wake.title).toBe("2 sessions completed");
  });

  it("hasUnreadNotificationGroup scopes dedup to its own group", () => {
    pushNotification({ kind: "success", title: "done", group: "session-completions" });
    expect(hasUnreadNotificationGroup("session-completions")).toBe(true);
    expect(hasUnreadNotificationGroup("approvals")).toBe(false);
  });
});
