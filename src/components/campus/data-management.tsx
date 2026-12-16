import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  acquireCampusDataEditLock,
  deleteCampusDatasetRecord,
  getCampusDataWorkspace,
  listCampusDatasetRows,
  releaseCampusDataEditLock,
  renewCampusDataEditLock,
  saveCampusDatasetRecord,
} from "@/lib/campus/server";
import type { CampusDatasetField } from "@/lib/campus/datasets";

type Workspace = Awaited<ReturnType<typeof getCampusDataWorkspace>>;
type Dataset = Workspace["datasets"][number];
type DatasetPage = Awaited<ReturnType<typeof listCampusDatasetRows>>;
type DatasetRow = DatasetPage["rows"][number];
type Draft = Record<string, string>;

function emptyDraft(dataset: Dataset): Draft {
  return Object.fromEntries(dataset.fields.map((field) => [field.key, field.defaultValue ?? ""]));
}

export function DataManagement() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [page, setPage] = useState(1);
  const [datasetPage, setDatasetPage] = useState<DatasetPage | null>(null);
  const [editingKeys, setEditingKeys] = useState<string[] | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const dataset = useMemo(
    () => workspace?.datasets.find((item) => item.id === selectedId) ?? null,
    [selectedId, workspace],
  );
  const leaseToken =
    workspace?.lock?.ownedByCurrentUser && workspace.lock.leaseToken
      ? workspace.lock.leaseToken
      : null;
  const canEdit = Boolean(leaseToken);
  const workspaceReady = workspace !== null;

  const refreshWorkspace = useCallback(async () => {
    try {
      const next = await getCampusDataWorkspace();
      if (!next || !Array.isArray(next.datasets)) {
        throw new Error("The campus data service returned an invalid workspace.");
      }
      setWorkspace(next);
      setSelectedId((current) =>
        next.datasets.some((item) => item.id === current) ? current : (next.datasets[0]?.id ?? ""),
      );
    } catch (error) {
      setNotice({
        tone: "bad",
        text: error instanceof Error ? error.message : "Could not load campus data access.",
      });
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const refreshRows = useCallback(async () => {
    if (!selectedId) return;
    setLoadingRows(true);
    try {
      const next = await listCampusDatasetRows({ data: { datasetId: selectedId, page } });
      if (!next || !Array.isArray(next.rows)) {
        throw new Error("The campus data service returned an invalid dataset.");
      }
      setDatasetPage(next);
    } catch (error) {
      setDatasetPage(null);
      setNotice({
        tone: "bad",
        text: error instanceof Error ? error.message : "Could not load this dataset.",
      });
    } finally {
      setLoadingRows(false);
    }
  }, [page, selectedId]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  useEffect(() => {
    if (!workspaceReady || leaseToken) return;
    const timer = window.setInterval(() => void refreshWorkspace(), 12000);
    return () => window.clearInterval(timer);
  }, [leaseToken, refreshWorkspace, workspaceReady]);

  useEffect(() => {
    if (!selectedId) return;
    void refreshRows();
  }, [refreshRows, selectedId]);

  useEffect(() => {
    if (!leaseToken) return;
    let active = true;
    const timer = window.setInterval(() => {
      void renewCampusDataEditLock({ data: { leaseToken } })
        .then(() => {
          if (active) void refreshWorkspace();
        })
        .catch((error: unknown) => {
          if (!active) return;
          setNotice({
            tone: "bad",
            text: error instanceof Error ? error.message : "Campus edit lock was lost.",
          });
          setWorkspace((current) => (current ? { ...current, lock: null } : current));
        });
    }, 45000);
    return () => {
      active = false;
      window.clearInterval(timer);
      void releaseCampusDataEditLock({ data: { leaseToken } }).catch((error: unknown) => {
        console.error("Could not release the campus data edit lock.", error);
      });
    };
  }, [leaseToken, refreshWorkspace]);

  const activeDataset = datasetPage?.datasetId === selectedId ? datasetPage : null;
  const lookups = activeDataset?.lookups ?? {};

  async function startEditing() {
    setLockBusy(true);
    setNotice(null);
    try {
      const result = await acquireCampusDataEditLock();
      if (result.acquired) {
        setWorkspace((current) => (current ? { ...current, lock: result.lock } : current));
        setNotice({
          tone: "ok",
          text: "Exclusive campus data editing is enabled for your session.",
        });
      } else {
        setWorkspace((current) => (current ? { ...current, lock: result.lock } : current));
        setNotice({
          tone: "bad",
          text: "Another administrator or registry officer currently holds the edit lock.",
        });
      }
    } catch (error) {
      setNotice({
        tone: "bad",
        text:
          error instanceof Error ? error.message : "Could not acquire the campus data edit lock.",
      });
    } finally {
      setLockBusy(false);
    }
  }

  async function stopEditing() {
    if (!leaseToken) return;
    setLockBusy(true);
    try {
      await releaseCampusDataEditLock({ data: { leaseToken } });
      setWorkspace((current) => (current ? { ...current, lock: null } : current));
      setEditingKeys(null);
      setDraft(dataset ? emptyDraft(dataset) : {});
      setNotice({ tone: "ok", text: "The campus data edit lock has been released." });
    } catch (error) {
      setNotice({
        tone: "bad",
        text: error instanceof Error ? error.message : "Could not release the edit lock.",
      });
    } finally {
      setLockBusy(false);
    }
  }

  function chooseDataset(next: Dataset) {
    setSelectedId(next.id);
    setPage(1);
    setEditingKeys(null);
    setDraft(emptyDraft(next));
    setConfirmDelete(null);
  }

  function startCreate() {
    if (!dataset) return;
    setEditingKeys(null);
    setDraft(emptyDraft(dataset));
    setNotice(null);
  }

  function startUpdate(row: DatasetRow) {
    if (!dataset) return;
    setEditingKeys(row.keys);
    setDraft({ ...row.values });
    setNotice(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dataset || !leaseToken) return;
    setBusy(true);
    setNotice(null);
    try {
      await saveCampusDatasetRecord({
        data: {
          datasetId: dataset.id,
          leaseToken,
          ...(editingKeys ? { keys: editingKeys } : {}),
          values: draft,
        },
      });
      setNotice({
        tone: "ok",
        text: editingKeys ? "Campus record updated." : "Campus record added.",
      });
      setEditingKeys(null);
      setDraft(emptyDraft(dataset));
      await refreshRows();
    } catch (error) {
      setNotice({
        tone: "bad",
        text: error instanceof Error ? error.message : "Could not save this campus record.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function removeRecord(row: DatasetRow) {
    if (!dataset || !leaseToken) return;
    const rowKey = JSON.stringify(row.keys);
    if (confirmDelete !== rowKey) {
      setConfirmDelete(rowKey);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await deleteCampusDatasetRecord({
        data: { datasetId: dataset.id, leaseToken, keys: row.keys },
      });
      setConfirmDelete(null);
      if (editingKeys && JSON.stringify(editingKeys) === rowKey) {
        setEditingKeys(null);
        setDraft(emptyDraft(dataset));
      }
      if (activeDataset?.rows.length === 1 && page > 1) setPage((current) => current - 1);
      setNotice({ tone: "ok", text: "Campus record removed." });
      if (!(activeDataset?.rows.length === 1 && page > 1)) await refreshRows();
    } catch (error) {
      setNotice({
        tone: "bad",
        text: error instanceof Error ? error.message : "Could not remove this campus record.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (loadingWorkspace) {
    return <p className="text-sm text-muted">Loading campus data permissions…</p>;
  }
  if (!workspace || !dataset) {
    return (
      <p className="rounded-xl border border-line bg-surface p-4 text-sm text-danger" role="alert">
        {notice?.text ?? "No editable campus datasets are available to this account."}
      </p>
    );
  }

  const lockOwner = workspace.lock?.ownerRole
    ? workspace.lock.ownerRole === "administrator"
      ? "Administrator"
      : "Registry"
    : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-green">
          {workspace.role === "administrator" ? "Administrator workspace" : "Registry workspace"}
        </p>
        <h2 className="text-2xl leading-tight text-brand-blue">Campus data</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Manage only the datasets assigned to your role. One shared edit lock prevents an
          administrator and Registry from changing campus records at the same time.
        </p>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-brand-blue/15 bg-brand-blue-soft p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-brand-blue">
            {canEdit
              ? "Exclusive editing is active"
              : lockOwner
                ? "Editing is locked"
                : "Read-only access"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {canEdit
              ? "Your lock renews automatically while this workspace is open."
              : lockOwner
                ? `${lockOwner} currently holds the campus-wide edit lock.`
                : "Acquire the campus-wide lock before adding, changing or removing records."}
          </p>
        </div>
        {canEdit ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => void stopEditing()}
            disabled={lockBusy}
          >
            {lockBusy ? "Releasing…" : "Stop editing"}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => void startEditing()}
            disabled={lockBusy || Boolean(workspace.lock)}
          >
            {lockBusy ? "Acquiring…" : "Start editing"}
          </Button>
        )}
      </section>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Campus datasets">
        {workspace.datasets.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selectedId === item.id}
            className={`min-h-11 shrink-0 rounded-sm px-3 text-sm font-medium ${
              selectedId === item.id
                ? "bg-brand-blue text-white"
                : "border border-line bg-surface text-muted"
            }`}
            onClick={() => chooseDataset(item)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-xl leading-tight text-brand-blue">
                {dataset.label}
              </h3>
              <p className="mt-1 text-sm text-muted">{dataset.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted">
                {activeDataset ? `${activeDataset.total} records` : ""}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void refreshRows()}
              >
                Refresh
              </Button>
              <Button type="button" size="sm" onClick={startCreate} disabled={!canEdit || busy}>
                Add record
              </Button>
            </div>
          </div>

          {loadingRows ? (
            <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
              Loading {dataset.label.toLowerCase()}…
            </p>
          ) : activeDataset?.rows.length ? (
            <ul className="space-y-2">
              {activeDataset.rows.map((row) => {
                const rowKey = JSON.stringify(row.keys);
                const title = row.values[dataset.titleField] || row.keys.join(" · ");
                const subtitle = dataset.subtitleField ? row.values[dataset.subtitleField] : "";
                return (
                  <li
                    key={rowKey}
                    className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-brand-blue">{title}</p>
                      {subtitle ? <p className="truncate text-sm text-muted">{subtitle}</p> : null}
                      <p className="mt-1 truncate font-mono text-xs text-subtle">
                        {row.keys.join(" · ")}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => startUpdate(row)}
                        disabled={!canEdit || busy}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant={confirmDelete === rowKey ? "danger" : "ghost"}
                        size="sm"
                        onClick={() => void removeRecord(row)}
                        disabled={!canEdit || busy}
                      >
                        {confirmDelete === rowKey ? "Confirm delete" : "Delete"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
              No {dataset.label.toLowerCase()} records yet. Acquire the edit lock to add the first
              one.
            </p>
          )}

          {activeDataset && activeDataset.total > activeDataset.pageSize ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loadingRows}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <p className="text-sm text-muted">
                Page {page} of {Math.ceil(activeDataset.total / activeDataset.pageSize)}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page * activeDataset.pageSize >= activeDataset.total || loadingRows}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-line border-l-4 border-l-brand-green bg-surface p-5 shadow-sm">
          <h3 className="font-display text-xl leading-tight text-brand-blue">
            {editingKeys ? "Edit record" : "Add a record"}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {canEdit
              ? "Changes are validated against the campus schema and recorded in the audit log."
              : "Start editing to unlock this form."}
          </p>
          <form className="mt-4 space-y-3" onSubmit={(event) => void submit(event)}>
            <div className="grid gap-3 sm:grid-cols-2">
              {dataset.fields.map((field) => (
                <DatasetFieldInput
                  key={field.key}
                  field={field}
                  value={draft[field.key] ?? ""}
                  disabled={
                    !canEdit ||
                    busy ||
                    Boolean(
                      editingKeys &&
                      dataset.primaryKeys.length === 1 &&
                      field.key === dataset.primaryKeys[0],
                    )
                  }
                  options={field.relation ? (lookups[field.relation] ?? []) : (field.options ?? [])}
                  onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" disabled={!canEdit || busy}>
                {busy ? "Saving…" : editingKeys ? "Save changes" : "Create record"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingKeys(null);
                  setDraft(emptyDraft(dataset));
                }}
              >
                Clear form
              </Button>
            </div>
          </form>
        </section>
      </div>

      <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
        Attendance history, signatures, QR credentials, occupancy readings, audit events and account
        credentials are protected system records and are not bulk-editable here. Deleting a record
        still in use is blocked; update its status instead.
      </p>

      {notice ? (
        <p
          className={`rounded-lg px-4 py-3 text-sm ${
            notice.tone === "ok" ? "bg-pine-soft text-pine" : "bg-danger-soft text-danger"
          }`}
          role="status"
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}

function DatasetFieldInput({
  field,
  value,
  disabled,
  options,
  onChange,
}: {
  field: CampusDatasetField;
  value: string;
  disabled: boolean;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = `campus-field-${field.key}`;
  const common = {
    id,
    className: "field mt-1",
    disabled,
    required: Boolean(field.required),
    value,
  };

  return (
    <label className="block min-w-0 text-sm font-medium">
      {field.label}
      {field.kind === "select" || field.kind === "relation" ? (
        <select {...common} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose {field.label.toLowerCase()}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.kind === "json" ? (
        <textarea
          {...common}
          className="field mt-1 min-h-24 resize-y py-2 font-mono text-xs"
          value={value}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...common}
          type={
            field.kind === "email"
              ? "email"
              : field.kind === "number"
                ? "number"
                : field.kind === "date"
                  ? "date"
                  : "text"
          }
          min={field.kind === "number" ? 0 : undefined}
          step={field.kind === "number" ? 1 : undefined}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}
