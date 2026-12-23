"""Paltong weekly schedule solver (OR-Tools CP-SAT).

usage: python3 solve.py input.json [output.json]

input.json
{
  "start": "2026-11-08", "days": 14,
  "holidays": ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-30"],
  "history": {"Jonel": {"2026-11-01": "8-18", ...}, ...},   # at least the 7 days before start
  "fixed":   {"Jonel": {"2026-11-08": "sil"}, "June": {"2026-11-08": "off"}},
  "overrides": {"kitchen": {"2026-11-16": ["8-18","18-4","20-6","22-8"]},   # optional demand per day
                "closed": ["2026-12-31"]}   # store closed: no regular shifts, only saved (fixed) rows such as event shifts
}

Rules (owner, 2026-11-03):
  * every shift of the day covered exactly once, no duplicates
  * approved leave first (fixed); at least 1 regular day off per Sun–Sat week, paid leave (SIL/MPV) does not
    count as that day off (owner 2026-11-06); more than 2 days off only as a last resort
  * max 6 working days in a row (history counted), rest >= 10h before the next shift
  * days off are single days: no back-to-back offs, and >= 2 working days between offs
  * keep the same shift through a run; change only on the first day after an off
  * kitchen: weekday 8-18 / 18-4 / 22-8; Fri, Sat and holiday eves add 10-20 and 20-6.
             Jonel always 8-18; Archie prefers 10-20 on big days.
             Jonel and Archie are never off on the same day.
  * hall:    Fri, Sat and holiday eves 3 on duty 8-20 / 20-4 / 22-8, otherwise 2 on duty 8-20 / 20-8.
             Genifer prefers 8-20.
  * riders:  weekday 8-18 / 18-4 / 22-8; Fri, Sat add 20-6.
  * day shifts (8-18 / 8-20 / 10-20) are shared fairly in each team over the last 2 weeks + the plan
    (Jonel and Genifer excluded — owner 2026-11-04)
Hard rules that cannot all be met are relaxed with large penalties and reported in "issues".

Minimum staff (owner 2026-11-21: "인원 못맞추면 최소인원으로 안비게"):
  kitchen / riders: when the team cannot fill the day's shifts, a smaller set from LADDER that still covers the whole
  day is planned instead of leaving a shift empty (kitchen 5 → 4: drop 10-20 or 20-6 → 3: 8-18 / 18-4 / 22-8 → 2: 8-20 / 20-8;
  riders 4 → 3 → 2). Costs WT["minimum"] per dropped shift (below "uncovered"), reported as "minimum staff".
  Hall already has its 3 / 2 sets. Jonel and Archie may both be off only when both are on approved leave.

Fewer days for one person (owner 2026-11-17: "Lilian as few days as possible from next week"):
  overrides.json "fewer": {"Lilian": "2026-11-22"}  (name: from date)
  * every working day of that person from that date costs WT["fewer"] (more than any off-pattern penalty,
    less than leaving a shift empty or running hall with 2 on a Fri/Sat) -> teammates take the shifts first
  * her own off-pattern penalties (back-to-back offs, 1-day runs, more than 2 offs a week) are dropped and
    she is left out of the day-shift fair share.
  * on hall Fri/Sat (3 on duty) she gets the shortest shift, 20-4 (owner 2026-11-17). Hard rules stay (10h rest, max 6 in a row, 1 off a week).

Re-plan mode (owner 2026-11-04 — approved leave fills itself; see replan.py):
  "replan": true, "current": {name: {day: shift}}, "exempt": {name: {day: true}}
  * approved leave days (exempt) do not count toward the 2-offs-per-week cap and may sit next to other offs
  * everyone except Jonel may move between day and night shifts (shift-change penalty almost 0)
  * keep the current plan where possible (penalty per changed day), cover every shift if at all possible
    (an uncovered shift is allowed only with a very large penalty and is reported)
"""
import json, sys, datetime as dt
WT = {"offpair": 200, "oneday": 150, "change": 20, "keep": 15, "uncovered": 5000, "fair": 25, "fewer": 250, "minimum": 4000}
# minimum-staff shift sets, largest first; each covers the whole day (owner 2026-11-21)
LADDER = {
    "kitchen": [["8-18", "10-20", "18-4", "20-6", "22-8"], ["8-18", "18-4", "20-6", "22-8"], ["8-18", "10-20", "18-4", "22-8"],
                ["8-18", "18-4", "22-8"], ["8-20", "20-8"]],
    "riders": [["8-18", "18-4", "20-6", "22-8"], ["8-18", "18-4", "22-8"], ["8-20", "20-8"]],
}
FAIR_SKIP = {"Jonel", "Genifer"}   # fixed 8-18 / prefers 8-20 — not part of the day-shift share
from ortools.sat.python import cp_model

TEAMS = {
    "kitchen": ["Jonel", "Archie", "Albert", "Jonathan", "Lorence"],
    "hall": ["Genifer", "Lilian", "Arlyn"],
    "riders": ["Felipe", "Jhon Vik", "June", "Wilbert"],
}


def hm(s):
    a = s.split(":"); return int(a[0]) * 60 + (int(a[1]) if len(a) > 1 else 0)


def span(sh):
    a, b = sh.split("-"); s, e = hm(a), hm(b)
    if e <= s: e += 1440
    return s, e


def is_work(sh): return bool(sh) and sh not in ("off", "sil")


def is_day(sh): return is_work(sh) and "-" in sh and hm(sh.split("-")[0]) < 720   # 8-18, 8-20, 10-20


WEEKDAY_ONLY = True   # keep in step with pr_team_need (supabase/pr_team_need_weekday.sql)


def demand(team, day, hol, overrides):
    k = day.isoformat()
    if k in overrides.get("closed", []): return [], False   # store closed (owner 2026-11-10: 12/31 day, 1/1)
    if k in overrides.get(team, {}): return list(overrides[team][k]), None
    # owner 2026-12-24: for now, weekday staffing every day (no Fri/Sat or holiday-eve extra). Undo: WEEKDAY_ONLY = False
    big = not WEEKDAY_ONLY and day.weekday() in (4, 5)  # Fri, Sat
    eve = not WEEKDAY_ONLY and (day + dt.timedelta(days=1)).isoformat() in hol
    if team == "kitchen":
        return (["8-18", "10-20", "18-4", "20-6", "22-8"] if big or eve else ["8-18", "18-4", "22-8"]), None
    if team == "riders":
        return (["8-18", "18-4", "20-6", "22-8"] if big else ["8-18", "18-4", "22-8"]), None
    # hall: (3-person, 2-person) options, 3 wanted on big days / eves
    return None, (big or eve)


def solve_team(team, people, days, hol, hist, fixed, overrides, current=None, exempt=None, replan=False, week_before=None):
    m = cp_model.CpModel(); pen = []; tags = []
    current = current or {}; exempt = exempt or {}; week_before = week_before or {}
    def ex(p, d): return bool(exempt.get(p, {}).get(d.isoformat()))
    D = range(len(days))
    hall = team == "hall"
    H3, H2 = ["8-20", "20-4", "22-8"], ["8-20", "20-8"]
    need, want3 = {}, {}
    for i, d in enumerate(days):
        need[i], want3[i] = demand(team, d, hol, overrides)
    closed = {i for i in D if days[i].isoformat() in overrides.get("closed", [])}
    # saved work rows outside the normal shift set (e.g. the 12/31 17-5 event shift) are kept as they are
    extra = {f for p in people for i in D for f in [fixed.get(p, {}).get(days[i].isoformat())] if f and is_work(f)}
    # minimum staff (owner 2026-11-21: "인원 못맞추면 최소인원으로 안비게"): when the team cannot fill the day's demand,
    # plan a smaller shift set that still covers the whole day instead of leaving a shift empty
    opts = {}
    for i in D:
        if hall or not need[i]: continue
        opts[i] = [list(need[i])] + [L for L in LADDER.get(team, []) if len(L) < len(need[i])]
    shifts = sorted({s for i in D for s in (H3 + H2 if hall else [x for L in opts.get(i, [need[i]]) for x in L])} | extra, key=span)
    X = {(p, i, s): m.NewBoolVar("") for p in people for i in D for s in shifts}
    W = {(p, i): m.NewBoolVar("") for p in people for i in D}
    Y = {i: m.NewBoolVar("") for i in D} if hall else {}
    Z = {(i, k): m.NewBoolVar("") for i in opts for k in range(len(opts[i]))}

    fewer = {p: dt.date.fromisoformat(v) for p, v in overrides.get("fewer", {}).items() if p in people}
    def few(p, j=None):   # j = day index (None: any day of the plan)
        return p in fewer and (days[-1] if j is None else days[j]) >= fewer[p]

    def soft(lit, w, tag):
        pen.append(w * lit); tags.append((lit, tag))

    for p in people:
        for i in D:
            m.Add(sum(X[p, i, s] for s in shifts) == W[p, i])
            f = fixed.get(p, {}).get(days[i].isoformat())
            if f is not None:
                if is_work(f): m.Add(X[p, i, f] == 1)
                else: m.Add(W[p, i] == 0)
    for p in fewer:
        for i in D:
            if few(p, i) and not is_work(fixed.get(p, {}).get(days[i].isoformat()) or ""):
                soft(W[p, i], WT["fewer"], "")
    for i in D:
        for s in shifts:
            tot = sum(X[p, i, s] for p in people)
            nfix = sum(1 for p in people if fixed.get(p, {}).get(days[i].isoformat()) == s)
            if i in closed:
                req = 0
            elif hall:
                req = {"8-20": 1, "20-4": Y[i], "22-8": Y[i], "20-8": 1 - Y[i]}.get(s, 0)
            elif i in opts:
                ks = [k for k, L in enumerate(opts[i]) if s in L]
                req = sum(Z[i, k] for k in ks) if ks else 0
            else:
                req = 1 if s in need[i] else 0
            if isinstance(req, int) and req == 0:
                m.Add(tot == nfix)               # only saved rows on closed days / extra shifts
            else:
                miss = m.NewBoolVar("")          # a shift may stay empty only as a last resort (reported)
                m.Add(tot + miss == req); m.Add(tot <= 1)
                soft(miss, WT["uncovered"], f"{team} {s} not covered {days[i]:%m/%d}")
        if i in opts:
            m.Add(sum(Z[i, k] for k in range(len(opts[i]))) == 1)
            for k in range(1, len(opts[i])):
                soft(Z[i, k], WT["minimum"] * (len(opts[i][0]) - len(opts[i][k])),
                     f"{team} minimum staff {days[i]:%m/%d}: {' / '.join(opts[i][k])}")
        if hall and want3[i]:
            for p in fewer:
                if few(p, i) and not fixed.get(p, {}).get(days[i].isoformat()):
                    soft(W[p, i] - X[p, i, "20-4"], 100, f"{p} not on 20-4 {days[i]:%m/%d}")
        if hall and want3[i]: soft(Y[i].Not(), 300, f"hall 2 on duty {days[i]:%m/%d} (3 wanted)")
        if hall and (not want3[i] or i in closed): m.Add(Y[i] == 0)

    for p in people:
        h = hist.get(p, {})
        prev = [h.get((days[0] - dt.timedelta(days=k)).isoformat()) for k in range(7, 0, -1)]  # 7 days before
        pw = [1 if is_work(x) else 0 for x in prev]
        seq = pw + [W[p, i] for i in D]
        n0 = len(pw)
        # paid leave (SIL/MPV) is neutral for the off-day pattern rules (owner 2026-11-06): treat it like a work day there
        pseq = [1 if (j < n0 and prev[j] == "sil") or (j >= n0 and fixed.get(p, {}).get(days[j - n0].isoformat()) == "sil")
                else v for j, v in enumerate(seq)]
        # max 6 in a row
        for a in range(len(seq) - 6):
            win = seq[a:a + 7]
            if all(isinstance(v, int) for v in win): continue
            m.Add(sum(win) <= 6)
        # back-to-back offs (fixed SIL/off pairs exempt)
        for a in range(n0 - 1, len(seq) - 1):
            x, y = pseq[a], pseq[a + 1]
            if (isinstance(x, int) and x == 1) or (isinstance(y, int) and y == 1): continue
            def given(j):  # history day, a fixed day off/SIL, a closed day (or approved leave in re-plan mode)
                return j < n0 or fixed.get(p, {}).get(days[j - n0].isoformat()) is not None or ex(p, days[j - n0]) or (j - n0) in closed
            if given(a) and given(a + 1): continue
            if few(p, max(a + 1 - n0, 0)): continue
            b = m.NewBoolVar("")
            m.AddBoolOr([v for v in (x, y) if not isinstance(v, int)] + [b])
            soft(b, WT["offpair"], f"{p} 2 days off in a row from {(days[0] + dt.timedelta(days=a - n0)):%m/%d}")
        # 1-day work runs (off, work, off)
        for a in range(n0 - 1, len(seq) - 2):
            x, y, z = pseq[a], pseq[a + 1], pseq[a + 2]
            if isinstance(y, int) and y == 0: continue
            if (isinstance(x, int) and x == 1) or (isinstance(z, int) and z == 1): continue
            if any(0 <= j - n0 < len(days) and (j - n0) in closed for j in (a, a + 2)): continue   # next to a closed day
            if few(p, min(max(a + 1 - n0, 0), len(days) - 1)): continue
            b = m.NewBoolVar("")
            lits = [v for v in (x, z) if not isinstance(v, int)]
            m.AddBoolOr(lits + ([y.Not()] if not isinstance(y, int) else []) + [b])
            soft(b, WT["oneday"], f"{p} works 1 day only on {(days[0] + dt.timedelta(days=a + 1 - n0)):%m/%d}")
        # rest >= 10h, shift change only after a day off
        last = prev[-1]
        for s in shifts:
            if is_work(last):
                if span(s)[0] + 1440 - span(last)[1] < 600: m.Add(X[p, 0, s] == 0)
                if s != last: soft(X[p, 0, s], WT["change"], f"{p} shift change {days[0]:%m/%d}")
        # rest >= 10h before a shift already saved for the day after the plan (2026-11-25: Albert 12/5 18-4 was planned
        # under a saved 12/6 8-18 → 4h rest). history may carry that day; a saved shift on the last plan day is the owner's choice.
        nxt = h.get((days[-1] + dt.timedelta(days=1)).isoformat())
        if is_work(nxt or "") and not is_work(fixed.get(p, {}).get(days[-1].isoformat()) or ""):
            for s in shifts:
                if span(nxt)[0] + 1440 - span(s)[1] < 600: m.Add(X[p, len(days) - 1, s] == 0)
        for i in list(D)[:-1]:
            fx = lambda j: fixed.get(p, {}).get(days[j].isoformat())
            both = is_work(fx(i) or "") and is_work(fx(i + 1) or "")   # two saved shifts (e.g. 12/31 event + 1/1 duty): owner's choice
            for a in shifts:
                for b in shifts:
                    if both: continue
                    if span(b)[0] + 1440 - span(a)[1] < 600:
                        m.AddBoolOr([X[p, i, a].Not(), X[p, i + 1, b].Not()])
                    elif a != b:
                        c = m.NewBoolVar(""); m.AddBoolOr([X[p, i, a].Not(), X[p, i + 1, b].Not(), c])
                        soft(c, WT["change"], f"{p} shift change {days[i + 1]:%m/%d}")
        # weekly days off (owner 2026-11-06): at least 1 regular day off every Sun–Sat week; paid leave (SIL/MPV)
        # is NOT that day off. An approved unpaid "off" request counts as the day off. More than 2 offs is discouraged.
        def regular_offs(blk):
            paid = sum(1 for i in blk if fixed.get(p, {}).get(days[i].isoformat()) == "sil"
                       or (ex(p, days[i]) and fixed.get(p, {}).get(days[i].isoformat()) != "off"))
            return len(blk) - sum(W[p, i] for i in blk) - paid
        def week_rule(blk, before):
            offs = regular_offs(blk)
            # a closed-store day off counts as the weekly day off, but not toward the "more than 2" cap
            cl = sum(1 for i in blk if i in closed and not is_work(fixed.get(p, {}).get(days[i].isoformat()) or ""))
            if len(blk) + (7 - len(blk) if before is not None else 0) >= 7:   # whole week visible
                m.Add(offs + (before or 0) >= 1)
            if few(p, blk[-1]): return
            over = m.NewBoolVar("")
            m.Add(offs - cl + (before or 0) <= 2 + 5 * over)
            soft(over, 100, f"{p} more than 2 days off in week of {days[blk[0]] - dt.timedelta(days=(days[blk[0]].weekday() + 1) % 7):%m/%d}")
        for a in range(len(days)):
            if days[a].weekday() != 6 or a + 7 > len(days): continue
            week_rule(list(range(a, a + 7)), None)
        # re-plan starting mid-week: offs already taken earlier that week count
        if replan and days[0].weekday() != 6:
            blk = [i for i in D if (days[i] - days[0]).days < (5 - days[0].weekday()) % 7 + 1]
            week_rule(blk, week_before.get(p, 0))
    # re-plan: stay close to the current plan
    if replan:
        for p in people:
            for i, d in enumerate(days):
                cur = current.get(p, {}).get(d.isoformat())
                if fixed.get(p, {}).get(d.isoformat()) is not None or cur is None: continue
                if is_work(cur) and cur in shifts: soft(X[p, i, cur].Not(), WT["keep"], "")
                elif not is_work(cur): soft(W[p, i], WT["keep"], "")
    # fair share of day shifts (owner 2026-11-04: "Wilbert takes all the day shifts — spread them"):
    # day shifts in the last 14 days of history + this plan; penalise the gap between the most and the fewest in the team
    share = [p for p in people if p not in FAIR_SKIP and not few(p)]
    if len(share) > 1 and any(is_day(s) for s in shifts):
        cnt = {}
        for p in share:
            h = hist.get(p, {})
            past = sum(1 for k in range(1, 15) if is_day(h.get((days[0] - dt.timedelta(days=k)).isoformat()) or ""))
            cnt[p] = past + sum(X[p, i, s] for i in D for s in shifts if is_day(s))
        hi = m.NewIntVar(0, 60, ""); lo = m.NewIntVar(0, 60, "")
        for p in share: m.Add(hi >= cnt[p]); m.Add(lo <= cnt[p])
        pen.append(WT["fair"] * (hi - lo))
    # preferences
    for i, d in enumerate(days):
        if i in closed: continue
        both_leave = all(fixed.get(q, {}).get(d.isoformat()) in ("off", "sil") for q in ("Jonel", "Archie"))
        if "Jonel" in people and "Archie" in people and not both_leave:   # both on approved leave (e.g. 11/30): owner's call
            m.AddBoolOr([W["Jonel", i], W["Archie", i]])
        if "Jonel" in people:
            m.Add(X["Jonel", i, "8-18"] == W["Jonel", i])
        if "Archie" in people and "10-20" in shifts and need[i] and "10-20" in need[i]:
            soft(X["Archie", i, "10-20"].Not(), 3, "")
        if "Genifer" in people:
            soft(W["Genifer", i] - X["Genifer", i, "8-20"], 200, f"Genifer not on 8-20 {d:%m/%d}")
    m.Minimize(sum(pen))
    sv = cp_model.CpSolver(); sv.parameters.max_time_in_seconds = 120; sv.parameters.num_workers = 8
    st = sv.Solve(m)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {"status": sv.StatusName(st)}
    out = {}
    for p in people:
        row = {}
        for i, d in enumerate(days):
            v = [s for s in shifts if sv.Value(X[p, i, s])]
            f = fixed.get(p, {}).get(d.isoformat())
            row[d.isoformat()] = v[0] if v else (f if f in ("off", "sil") else "off")
        out[p] = row
    issues = sorted({t for lit, t in tags if t and sv.Value(lit)})
    return {"status": sv.StatusName(st), "penalty": sv.ObjectiveValue(), "plan": out, "issues": issues}


def main():
    inp = json.load(open(sys.argv[1])); WT.update(inp.get("weights", {}))
    start = dt.date.fromisoformat(inp["start"]); n = inp.get("days", 7)
    days = [start + dt.timedelta(days=k) for k in range(n)]
    hol = set(inp.get("holidays", []))
    res = {t: solve_team(t, ppl, days, hol, inp.get("history", {}), inp.get("fixed", {}), inp.get("overrides", {}),
                         inp.get("current"), inp.get("exempt"), bool(inp.get("replan")), inp.get("week_offs_before"))
           for t, ppl in inp.get("teams", TEAMS).items()}
    s = json.dumps(res, indent=1, ensure_ascii=False)
    if len(sys.argv) > 2: open(sys.argv[2], "w").write(s)
    for t, r in res.items():
        print(f"== {t} {r.get('status')} {r.get('penalty', '')}")
        if "plan" not in r: continue
        print(" " * 10 + " ".join(f"{d:%d%a}"[:5].ljust(6) for d in days))
        for p, row in r["plan"].items():
            print(f"{p:<10}" + " ".join(row[d.isoformat()].ljust(6) for d in days))
        for x in r["issues"]: print("  !", x)


if __name__ == "__main__":
    main()
