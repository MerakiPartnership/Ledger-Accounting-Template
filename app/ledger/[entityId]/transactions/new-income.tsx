"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AccountCombobox } from "@/components/ui/account-combobox";
import type { CategoryOption } from "../actions";
import { loadManualEntryForm, createManualEntryAction } from "./actions";
import { CloseIcon, Field, inputCls, parseCents } from "./new-entry";
import { useEntityReadOnly } from "../capabilities";

export function NewIncomeButton({ entityId }: { entityId: string }) {
  const readOnly = useEntityReadOnly();
  const [open, setOpen] = useState(false);
  if (readOnly) return null;
  return (
    <>
      <Button
        size="sm"
        className="bg-evergreen text-white hover:bg-evergreen/85"
        onClick={() => setOpen(true)}
      >
        Record Income
      </Button>
      {open && <NewIncomePanel entityId={entityId} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewIncomePanel({
  entityId,
  onClose,
}: {
  entityId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<CategoryOption[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const [depositToId, setDepositToId] = useState("");
  const [source, setSource] = useState("");
  const [incomeId, setIncomeId] = useState("");
  const [amount, setAmount] = useState("");
  const [txnDate, setTxnDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [memo, setMemo] = useState("");

  const depositOptions = useMemo(
    () => accounts.filter((a) => a.classification === "asset"),
    [accounts]
  );
  const incomeOptions = useMemo(
    () => accounts.filter((a) => a.classification === "income"),
    [accounts]
  );

  useEffect(() => {
    let alive = true;
    loadManualEntryForm(entityId)
      .then((d) => {
        if (!alive) return;
        setAccounts(d.accounts);
        const assets = d.accounts.filter((a) => a.classification === "asset");
        if (assets.length > 0) setDepositToId(assets[0].id);
      })
      .catch((e) =>
        setLoadError(e instanceof Error ? e.message : "Could not load accounts.")
      );
    return () => {
      alive = false;
    };
  }, [entityId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);

  const cents = parseCents(amount);
  const canPost =
    !busy &&
    depositToId !== "" &&
    incomeId !== "" &&
    source.trim() !== "" &&
    cents !== null &&
    cents > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(txnDate);

  function post() {
    if (!canPost) return;
    startTransition(async () => {
      const res = await createManualEntryAction({
        entityId,
        txnDate,
        name: source.trim(),
        memo: memo.trim() || null,
        lines: [
          { accountId: depositToId, debitCents: cents!, creditCents: 0 },
          { accountId: incomeId, debitCents: 0, creditCents: cents! },
        ],
      });
      if (res.ok) {
        toast.success("Income recorded");
        router.refresh();
        onClose();
      } else {
        toast.error(res.error ?? "Could not record the income");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close"
        onClick={() => !busy && onClose()}
        className="absolute inset-0 bg-ink/20 backdrop-blur-[1px]"
      />
      <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-hair bg-background shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-hair px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-medium tracking-tight">
              Record income
            </h2>
            <p className="mt-0.5 text-xs text-faint">
              Record income received — debits the deposit account and credits
              the income account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            aria-label="Close"
            className="rounded p-1 text-faint hover:text-evergreen"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        {loadError ? (
          <p className="p-5 text-sm text-oxblood">{loadError}</p>
        ) : (
          <>
            <div className="flex-1 space-y-5 px-5 py-5">
              <Field label="Deposit to">
                <AccountCombobox
                  accounts={depositOptions}
                  inflow={true}
                  value={depositToId}
                  onChange={setDepositToId}
                  disabled={busy || depositOptions.length === 0}
                  placeholder={accounts.length ? "Choose account…" : "Loading…"}
                />
              </Field>
              <Field label="Source / payer">
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  disabled={busy}
                  placeholder="Who paid you"
                  className={inputCls}
                />
              </Field>
              <Field label="Income account">
                <AccountCombobox
                  accounts={incomeOptions}
                  inflow={true}
                  value={incomeId}
                  onChange={setIncomeId}
                  disabled={busy || incomeOptions.length === 0}
                  placeholder={accounts.length ? "Choose account…" : "Loading…"}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount">
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    disabled={busy}
                    placeholder="0.00"
                    className={cn(inputCls, "text-right tabular-nums")}
                  />
                </Field>
                <Field label="Date">
                  <input
                    type="date"
                    value={txnDate}
                    onChange={(e) => setTxnDate(e.target.value)}
                    disabled={busy}
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field label="Memo (optional)">
                <input
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  disabled={busy}
                  placeholder="—"
                  className={inputCls}
                />
              </Field>
            </div>

            <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-hair bg-background px-5 py-3">
              <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
              <Button size="sm" disabled={!canPost} onClick={post}>
                {busy ? "Recording…" : "Record income"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
