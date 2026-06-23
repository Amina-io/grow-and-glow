import { useState, useEffect, useMemo } from "react";

// ---------- constants ----------
const STORAGE_KEY = "wellness-amina";
const CC_DEBT_TARGET_DATE = "2026-08-31";

const MODES = {
  crusher: { label: "Debt Crusher", sub: "70 / 20 / 10", cc: 0.7, save: 0.2, fun: 0.1 },
  balanced: { label: "Balanced", sub: "55 / 25 / 20", cc: 0.55, save: 0.25, fun: 0.2 },
  gentle: { label: "Gentle", sub: "40 / 30 / 30", cc: 0.4, save: 0.3, fun: 0.3 },
};

const CUTE_LINES = [
  "Look at you go.",
  "So grateful for this.",
  "You've got this.",
  "Tiny step, real momentum.",
  "Future you says thank you.",
  "That's the move.",
];

const todayISO = () => new Date().toISOString().slice(0, 10);

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function daysUntil(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dateStr + "T00:00:00");
  return Math.round((due - today) / 86400000);
}

function countdownLabel(dateStr) {
  const d = daysUntil(dateStr);
  if (d < 0) return { text: "Overdue", urgent: true, overdue: true };
  if (d === 0) return { text: "Today", urgent: true };
  if (d === 1) return { text: "Tomorrow", urgent: true };
  if (d <= 7) return { text: `In ${d} days`, urgent: true };
  return { text: `In ${d} days`, urgent: false };
}

function fmtMoney(n) {
  const v = Math.max(0, Math.round(n * 100) / 100);
  return v.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function defaultState() {
  return {
    checking: 0,
    savings: 0,
    ccDebt: 0,
    ccDebtStart: 0,
    funBudget: 0,
    obligations: [],
    allocations: [],
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!parsed.obligations || !parsed.allocations) return defaultState();
    return parsed;
  } catch {
    return defaultState();
  }
}

// ---------- radial countdown chip (signature element) ----------
function CountdownDial({ dateStr, size = 34 }) {
  const d = daysUntil(dateStr);
  const { text, urgent, overdue } = countdownLabel(dateStr);
  const pct = overdue ? 1 : Math.max(0, Math.min(1, 1 - d / 14));
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);
  const color = overdue ? "var(--rust)" : urgent ? "var(--terracotta)" : "var(--sage)";
  return (
    <div className="dial-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
    </div>
  );
}

// ---------- celebration modal ----------
function Celebration({ message, sub, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 2600);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className="celebrate-backdrop" onClick={onClose}>
      <div className="celebrate-card">
        <div className="confetti-row">
          {["🌿", "✨", "🌸", "✨", "🌿"].map((e, i) => (
            <span key={i} className="confetti-emoji" style={{ animationDelay: `${i * 0.08}s` }}>
              {e}
            </span>
          ))}
        </div>
        <div className="celebrate-title">{message}</div>
        {sub && <div className="celebrate-sub">{sub}</div>}
      </div>
    </div>
  );
}

// ---------- obligation modal ----------
function ObligationModal({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || "");
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [dueDate, setDueDate] = useState(initial?.dueDate || todayISO());
  const [flexible, setFlexible] = useState(initial?.flexible || false);

  const valid = name.trim().length > 0 && Number(amount) > 0 && dueDate;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">{initial ? "Edit obligation" : "New obligation"}</div>

        <label className="field-label">Name</label>
        <input
          className="field-input"
          placeholder="e.g. Violetta (cleaning)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <label className="field-label">Amount</label>
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />

        <label className="field-label">Due date</label>
        <input
          className="field-input"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />

        <label className="checkbox-row">
          <input type="checkbox" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} />
          <span>This one can flex a little if it has to</span>
        </label>

        <div className="modal-actions">
          <button className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!valid}
            onClick={() =>
              onSave({
                id: initial?.id || uid(),
                name: name.trim(),
                amount: Number(amount),
                dueDate,
                flexible,
                paid: initial?.paid || false,
              })
            }
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- balance editor modal ----------
function BalanceModal({ state, onSave, onCancel }) {
  const [checking, setChecking] = useState(state.checking);
  const [savings, setSavings] = useState(state.savings);
  const [ccDebt, setCcDebt] = useState(state.ccDebt);
  const [funBudget, setFunBudget] = useState(state.funBudget);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">Set your numbers</div>
        <p className="confirm-text">This just sets where things stand right now — you can update anytime.</p>

        <label className="field-label">Checking</label>
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={checking}
          onChange={(e) => setChecking(e.target.value)}
        />

        <label className="field-label">Savings</label>
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={savings}
          onChange={(e) => setSavings(e.target.value)}
        />

        <label className="field-label">Credit card debt</label>
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={ccDebt}
          onChange={(e) => setCcDebt(e.target.value)}
        />
        <div className="confirm-text" style={{ marginTop: 4 }}>
          Your debt-free progress bar tracks from the first amount you enter here — so if it's already set, raising this number won't make the bar go backward.
        </div>

        <label className="field-label">Fun budget</label>
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={funBudget}
          onChange={(e) => setFunBudget(e.target.value)}
        />

        <div className="modal-actions">
          <button className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn-primary"
            onClick={() =>
              onSave({
                checking: Number(checking) || 0,
                savings: Number(savings) || 0,
                ccDebt: Number(ccDebt) || 0,
                funBudget: Number(funBudget) || 0,
              })
            }
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}


export default function WellnessDashboard() {
  const [state, setState] = useState(loadState);
  const [tab, setTab] = useState("dashboard");
  const [celebration, setCelebration] = useState(null);
  const [obligationModal, setObligationModal] = useState(null); // null | "new" | obligation object
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);

  // income tab local state
  const [incomeAmount, setIncomeAmount] = useState("");
  const [incomeSource, setIncomeSource] = useState("");
  const [mode, setMode] = useState("balanced");

  // buy tab local state
  const [buyItem, setBuyItem] = useState("");
  const [buyPrice, setBuyPrice] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const urgentObligations = useMemo(
    () => state.obligations.filter((o) => !o.paid && daysUntil(o.dueDate) <= 7),
    [state.obligations]
  );
  const urgentTotal = useMemo(() => urgentObligations.reduce((s, o) => s + o.amount, 0), [urgentObligations]);

  const sortedObligations = useMemo(
    () => [...state.obligations].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)),
    [state.obligations]
  );

  const upcomingThree = sortedObligations.filter((o) => !o.paid).slice(0, 3);

  const ccProgressPct =
    state.ccDebtStart > 0
      ? Math.max(0, Math.min(100, ((state.ccDebtStart - state.ccDebt) / state.ccDebtStart) * 100))
      : 0;

  const daysToDebtFree = useMemo(() => {
    // estimate pace from average debt paid per allocation entry over the trailing entries
    const debtEntries = state.allocations.filter((a) => a.debtPaid > 0);
    if (debtEntries.length === 0 || state.ccDebt <= 0) return null;
    const totalDebtPaid = debtEntries.reduce((s, a) => s + a.debtPaid, 0);
    const firstDate = new Date(debtEntries[0].date);
    const lastDate = new Date(debtEntries[debtEntries.length - 1].date);
    const spanDays = Math.max(1, (lastDate - firstDate) / 86400000);
    const perDay = totalDebtPaid / spanDays;
    if (perDay <= 0) return null;
    return Math.ceil(state.ccDebt / perDay);
  }, [state.allocations, state.ccDebt]);

  function pop(message, sub) {
    setCelebration({ message, sub });
  }

  function randomCute() {
    return CUTE_LINES[Math.floor(Math.random() * CUTE_LINES.length)];
  }

  // ---- core allocation logic ----
  function previewAllocation(income, modeKey) {
    const m = MODES[modeKey];
    const urgent = state.obligations.filter((o) => !o.paid && daysUntil(o.dueDate) <= 7);
    const uTotal = urgent.reduce((s, o) => s + o.amount, 0);
    const allocatedToUrgent = Math.min(income, uTotal);
    const remainder = Math.max(0, income - allocatedToUrgent);
    const debt = Math.round(remainder * m.cc * 100) / 100;
    const save = Math.round(remainder * m.save * 100) / 100;
    const fun = Math.round((remainder - debt - save) * 100) / 100; // remainder soak, avoids rounding drift
    return { urgent, uTotal, allocatedToUrgent, remainder, debt, save: save, fun: Math.max(0, fun) };
  }

  const incomeNum = Number(incomeAmount) || 0;
  const preview = incomeNum > 0 ? previewAllocation(incomeNum, mode) : null;

  function logPayout() {
    if (incomeNum <= 0) return;
    const p = previewAllocation(incomeNum, mode);

    // pay off urgent obligations in due-date order until allocatedToUrgent is exhausted
    let pool = p.allocatedToUrgent;
    const obligationsCopy = state.obligations.map((o) => ({ ...o }));
    const urgentSorted = obligationsCopy
      .filter((o) => !o.paid && daysUntil(o.dueDate) <= 7)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

    let paidAny = false;
    for (const ob of urgentSorted) {
      if (pool <= 0) break;
      if (ob.amount <= pool) {
        pool -= ob.amount;
        const target = obligationsCopy.find((o) => o.id === ob.id);
        target.paid = true;
        paidAny = true;
      }
      // if obligation amount > pool, leave unpaid (edge case: partial coverage not modeled as partial payment,
      // full amount stays due so nothing is marked paid for less than full amount)
    }

    const newAllocation = {
      id: uid(),
      date: todayISO(),
      source: incomeSource.trim(),
      income: incomeNum,
      urgentPaid: p.allocatedToUrgent,
      debtPaid: p.debt,
      savingsPaid: p.save,
      funAllocated: p.fun,
    };

    setState((prev) => ({
      ...prev,
      checking: prev.checking + incomeNum - p.debt - p.save - p.fun, // urgent payments leave checking too, modeled as spent from the urgent share
      savings: prev.savings + p.save,
      ccDebt: Math.max(0, prev.ccDebt - p.debt),
      funBudget: prev.funBudget + p.fun,
      obligations: obligationsCopy,
      allocations: [...prev.allocations, newAllocation],
    }));

    setIncomeAmount("");
    setIncomeSource("");

    if (paidAny) {
      pop("Bills: handled.", randomCute());
    } else {
      pop("Payout logged.", randomCute());
    }
  }

  function saveBalances(updates) {
    setState((prev) => ({
      ...prev,
      ...updates,
      // lock in the starting debt baseline the first time a debt amount is set,
      // so the progress bar tracks paydown from where you actually started
      ccDebtStart: prev.ccDebtStart > 0 ? prev.ccDebtStart : updates.ccDebt,
    }));
    setBalanceModalOpen(false);
  }

  function saveObligation(ob) {
    setState((prev) => {
      const exists = prev.obligations.some((o) => o.id === ob.id);
      return {
        ...prev,
        obligations: exists
          ? prev.obligations.map((o) => (o.id === ob.id ? ob : o))
          : [...prev.obligations, ob],
      };
    });
    setObligationModal(null);
  }

  function deleteObligation(id) {
    setState((prev) => ({ ...prev, obligations: prev.obligations.filter((o) => o.id !== id) }));
    setConfirmDelete(null);
  }

  function togglePaid(ob) {
    const willBePaid = !ob.paid;
    setState((prev) => ({
      ...prev,
      obligations: prev.obligations.map((o) => (o.id === ob.id ? { ...o, paid: willBePaid } : o)),
    }));
    if (willBePaid) pop(`${ob.name} — paid off.`, randomCute());
  }

  const buyPriceNum = Number(buyPrice) || 0;
  const canAfford = buyPriceNum > 0 && buyPriceNum <= state.funBudget;
  const shortfall = buyPriceNum - state.funBudget;

  function buyIt() {
    if (!canAfford) return;
    setState((prev) => ({ ...prev, funBudget: prev.funBudget - buyPriceNum }));
    pop(`${buyItem || "Treat"}: acquired.`, randomCute());
    setBuyItem("");
    setBuyPrice("");
  }

  const historySorted = useMemo(
    () => [...state.allocations].sort((a, b) => new Date(b.date) - new Date(a.date) || (b.id > a.id ? 1 : -1)),
    [state.allocations]
  );

  return (
    <div className="app-root">
      <style>{CSS}</style>

      <div className="phone-frame">
        <header className="app-header">
          <div className="app-title">grow &amp; glow</div>
          <div className="app-sub">your money, on your terms</div>
        </header>

        <nav className="tab-bar">
          {[
            ["dashboard", "Dashboard"],
            ["income", "Income"],
            ["obligations", "Obligations"],
            ["buy", "Buy"],
            ["history", "History"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`tab-btn ${tab === key ? "tab-btn-active" : ""}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        <main className="tab-content">
          {tab === "dashboard" && (
            <DashboardTab
              state={state}
              ccProgressPct={ccProgressPct}
              daysToDebtFree={daysToDebtFree}
              upcomingThree={upcomingThree}
              onEditBalances={() => setBalanceModalOpen(true)}
            />
          )}

          {tab === "income" && (
            <IncomeTab
              incomeAmount={incomeAmount}
              setIncomeAmount={setIncomeAmount}
              incomeSource={incomeSource}
              setIncomeSource={setIncomeSource}
              mode={mode}
              setMode={setMode}
              urgentObligations={urgentObligations}
              preview={preview}
              onLog={logPayout}
            />
          )}

          {tab === "obligations" && (
            <ObligationsTab
              obligations={sortedObligations}
              onAdd={() => setObligationModal("new")}
              onEdit={(o) => setObligationModal(o)}
              onDelete={(o) => setConfirmDelete(o)}
              onTogglePaid={togglePaid}
            />
          )}

          {tab === "buy" && (
            <BuyTab
              funBudget={state.funBudget}
              buyItem={buyItem}
              setBuyItem={setBuyItem}
              buyPrice={buyPrice}
              setBuyPrice={setBuyPrice}
              canAfford={canAfford}
              shortfall={shortfall}
              onBuy={buyIt}
            />
          )}

          {tab === "history" && <HistoryTab allocations={historySorted} />}
        </main>
      </div>

      {celebration && (
        <Celebration message={celebration.message} sub={celebration.sub} onClose={() => setCelebration(null)} />
      )}

      {balanceModalOpen && (
        <BalanceModal state={state} onSave={saveBalances} onCancel={() => setBalanceModalOpen(false)} />
      )}

      {obligationModal && (
        <ObligationModal
          initial={obligationModal === "new" ? null : obligationModal}
          onSave={saveObligation}
          onCancel={() => setObligationModal(null)}
        />
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Remove this one?</div>
            <p className="confirm-text">
              "{confirmDelete.name}" will be gone for good — no refund to any balance, it just won't be tracked anymore.
            </p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setConfirmDelete(null)}>
                Keep it
              </button>
              <button className="btn-danger" onClick={() => deleteObligation(confirmDelete.id)}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Dashboard Tab ----------
function DashboardTab({ state, ccProgressPct, daysToDebtFree, upcomingThree, onEditBalances }) {
  const isFreshStart =
    state.checking === 0 && state.savings === 0 && state.ccDebt === 0 && state.funBudget === 0;

  return (
    <div className="tab-pane">
      {isFreshStart && (
        <div className="warning-banner" style={{ background: "rgba(139,168,136,0.12)", borderColor: "rgba(139,168,136,0.3)", color: "#5C7A59" }}>
          Set your real numbers to get started — tap "Edit numbers" below.
        </div>
      )}

      <div className="metric-grid">
        <MetricCard label="Checking" value={fmtMoney(state.checking)} tone="charcoal" />
        <MetricCard label="Savings" value={fmtMoney(state.savings)} tone="plum" />
        <MetricCard label="CC debt" value={fmtMoney(state.ccDebt)} tone="terracotta" />
        <MetricCard label="Fun budget" value={fmtMoney(state.funBudget)} tone="sage" />
      </div>

      <button className="btn-ghost btn-block" onClick={onEditBalances}>
        Edit numbers
      </button>

      <section className="card section-card">
        <div className="section-head">
          <span className="section-title">Debt-free by Aug 31</span>
          <span className="section-pct">{ccProgressPct.toFixed(0)}%</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${ccProgressPct}%` }} />
        </div>
        <div className="progress-caption">
          {state.ccDebt <= 0
            ? "Paid off. Fully. Take a breath."
            : daysToDebtFree
            ? `~${daysToDebtFree} days to debt-free at your current pace.`
            : "Log a payout or two and a pace estimate will show up here."}
        </div>
      </section>

      <section className="card section-card">
        <div className="section-head">
          <span className="section-title">Due soon</span>
        </div>
        {upcomingThree.length === 0 ? (
          <div className="empty-note">Nothing on the horizon. Breathe easy.</div>
        ) : (
          <div className="due-list">
            {upcomingThree.map((o) => {
              const c = countdownLabel(o.dueDate);
              return (
                <div key={o.id} className={`due-row ${c.urgent ? "due-row-urgent" : ""}`}>
                  <CountdownDial dateStr={o.dueDate} />
                  <div className="due-info">
                    <div className="due-name">{o.name}</div>
                    <div className="due-meta">
                      {fmtMoney(o.amount)} · {c.text}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCard({ label, value, tone }) {
  return (
    <div className={`metric-card metric-${tone}`}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}

// ---------- Income Tab ----------
function IncomeTab({
  incomeAmount,
  setIncomeAmount,
  incomeSource,
  setIncomeSource,
  mode,
  setMode,
  urgentObligations,
  preview,
  onLog,
}) {
  return (
    <div className="tab-pane">
      <section className="card section-card">
        <label className="field-label">Income amount (USD)</label>
        <input
          className="field-input field-input-lg"
          type="number"
          inputMode="decimal"
          placeholder="0.00"
          value={incomeAmount}
          onChange={(e) => setIncomeAmount(e.target.value)}
        />

        <label className="field-label">Where'd it come from? (optional)</label>
        <input
          className="field-input"
          placeholder="Freelance writing, gift, side project..."
          value={incomeSource}
          onChange={(e) => setIncomeSource(e.target.value)}
        />
      </section>

      {urgentObligations.length > 0 && (
        <div className="warning-banner">
          {urgentObligations.length} payment{urgentObligations.length > 1 ? "s" : ""} due soon — they'll be
          prioritized first.
        </div>
      )}

      <section className="card section-card">
        <div className="section-title" style={{ marginBottom: 10 }}>
          Allocation style
        </div>
        <div className="mode-row">
          {Object.entries(MODES).map(([key, m]) => (
            <button
              key={key}
              className={`mode-chip ${mode === key ? "mode-chip-active" : ""}`}
              onClick={() => setMode(key)}
            >
              <div className="mode-chip-label">{m.label}</div>
              <div className="mode-chip-sub">{m.sub}</div>
            </button>
          ))}
        </div>
      </section>

      {preview && (
        <section className="card section-card">
          <div className="section-title" style={{ marginBottom: 10 }}>
            Here's the plan
          </div>
          {preview.allocatedToUrgent > 0 && (
            <div className="alloc-row alloc-urgent">
              <span>Urgent bills</span>
              <span>{fmtMoney(preview.allocatedToUrgent)}</span>
            </div>
          )}
          <div className="alloc-row alloc-debt">
            <span>Debt payoff</span>
            <span>{fmtMoney(preview.debt)}</span>
          </div>
          <div className="alloc-row alloc-save">
            <span>Savings</span>
            <span>{fmtMoney(preview.save)}</span>
          </div>
          <div className="alloc-row alloc-fun">
            <span>Fun budget</span>
            <span>{fmtMoney(preview.fun)}</span>
          </div>
        </section>
      )}

      <button className="btn-primary btn-block" disabled={!preview} onClick={onLog}>
        Log payout
      </button>
    </div>
  );
}

// ---------- Obligations Tab ----------
function ObligationsTab({ obligations, onAdd, onEdit, onDelete, onTogglePaid }) {
  return (
    <div className="tab-pane">
      <button className="btn-primary btn-block" onClick={onAdd}>
        + Add obligation
      </button>

      {obligations.length === 0 ? (
        <div className="empty-note" style={{ marginTop: 16 }}>
          Nothing tracked yet. Add the first one above.
        </div>
      ) : (
        <div className="obligation-list">
          {obligations.map((o) => {
            const c = countdownLabel(o.dueDate);
            const urgent = c.urgent && !o.paid;
            return (
              <div key={o.id} className={`obligation-card ${urgent ? "obligation-urgent" : ""} ${o.paid ? "obligation-paid" : ""}`}>
                <div className="obligation-top">
                  <CountdownDial dateStr={o.dueDate} />
                  <div className="obligation-info">
                    <div className="obligation-name">{o.name}</div>
                    <div className="obligation-meta">
                      {fmtMoney(o.amount)} · {c.text} {o.flexible && <span className="flex-tag">flexible</span>}
                    </div>
                  </div>
                  <div className={`status-pill ${o.paid ? "status-paid" : "status-unpaid"}`}>
                    {o.paid ? "Paid ✓" : "Unpaid"}
                  </div>
                </div>
                <div className="obligation-actions">
                  <button className="btn-tiny" onClick={() => onTogglePaid(o)}>
                    {o.paid ? "Mark unpaid" : "Mark paid"}
                  </button>
                  <button className="btn-tiny" onClick={() => onEdit(o)}>
                    Edit
                  </button>
                  <button className="btn-tiny btn-tiny-danger" onClick={() => onDelete(o)}>
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- Buy Tab ----------
function BuyTab({ funBudget, buyItem, setBuyItem, buyPrice, setBuyPrice, canAfford, shortfall, onBuy }) {
  const hasPrice = Number(buyPrice) > 0;
  return (
    <div className="tab-pane">
      <section className="card section-card">
        <div className="fun-balance-line">
          Fun budget: <strong>{fmtMoney(funBudget)}</strong>
        </div>

        <label className="field-label">What is it?</label>
        <input
          className="field-input"
          placeholder="e.g. new ring light"
          value={buyItem}
          onChange={(e) => setBuyItem(e.target.value)}
        />

        <label className="field-label">Price</label>
        <input
          className="field-input field-input-lg"
          type="number"
          inputMode="decimal"
          placeholder="0.00"
          value={buyPrice}
          onChange={(e) => setBuyPrice(e.target.value)}
        />

        {hasPrice && (
          <div className={`afford-banner ${canAfford ? "afford-yes" : "afford-no"}`}>
            {canAfford ? "You can get this. Go on." : `Need ${fmtMoney(shortfall)} more first.`}
          </div>
        )}
      </section>

      <button className="btn-primary btn-block" disabled={!hasPrice || !canAfford} onClick={onBuy}>
        Buy it
      </button>
    </div>
  );
}

// ---------- History Tab ----------
function HistoryTab({ allocations }) {
  return (
    <div className="tab-pane">
      {allocations.length === 0 ? (
        <div className="empty-note">No payouts logged yet — your first one will show up here.</div>
      ) : (
        <div className="history-list">
          {allocations.map((a) => (
            <div key={a.id} className="history-card">
              <div className="history-top">
                <span className="history-date">
                  {new Date(a.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
                <span className="history-income">{fmtMoney(a.income)}</span>
              </div>
              {a.source && <div className="history-source">{a.source}</div>}
              <div className="history-breakdown">
                {a.urgentPaid > 0 && <span className="break-chip break-urgent">Bills {fmtMoney(a.urgentPaid)}</span>}
                {a.debtPaid > 0 && <span className="break-chip break-debt">Debt {fmtMoney(a.debtPaid)}</span>}
                {a.savingsPaid > 0 && <span className="break-chip break-save">Save {fmtMoney(a.savingsPaid)}</span>}
                {a.funAllocated > 0 && <span className="break-chip break-fun">Fun {fmtMoney(a.funAllocated)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- styles ----------
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap');

:root {
  --cream: #FDF6F0;
  --cream-2: #FBEFE6;
  --charcoal: #3D3530;
  --terracotta: #D97B6C;
  --terracotta-deep: #C2604F;
  --sage: #8BA888;
  --plum: #9B7E9E;
  --rust: #B5503F;
  --line: #ECE0D6;
  --card-bg: rgba(255, 255, 255, 0.72);
}

* { box-sizing: border-box; }

.app-root {
  font-family: 'Inter', sans-serif;
  color: var(--charcoal);
  display: flex;
  justify-content: center;
  min-height: 100%;
  background:
    radial-gradient(circle at 15% 0%, #FCE8DD 0%, transparent 55%),
    radial-gradient(circle at 90% 15%, #EAE3F2 0%, transparent 50%),
    var(--cream);
  padding: 0;
}

.phone-frame {
  width: 100%;
  max-width: 420px;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  padding: 22px 18px 6px;
}
.app-title {
  font-family: 'Fraunces', serif;
  font-weight: 600;
  font-size: 26px;
  letter-spacing: -0.01em;
}
.app-sub {
  font-size: 12.5px;
  color: #8A7E73;
  margin-top: 2px;
}

.tab-bar {
  display: flex;
  gap: 4px;
  padding: 12px 14px;
  overflow-x: auto;
}
.tab-btn {
  font-family: 'Inter', sans-serif;
  font-size: 12.5px;
  font-weight: 600;
  padding: 7px 12px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: rgba(255,255,255,0.5);
  color: #8A7E73;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.18s ease;
}
.tab-btn-active {
  background: var(--charcoal);
  color: var(--cream);
  border-color: var(--charcoal);
}

.tab-content {
  flex: 1;
  padding: 4px 16px 32px;
}

.tab-pane {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.card {
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 16px;
}
.section-card { }
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 10px;
}
.section-title {
  font-family: 'Fraunces', serif;
  font-weight: 600;
  font-size: 15.5px;
}
.section-pct {
  font-size: 13px;
  font-weight: 700;
  color: var(--terracotta-deep);
}

/* metrics */
.metric-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.metric-card {
  border-radius: 16px;
  padding: 14px;
  border: 1px solid var(--line);
  background: var(--card-bg);
}
.metric-label {
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #9C8E80;
  margin-bottom: 4px;
}
.metric-value {
  font-family: 'Fraunces', serif;
  font-size: 21px;
  font-weight: 600;
}
.metric-charcoal .metric-value { color: var(--charcoal); }
.metric-terracotta .metric-value { color: var(--terracotta-deep); }
.metric-plum .metric-value { color: var(--plum); }
.metric-sage .metric-value { color: var(--sage); }

/* progress */
.progress-track {
  height: 10px;
  border-radius: 99px;
  background: var(--line);
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--sage), #6FA06B);
  transition: width 0.5s ease;
}
.progress-caption {
  font-size: 12.5px;
  color: #8A7E73;
  margin-top: 8px;
}

/* due list / dial */
.dial-wrap { flex-shrink: 0; }
.due-list, .obligation-list { display: flex; flex-direction: column; gap: 10px; }
.due-row, .obligation-top {
  display: flex;
  align-items: center;
  gap: 12px;
}
.due-row { padding: 8px; border-radius: 12px; }
.due-row-urgent { background: rgba(217,123,108,0.08); }
.due-info { flex: 1; }
.due-name { font-weight: 600; font-size: 13.5px; }
.due-meta { font-size: 12px; color: #8A7E73; margin-top: 1px; }
.empty-note { font-size: 13px; color: #9C8E80; padding: 6px 0; }

/* income tab */
.field-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: #8A7E73;
  margin: 10px 0 5px;
}
.field-input {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
  background: rgba(255,255,255,0.85);
  color: var(--charcoal);
}
.field-input:focus { outline: 2px solid var(--terracotta); outline-offset: 1px; }
.field-input-lg { font-size: 19px; font-weight: 600; padding: 12px 14px; }

.warning-banner {
  background: rgba(217,123,108,0.12);
  border: 1px solid rgba(217,123,108,0.3);
  color: var(--terracotta-deep);
  font-size: 12.5px;
  font-weight: 600;
  padding: 10px 12px;
  border-radius: 12px;
}

.mode-row { display: flex; gap: 8px; }
.mode-chip {
  flex: 1;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  padding: 10px 6px;
  background: rgba(255,255,255,0.6);
  text-align: center;
  cursor: pointer;
}
.mode-chip-active {
  border-color: var(--terracotta);
  background: rgba(217,123,108,0.1);
}
.mode-chip-label { font-size: 12px; font-weight: 700; }
.mode-chip-sub { font-size: 10.5px; color: #9C8E80; margin-top: 2px; }

.alloc-row {
  display: flex;
  justify-content: space-between;
  font-size: 13.5px;
  font-weight: 600;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}
.alloc-row:last-child { border-bottom: none; }
.alloc-urgent span:last-child { color: var(--terracotta-deep); }
.alloc-debt span:last-child { color: var(--rust); }
.alloc-save span:last-child { color: var(--plum); }
.alloc-fun span:last-child { color: var(--sage); }

.btn-primary {
  background: var(--charcoal);
  color: var(--cream);
  border: none;
  border-radius: 14px;
  padding: 13px;
  font-size: 14.5px;
  font-weight: 700;
  cursor: pointer;
}
.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-block { width: 100%; }
.btn-ghost {
  background: transparent;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  padding: 11px 16px;
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;
  color: var(--charcoal);
}
.btn-danger {
  background: var(--rust);
  color: white;
  border: none;
  border-radius: 14px;
  padding: 11px 16px;
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;
}

/* obligations */
.obligation-card {
  border: 1.5px solid var(--line);
  border-radius: 16px;
  padding: 12px;
  background: var(--card-bg);
}
.obligation-urgent { border-color: var(--terracotta); background: rgba(217,123,108,0.06); }
.obligation-paid { opacity: 0.55; }
.obligation-info { flex: 1; }
.obligation-name { font-weight: 600; font-size: 13.5px; }
.obligation-meta { font-size: 12px; color: #8A7E73; margin-top: 1px; }
.flex-tag {
  font-size: 10px;
  background: var(--line);
  padding: 1px 6px;
  border-radius: 99px;
  margin-left: 4px;
}
.status-pill {
  font-size: 10.5px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 99px;
  white-space: nowrap;
}
.status-paid { background: rgba(139,168,136,0.18); color: #5C7A59; }
.status-unpaid { background: rgba(217,123,108,0.14); color: var(--terracotta-deep); }
.obligation-actions {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.btn-tiny {
  flex: 1;
  font-size: 11.5px;
  font-weight: 600;
  padding: 7px 0;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(255,255,255,0.7);
  cursor: pointer;
  color: var(--charcoal);
}
.btn-tiny-danger { color: var(--rust); border-color: rgba(181,80,63,0.3); }

/* buy tab */
.fun-balance-line { font-size: 14px; margin-bottom: 4px; }
.afford-banner {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 700;
}
.afford-yes { background: rgba(139,168,136,0.16); color: #5C7A59; }
.afford-no { background: rgba(217,123,108,0.12); color: var(--terracotta-deep); }

/* history */
.history-card {
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px;
  background: var(--card-bg);
}
.history-top { display: flex; justify-content: space-between; align-items: baseline; }
.history-date { font-size: 11.5px; font-weight: 700; color: #9C8E80; text-transform: uppercase; }
.history-income { font-family: 'Fraunces', serif; font-weight: 600; font-size: 17px; }
.history-source { font-size: 12.5px; color: #8A7E73; margin-top: 2px; }
.history-breakdown { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
.break-chip { font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 99px; }
.break-urgent { background: rgba(217,123,108,0.14); color: var(--terracotta-deep); }
.break-debt { background: rgba(181,80,63,0.12); color: var(--rust); }
.break-save { background: rgba(155,126,158,0.14); color: var(--plum); }
.break-fun { background: rgba(139,168,136,0.16); color: #5C7A59; }

/* modals */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(61,53,48,0.35);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 50;
}
.modal-card {
  background: var(--cream);
  border-radius: 20px;
  padding: 20px;
  width: 100%;
  max-width: 360px;
  box-shadow: 0 20px 50px rgba(61,53,48,0.25);
}
.modal-title {
  font-family: 'Fraunces', serif;
  font-weight: 600;
  font-size: 17px;
  margin-bottom: 4px;
}
.modal-actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}
.modal-actions button { flex: 1; }
.checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  font-size: 13px;
  color: var(--charcoal);
}
.confirm-text { font-size: 13px; color: #6B5F54; margin-top: 6px; line-height: 1.5; }

/* celebration */
.celebrate-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(61,53,48,0.3);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 60;
}
.celebrate-card {
  background: linear-gradient(165deg, #FFFDFB, var(--cream-2));
  border-radius: 22px;
  padding: 30px 26px;
  text-align: center;
  box-shadow: 0 25px 60px rgba(61,53,48,0.3);
  animation: pop-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
  max-width: 280px;
}
.confetti-row { font-size: 22px; margin-bottom: 10px; }
.confetti-emoji {
  display: inline-block;
  animation: bounce-emoji 0.6s ease infinite;
}
.celebrate-title {
  font-family: 'Fraunces', serif;
  font-weight: 700;
  font-size: 19px;
  color: var(--charcoal);
}
.celebrate-sub {
  font-size: 13px;
  color: #8A7E73;
  margin-top: 6px;
}

@keyframes pop-in {
  from { opacity: 0; transform: scale(0.85) translateY(10px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}
@keyframes bounce-emoji {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}

@media (prefers-reduced-motion: reduce) {
  .celebrate-card, .confetti-emoji, .progress-fill, .dial-wrap circle { animation: none !important; transition: none !important; }
}
`;
