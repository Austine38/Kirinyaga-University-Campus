import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { listCampusAccounts } from "@/lib/campus/server";
import { z } from "zod";

const accountDataSchema = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.enum(["student", "lecturer", "registry", "administrator"]),
      identity_id: z.string().nullable(),
      identity_name: z.string().nullable(),
      identity_code: z.string().nullable(),
    }),
  ),
});

type AccountData = z.infer<typeof accountDataSchema>;

export function Accounts() {
  const [data, setData] = useState<AccountData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setData(accountDataSchema.parse(await listCampusAccounts()));
      setNotice(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load campus accounts.");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-green">
          Administrator tools
        </p>
        <h2 className="text-2xl leading-tight text-brand-blue">Accounts and roles</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          People must be added to the campus directory before signup. Names and preset IDs must
          match the active record; the role and email are derived from that record. Students use
          their admission number, lecturers use their staff code, and registry users use their
          registry record ID in the institutional email address.
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          The single administrator signup is reserved for AUSTINE at austine.admin@kyu.ac.ke.
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold text-brand-blue">Registered accounts</h3>
          <Button type="button" variant="secondary" size="sm" onClick={() => void refresh()}>
            Refresh
          </Button>
        </div>
        {notice ? (
          <p className="text-sm text-danger" role="alert">
            {notice}
          </p>
        ) : null}
        {!data ? (
          <p className="text-sm text-muted">Loading account list…</p>
        ) : data.accounts.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.accounts.map((account) => (
              <li
                key={account.id}
                className="rounded-xl border border-line bg-surface p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-brand-blue">{account.name}</p>
                    <p className="truncate text-sm text-muted">{account.email}</p>
                    {account.identity_name ? (
                      <p className="mt-2 text-xs text-muted">
                        {account.identity_code} · {account.identity_name}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-blue-soft px-3 py-1 text-xs font-semibold capitalize text-brand-blue">
                    {account.role}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
            No accounts have signed up yet.
          </p>
        )}
      </section>
    </div>
  );
}
