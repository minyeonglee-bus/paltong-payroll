// Data layer — everything that talks to Supabase lives here.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { CONFIG } from "./config.js";

let sb;
const must = ({ data, error }) => { if (error) throw friendly(error); return data; };
function friendly(error) {
  const m = String(error.message || error);
  const e = new Error(/PAID_LOCKED/.test(m) ? "PAID_LOCKED" : /row-level security|permission/i.test(m) ? "NO_PERMISSION" : m);
  e.raw = m; return e;
}
export const idToEmail = id => { id = String(id || "").trim().toLowerCase(); return id.includes("@") ? id : `${id}@paltong.app`; };

// Phones on weak mobile data often drop a request before it reaches the server ("TypeError: Failed to fetch").
// Retry those automatically — but only for reads and for staff writes the server already guards against doubling
// (one-time / locked values), so a retried request can never create a second punch, advance, etc.
const RETRY_RPC = new Set(["pr_emp_view", "pr_emp_token", "pr_emp_set_hired", "pr_emp_set_sil", "pr_emp_intro_done", "pr_emp_ack", "pr_emp_ack13", "pr_emp_req13", "pr_emp_set_signature", "pr_emp_event_get", "pr_emp_event_set", "pr_emp_recv", "pr_emp_jobs", "pr_emp_notice_get", "pr_emp_equip_list", "pr_emp_warnings", "pr_emp_warn_proof", "pr_emp_breaks", "pr_emp_timecards", "pr_emp_timecard_state"]);
async function retryFetch(input, init = {}) {
  const url = typeof input === "string" ? input : input.url, method = String(init.method || "GET").toUpperCase();
  const rpc = (url.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/) || [])[1];
  const safe = method === "GET" || method === "HEAD" || (method === "POST" && RETRY_RPC.has(rpc));
  for (let i = 0; ; i++) {
    try { return await fetch(input, init); }
    catch (e) { if (!safe || i >= 2 || !(e instanceof TypeError) || init.signal?.aborted) throw e; await new Promise(r => setTimeout(r, i ? 2500 : 1000)); }
  }
}

export async function init() {
  sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: retryFetch } });
  const { data } = await sb.auth.getSession();
  return !!data.session;
}
export async function listHolidays() { const { data, error } = await sb.from("pr_holidays").select("day, kind, name").order("day"); if (error) throw error; return data || []; }
export async function saveHoliday(row) { return must(await sb.from("pr_holidays").upsert(row).select().single()); }
export async function deleteHoliday(day) { must(await sb.from("pr_holidays").delete().eq("day", day)); }
export async function signIn(id, password) {
  const { error } = await sb.auth.signInWithPassword({ email: idToEmail(id), password });
  if (error) throw new Error(error.message);
}
export async function signOut() { await sb.auth.signOut(); }
export async function changePassword(pw) { must(await sb.auth.updateUser({ password: pw })); }
export async function me() {
  const { data } = await sb.auth.getUser(); if (!data.user) return null;
  const row = must(await sb.from("staff").select("*").eq("user_id", data.user.id).maybeSingle());
  // print-only payroll login (pr_print_users.sql — Mina, manager): only the 🖨 인쇄 tab
  let printer = false; try { printer = !!must(await sb.from("pr_print_users").select("user_id").eq("user_id", data.user.id).maybeSingle()); } catch { }
  return row ? { ...row, email: data.user.email, printer } : { user_id: data.user.id, name: data.user.email, role: "staff", email: data.user.email, printer };
}

export async function getSettings() { return must(await sb.from("pr_settings").select("*").eq("id", 1).single()); }
export async function saveSettings(patch) { return must(await sb.from("pr_settings").update(patch).eq("id", 1).select().single()); }

export async function listEmployees(all = false) {
  let q = sb.from("pr_employees").select("*").order("active", { ascending: false }).order("name");
  if (!all) q = q.eq("active", true);
  return must(await q);
}
export async function saveEmployee(row) {
  return row.id ? must(await sb.from("pr_employees").update(row).eq("id", row.id).select().single())
                : must(await sb.from("pr_employees").insert(row).select().single());
}
export async function deleteEmployee(id) { must(await sb.from("pr_employees").delete().eq("id", id)); }

export async function listLedger({ employeeId, from, to, kind, unpaidOnly } = {}) {
  let q = sb.from("pr_ledger").select("*, employees:pr_employees(name)").order("biz_date", { ascending: false }).order("created_at", { ascending: false }).limit(500);
  if (employeeId) q = q.eq("employee_id", employeeId);
  if (from) q = q.gte("biz_date", from);
  if (to) q = q.lte("biz_date", to);
  if (kind) q = q.eq("kind", kind);
  if (unpaidOnly) q = q.is("payroll_id", null);
  // rows voided by the owner ("(취소 …)") are kept only as history: never shown, never counted
  return must(await q).filter(l => !(l.kind === "shortage" && !l.verified && String(l.note || "").startsWith("(취소")));
}
export async function saveLedger(row) {
  return row.id ? must(await sb.from("pr_ledger").update(row).eq("id", row.id).select().single())
                : must(await sb.from("pr_ledger").insert(row).select().single());
}
export async function deleteLedger(id) { must(await sb.from("pr_ledger").delete().eq("id", id)); }
export async function attachLedger(ids, payrollId) { if (ids.length) must(await sb.from("pr_ledger").update({ payroll_id: payrollId }).in("id", ids)); }
export async function detachLedger(payrollId) { must(await sb.from("pr_ledger").update({ payroll_id: null }).eq("payroll_id", payrollId)); }

// by period start: old second-half rows were saved as 16–31, new ones are 16–30 (saving an old draft moves its end to the 30th)
export async function getPayroll(employeeId, start) {
  return must(await sb.from("pr_payrolls").select("*").eq("employee_id", employeeId).eq("period_start", start).order("period_end", { ascending: false }).limit(1).maybeSingle());
}
export async function listPayrolls({ from, to, employeeId, status } = {}) {
  let q = sb.from("pr_payrolls").select("*, employees:pr_employees(name, position, info)").order("period_start", { ascending: false }).limit(300);
  if (from) q = q.gte("period_start", from);
  if (to) q = q.lte("period_end", to);
  if (employeeId) q = q.eq("employee_id", employeeId);
  if (status) q = q.eq("status", status);
  return must(await q);
}
/** owner: payslips the staff confirmed ("확인했어요" = signed), pay period ending between two dates */
export async function listAckedPayrolls(from, to) {
  return must(await sb.from("pr_payrolls").select("*, employees:pr_employees(name, position, info)").not("ack_at", "is", null).gte("period_end", from).lte("period_end", to).order("period_start").limit(2000));
}
export async function savePayroll(row) {
  return row.id ? must(await sb.from("pr_payrolls").update(row).eq("id", row.id).select().single())
                : must(await sb.from("pr_payrolls").insert(row).select().single());
}
export async function deletePayroll(id) { must(await sb.from("pr_payrolls").delete().eq("id", id)); }

// ---------- 직원 본인 보기 (번호 + PIN, 로그인 계정 없이) ----------
// 관리자 미리보기 (owner 2026-11-14): 직원 화면을 읽기 전용으로 — 버튼은 PIN 오류로 실패
let PREVIEW = null;
export function setPreview(id) { PREVIEW = id || null; }
export async function admEmpView(id) { return must(await sb.rpc("pr_adm_emp_view", { p_emp: id })); }
export async function empView(no, pin) { if (PREVIEW) return admEmpView(PREVIEW); return must(await sb.rpc("pr_emp_view", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empAck(no, pin, start) { return must(await sb.rpc("pr_emp_ack", { p_no: String(no).trim(), p_pin: String(pin), p_period_start: start })); }
export async function empSetPin(no, oldPin, newPin) { return must(await sb.rpc("pr_emp_set_pin", { p_no: String(no).trim(), p_old: String(oldPin), p_new: String(newPin) })); }
// 💳 받는 방법 (supabase/pr_recv_pref.sql, owner 2026-12-01): pay / th13 = {via, split, rest}
export async function empSetRecv(no, pin, pay, th13, gcash, maya) { return must(await sb.rpc("pr_emp_set_recv", { p_no: String(no).trim(), p_pin: String(pin), p_pay: pay, p_13: th13, p_gcash: gcash || null, p_maya: maya || null })); }
export async function empUpdateInfo(no, pin, info, birthday) { return must(await sb.rpc("pr_emp_update_info", { p_no: String(no).trim(), p_pin: String(pin), p_info: info, p_birthday: birthday })); }
export async function resetEmpPin(id) { must(await sb.rpc("pr_emp_reset_pin", { p_id: id })); }

// ---------- 캐시북 현금 부족 (중간마감·마감) → 확인 필요 목록 ----------
export async function listCashIssues() { return must(await sb.from("pr_cash_issues").select("*").order("biz_date", { ascending: false }).order("created_at", { ascending: false }).limit(200)); }
export async function assignCashIssue(id, employeeId) { return must(await sb.rpc("pr_cash_issue_assign", { p_issue: id, p_employee: employeeId })); }
export async function dismissCashIssue(id, note) { return must(await sb.from("pr_cash_issues").update({ status: "dismissed", resolved_note: note || null }).eq("id", id).select().single()); }

// ---------- 캐시북 근무 스케줄 (shifts) 불러오기 ----------
// 주방·라이더 등 캐시북 로그인이 없는 직원은 pr_plan (관리자 입력) — 같은 사람·같은 날이면 pr_plan이 우선
export async function cashbookShifts(from, to) {
  const [cb, pl] = await Promise.all([
    sb.from("shifts").select("day, staff_name, shift").gte("day", from).lte("day", to),
    sb.from("pr_plan").select("day, shift, pr_employees(name)").gte("day", from).lte("day", to)]);
  const plan = must(pl).filter(r => r.shift && r.pr_employees).map(r => ({ day: r.day, staff_name: r.pr_employees.name, shift: r.shift }));
  const key = r => String(r.staff_name || "").trim().toLowerCase() + "|" + r.day, has = new Set(plan.map(key));
  return plan.concat(must(cb).filter(r => !has.has(key(r))));
}

// 승인된 "휴무" 신청 (사장님 11/6: 신청 휴무는 Off(R)로 따로 표시) — 관리자만 읽힘(RLS), 아니면 빈 목록
// approved monthly paid vacation (MPV, contract §3.2) — stored as 'sil' in the plan, shown as MPV (owner 11/17)
export async function reqMpvDays(from, to, employeeId) {
  let q = sb.from("pr_sil_req").select("day, employee_id, pr_employees(name)").eq("status", "approved").eq("kind", "mpv").gte("day", from).lte("day", to);
  if (employeeId) q = q.eq("employee_id", employeeId);
  const r = await q; if (r.error) return [];
  return (r.data || []).filter(x => x.pr_employees).map(x => String(x.pr_employees.name).trim().toLowerCase() + "|" + x.day);
}
export async function suspDays(from, to) {   // approved day-off rows written by pr_suspend_apply(_days) = 정직
  const r = await sb.from("pr_sil_req").select("day, pr_employees(name)").eq("status", "approved").eq("note", "pr_suspend").gte("day", from).lte("day", to);
  if (r.error) return [];
  return (r.data || []).filter(x => x.pr_employees).map(x => String(x.pr_employees.name).trim().toLowerCase() + "|" + x.day);
}
export async function reqOffDays(from, to) {
  const r = await sb.from("pr_sil_req").select("day, pr_employees(name)").eq("status", "approved").eq("kind", "off").gte("day", from).lte("day", to);
  if (r.error) return [];
  return (r.data || []).filter(x => x.pr_employees).map(x => String(x.pr_employees.name).trim().toLowerCase() + "|" + x.day);
}

// ---------- 13th-month pay ----------
export async function listThirteenth(year) { return must(await sb.from("pr_thirteenth").select("*").eq("year", year)); }
export async function saveThirteenth(row) {
  return must(await sb.from("pr_thirteenth").upsert(row, { onConflict: "employee_id,year" }).select().single());
}
// 13th month paid in parts (supabase/pr_13_part.sql, owner 2026-11-20): earlier partial payments, final pr_thirteenth = the rest
export async function list13Part(year) { return must(await sb.from("pr_13_part").select("*").eq("year", year).order("paid_on")); }
export async function save13Part(row) { return must(await sb.from("pr_13_part").insert(row).select().single()); }
export async function delete13Part(id) { must(await sb.from("pr_13_part").delete().eq("id", id)); }
export async function empAck13(no, pin, year, amount) { return must(await sb.rpc("pr_emp_ack13", { p_no: String(no).trim(), p_pin: String(pin), p_year: year, p_amount: amount })); }
export async function empReq13(no, pin, year, amount, ok, note) { return must(await sb.rpc("pr_emp_req13", { p_no: String(no).trim(), p_pin: String(pin), p_year: year, p_amount: amount, p_ok: !!ok, p_note: note || null })); }
export async function empDays13(no, pin, year) { return must(await sb.rpc("pr_emp_days13", { p_no: String(no).trim(), p_pin: String(pin), p_year: year })); }
export async function empDate13(no, pin, year, day) { return must(await sb.rpc("pr_emp_date13", { p_no: String(no).trim(), p_pin: String(pin), p_year: year, p_date: day })); }
// 13th month after mid-December (supabase/pr_13_after_mid_dec.sql): staff ask for an earlier date with a reason → owner decides
export async function empEarly13(no, pin, year, day, reason, amount = null) { return must(await sb.rpc("pr_emp_early13", { p_no: String(no).trim(), p_pin: String(pin), p_year: year, p_date: day, p_reason: reason, p_amount: amount })); }
export async function early13Decide(empId, year, ok) { return must(await sb.rpc("pr_13_early_decide", { p_emp: empId, p_year: year, p_ok: !!ok })); }
// "받으셨나요?" (supabase/pr_recv.sql): staff confirm received pay → owner approves → paid + cash book
export async function empRecv(no, pin, kind, key, via) { return must(await sb.rpc("pr_emp_recv", { p_no: String(no).trim(), p_pin: String(pin), p_kind: kind, p_key: String(key), p_via: via || null })); }
export async function recvList() { return must(await sb.rpc("pr_recv_list")); }
export async function recvDecide(id, ok) { return must(await sb.rpc("pr_recv_decide", { p_id: id, p_ok: !!ok })); }
export async function recv13Back(empId, year) { return must(await sb.rpc("pr_recv13_back", { p_emp: empId, p_year: year })); }
export async function listAck13(year) { return must(await sb.from("pr_13_ack").select("*").eq("year", year)); }
export async function empCoe(no, pin, purpose, salary) { return must(await sb.rpc("pr_emp_coe", { p_no: String(no).trim(), p_pin: String(pin), p_purpose: purpose, p_salary: !!salary })); }
export async function coeIssue(empId, purpose, salary) { return must(await sb.rpc("pr_coe_issue", { p_emp: empId, p_purpose: purpose, p_salary: !!salary })); }
export async function empSetHired(no, pin, date) { return must(await sb.rpc("pr_emp_set_hired", { p_no: String(no).trim(), p_pin: String(pin), p_date: date })); }
export async function empSetSil(no, pin, used) { return must(await sb.rpc("pr_emp_set_sil", { p_no: String(no).trim(), p_pin: String(pin), p_used: used })); }
export async function empSetSilLeft(no, pin, left) { return must(await sb.rpc("pr_emp_set_sil_left", { p_no: String(no).trim(), p_pin: String(pin), p_left: left })); }
export async function empToken(no, pin) { return must(await sb.rpc("pr_emp_token", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empLogout(no, token) { return must(await sb.rpc("pr_emp_logout", { p_no: String(no).trim(), p_token: String(token) })); }
export async function empIntroDone(no, pin) { return must(await sb.rpc("pr_emp_intro_done", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empEquipList(no, pin) { return must(await sb.rpc("pr_emp_equip_list", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empEquipAct(no, pin, act, id, x = {}) { return must(await sb.rpc("pr_emp_equip_act", { p_no: String(no).trim(), p_pin: String(pin), p_act: act, p_id: id || null, p_cat: x.cat || null, p_item: x.item || null, p_date: x.date || null, p_cost: x.cost ?? null })); }
export async function empEquipCb(no, pin, entry, ans, issue) { return must(await sb.rpc("pr_emp_equip_cb", { p_no: String(no).trim(), p_pin: String(pin), p_entry: entry, p_ans: ans, p_issue: issue || null })); }
export async function equipAdmin() { return must(await sb.rpc("pr_equip_admin")); }
export async function equipWaive(id, note) { return must(await sb.rpc("pr_equip_waive", { p_id: id, p_note: note || null })); }
export async function empQuestionGet(no, pin) { return must(await sb.rpc("pr_emp_question_get", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empQuestionAnswer(no, pin, id, choice, reason) { return must(await sb.rpc("pr_emp_question_answer", { p_no: String(no).trim(), p_pin: String(pin), p_id: id, p_choice: choice, p_reason: reason || null })); }
export async function empNoticeGet(no, pin) { return must(await sb.rpc("pr_emp_notice_get", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empNewsSeen(no, pin, id) { return must(await sb.rpc("pr_emp_news_seen", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empNewsAck(no, pin, ids) { return must(await sb.rpc("pr_emp_news_ack", { p_no: String(no).trim(), p_pin: String(pin), p_ids: ids })); }
export async function empNoticeAnswer(no, pin, id, agree, text) { return must(await sb.rpc("pr_emp_notice_answer", { p_no: String(no).trim(), p_pin: String(pin), p_notice: id, p_agree: !!agree, p_text: text || null })); }
export async function noticeDocs(empId, id, on) { return must(await sb.rpc("pr_notice_docs", { p_emp: empId, p_notice: id, p_on: !!on })); }
export async function listNoticeAcks(id) { return must(await sb.from("pr_notice_ack").select("*").eq("notice_id", id)); }
export async function empSetSignature(no, pin, image) { return must(await sb.rpc("pr_emp_set_signature", { p_no: String(no).trim(), p_pin: String(pin), p_image: image })); }
export async function empAdvance(no, pin, amount, reason, via) { return must(await sb.rpc("pr_emp_advance", { p_no: String(no).trim(), p_pin: String(pin), p_amount: amount, p_reason: reason || null, p_via: via })); }
export async function listSignatures() { return Object.fromEntries(must(await sb.from("pr_signatures").select("employee_id, image, signed_at")).map(x => [x.employee_id, x])); }
export async function resetSignature(id) { must(await sb.from("pr_signatures").delete().eq("employee_id", id)); }
// 직원 서류 (pr_docs.sql) — 목록엔 파일 내용 빼고, 열 때만 가져옴
export async function listDocs(empId) { return must(await sb.from("pr_docs").select("id, title, file_name, mime, size, created_at").eq("employee_id", empId).order("created_at", { ascending: false })); }
export async function getDoc(id) { return must(await sb.from("pr_docs").select("id, title, file_name, mime, data").eq("id", id).single()); }
export async function addDoc(row) { return must(await sb.from("pr_docs").insert(row).select("id").single()); }
export async function deleteDoc(id) { must(await sb.from("pr_docs").delete().eq("id", id)); }
export async function bdayList() { return must(await sb.rpc("pr_bday_list")); }
export async function empSilRequest(no, pin, days, reason) { return must(await sb.rpc("pr_emp_sil_request", { p_no: String(no).trim(), p_pin: String(pin), p_days: days, p_reason: reason || null })); }
export async function empSilCancel(no, pin, id) { return must(await sb.rpc("pr_emp_sil_cancel", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empLeaveRequest(no, pin, kind, from, to, reason) { return must(await sb.rpc("pr_emp_leave_request", { p_no: String(no).trim(), p_pin: String(pin), p_kind: kind, p_from: from, p_to: to, p_reason: reason || null })); }
export async function empLeaveCancel(no, pin, grp) { return must(await sb.rpc("pr_emp_leave_cancel", { p_no: String(no).trim(), p_pin: String(pin), p_grp: grp })); }
export async function leaveDecide(grp, ok, note) { return must(await sb.rpc("pr_leave_decide", { p_grp: grp, p_ok: ok, p_note: note || null })); }
export async function pushInfo() { return must(await sb.rpc("pr_push_info")); }
export async function pushSubscribe(endpoint, p256dh, auth, label) { return must(await sb.rpc("pr_push_subscribe", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_label: label })); }
export async function pushUnsubscribe(endpoint) { return must(await sb.rpc("pr_push_unsubscribe", { p_endpoint: endpoint })); }
export async function pushTest() { return must(await sb.rpc("pr_push_test")); }
export async function hallCalls() { return must(await sb.rpc("pr_hall_call_list")); }
export async function hallCallAnswer(id, ok) { return must(await sb.rpc("pr_hall_call_answer", { p_id: id, p_ok: ok })); }
export async function pendingCounts() { return must(await sb.rpc("pr_pending_counts")); }
export async function silReqList() { return must(await sb.rpc("pr_sil_req_list", { p_days: 30 })); }
export async function silDecide(id, ok, note) { return must(await sb.rpc("pr_sil_decide", { p_id: id, p_ok: ok, p_note: note || null })); }
export async function silAll(year) { return must(await sb.rpc("pr_sil_all", { p_year: year })); }
export async function saveSil(row) { return must(await sb.from("pr_sil").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "employee_id,year" }).select().single()); }
export async function deleteThirteenth(id) { must(await sb.from("pr_thirteenth").delete().eq("id", id)); }
export async function listPayrollsYear(year) {
  return must(await sb.from("pr_payrolls").select("employee_id, period_start, period_end, status, shared_at, result").gte("period_start", `${year}-01-01`).lte("period_start", `${year}-12-31`).limit(2000));
}

// ---------- 출퇴근 (직원이 앱에서 버튼 · 앱 기록이 근태 기준) ----------
// ☕ break start / end + customer-time check (supabase/pr_breaks.sql, owner 2026-11-26)
export async function empBreak(no, pin, act, force = false) { if (PREVIEW) return { ok: false, err: "preview" }; return must(await sb.rpc("pr_emp_break", { p_no: String(no).trim(), p_pin: String(pin), p_act: act, p_force: !!force })); }
export async function empBreaks(no, pin) { if (PREVIEW) return { ok: true, open: null, breaks: [], days: [] }; return must(await sb.rpc("pr_emp_breaks", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function breakAdmin(days = 14) { return must(await sb.rpc("pr_break_admin", { p_days: days })); }
export async function punch(no, pin, kind, reason = null, loc = null) { return must(await sb.rpc("pr_punch3", { p_no: String(no).trim(), p_pin: String(pin), p_kind: kind, p_reason: reason, p_lat: loc?.lat ?? null, p_lng: loc?.lng ?? null })); }
// ---------- 연말 특근 신청 (12/31 · 1/1, 근무 원함 / 휴무 원함 → 스케줄 자동 반영) ----------
export async function empEventGet(no, pin, event) { return must(await sb.rpc("pr_emp_event_get", { p_no: String(no).trim(), p_pin: String(pin), p_event: event })); }
export async function empEventSet(no, pin, event, day, choice) { return must(await sb.rpc("pr_emp_event_set", { p_no: String(no).trim(), p_pin: String(pin), p_event: event, p_day: day, p_choice: choice })); }
export async function listEventResp(event) { return must(await sb.from("pr_event_resp").select("day, choice, slot, updated_at, employee_id").eq("event", event)); }
export async function empJobs(no, pin) { return must(await sb.rpc("pr_emp_jobs", { p_no: String(no).trim(), p_pin: String(pin) })); }   // rider: deliveries / errands from the order app (pr_letters_auto.sql)
export async function mentionAck(no, pin, id, ok) { return must(await sb.rpc("pr_mention_ack", { p_no: String(no).trim(), p_pin: String(pin), p_punch: id, p_ok: ok })); }
export async function registerStoreIp() { return must(await sb.rpc("pr_store_ip_register")); }
/** owner: punches outside the schedule (pending first, then decided in the last `days` days) */
export async function listPunchReview(days = 30) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  return must(await sb.from("pr_punches").select("*, employees:pr_employees!pr_punches_employee_id_fkey(name, position, info), other:pr_employees!pr_punches_other_emp_fkey(name)").neq("status", "void").or("status.neq.ok,mode.not.is.null").gte("punched_at", since).order("punched_at", { ascending: false }));
}
export async function decidePunch(id, status) {
  const { data: u } = await sb.auth.getUser();
  return must(await sb.from("pr_punches").update({ status, decided_at: new Date().toISOString(), decided_by: u?.user?.id || null }).eq("id", id).select().single());
}
/** owner 2026-11-18: early clock-out because of sickness → approved, not an attendance problem (birthday incentive etc.);
 *  pay still runs to the actual clock-out */
export async function excusePunch(id) {
  const { data: u } = await sb.auth.getUser();
  return must(await sb.from("pr_punches").update({ status: "approved", mode: "sick", decided_at: new Date().toISOString(), decided_by: u?.user?.id || null }).eq("id", id).select().single());
}
/** owner: every explanation letter / confirmation (punch with a reason) between two Manila dates */
export async function listLetters(from, to) {
  const s = new Date(from + "T00:00:00+08:00").toISOString(), e = new Date(to + "T23:59:59.999+08:00").toISOString();
  return must(await sb.from("pr_punches").select("*, employees:pr_employees!pr_punches_employee_id_fkey(name, position, info), other:pr_employees!pr_punches_other_emp_fkey(name)").neq("status", "void").not("reason", "is", null).gte("punched_at", s).lte("punched_at", e).order("punched_at").limit(2000));
}
/** owner: punches for a period (+ next-morning punches so an overnight shift's OUT is included) */
export async function listPunches(employeeId, from, to) {
  const a = new Date(from + "T00:00:00"), b = new Date(to + "T00:00:00"); b.setHours(b.getHours() + 36);
  return must(await sb.from("pr_punches").select("*").eq("employee_id", employeeId).neq("status", "void").gte("punched_at", a.toISOString()).lt("punched_at", b.toISOString()).order("punched_at"));
}
export async function addPunch(row) { return must(await sb.from("pr_punches").insert({ ...row, source: "admin" }).select().single()); }
export async function deletePunch(id) { must(await sb.from("pr_punches").delete().eq("id", id)); }
/** cash book sales per day (for the contract §6 highest-sales-day bonus) */
export async function cashbookSalesByDay(from, to) {
  const rows = must(await sb.from("entries").select("biz_date, amount").eq("kind", "sale").gte("biz_date", from).lte("biz_date", to));
  const by = {}; for (const r of rows) by[r.biz_date] = (by[r.biz_date] || 0) + (+r.amount || 0); return by;
}
/** owner: everyone's punches for a period (+36h for overnight outs) */
export async function listPunchesAll(from, to) {
  const a = new Date(from + "T00:00:00"), b = new Date(to + "T00:00:00"); b.setHours(b.getHours() + 36);
  return must(await sb.from("pr_punches").select("*").neq("status", "void").gte("punched_at", a.toISOString()).lt("punched_at", b.toISOString()).order("punched_at"));
}
export async function updatePunch(id, patch) { return must(await sb.from("pr_punches").update({ ...patch, source: "admin" }).eq("id", id).select().single()); }
// 🔁 교대 확인 차이 (pr_cash_handover.sql) — 직원 답하기 / 사장님 결정·지정
export async function empCashList(no, pin) { return must(await sb.rpc("pr_emp_cash_list", { p_no: String(no).trim(), p_pin: String(pin) })) || []; }
export async function empCashAnswer(no, pin, id, choice, reason) { return must(await sb.rpc("pr_emp_cash_answer", { p_no: String(no).trim(), p_pin: String(pin), p_issue: id, p_choice: choice, p_reason: reason || null })); }
export async function ownerDecideCash(id, decision, note) { return must(await sb.rpc("pr_cash_owner_decide", { p_issue: id, p_decision: decision, p_note: note || null })); }
export async function handoverAssign(id, employeeId) { return must(await sb.rpc("pr_cash_handover_assign", { p_issue: id, p_employee: employeeId })); }
// 결석 알리기 (owner 2026-11-17): proof → 확인서 (owner approves, paid) · none → 사유서 (unexcused)
export async function empAbsence(no, pin, day, kind, note, proof, certFrom, certTo) { return must(await sb.rpc("pr_emp_absence", { p_no: String(no).trim(), p_pin: String(pin), p_day: day, p_kind: kind, p_note: note || null, p_proof: proof || [], ...(certFrom && certTo ? { p_cert_from: certFrom, p_cert_to: certTo } : {}) })); }
export async function empPaternity(no, pin, from, to, note, proof) { return must(await sb.rpc("pr_emp_paternity", { p_no: String(no).trim(), p_pin: String(pin), p_from: from, p_to: to, p_note: note || null, p_proof: proof || [] })); }   // 🍼 pr_paternity.sql
export async function empAbsenceCancel(no, pin, id) { return must(await sb.rpc("pr_emp_absence_cancel", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empAbsences(no, pin) { if (PREVIEW) return { ok: true, rows: await listAbsences({ employeeId: PREVIEW, from: new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10) }) }; return must(await sb.rpc("pr_emp_absences", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function listAbsences({ from, to, employeeId, withProof = false } = {}) {
  let q = sb.from("pr_absences").select(withProof ? "*, employees:pr_employees(name, position, info)" : "id, employee_id, day, plan_shift, kind, grp, note, status, cert_from, cert_to, proof_at, decided_at, decided_note, created_at, employees:pr_employees(name, position, info)").neq("status", "void").order("day", { ascending: false });
  if (from) q = q.gte("day", from); if (to) q = q.lte("day", to); if (employeeId) q = q.eq("employee_id", employeeId);
  return must(await q);
}
export async function absenceDecide(id, ok, note) { return must(await sb.rpc("pr_absence_decide", { p_id: id, p_ok: !!ok, p_note: note || null })); }
// ⚠️ 경고 (owner 2026-11-21): owner registers → staff confirms (signature) + explains within 5 days → print
export async function listWarnings({ employeeId, withProof = false, withVoid = false } = {}) {
  let q = sb.from("pr_warnings_v").select(withProof ? "*" : "id, kind, employee_id, day, cat, detail, order_no, action, verbal_on, counted, issued_at, ack_at, explain, explain_at, refused_at, refused_note, status, void_note, created_at, grp, win_from, step, explain_by").order("day", { ascending: false }).order("created_at", { ascending: false });
  if (!withVoid) q = q.eq("status", "active"); if (employeeId) q = q.eq("employee_id", employeeId);
  return must(await q);
}
export async function warnProof(id) { const r = must(await sb.from("pr_warnings").select("proof").eq("id", id).maybeSingle()); return r?.proof || []; }
export async function warnAdd(w) { return must(await sb.rpc("pr_warn_add", { p_emp: w.employee_id, p_day: w.day, p_cat: w.cat, p_detail: w.detail, p_order: w.order_no || null, p_action: w.action || null, p_verbal: w.verbal_on || null, p_counted: w.counted !== false, p_proof: w.proof || [], p_kind: w.kind || "warning" })); }
export async function warnProofSet(id, proof) { return must(await sb.rpc("pr_warn_proof_set", { p_id: id, p_proof: proof || [] })); }
export async function warnSet(id, op, note) { return must(await sb.rpc("pr_warn_set", { p_id: id, p_op: op, p_note: note || null })); }
export async function empWarnings(no, pin) { if (PREVIEW) return { ok: true, rows: (await listWarnings({ employeeId: PREVIEW })).map(w => ({ ...w, proof_n: null })) }; return must(await sb.rpc("pr_emp_warnings", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empIrItemsSave(no, pin, id, answers, final) { return must(await sb.rpc("pr_emp_ir_items_save", { p_no: String(no).trim(), p_pin: String(pin), p_id: id, p_answers: answers, p_final: !!final })); }
export async function empIrWaive(no, pin, id) { return must(await sb.rpc("pr_emp_ir_waive", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empIrItemsLoad(no, pin, id) { return must(await sb.rpc("pr_emp_ir_items_load", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empWarnProof(no, pin, id) { if (PREVIEW) return { ok: true, proof: await warnProof(id) }; return must(await sb.rpc("pr_emp_warn_proof", { p_no: String(no).trim(), p_pin: String(pin), p_id: id })); }
export async function empWarnAck(no, pin, id, explain) { return must(await sb.rpc("pr_emp_warn_ack", { p_no: String(no).trim(), p_pin: String(pin), p_id: id, p_explain: explain || null })); }
// 📲 staff push on this phone (owner 11/23)
export async function empPushStatus(no, pin, endpoint) { return must(await sb.rpc("pr_emp_push_status", { p_no: String(no).trim(), p_pin: String(pin), p_endpoint: endpoint || null })); }
export async function empPushSubscribe(no, pin, endpoint, p256dh, auth, label) { return must(await sb.rpc("pr_emp_push_subscribe", { p_no: String(no).trim(), p_pin: String(pin), p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_label: label })); }

// ---------- 타임카드 사진 → Claude 확인 → 자동 확정 (supabase/pr_timecards.sql, owner 2026-11-30) ----------
export async function listTimecards(start) { return must(await sb.from("pr_timecards").select("id, employee_id, period_start, status, check_note, checked_at, uploaded_at, src").eq("period_start", start)); }
export async function timecardPhotos(employeeId, start) { const r = must(await sb.from("pr_timecards").select("photos").eq("employee_id", employeeId).eq("period_start", start).maybeSingle()); return r?.photos || []; }
export async function saveTimecard(employeeId, start, photos, appDays) {
  return must(await sb.from("pr_timecards").upsert({ employee_id: employeeId, period_start: start, photos, app_days: appDays, src: "owner" }, { onConflict: "employee_id,period_start" }).select("id, employee_id, period_start, status, check_note, checked_at, uploaded_at, src").single());
}
export async function deleteTimecard(employeeId, start) { must(await sb.from("pr_timecards").delete().eq("employee_id", employeeId).eq("period_start", start)); }
export async function okTimecards(starts) { return must(await sb.from("pr_timecards").select("employee_id, period_start, status").in("period_start", starts)); }
export async function empTimecards(no, pin, start) { if (PREVIEW) return { ok: true, photos: [] }; return must(await sb.rpc("pr_emp_timecards", { p_no: String(no).trim(), p_pin: String(pin), p_start: start })); }
// 💱 잔돈 교환 확인 (2026-11-30)
export async function empExchanges(no, pin) { if (PREVIEW) return { ok: true, rows: [] }; return must(await sb.rpc("pr_emp_exchanges", { p_no: String(no).trim(), p_pin: String(pin) })); }
export async function empExchangeAnswer(no, pin, id, amount, none) { return must(await sb.rpc("pr_emp_exchange_answer", { p_no: String(no).trim(), p_pin: String(pin), p_id: id, p_amount: amount, p_none: !!none })); }
// staff upload their own time card (supabase/pr_timecard_staff.sql, owner 2026-12-01)
export async function empTimecardUp(no, pin, start, photos) { if (PREVIEW) return { ok: false, err: "preview" }; return must(await sb.rpc("pr_emp_timecard_up", { p_no: String(no).trim(), p_pin: String(pin), p_start: start, p_photos: photos })); }
export async function empTimecardState(no, pin, starts) { if (PREVIEW) return { ok: true, rows: [] }; return must(await sb.rpc("pr_emp_timecard_state", { p_no: String(no).trim(), p_pin: String(pin), p_starts: starts })); }
