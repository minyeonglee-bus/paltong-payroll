import * as db from "./data.js";
import { applyHolidays, computePayroll, shiftHours, paperOt, pairPunches, SHIFTS, SHIFT_LABEL, isPreset, parseShift, DAY_TYPES, dayTypesFor, periodOf, periodForDate, datesBetween, fmtDate, addDays, isNightShift, carriesOver, paidDays, paidShift, payDayOf, dayBreak, MONTHLY_FACTOR } from "./payroll-calc.js";

/* ---------- i18n ---------- */
const I18N = {
  ko: {
    ackBtn: "확인했어요", ackFirst: "먼저 명세서를 열어 확인해 주세요", ackQ: "명세서 내용(근무 시간·금액·공제)을 확인했나요?", ackDone: "확인함 ✓ {d}", ackPill: "직원 확인 ✓", ackWait: "직원 확인 전",
    myFinal: "이번 급여 (확정)", myFinalOpen: "명세서 보기", cardCol: "타임카드",
    share: "확정 · 직원 공개", unshare: "확정 취소", sharedPill: "확정", sharedStaff: "확정 · 지급 예정", shareHelp: "확정하면 금액이 고정되고 직원 본인 화면에 명세서가 그대로 보여요",
    emp_full: "성명 (명세서용 풀네임)", emp_fullHelp: "급여명세서에 이 이름이 나와요. 비우면 위 이름", emp_resigned: "퇴사일", emp_resignedHelp: "넣으면 급여·스케줄 목록에서 빠져요. 직원 로그인은 13th month 지급일 + 7일까지 열려 있다가 막혀요", resign13: "퇴사 정산 · 13th month", resign13Help: "퇴사한 해의 기본급 ÷ 12. 퇴사일로부터 30일 안에 지급 (DOLE LA 06-20)", resignDue: "지급 기한 {d}", accessUntil: "직원 로그인 {d}까지", accessOpen: "13th month 지급 후 7일 뒤 로그인 막힘", pinClosed: "퇴사 처리돼서 더 이상 로그인할 수 없어요", punchResigned: "퇴사일 이후에는 출퇴근을 찍을 수 없어요", resignedTag: "퇴사 {d}",
    app: "Paltong 급여", login: "로그인", id: "아이디", pw: "비밀번호", logout: "로그아웃", changePw: "비밀번호 변경", newPw: "새 비밀번호 (6자 이상)",
    tab_pay: "급여 계산", tab_sched: "스케줄", tab_emp: "직원", tab_ledger: "가불·부족분·보너스", tab_hist: "급여 내역", tab_13: "13월급", tab_set: "설정",
    y13: "연도", y13help: "13월급 = 그 해 받은 기본급 합계 ÷ 12 (1년 미만은 받은 만큼만 = 자동 비례) · 12월 24일까지 지급. 기본급엔 초과근무·공휴일 가산·정비비·보너스가 안 들어가요. 앱에 저장된 급여(지급됨 + 작성중)를 더하고, 앱 쓰기 전 기본급은 직원 탭에서 손으로 넣어요.",
    c13_basicApp: "앱 기본급", c13_basicBefore: "앱 이전", c13_total: "기본급 합계", c13_periods: "기간 수", c13_amount: "13월급 (÷12)", c13_avg: "월평균 (1년↑)", c13_proj: "연말 예상", c13_status: "지급", c13_pay: "지급 기록", c13_paid: "지급됨", c13_unpaid: "미지급", c13_unpay: "지급 취소",
    c13_projHelp: "입사일 기준 (12월 24일에 1년 이상?) — 1년 미만은 ÷12, 1년 이상은 월평균 = 앱 기본급 ÷ 기간 수 × 2. 기간 수 = 올해 앱에 저장된 반월 급여(1–15일·16–말일) 개수, 작성중 포함. 연말 예상 = 1년 미만: 남은 반월을 평균으로 채워 ÷12 / 1년 이상: 월평균 (참고용)", c13_noHire: "입사일 없음 → 직원 탭에서 입력", c13_total_row: "합계", c13_draftNote: "작성중 급여 포함",
    emp_before: "앱 이전 올해 기본급 (13월급용)", emp_beforeHelp: "앱 쓰기 전 올해 1월~9월에 받은 기본급 합계 (초과·수당 제외). 모르면 0",
    sil_title: "유급휴가 (SIL)", lv_title: "휴가 신청", lv_help: "종류를 고르고 시작일~끝일을 정하면 한 번에 신청돼요 (최대 14일). 7일 이상 남은 날을 4일 이하로 신청하면 바로 승인돼서 스케줄에 들어가요. 7일이 안 남았거나 5일 이상이면 사장님이 승인해요. ⛔ 평일에 쉬면 스케줄에 빈자리가 생기는 날은 자동으로 반려돼요. 금·토는 10일 전에 신청하면 허용되고, 10일이 안 남았으면 사유를 적어야 하고 사장님이 승인해요.", lv_needReason: "{d}은(는) 금·토인데 10일이 안 남아서 사유를 꼭 적어야 해요. 사유를 적고 다시 보내면 사장님이 승인해요.", lv_gap: "⛔ 자동 반려: {d}에 쉬면 스케줄에 빈자리가 생겨요. 다른 날로 신청해 주세요.", lv_kind: "종류", lv_off: "1 Day off", lv_sil: "SIL", lv_mpv: "Monthly paid vacation", lv_offS: "휴무 (무급)", lv_off7: "Day off는 7일 전까지만 신청할 수 있어요 ({d}부터)", pend_title: "🔔 승인 대기", push_ask: "📲 신청·승인 알림을 이 폰으로 받기", push_on: "푸시 켜기", push_later: "나중에", push_done: "✅ 푸시 알림을 켰어요 — 테스트 알림을 보냈어요", push_ios: "아이폰은 먼저 공유 → '홈 화면에 추가' 후, 홈 화면 아이콘으로 열어서 눌러 주세요", push_unsup: "이 브라우저는 푸시 알림을 지원하지 않아요 (안드로이드는 Chrome)", push_denied: "알림이 차단돼 있어요 → 브라우저 설정 → 사이트 설정 → 알림 → 허용", push_menu: "🔔 푸시 알림", push_state_on: "이 기기: 받는 중 ✅", push_state_off: "이 기기: 안 받음", push_test: "테스트 보내기", push_off: "이 기기 끄기", push_devices: "등록된 기기 {n}대", pend_leave: "휴가 {n}", pend_punch: "출퇴근 사유 {n}", pend_cash: "현금 부족 {n}", lv_silS: "유급휴가 · 남은 {n}일", lv_mpvS: "개근 휴가 · {n}일", k_lv_off: "휴무", k_lv_sil: "SIL", k_lv_mpv: "개근 휴가", lv_from: "시작일", lv_to: "끝일 (하루면 비워두기)", lv_days: "{n}일 · {d}", lv_q: "{k} · {d} ({n}일)을 신청할까요? {w}", lv_qAuto: "바로 승인돼서 스케줄에 들어가요.", lv_qShort: "7일이 안 남아서 사장님 승인 후 확정돼요.", lv_qLong: "5일 이상이라 사장님 승인 후 확정돼요.", lv_auto: "✅ 승인됐어요 · 스케줄에 반영했어요", lv_manual: "신청했어요 · 사장님 승인 대기", lv_pickKind: "종류를 골라 주세요", lv_max: "한 번에 14일까지 신청할 수 있어요", lv_order: "끝일이 시작일보다 빨라요", lv_noMpv: "{m}에 쓸 개근 휴가가 없어요 (사용 가능 {n}일)", lv_alreadyOff: "{d}: 이미 휴무예요", lv_locked: "{d}: 스케줄이 확정된 날이에요. 관리자에게 문의하세요.", lv_warn: "⚠️ 스케줄 규칙", mpv_title: "월 개근 휴가 (계약서 3.2조)", mpv_help: "그 달에 무단결근·지각·조퇴가 하나도 없으면 다음 달에 유급휴가 1일이 자동으로 생겨요 (SIL·병가·경조사로 쉰 날은 괜찮아요 · 조퇴는 2027년부터). 원하는 날 신청해서 쓰고, 안 쓰면 다음 달로 넘어가요. 12월 31일이 지나면 남은 건 없어지고 돈으로 바꿀 수 없어요 (2026년에 생긴 건 다음 달 말일까지). 그 달 급여 두 번이 확정되면 판정돼요.", mpv_row: "{m} 개근 → {c} 사용", mpv_st_counting: "이번 달 진행 중", mpv_st_waiting: "급여 확정 후 판정", mpv_st_none: "개근 아님", mpv_st_available: "사용 가능 1일 · {e}까지", mpv_st_pending: "신청 대기 중", mpv_st_used: "사용함 {d}", mpv_st_expired: "기한 지남", mpv_col: "개근 휴가", intro_rewatch: "앱 설명 영상 다시 보기", intro_sub: "앱 사용 설명 영상이에요. 끝까지 보고 확인을 눌러야 다음으로 넘어가요.", intro_err: "영상을 불러올 수 없어요. 인터넷 연결을 확인하고 다시 열어 주세요.", sig_contract: "계약서에 한 사인과 똑같이 해 주세요.", sig_previewQ: "계약서 사인과 똑같나요? 저장하면 바꿀 수 없어요.", bd_title: "🎂 생일 인센티브 (자동)", bd_help: "생일 전 3개월 동안 지각·조퇴·결근이 없으면 생일 날짜로 ₱{a} 보너스가 자동으로 들어가요 (생일이 있는 컷오프 급여에 포함). 생일 당일에 판정하고, 결과와 이유가 여기 남아요. 생일은 직원 정보에서 넣거나 직원이 내 정보에서 넣어요.", bd_paid: "지급 ₱{a}", bd_denied: "미지급", bd_norec: "기록 부족 (직접 확인)", bd_ok: "예정 · 지금까지 문제 없음", bd_bad: "예정 · 문제 있음", bd_none: "생일이 입력된 직원이 없어요", bd_missing: "생일 미입력: {n}", sig_title: "최초로 사인 해 주세요", sr_title: "유급휴가 신청", sr_help: "쉬고 싶은 날을 고르고 신청하면 관리자가 승인해요. 승인되면 스케줄에 SIL로 들어가고 그날은 유급이에요. 내일부터 신청할 수 있어요.", sr_day: "날짜", sr_reason: "사유 (선택)", sr_send: "SIL 신청", sr_q: "{d} — {n}일 신청할까요? 관리자 승인 후 확정돼요.", sr_done: "신청했어요 · 관리자 승인 대기", sr_left: "신청 가능 {n}일", sr_list: "내 휴가 신청", sr_cancel: "신청 취소", sr_need: "날짜를 골라 주세요", sr_past: "{d}: 내일부터 6개월 안의 날짜만 신청할 수 있어요", sr_dup: "{d}: 이미 SIL이거나 신청한 날이에요", sr_nobal: "남은 SIL이 부족해요 (신청 가능 {n}일)", st_cancelled: "취소", sr_adminTitle: "🌴 휴가 신청 확인", sr_adminHelp: "7일 이상 전 + 4일 이하 신청은 자동 승인돼서 여기엔 기록만 남아요. 7일이 안 남았거나 5일 이상인 신청만 사장님이 승인해요 (기간은 한 번에). 휴무 → 스케줄 OFF (무급) · SIL·개근 휴가 → 스케줄 SIL (유급, 캐시북엔 휴무). 휴무가 스케줄 규칙에 걸리면 ⚠️로 보여줘요.", sr_none: "확인할 SIL 신청이 없어요", sr_curPlan: "현재 스케줄", sr_leftAfter: "남은 SIL {n}일", sig_help: "아래 칸에 손가락으로 사인해 주세요. 이 사인은 사유서·확인서·가불 확인서·급여명세서(확인한 것)에 들어가요. 한 번 저장하면 직접 바꿀 수 없어요 (관리자만 초기화).", sig_clear: "다시 쓰기", sig_save: "사인 저장", sig_empty: "사인을 해 주세요", sig_saved: "사인을 저장했어요", sig_mine: "내 사인", sig_on: "사인 등록됨 {d}", sig_off: "사인 미등록", sig_reset: "사인 초기화", sig_resetDone: "사인을 지웠어요. 다음 로그인 때 다시 사인해요.", stab_home: "홈", stab_adv: "가불", adv_title: "가불 신청", adv_help: "신청하면 바로 자동 승인돼요. 신청한 날짜가 들어가는 급여에서 공제돼요. 현금은 매장에서, GCash는 GCash로 받아요. 캐시북에도 자동으로 기록돼요.", adv_via: "받는 방법", adv_cash: "💵 현금", adv_gcash: "📱 GCash", adv_viaNeed: "현금 또는 GCash를 골라 주세요", adv_viaL: "{v}로 받음", adv_amount: "금액 (₱)", adv_reason: "사유 (선택)", adv_send: "가불 신청", adv_q: "₱{a} 가불을 {v}로 신청할까요? 자동 승인되고 {p} 급여에서 공제돼요.", adv_done: "가불 신청 완료 · 자동 승인", adv_bad: "1 이상 금액을 적어 주세요", adv_lim: "이번 컷오프 가불 한도", adv_limHelp: "한도 = 이번 컷오프 급여 (스케줄 {d}일 기준) − 공제 예정분 − 이미 받은 가불", adv_limM: "한도 = 월급의 절반 − 공제 예정분 − 이미 받은 가불", adv_pay: "이번 컷오프 급여", adv_dLate: "지각 공제 ({m}분)", adv_dShort: "현금 부족분", adv_dOther: "기타 공제", adv_dGov: "법정 공제 (SSS 등)", adv_left: "신청 가능", adv_usedL: "이미 받은 가불", adv_over: "한도를 넘었어요. 이번 컷오프에 더 신청할 수 있는 금액은 ₱{a}이에요.", adv_none: "이번 컷오프에는 더 신청할 수 없어요 (한도 다 씀 또는 스케줄 없음).", adv_list: "내 가불 내역", adv_print: "가불 확인서", adv_app: "📱 앱 신청", adv_needSig: "먼저 사인을 등록해 주세요", sil_selfT: "올해 이미 쓴 유급휴가 (SIL)", sil_selfHelp: "앱에 기록되지 않은 날만 적어 주세요 (반일은 0.5). 아래 '이미 기록된 SIL'은 빼고 세요. ⚠️ 한 번 저장하면 직접 고칠 수 없어요. 틀렸으면 관리자에게 말해 주세요.", sil_selfRec: "이미 앱에 기록된 SIL (세지 마세요): {d}", sil_selfRecNone: "앱에 기록된 SIL은 아직 없어요", sil_selfQ: "올해 이미 쓴 SIL을 {n}일로 저장할까요? 저장하면 다시 고칠 수 없어요.", sil_selfDone: "저장됨 · {n}일 ({d}) · 수정은 관리자에게", sil_locked: "이미 저장해서 고칠 수 없어요. 관리자에게 말해 주세요.", sil_bad: "0~30 사이 숫자로 적어 주세요 (0.5 단위)", sil_selfAdm: "직원 입력 {d}", sil_redoT: "📝 내 남은 SIL 다시 적기 (마지막)", sil_redoHelp: "지금 남은 유급휴가(SIL) 일수를 적어 주세요 (반일은 0.5). ⚠️ 마지막 입력이고, 이번에 적은 숫자만 인정돼요. 저장하면 직접 고칠 수 없어요. 아래 날짜는 앱이 이미 빼고 계산하니, 그 날들을 뺀 남은 일수를 적어요.", sil_redoUsed: "앱에 기록된 사용: {d}", sil_redoPl: "예정된 SIL: {d}", sil_redoQ: "남은 SIL을 {n}일로 저장할까요? 마지막 입력이라 다시 고칠 수 없어요.", sil_redoDone: "남은 SIL {n}일로 저장됨 ({d}) · 수정은 관리자에게", sil_redoAdm: "직원 입력 남음 {n} · {d}", sil_help: "법정 유급휴가 (SIL): 기본 일수 − 사용한 날 = 남은 날. 스케줄에 SIL로 잡힌 날은 예정으로 따로 빼요. 개근 휴가(계약서 3.2조)는 따로 계산해요.", sil_base: "기본", sil_before: "앱 이전 사용", sil_earned: "개근 +", sil_used: "사용", sil_planned: "예정", sil_left: "남음", sil_months: "개근 기록", sil_perfect: "개근 ✓ → {c}에 +1", sil_not: "지각·조퇴·결석 있음", sil_none: "아직 없음", sil_dates: "사용한 날", sil_plDates: "예정된 날", p13_title: "13월급 (12월까지 근무 기준 예상)", p13_help: "올해 확정·지급된 급여의 기본급과, 12월 31일까지 계속 근무한다고 가정한 남은 기간(평균 기본급)으로 계산했어요. 초과·야간·가산·인센티브는 빠져요.", p13_req: "11월 7일부터 요청 가능", p13_open: "13월급 명세서 보기", p13_ack: "확인했어요", p13_acked: "확인함 {d}", p13_period: "기간", p13_basic: "기본급", p13_estRow: "예상", p13_sum: "기본급 합계 (12월까지)", p13_by12: "합계 ÷ 12", p13_avgM: "한 달 평균 (1년 이상 근무)", p13_final: "예상 13월급", p13_note: "12월까지 근무했다고 가정한 예상 금액이에요. 실제 근무에 따라 달라질 수 있고, 확정 금액은 관리자가 지급 기록한 값이에요.", p13_due: "13월급 (12월까지 근무 기준)", p13_dueHelp: "직원 화면과 같은 계산이에요. 확정 급여의 기본급 + 남은 기간 평균. 직원이 명세서를 보고 확인을 누르면 표시돼요.", p13_notAck: "확인 전", p13_toDate: "지금까지", my13: "내 13월급", my13help: "올해 지급된 급여의 기본급(초과·야간·가산·정비비·인센티브 제외)으로 계산한 예상치예요. 1년 이상 근무면 한 달 평균, 1년 미만이면 합계 ÷ 12. 12월 24일 전 지급. 확정 금액은 관리자가 지급 기록한 값이에요.", my13_basic: "올해 기본급 합계 ({n}회 지급)", my13_by12: "÷ 12 (1년 미만)", my13_avg: "한 달 평균 (1년 이상)", my13_est: "예상 13월급", my13_1yr: "1년 이상", my13_under: "1년 미만",
    employee: "직원", period: "급여 기간", first: "1 – 15일", second: "16 – 30일", month: "월",
    daily: "일급", monthlyRate: "월급 (초과근무 포함)", breakH: "식사 휴게 (시간/일)", allowDay: "정비비 (₱/근무일)",
    roster: "보름치 시프트 표", off: "휴무", wkend: "주말",
    type_regular: "근무", type_half: "반일 (½)", type_rest: "휴무일 근무 (130%)", type_special: "특별공휴일 근무 (+30%)", type_specialRest: "특별공휴일+휴무일 (150%)", type_holiday: "정규공휴일 근무 (+1일)", type_holidayRest: "정규공휴일+휴무일 (260%)", type_holidayOff: "정규공휴일 쉼 (1일)", type_sil: "유급휴가 (1일)", type_excused: "경조사 (유급 1일 · 11월까지 병가 포함)", type_excusedUnpaid: "병가·경조사 (무급 · 근태 문제 없음)", type_absent: "무단결근 (무급·공제)", type_off: "휴무",
    fill: "채우기", fillHelp: "\"앱 출퇴근 불러오기\"를 누르면 직원이 앱에서 누른 출근·퇴근 시각이 날짜별 타임카드로 들어와요 (기준). 없는 날은 시프트로 채우거나 캐시북 스케줄을 불러오고, 쉬는 날은 날짜를 눌러 휴무로.",
    restDay: "주 휴무 요일", dow: ["일", "월", "화", "수", "목", "금", "토"],
    custom: "타임카드 (직접 입력)", inT: "출근", outT: "퇴근", otDay: "OT", otAuto: "비우면 시프트에서 자동 (10h 기본 + 1h 휴게 제외, 나머지가 OT · 12h = OT 1h) · 카드 숫자를 넣으면 그 값",
    late: "지각·조퇴 합계 (분)", lateHelp: "일급 ÷ 10 ÷ 60 · 분당 ₱", lateHelpC: "실제 미근무 분만 (일급 ÷ 8 ÷ 60) · 분당 ₱", incentive: "수동 인센티브·수당 (+)", other: "기타 공제 (−)",
    deductions: "공제 · 보너스", payout: "지급 방법", payoutVia: "지급 수단", payoutSplit: "일부 금액 ₱", payoutRest: "나머지 현금", payFee: "송금 수수료 (GCash·Maya)", payFeeTot: "{v}에서 총 ₱{a} 나감 (수수료 포함 · 캐시북 자동)", payoutHelp: "명세서에 '지급: GCash 5,000 + Cash 2,075'처럼 찍혀요. 번호는 직원 정보의 GCash/계좌에서 가져와요.", payLine: "지급", ledgerAuto: "이 기간 자동 반영 (가불 · 현금 부족분 · 보너스)", none: "없음",
    gov: "법정 공제 (근로자 부담분)", perMonth: "월", govFixed: "법정 공제 고정액 (월, 본인 부담)", govFixedHelp: "실제 납부하는 월 금액 — 급여(보름)마다 절반씩 공제. 비우면 공제 안 함 (급여 화면 체크 시 표 기준 추정)", govShare: "매 급여 절반씩 (15일·30일)", govFull: "30일 급여에서 한 달치 한 번", govHelp: "그 달 보험료를 그 달 급여에서 공제해요 (절반씩 = 15일·30일에 반씩 / 한 번 = 30일에 전액). 직원 탭 고정액이 있으면 그 금액, 없으면 참고값 SSS 5% · PhilHealth 2.5% · Pag-IBIG 2% (최대 ₱200)",
    result: "계산 내역", basic: "기본급 (근무일 × 일급)", basicC: "기본급 (근무시간 × 시급)", basicM: "기본급 (월급 ÷ 2)", premium: "공휴일 가산 (특별 +30% · 정규 +1일)", premiumC: "휴무일·공휴일 할증", ot: "초과근무 (시간 × 일급÷{h})", otC: "초과근무 125%", nd: "야간근무 가산 (10%)", otIncl: "초과근무 (월급 포함분 1h/일 이내 · 별도 지급 없음)", otExtra: "초과근무 (포함분 1h/일 초과 · 125%)", basicSplit: "　└ 기본급 {b} + 포함 OT {o}", penalty: "지각 벌금 (지각액과 동일)",
    silPay: "유급휴가", holOff: "정규공휴일 유급 (쉼)", allowance: "오토바이 정비비 ({d}일 × ₱{a})", absentDed: "결근 공제 ({d}일)",
    lateDed: "지각·조퇴 공제", gross: "총 지급액 (Gross)", dedHead: "── 공제 내역 ──", dedTotal: "공제 합계", otherManual: "수동 입력 (급여 계산 화면)", govSSS: "SSS (본인 부담)", govPH: "PhilHealth (본인 부담)", govPI: "Pag-IBIG (본인 부담)", adv: "가불금 (CA)", shortage: "현금 부족분", bonus: "보너스 (최고매출일 · 신메뉴 등)", retro: "소급 (지난 급여 누락분)", net: "실수령액 (Net)",
    summary: "근무 {d}일{hd} · 초과 {o}h · 유급휴가 {s}일", summaryC: "근무 {d}일 · {h}h · 초과 {o}h · 야간 {n}h · 유급휴가 {s}일", halfSum: " + 반일 {n}", netLbl: "실수령액",
    for13: "13월급 산정용 기본급", riderNote: "배달비·유류비는 당일 현금 지급 (캐시북 직원 탭) · 급여에 포함 안 됨", monthlyNote: "월급 ₱30,000 = 기본 25,945 + 포함 OT 4,055 (08~18시 중 1h/일) · 일급 994.70 · 시급 124.34 · 그 밖의 초과근무(18시 이후)·휴무일 130%·공휴일·야간은 별도 · 결근·지각은 일급/시급 기준 공제 · 13월급은 기본 25,945 기준",
    save: "저장", saved: "저장됨", markPaid: "지급 완료로 기록", paid: "지급됨", draft: "작성중", unpay: "지급 취소", paidOn: "지급일", paidVia: "지급 계좌", slip: "급여명세서", print: "인쇄", printSimple: "간단 인쇄 (58mm)", printA4: "상세 인쇄 (A4)", printBatch: "일괄 인쇄 (A4 한 장에 6명)", delete: "삭제", confirmDel: "정말 삭제할까요?", yes: "삭제", cancel: "취소", no: "아니요", ok: "네", close: "닫기",
    emp_add: "직원 추가", emp_name: "이름", emp_pos: "직위", pos_waiter: "웨이터/서버", pos_kitchen: "주방", pos_rider: "라이더", pos_other: "기타",
    emp_status: "고용 형태", st_regular: "정규직", st_probationary: "수습", st_fixed: "계약직", st_other: "기타", emp_hired: "입사일", hired_title: "입사일 (Date hired)", hired_help: "빨통에서 처음 일한 날을 계약서대로 정확히 적어 주세요.", hired_pay: "13th month는 페이앱이 확정한 금액으로 지급해요. 입사일이 틀리면 금액도 틀려지니 정확히 적어 주세요.", hired_save: "저장", hired_need: "날짜를 골라 주세요", hired_bad: "오늘 이전 날짜를 골라 주세요", hired_q: "입사일 {d} 맞나요? 저장하면 직접 고칠 수 없어요.", hired_locked: "이미 저장했어요. 틀렸으면 관리자에게 말해 주세요.", hired_selfTag: "🔒 직원 입력 {d}", hired_prevTag: "이전 {d}", emp_bday: "생일", emp_active: "재직 중", emp_note: "메모",
    emp_payType: "급여 형태", pt_daily: "일급", pt_monthly: "월급 (OT 포함)",
    led_add: "기록 추가", led_kind: "종류", k_advance: "가불", k_shortage: "현금 부족분", k_bonus: "보너스 (+)", k_retro: "소급 (+)", k_other: "기타 공제", led_date: "날짜", led_amount: "금액", led_note: "메모", led_noteKo: "메모 (한국어)", led_noteEn: "메모 (영어)", led_noteHelp: "영어 화면·영어 명세서엔 영어 메모가 나와요 (비우면 한국어 메모)",
    led_verified: "조사 완료 · 본인 책임 확인", led_auth: "서면 동의 받음", led_applies: "→ {p} 급여에 반영", led_deducted: "반영됨", led_pending: "미반영", led_filter_all: "전체",
    bonusHint: "계약서 6조 최고매출일 보너스 = 보름 중 매출 최고일 총매출 × 2% ÷ 그날 근무한 직원 수 (아래 버튼으로 캐시북+출퇴근에서 자동) · 주방 신메뉴 ₱500 (5조) · 생일 인센티브 ₱500 (3.4조, 직전 3개월 개근) · 개근 → 다음 달 유급휴가 1일 (3.2조)는 날짜 종류 '유급휴가'로",
    topBonus: "최고매출일 보너스 계산", topTitle: "최고매출일 보너스 (계약서 6조)", topDay: "최고매출일", topSales: "총매출", topPool: "풀 (2%)", topEach: "1인당", topStaff: "그날 근무 (출퇴근 기록 기준) — 체크 해제하면 제외", topSave: "보너스로 저장", topNone: "이 기간 캐시북 매출이 없어요", topDone: "{n}명에게 ₱{a} 보너스 저장했어요 (10/16 이후 급여에 자동 반영)", topExists: "이미 이 기간 최고매출일 보너스가 저장돼 있어요",
    hist_empty: "저장된 급여가 없어요. 급여 계산 탭에서 저장하세요.", total: "합계",
    holReg: "정규 공휴일", holSp: "특별 휴일", hol_title: "공휴일 달력", hol_help: "여기 있는 날은 급여에 자동으로 들어가요. 일하면 특별 휴일 130% · 정규 공휴일 200% (휴무일에 일하면 150% / 260%), 정규 공휴일에 안 일하면 100% 지급. 새 휴일(예: 이드 알피트르)은 발표되면 추가해 주세요.", hol_add: "추가", carryIn: "↩ 이월", carryInNone: "제외", carryOut: "→ 다음 급여", carryHelp: "급여는 1–15일(15일 지급) · 16–30일. 1–15일 급여는 14일 야간 퇴근(15일 아침)까지이고, 15일 근무(주간·야간 모두)는 16–30일 급여로 자동 이월돼요. 31일이 있는 달의 16–30일 급여는 29일 야간 퇴근(30일 아침)까지예요. 30일 근무(주간·야간 모두)와 31일 근무는 다음 1–15일 급여에 자동으로 이월돼요 (↩ 표시 줄).",
    tab_due: "지급 예정", due_help: "저장 안 해도 자동 계산: 캐시북 스케줄 + 앱 출퇴근(있는 날은 실제 시간) + 가불·보너스·부족분·법정공제. 급여 계산 탭에서 저장한 직원은 저장한 내용으로. 실수령 = 총급여 − 공제. 이름을 누르면 급여 계산 탭에서 열려요.",
    due_total: "지급 예정 합계", due_people: "{n}건", due_payday: "지급일 {d}", due_overdue: "지급일 지남", due_byVia: "지급 수단별",
    due_ppl: "{n}명", due_auto: "자동", due_saved: "저장됨", due_days: "근무", due_calc: "스케줄로 계산 중…", due_paidX: "지급 완료 {n}명 제외: {names}", due_prev: "이전 기간 미지급 (저장된 급여)", due_cnt: "인원", due_gross: "총급여", due_ded: "공제", due_net: "실수령", due_list: "직원별 명단", due_missingHelp: "저장해야 합계에 들어가요.",
    due_missing: "이번 기간 ({p}) 아직 저장 안 한 직원", due_empty: "지급 예정 급여가 없어요. 전부 지급 완료예요.",
    set_wage: "기본 일급 (최저임금)", set_break: "기본 식사 휴게 (시간)", set_gov: "법정 공제 기본값", set_lang: "언어", set_rider: "라이더 정비비 (₱/근무일)", set_kitchen: "주방 월급 (총액)", set_mbasic: "월급 중 기본급 (나머지 = 포함 OT)", set_mot: "월급 포함 OT (시간/근무일)", set_hpd: "기존 방식 · 하루 기준 시간 (시프트가 이보다 길면 초과근무 · OT 시급 = 일급 ÷ 이 값)", set_penalty: "기존 방식 · 지각 벌금 (지각액과 같은 금액 추가 공제)", emp_scheme: "계산 방식", sch_contract: "718 계약서 (8h · OT 125% · 야간 10%)", sch_paper: "기존 종이 방식 · 구 계약서 (일급 × 근무일 · OT 일급÷10)", scheme_contract: "계약서", scheme_paper: "기존", penOn: "공제 (종이 방식)", penOff: "공제 안 함",
    contract: "계산 방식 (직원마다 직원 탭에서 선택)", contractText: [
      "【718 계약서 (2026-10-01 신계약 · Erika 제외)】 일급 ₱718 · 하루 8시간, 시급 = 일급 ÷ 8 · 시프트에서 8h 넘는 시간은 30분 단위 내림으로 초과근무 125% · 야간(22~06시) +10% (초과근무 시간도 포함 → 137.5%) · 휴무일 130% · 특별공휴일 130% · 정규공휴일 200%(쉬어도 100%) · 지각은 실제 미근무 분만 공제(벌금 없음)",
      "【기존 종이 방식 · 구 계약서 (Erika ₱750, 5개월 구 계약서)】 옛 일급 · 기본급 = 근무일 × 일급 (시프트 길이 무관, 반일 ½) · 하루 = 10시간 시프트 · 10시간 넘으면 1시간은 휴게(무급), 나머지가 초과근무 (12h 근무 = 10h 기본 + 1h 휴무 + 1h OT · 30분 단위) 또는 카드 숫자 직접 입력 · OT 1시간 = 일급 ÷ 10 (790 → 79) · 125%·야간 가산 없음 · 지각 = 분 × 일급 ÷ 10 ÷ 60 + 같은 금액 벌금 · 특별공휴일 +30% · 정규공휴일 +1일 (쉬어도 1일)",
      "공통 — 지급일 15일·30일 (15일 급여 = 14일 야간 퇴근까지, 15일 근무는 16–30일 급여) · 유급휴가 1일 = 일급 · 라이더 오토바이 정비비 ₱100/근무일 급여 포함(13월급 제외) · 배달비는 당일 지급 (급여 X) · 가불(CA) 1~15일 → 15일, 16일~ → 30일 급여에서 공제 · 실수령 1페소 올림",
      "주방 월급 계약 (Jonel) — ₱30,000 = 기본 25,945 + 포함 OT 4,055 (08~18시, 1h/일) · 일급 = 25,945×12÷313 = 994.70, 시급 124.34 · 반월 15,000 고정 · 18시 이후 OT 125%, 휴무일 근무 130%, 공휴일·야간 가산 별도 · 결근 994.70/일, 지각 2.07/분 공제 · 13월급은 기본 25,945 기준",
      "13월급 = 기본급(초과·야간·가산·정비비·인센티브 제외) 기준 · 1년 이상은 한 달 평균",
    ],
    noPerm: "권한이 없어요 (관리자만 가능)", paidLocked: "지급 완료된 급여는 관리자만 바꿀 수 있어요", loginFail: "아이디 또는 비밀번호가 틀려요",
    pickEmp: "직원을 먼저 고르세요", deleted: "삭제됨", weekendHelp: "금·토 = 주말",
    fromSched: "캐시북 스케줄 불러오기", fromPunch: "앱 출퇴근 불러오기", punchLoaded: "앱 출퇴근에서 {n}일 채웠어요{x}", punchIncomplete: " · {n}일은 출근/퇴근 한쪽이 없어서 비워뒀어요", punchNone: "이 기간 앱 출퇴근 기록이 없어요", punchList: "앱 출퇴근 기록 (이 기간)", punchAdd: "기록 추가", punchIn: "출근", punchOut: "퇴근", punchAt: "시각", punchAdmin: "관리자 입력",
    clock: "출퇴근", clockHelp: "출근할 때 · 퇴근할 때 눌러주세요. 이 기록이 급여 근무시간 기준이에요.", clockedIn: "출근 중 · {t}부터", clockedOut: "퇴근함 · {t}", notIn: "아직 출근 전", clockDone: "{k} 기록됨 {t}", clockDup: "방금 이미 눌렀어요", clockRecent: "최근 기록", schedLoaded: "캐시북 스케줄에서 {n}일 불러왔어요", schedNone: "이 기간 캐시북 스케줄에 이 직원이 없어요", fillAll: "전체 채우기", tapOff: "쉬는 날은 날짜를 눌러 휴무로 (다시 누르면 근무)",
    cbTitle: "캐시북 부족분 · 현금 · GCash · Maya (확인 필요)", cbHelp: "🔁 교대 확인(2026-11-16~): 직원은 장부와 다르면 마감할 수 없고, 교대자가 '차이 넘기기'를 하면 임시저장한 근무자 책임으로 여기 들어와요 → 근무자가 급여 앱에서 이유 적기(사장님 결정) / 급여 차감(본인 동의) / 바로 채우기를 골라요. 아래는 사장님 계정 마감 등 예전 방식: 책임은 마감한 사람이 아니라 그 주문을 완료(결제 받은) 직원이에요 — 주문 앱 기록으로 추천해요. 중간마감·마감에서 센 현금, 또는 GCash·Maya 잔고 사진이 장부보다 모자라면 여기 들어와요. GCash·Maya는 다음 마감까지 이어지는 같은 부족분은 한 번만, 새로 늘어난 금액만 들어와요. 자동으로 빠지지 않아요 — 조사 후 책임 웨이터를 지정하고, 가불·부족분에서 '본인 책임 확인'과 '서면 동의'를 둘 다 체크해야 급여에서 공제돼요.", cbNone: "확인할 부족분이 없어요", cbDone: "처리한 것", cbMid: "중간마감", cbFinal: "마감", cbCounted: "센 현금", cbReal: "잔고 사진", cbBook: "장부", cbBy: "센 사람", cbReason: "사유", cbDuty: "근무", is_open: "확인 필요", is_assigned: "웨이터 지정됨", is_dismissed: "해결됨 (공제 안 함)", is_wait_emp: "근무자 답 대기", is_wait_owner: "사장님 결정 필요", is_wait_fill: "채움 대기", is_filled: "채움 완료", is_noted: "기록됨",
    ho_tag: "🔁 교대 확인", ho_worker: "근무자 {w}", ho_checker: "확인 {c}", ho_empReason: "근무자 이유", ho_choice_deduct: "본인 선택: 급여 차감", ho_choice_fill: "본인 선택: 바로 채우기", ho_choice_unknown: "이유 모름", ho_noEmp: "급여 앱 직원을 못 찾았어요 — 책임 직원을 지정하면 그 직원에게 넘어가요",
    ho_assign: "이 직원에게 넘기기", ho_decideT: "근무자가 이유를 적었어요 — 결정해 주세요", ho_waive: "면제 (차감 안 함)", ho_charge: "직원 부담 (급여 차감·채우기 선택)", ho_decNote: "메모 (선택)", ho_over: "초과", ho_short: "부족",
    mc_title: "🧾 캐시북 차이 — 내 책임 (교대 확인)", mc_help: "내가 임시저장한 마감을 교대자가 다시 확인했는데 장부와 달랐어요. 틀린 금액은 근무자(임시저장한 사람) 책임이에요.", mc_line: "{d} {s} · {a} {k} ₱{m}", mc_by: "확인한 교대자: {c}",
    mc_know: "✍️ 이유를 알아요", mc_unknown: "🤷 이유 모름", mc_reasonL: "틀린 이유", mc_reasonPh: "예: 손님에게 거스름돈 ₱100 더 줌 / 지출 입력을 빠뜨림", mc_send: "보내기", mc_sent: "보냈어요 · 사장님이 확인해요", mc_needR: "이유를 적어 주세요",
    mc_pickT: "어떻게 할까요?", mc_deduct: "💸 급여에서 차감", mc_fill: "💵 바로 채워둘게요", mc_deductQ: "₱{m}을 급여에서 차감하는 데 동의할까요? (본인 동의로 기록돼요)", mc_fillQ: "지금 매장 {a}에 ₱{m}을 채워 주세요. 돈을 받은 직원이 캐시북에서 확인하면 끝나요.", mc_overQ: "이유 모름으로 기록할까요? (초과는 차감 없음)",
    mc_ownerCharge: "사장님이 직원 부담으로 정했어요 — 급여 차감 또는 바로 채우기를 골라 주세요.", mc_done: "처리했어요", mc_st_wait_owner: "사장님 확인 중", mc_st_wait_fill: "채움 대기 — 돈을 넣고 근무 중인 직원에게 '돈 받았어요'를 눌러 달라고 하세요", mc_st_filled: "채움 완료", mc_st_assigned: "급여 차감", mc_st_dismissed: "면제 (차감 안 함)", mc_st_noted: "기록됨",
    cbLaw: "근무 중이었다는 이유만으로 나눠서 빼면 안 돼요. 본인에게 설명할 기회를 주고, 책임이 확인된 한 사람에게만 지정하세요. 지정 후 가불·부족분에서 '본인 책임 확인'과 '서면 동의 받음'을 체크해야 공제돼요.", cbWho: "책임 직원 (주문 완료한 직원)", cbSug: "추천: {n}", cbSugWhy: "주문 완료 직원 기준 — 마감한 사람이 아니에요", cbSales: "지난 마감 이후 {a} 매출 · 주문 완료 직원", cbExact: "금액 일치", cbNoSales: "이 기간 {a} 매출 없음 — 직접 확인해 주세요", cbNoStaff: "직원 기록 없음", cbAssign: "이 직원의 부족분으로 넣기 (미확인)", cbAssigned: "부족분에 넣었어요 — 확인·동의 체크 후 공제돼요", cbDismissLbl: "찾았거나 장부 실수였다면 (메모)", cbFoundPh: "예: 다음날 서랍에서 찾음 / 매출 입력 실수", cbDismiss: "해결됨 — 공제 안 함", notDeducted: "공제 전 (확인·동의 필요)",
    asStaff: "직원", asAdmin: "관리자", empNo: "직원 번호", pin: "PIN (숫자)", pinFirst: "처음이면 PIN 0000", pinWrong: "번호 또는 PIN이 틀려요", pinLocked: "5번 틀려서 10분 동안 잠겼어요",
    newPinTitle: "내 PIN 등록", newPinHelp: "처음 로그인이에요. 나만 아는 숫자 4~6자리로 PIN을 새로 정해주세요 (0000 안 됨).", newPin: "새 PIN", newPin2: "새 PIN 다시", pinMismatch: "두 PIN이 달라요", pinBad: "숫자 4~6자리로 정해주세요 (0000 안 됨)", pinSaved: "PIN을 등록했어요",
    a2h_title: "홈 화면에 추가하기", a2h_btn: "홈 화면에 추가", a2h_later: "나중에", a2h_ios: "아래 공유 버튼 ⬆️ → '홈 화면에 추가'를 누르면 앱처럼 열 수 있어요.", a2h_other: "브라우저 메뉴 ⋮ → '홈 화면에 추가' 또는 '앱 설치'를 눌러 주세요.", a2h_inapp: "메신저 안에서는 추가가 안 돼요. 오른쪽 위 ⋯ → '브라우저로 열기'(Chrome/Safari) 후 다시 추가해 주세요.", awayErr: "매장에서만 출퇴근할 수 있어요. 매장 와이파이에 연결하거나 휴대폰 위치(GPS)를 켜고 다시 눌러 주세요.", locWait: "위치 확인 중…", sg_title: "매장에서만 출퇴근", sg_help: "켜면 매장 와이파이(등록한 인터넷) 또는 매장 반경 안(GPS) 둘 중 하나가 맞을 때만 출퇴근이 돼요. 통신사가 매장 인터넷 주소를 바꾸면 매장에서 '이 인터넷 등록'을 다시 눌러 주세요.", sg_on: "사용", sg_ips: "등록된 매장 인터넷", sg_ipAdd: "지금 이 인터넷을 매장으로 등록 (매장 와이파이에서)", sg_loc: "매장 위치", sg_locSet: "지금 위치를 매장 위치로 등록 (매장에서)", sg_radius: "허용 반경 (m)", sg_none: "없음", sg_locErr: "위치를 가져올 수 없어요. 위치 권한을 허용해 주세요.", rulesTitle: "근태 규칙 (간단히)", rules: ["일찍 출근: ① 교대자가 일찍 퇴근 → 그 직원 이름 선택 (확인서, 그 직원에게 확인 알림) · 승인 시 추가 지급 ② 지각하지 않으려고 (개인) → 확인서, 정상 시간으로 기록.", "지각: 사유 적기 (사유서). 늦은 시간만큼 급여에서 빠지고, 그 달 개근 보너스(SIL +1)도 없어요.", "일찍 퇴근: 사유 적기 (사유서). 실제 퇴근 시간까지만 계산.", "늦게 퇴근: ① 교대자가 늦게 옴 → 그 직원 이름 선택 (확인서, 알림) ② 업무상 이유 (확인서) → 승인 시 추가 지급 ③ 개인 사유 (사유서) → 추가 지급 없음.", "추가 지급은 1분 단위, 관리자 승인 후에만 지급돼요."], rulesHall: "홀 직원: 마감·캐시북(장부)으로 늦게 퇴근하는 건 반려 대상이에요. 장부 마감은 퇴근 시간 전에 끝내야 해요.", eqCover: "교대자가 일찍 퇴근해서 (업무) · 확인서", eqPersonal: "지각하지 않으려고 (개인 사유) · 확인서 · 정상 시간으로 기록", liTitle: "지각했어요", liLbl: "지각 사유 (사유서에 들어가요)", eoTitle: "일찍 퇴근해요", eoLbl: "일찍 퇴근하는 사유 (사유서에 들어가요)", loRelief: "교대자가 늦게 와서 (업무) · 확인서", loWork: "업무상 이유 · 확인서", loPersonal: "개인 사유 · 사유서 (추가 급여 없음)", whoLbl: "누구 때문인가요? (For who?)", whoHelp: "선택한 직원에게 확인 알림이 가요.", whoNeed: "직원을 선택해 주세요", whoSent: "저장했어요 · 관리자 승인 대기 · {n}에게 확인 알림을 보냈어요", mnTitle: "확인 요청", mnCover: "{n}님이 {t}에 '당신이 일찍 퇴근해서 일찍 출근했다'고 적었어요. 맞나요?", mnRelief: "{n}님이 {t}에 '당신이 늦게 와서 늦게 퇴근했다'고 적었어요. 맞나요?", mnYes: "맞아요", mnNo: "아니에요", lt_conf: "확인서", loTitle: "늦게 퇴근해요", loQ: "왜 늦게 퇴근하나요?", loYes: "네, 업무 때문에 (오버타임 동의서 · 추가 급여)", loNo: "아니요, 개인 사유 (사유서 · 추가 급여 없음)", cbQ: "업무상 이유가 캐시북(장부 마감)인가요?", cbYes: "네, 캐시북 / 장부 마감", cbNo: "아니요, 다른 업무", cbMsg: "장부 마감은 퇴근 시간 전에 모두 끝내야 해서 초과근무로 인정되지 않아요 (반려). 퇴근은 그대로 기록돼요.", rsnWork: "업무 내용 (오버타임 동의서에 들어가요)", rsnPersonal: "사유 (사유서에 들어가요)", lt_ot: "오버타임 동의서", lt_ex: "사유서", eqTitle: "일찍 출근했어요", eqQ: "왜 일찍 출근했나요?", eqYes: "네, 업무 때문에 (추가 급여 · 사유 적기)", eqNo: "아니요, 개인 사유 (집이 가까워서 등) · 정상 시간으로 기록", rsnTitle: "스케줄과 다른 시간이에요", rsnPlan: "스케줄", rsnNow: "지금", rsnLate: "{n}분 늦음", rsnEarly: "{n}분 일찍", rsnNoShift: "오늘 스케줄 없음", rsnLbl: "사유 (필수)", rsnPh: "예: 교통 체증으로 늦었습니다 / 손님이 많아 늦게 퇴근했습니다", rsnNeed: "사유를 적어 주세요", rsnSend: "사유 저장하고 찍기", rsnSent: "저장했어요 · 관리자 확인 대기", st_pending: "확인 대기", st_approved: "승인", st_rejected: "반려", rv_title: "출퇴근 사유 확인", rv_help: "스케줄과 1분이라도 다른 출퇴근은 직원이 사유를 적고, 관리자가 승인해야 확정돼요. 늦은 출근은 승인하면 사유 인정으로 정상 출근 처리되어 차감이 없고, '확인됨'(사유 불인정)이나 확인 전이면 늦은 시간만큼 급여에서 빠져요. 일찍 출근은 직원이 '업무 때문'을 고르고 사유를 적은 경우만 승인 대상이고, 승인하면 일찍 온 시간만큼 더 지급돼요('개인 사유'를 고르면 정상 시간으로 기록). 늦은 퇴근은 승인하면 늦게 남은 시간만큼 초과근무로 더 지급되고(1분 단위), 확인 전이나 '확인됨'이면 지급 안 돼요.", rv_none: "확인할 사유가 없어요", rv_void: "무효 (잘못 누름)", rv_ok: "승인", rv_no: "확인됨", rv_st_rejected: "확인됨", rv_print: "사유서 인쇄", rv_done: "최근 처리 (30일)", rv_letter: "사유서", new_title: "새 기능 안내", new_ok: "확인했어요", r13_btn: "13월급 명세서 확인하고 요청하기", r13_hint: "위 금액이 맞는지 확인한 다음 요청해 주세요. 요청하면 사장님께 알림이 가요.", r13_ok: "✅ 금액이 맞아요 · 13월급 요청", r13_bad: "⚠️ 금액이 달라요", r13_q: "₱{a} — 금액이 맞고 13월급을 요청할까요? 사장님께 알림이 가요.", r13_done: "요청했어요 · 사장님께 알림을 보냈어요", r13_req: "💰 요청함 {d} · 지급 대기", r13_badT: "금액이 다른 이유를 적어 주세요", r13_badPh: "예: 8월 후반 급여가 빠진 것 같아요", r13_badSend: "사장님께 보내기", r13_badDone: "사장님께 보냈어요 · 확인 후 다시 요청할 수 있어요", r13_disp: "⚠️ 문의함: {n}", r13_early: "13월급은 11월 7일부터 요청할 수 있어요", r13_admReq: "요청", stab_docs: "서류", doc_hint: "🖨 인쇄 → 프린터 선택에서 'PDF로 저장'을 고르면 파일로 저장돼요. 📤 공유는 사진으로 보내거나 갤러리에 저장해요.", coe_title: "재직증명서 (COE)", coe_help: "용도를 고르면 번호가 붙은 COE가 바로 발행돼요 (사장님 사인 포함). 발행 기록이 남아요.", coe_staffHelp: "은행·대출·비자·이직 등에 필요한 재직증명서를 직접 발행해서 인쇄하거나 저장할 수 있어요. 발행하면 사장님께 알림이 가요.", coe_purpose: "용도 (Purpose)", coe_pick: "— 골라 주세요 —", coe_other: "기타 (직접 적기)", coe_salary: "급여(일급/월급) 포함", coe_issue: "COE 발행", coe_needPurpose: "용도를 골라 주세요", docs_help: "누르면 서류가 열려요. 🖨 인쇄(PDF 저장) 또는 📤 공유(사진)를 고르세요.", docs_pay: "급여명세서", docs_letters: "사유서 · 확인서 (최근 45일)", docs_adv: "가불 확인서", docs_13: "13월급 명세서", doc_share: "📤 공유 (사진)", doc_shareAgain: "📤 한 번 더 눌러 공유", doc_saved: "사진으로 저장했어요", doc_shareErr: "공유용 사진을 만들 수 없어요. 인터넷 연결을 확인하고 다시 눌러 주세요.", netErr: "인터넷 연결이 불안정해서 저장되지 않았어요. 와이파이나 데이터를 확인하고 다시 눌러 주세요.", myEst: "이번 급여 예상", myEstNote: "안내: 스케줄표 기준이므로 달라질 수 있으며, 공제금(가불·법정 공제 등)이 있으면 금액 보정이 있을 수 있습니다.", myEstDays: "스케줄 {n}일 기준", myCalc: "내 급여 계산기 (예상)", myCalcHelp: "스케줄표 기준으로 미리 채워져 있어요 (바꿔서 계산해 볼 수 있어요). 시프트만 넣으면 예상 급여가 나와요. 가불·보너스·부족분은 빠져 있고, 실제 금액은 지급된 급여명세서 기준이에요.", est: "예상 실수령액",
    sched_tap: "눌러서 이 날 출퇴근 수정", sched_editHelp: "출근·퇴근 시각을 고치거나 지우고, 빠진 기록은 아래에서 추가 (밤 근무 퇴근은 다음날 날짜로)", sched_help: "칸을 누르면 그 날 출퇴근을 고칠 수 있어요. 위 줄 = 급여에 들어가는 시간 (승인·반려 반영, ⏳ = 확인 대기), 작은 줄 = 실제 찍은 시간 (다를 때만), 아래 회색 = 계획 (웨이터는 캐시북 스케줄, 주방·라이더는 관리자 입력 근무표). 노란 칸 = 퇴근 전/기록 한쪽 없음.", sched_legend: "실제 / 계획", sched_real: "실제", sched_none: "—", mySched: "내 스케줄 (캐시북)", mySchedHelp: "오늘부터 2주 · 캐시북에 올라온 계획", sched_today: "오늘",
    myInfo: "내 정보", myInfoHelp: "연락처·주소·급여 받을 계좌·정부 번호는 직접 고칠 수 있어요. 이름·직책·급여는 관리자만 바꿀 수 있어요.", infoSaved: "내 정보를 저장했어요", empInfo: "직원 정보 (직원이 직접 수정 가능)", i_phone: "휴대폰", i_address: "주소", i_gcash: "GCash 번호", i_maya: "Maya 번호", i_bank_name: "은행", i_bank_acct: "계좌번호", i_sss: "SSS 번호", i_philhealth: "PhilHealth 번호", i_pagibig: "Pag-IBIG 번호", i_tin: "TIN", i_emergency_name: "비상 연락 (이름·관계)", i_emergency_phone: "비상 연락 번호", myPay: "내 급여명세서", myLedger: "내 가불·부족분", myShifts: "내 근무 기록", notPaidYet: "아직 지급 전", noData: "아직 기록이 없어요", empNoLbl: "번호", resetPin: "PIN 초기화 (0000)", pinReset: "PIN을 0000으로 초기화했어요. 다음 로그인 때 본인이 다시 등록해요.", pinSet: "PIN 등록됨", pinNotSet: "PIN 미등록 (0000)",
    d13_title: "📅 13th month 받을 날짜를 골라 주세요", e13_moved: "12/19 이후로 옮김 (전 {d})", e13_req: "일찍 받기 요청 {d}", e13_okQ: "{n} 13th month를 {d}에 주기로 승인할까요?", e13_noQ: "{n} 일찍 받기 요청을 거절할까요? (지금 날짜 그대로)", e13_paidX: "지급 완료: {names} — 13월급 탭·급여 내역에 있어요", hist_13: "13th month 지급", d13_moved: "📢 사장님 안내: 이번 달 나갈 돈이 많아서 13th month는 12/19 이후로 옮겼어요 (전에 고른 날 {d}). 아래에서 12/19–12/24 중 다시 골라 주세요. 안 고르면 12/24에 다 같이 받아요. 꼭 일찍 받아야 할 이유가 있으면 맨 아래 '일찍 받기 요청'을 보내 주세요.", d13_earlyBtn: "꼭 일찍 받아야 해요 · 이유와 함께 요청", d13_earlyAgain: "다시 요청하기", d13_earlyTitle: "13th month 일찍 받기 요청", d13_earlyHelp: "12/19 전에 꼭 받아야 하는 이유가 있을 때만 보내 주세요. 사장님이 확인하고 승인하면 그 날짜에 받아요. 승인 전에는 지금 날짜(또는 12/24) 그대로예요.", d13_earlyDay: "받고 싶은 날짜", d13_earlyWhy: "이유 (꼭 적어 주세요)", d13_earlyPh: "예: 병원비, 가족 일, 학비…", d13_earlySend: "요청 보내기", d13_earlyBad: "날짜(내일 ~ 12/23)와 이유를 넣어 주세요", d13_earlyReqFirst: "먼저 위 13th month 카드에서 금액 확인 후 '요청'을 눌러 주세요", d13_earlySent: "보냈어요. 사장님이 확인할 거예요", d13_earlyWait: "🙏 일찍 받기 요청 {d} · 사장님 확인 중", d13_earlyOk: "✅ 일찍 받기 승인됨 · {d}에 받아요", d13_earlyNo: "❌ 일찍 받기 요청 {d} · 승인 안 됨 (지금 날짜 그대로)", d13_help: "13th month를 받고 싶은 날짜를 정확히 골라 주세요. 안 고르면 12/24에 다 같이 받아요. 12/23까지는 하루에 한 명만 고를 수 있고, 12/24는 아직 못 받은 사람이 다 같이 받는 날이에요. 고르면 사장님께 알림이 가요.", d13_pick: "받을 날짜", d13_save: "이 날짜로 정하기", d13_q: "13th month를 {d}에 받을게요?", d13_done: "저장했어요 · 사장님께 알림이 갔어요", d13_mine: "📅 받을 날짜: {d}", d13_change: "날짜 바꾸기", d13_none: "고를 수 있는 날짜가 없어요. 관리자에게 말해 주세요.", d13_taken: "그 날짜는 이미 다른 사람이 골랐어요 — 같은 날은 안 돼요. 다른 날짜를 골라 주세요.", d13_adm: "📅 받을 날짜 {d}", d13_admAsk: "📅 날짜 고르는 중 (안 고르면 12/24)", d13_all: "다 같이", d13_noReq: "⚠️ 아직 13th month를 요청하지 않았어요. 고른 날짜에 받으려면 그 날짜 전에 금액을 확인하고 '요청'을 눌러야 해요. 요청하지 않으면 날짜를 골랐어도 12/24에 다 같이 받아요.", r13_must: "⚠️ 금액을 확인하고 아래 버튼으로 요청해야 고른 날짜에 받을 수 있어요. 요청하지 않으면 날짜를 골랐어도 12/24에 다 같이 받아요.", d13_admNoReq: "⚠️ 요청 안 함 → 12/24 지급", d13_late: "⚠️ 고른 날짜 뒤에 요청해서 12/24에 받아요. 다른 날짜를 다시 고를 수 있어요.", d13_admLate: "⚠️ 날짜 뒤 요청 → 12/24", d13_payday: "⚠️ 죄송해요, {d}은(는) 급여날과 가까워서 13th month를 드리기 어려워요. 다른 날짜를 다시 골라 주세요.",
  },
  en: {
    ackBtn: "I confirm", ackFirst: "Open your payslip and check it first", ackQ: "Have you checked your payslip (hours, amounts, deductions)?", ackDone: "Confirmed ✓ {d}", ackPill: "Employee confirmed ✓", ackWait: "Not yet confirmed",
    myFinal: "Your payslip (final)", myFinalOpen: "View payslip", cardCol: "Time card",
    share: "Finalize · show to staff", unshare: "Undo finalize", sharedPill: "Final", sharedStaff: "Final · to be paid", shareHelp: "Finalizing locks the figures and shows this payslip to the employee",
    emp_full: "Full name (for payslips)", emp_fullHelp: "Printed on payslips. Empty = the name above", emp_resigned: "Resigned on", emp_resignedHelp: "Removes them from payroll & schedule lists. Staff login stays open until 7 days after the 13th-month payment, then closes", resign13: "Final pay · 13th month", resign13Help: "Basic earned in the year of resignation ÷ 12. Due within 30 days of separation (DOLE LA 06-20)", resignDue: "Due by {d}", accessUntil: "Staff login until {d}", accessOpen: "Login closes 7 days after the 13th-month payment", pinClosed: "Your account was closed after resignation", punchResigned: "You can't clock in or out after your resignation date", resignedTag: "Resigned {d}",
    app: "Paltong Payroll", login: "Sign in", id: "ID", pw: "Password", logout: "Sign out", changePw: "Change password", newPw: "New password (6+ chars)",
    d13_title: "📅 Choose the date to receive your 13th month pay", e13_moved: "moved to Dec 19+ (was {d})", e13_req: "early request {d}", e13_okQ: "Approve {n}'s 13th month on {d}?", e13_noQ: "Decline {n}'s early request? (date stays)", e13_paidX: "Paid: {names} — see the 13th month tab and History", hist_13: "13th month paid", d13_moved: "📢 From the owner: there are many payments this month, so the 13th month is moved to Dec 19 or later (your old date {d}). Choose again below from Dec 19 – Dec 24. If you do not choose, you get it on Dec 24 with everyone. If you really need it earlier, send an 'early request' at the bottom.", d13_earlyBtn: "I really need it earlier · request with reason", d13_earlyAgain: "Request again", d13_earlyTitle: "Request 13th month earlier", d13_earlyHelp: "Send this only if you really need it before Dec 19. If the owner approves, you get it on that date. Until then your current date (or Dec 24) stays.", d13_earlyDay: "Date you want it", d13_earlyWhy: "Reason (required)", d13_earlyPh: "e.g. hospital bill, family matter, tuition…", d13_earlySend: "Send request", d13_earlyBad: "Enter a date (tomorrow – Dec 23) and a reason", d13_earlyReqFirst: "First check the amount in the 13th month card above and press 'Request'", d13_earlySent: "Sent. The owner will check it", d13_earlyWait: "🙏 Early request {d} · waiting for the owner", d13_earlyOk: "✅ Early request approved · you get it on {d}", d13_earlyNo: "❌ Early request {d} · not approved (your date stays)", d13_help: "Choose the exact date you want to receive your 13th month pay. If you do not choose, you get it on Dec 24 with everyone. Up to Dec 23 only one person can take each day; Dec 24 is the day everyone not paid yet receives it together. The owner is notified when you choose.", d13_pick: "Date to receive it", d13_save: "Choose this date", d13_q: "Receive your 13th month pay on {d}?", d13_done: "Saved · the owner was notified", d13_mine: "📅 Your date: {d}", d13_change: "Change date", d13_none: "No dates are free. Please tell the manager.", d13_taken: "Someone already chose that date — the same day is not allowed. Please choose another one.", d13_adm: "📅 Date {d}", d13_admAsk: "📅 choosing a date (Dec 24 if none)", d13_all: "with everyone", d13_noReq: "⚠️ You have not requested your 13th month pay yet. To get it on the date you chose, check the amount and press 'Request' before that date. If you do not request it, you get it on Dec 24 with everyone, even if you chose a date.", r13_must: "⚠️ Check the amount and request it with the button below to get it on the date you chose. If you do not request it, you get it on Dec 24 with everyone, even if you chose a date.", d13_admNoReq: "⚠️ not requested → Dec 24", d13_late: "⚠️ You requested after the date you chose, so you get it on Dec 24. You can choose another date.", d13_admLate: "⚠️ requested after the date → Dec 24", d13_payday: "⚠️ Sorry, {d} is too close to payday, so we cannot give your 13th month pay on that day. Please choose another date.",
    tab_pay: "Payroll", tab_sched: "Schedule", tab_emp: "Staff", tab_ledger: "Advances · shortages · bonuses", tab_hist: "History", tab_13: "13th month", tab_set: "Settings",
    y13: "Year", y13help: "13th-month pay = total basic salary earned in the year ÷ 12 (under a year: whatever was earned = automatic pro-rata) · due by Dec 24. Basic excludes OT, holiday extras, maintenance allowance and bonuses. Adds payrolls saved in the app (paid + draft); basic earned before the app is entered manually in the Staff tab.",
    c13_basicApp: "Basic (app)", c13_basicBefore: "Before app", c13_total: "Total basic", c13_periods: "Periods", c13_amount: "13th (÷12)", c13_avg: "Monthly avg (1yr+)", c13_proj: "Year-end est.", c13_status: "Paid", c13_pay: "Record payment", c13_paid: "Paid", c13_unpaid: "Unpaid", c13_unpay: "Undo",
    c13_projHelp: "By date hired (1 year by Dec 24?) — under 1 year: ÷12; 1 year+: monthly avg = app basic ÷ periods × 2. Periods = half-month payrolls (1–15 / 16–end) saved in the app this year, drafts included. Year-end est. = under 1 year: remaining halves filled at the average ÷12 / 1 year+: monthly avg (reference only)", c13_noHire: "No date hired → set it in the Staff tab", c13_total_row: "Total", c13_draftNote: "includes draft payrolls",
    emp_before: "Basic earned this year before the app (for 13th month)", emp_beforeHelp: "Basic salary received Jan–Sep this year before the app (no OT / allowances). 0 if unknown",
    sil_title: "Paid leave (SIL)", lv_title: "Leave request", lv_help: "Choose the type and the first and last day — the whole period is sent at once (up to 14 days). 7 or more days ahead and 4 days or less → approved right away and put in the schedule. Less than 7 days ahead, or 5 days or more → the manager approves it. ⛔ On weekdays, leave that would leave a shift in the schedule with nobody is rejected automatically. Fridays and Saturdays: allowed if you request 10+ days ahead; less than 10 days ahead you must write a reason and the manager approves it.", lv_needReason: "{d} is a Friday/Saturday less than 10 days ahead, so please write a reason. Send again with the reason and the manager will approve it.", lv_gap: "⛔ Rejected automatically: with you off on {d} a shift in the schedule would have nobody. Please choose another day.", lv_kind: "Type", lv_off: "1 Day off", lv_sil: "SIL", lv_mpv: "Monthly paid vacation", lv_offS: "Day off (unpaid)", lv_off7: "A day off must be requested at least 7 days ahead (from {d})", pend_title: "🔔 Waiting for approval", push_ask: "📲 Get request/approval alerts on this phone", push_on: "Turn on push", push_later: "Later", push_done: "✅ Push is on — a test alert was sent", push_ios: "On iPhone: Share → Add to Home Screen first, then open from the icon and tap again", push_unsup: "This browser does not support push (use Chrome on Android)", push_denied: "Notifications are blocked — allow them in the browser site settings", push_menu: "🔔 Push alerts", push_state_on: "This device: on ✅", push_state_off: "This device: off", push_test: "Send test", push_off: "Turn off on this device", push_devices: "{n} device(s)", pend_leave: "Leave {n}", pend_punch: "Clock reasons {n}", pend_cash: "Cash shortage {n}", lv_silS: "Paid leave · {n} left", lv_mpvS: "Perfect attendance · {n}", k_lv_off: "Day off", k_lv_sil: "SIL", k_lv_mpv: "Monthly paid vacation", lv_from: "First day", lv_to: "Last day (empty = one day)", lv_days: "{n} day(s) · {d}", lv_q: "Request {k} · {d} ({n} day(s))? {w}", lv_qAuto: "It is approved right away and put in the schedule.", lv_qShort: "Less than 7 days ahead, so the manager must approve it.", lv_qLong: "5 days or more, so the manager must approve it.", lv_auto: "✅ Approved · added to the schedule", lv_manual: "Sent · waiting for the manager", lv_pickKind: "Choose the type", lv_max: "Up to 14 days per request", lv_order: "The last day is before the first day", lv_noMpv: "No monthly paid vacation for {m} ({n} available)", lv_alreadyOff: "{d}: already a day off", lv_locked: "{d}: the schedule for this day is confirmed. Please ask the manager.", lv_warn: "⚠️ Schedule rules", mpv_title: "Monthly paid vacation (Contract §3.2)", mpv_help: "No unexcused absence, no late and no undertime (early out) in a month → 1 paid leave day from the next month (SIL, sick and bereavement leave are fine · undertime counts from 2027). Request it for any day you want; unused days carry over to the next month. Whatever is left expires on December 31 and cannot be converted to cash (days earned in 2026: end of the next month). It is decided when both payrolls of the month are final.", mpv_row: "{m} perfect → use in {c}", mpv_st_counting: "This month — in progress", mpv_st_waiting: "Decided after payroll", mpv_st_none: "Not perfect", mpv_st_available: "1 day available · until {e}", mpv_st_pending: "Request pending", mpv_st_used: "Used {d}", mpv_st_expired: "Expired", mpv_col: "Monthly vac.", intro_rewatch: "Watch the app video again", intro_sub: "This video explains the app. Watch it to the end and confirm to continue.", intro_err: "The video could not load. Check the internet connection and open the app again.", sig_contract: "Sign exactly the same as your signature on your contract.", sig_previewQ: "Is this the same as your contract signature? You cannot change it after saving.", bd_title: "🎂 Birthday incentive (automatic)", bd_help: "If there is no late, early-out or absence in the 3 months before the birthday, a ₱{a} bonus dated the birthday is added automatically (paid in the cutoff with the birthday). Decided on the birthday; the result and the reason stay here. Birthdays are set in the Staff tab or by the employee in My info.", bd_paid: "Paid ₱{a}", bd_denied: "Not paid", bd_norec: "Not enough records (check by hand)", bd_ok: "Upcoming · no problem so far", bd_bad: "Upcoming · has a problem", bd_none: "No employee has a birthday entered", bd_missing: "No birthday: {n}", sig_title: "Please sign first", sr_title: "Request paid leave (SIL)", sr_help: "Pick the days you want off and send the request; the manager approves it. Once approved the day is SIL in the schedule and it is paid. You can request from tomorrow.", sr_day: "Date", sr_reason: "Reason (optional)", sr_send: "Request SIL", sr_q: "Request {n} day(s): {d}? It is final after the manager approves.", sr_done: "Requested · waiting for the manager", sr_left: "{n} day(s) available", sr_list: "My leave requests", sr_cancel: "Cancel request", sr_need: "Pick a date", sr_past: "{d}: only dates from tomorrow up to 6 months ahead", sr_dup: "{d}: already SIL or already requested", sr_nobal: "Not enough SIL left ({n} day(s) available)", st_cancelled: "Cancelled", sr_adminTitle: "🌴 Leave requests", sr_adminHelp: "Requests 7+ days ahead and 4 days or less are approved automatically and only listed here. Requests less than 7 days ahead or 5+ days long need your approval (the whole period at once). Day off → OFF (unpaid) · SIL and monthly paid vacation → SIL (paid; the Cash Book shows off). Day-off requests that break schedule rules show ⚠️.", sr_none: "No SIL requests to check", sr_curPlan: "Current schedule", sr_leftAfter: "{n} SIL day(s) left", sig_help: "Sign with your finger in the box below. This signature goes on explanation letters, confirmations, cash-advance slips and payslips you confirmed. Once saved you cannot change it yourself (only the admin can reset it).", sig_clear: "Clear", sig_save: "Save signature", sig_empty: "Please sign", sig_saved: "Signature saved", sig_mine: "My signature", sig_on: "Signature on file {d}", sig_off: "No signature", sig_reset: "Reset signature", sig_resetDone: "Signature removed. They sign again at next sign-in.", stab_home: "Home", stab_adv: "Advance", adv_title: "Request a cash advance", adv_help: "Requests are approved automatically. It is deducted from the payroll that includes the request date. Cash is given at the restaurant; GCash is sent to your GCash. It is also recorded in the Cash Book automatically.", adv_via: "How do you want to receive it?", adv_cash: "💵 Cash", adv_gcash: "📱 GCash", adv_viaNeed: "Choose Cash or GCash", adv_viaL: "via {v}", adv_amount: "Amount (₱)", adv_reason: "Reason (optional)", adv_send: "Request advance", adv_q: "Request a ₱{a} advance by {v}? It is approved automatically and deducted from the {p} payroll.", adv_done: "Advance requested · auto-approved", adv_bad: "Enter an amount of at least 1", adv_lim: "Advance limit this cutoff", adv_limHelp: "Limit = your pay this cutoff ({d} scheduled days) − deductions due − advances already taken", adv_limM: "Limit = half your monthly salary − deductions due − advances already taken", adv_pay: "Pay this cutoff", adv_dLate: "Late deduction ({m} min)", adv_dShort: "Cash shortage", adv_dOther: "Other deductions", adv_dGov: "Statutory (SSS etc.)", adv_left: "You can request", adv_usedL: "Already taken", adv_over: "Over the limit. You can request up to ₱{a} more this cutoff.", adv_none: "No more advances this cutoff (limit used up or no schedule).", adv_list: "My advances", adv_print: "Advance slip", adv_app: "📱 app request", adv_needSig: "Please register your signature first", sil_selfT: "SIL already used this year", sil_selfHelp: "Enter only the days NOT already recorded in the app (half day = 0.5). Do not count the 'already recorded' days below. ⚠️ Once saved you cannot change it. If it is wrong, tell the admin.", sil_selfRec: "SIL already recorded in the app (do not count these): {d}", sil_selfRecNone: "No SIL recorded in the app yet", sil_selfQ: "Save {n} SIL days already used this year? You cannot change it after saving.", sil_selfDone: "Saved · {n} days ({d}) · ask the admin to change it", sil_locked: "Already saved, so you cannot change it. Please tell the admin.", sil_bad: "Enter a number from 0 to 30 (steps of 0.5)", sil_selfAdm: "entered by staff {d}", sil_redoT: "📝 Enter your SIL days left again (last time)", sil_redoHelp: "Enter how many SIL (paid leave) days you have left now (half day = 0.5). ⚠️ This is the last time, and only what you enter now counts. You cannot change it after saving. The app already takes off the dates below, so enter the days left after those.", sil_redoUsed: "Used (in the app): {d}", sil_redoPl: "Planned SIL: {d}", sil_redoQ: "Save {n} SIL days left? This is the last time — you cannot change it.", sil_redoDone: "Saved: {n} SIL days left ({d}) · ask the admin to change it", sil_redoAdm: "staff entered {n} left · {d}", sil_help: "Service Incentive Leave (SIL): base days − days used = days left. Days set as SIL in the schedule are shown separately as planned. The monthly paid vacation (Contract §3.2) is counted separately.", sil_base: "Base", sil_before: "Used before the app", sil_earned: "Perfect +", sil_used: "Used", sil_planned: "Planned", sil_left: "Left", sil_months: "Perfect attendance", sil_perfect: "Perfect ✓ → +1 in {c}", sil_not: "late / undertime / absent", sil_none: "none yet", sil_dates: "Days used", sil_plDates: "Planned days", p13_title: "13th month (estimate if you work until December)", p13_help: "Basic pay from this year's finalized/paid payrolls, plus the remaining periods up to December 31 at your average basic pay (as if you keep working). No OT, night diff, premiums or incentives.", p13_req: "You can request it from November 7", p13_open: "View 13th-month slip", p13_ack: "I confirm", p13_acked: "Confirmed {d}", p13_period: "Period", p13_basic: "Basic pay", p13_estRow: "estimate", p13_sum: "Total basic (to December)", p13_by12: "Total ÷ 12", p13_avgM: "One-month average (1 year+ of service)", p13_final: "Estimated 13th month", p13_note: "This is an estimate assuming you work until December. It may change with your actual work; the final amount is what the manager records when paying.", p13_due: "13th month (if working until December)", p13_dueHelp: "Same calculation as the staff screen: basic pay from finalized payrolls + remaining periods at the average. Shows when the employee viewed the slip and pressed confirm.", p13_notAck: "not yet", p13_toDate: "so far", my13: "My 13th-month pay", my13help: "Estimate from the basic pay (no OT, night diff, premiums, maintenance or incentives) of payrolls paid this year. 1 year+ of service = one month average; under a year = total ÷ 12. Paid by Dec 24. The final amount is what the admin records.", my13_basic: "Basic pay this year ({n} payrolls)", my13_by12: "÷ 12 (under 1 year)", my13_avg: "One-month average (1 year+)", my13_est: "Estimated 13th month", my13_1yr: "1 year+", my13_under: "under 1 year",
    employee: "Employee", period: "Pay period", first: "1st – 15th", second: "16th – 30th", month: "Month",
    daily: "Daily rate", monthlyRate: "Monthly salary (OT-inclusive)", breakH: "Meal break (hrs/day)", allowDay: "Maintenance (₱/duty day)",
    roster: "Half-month shift roster", off: "Off", wkend: "Weekend",
    type_regular: "Worked", type_half: "Half day (½)", type_rest: "Rest day worked (130%)", type_special: "Special holiday worked (+30%)", type_specialRest: "Special holiday + rest day (150%)", type_holiday: "Regular holiday worked (+1 day)", type_holidayRest: "Regular holiday + rest day (260%)", type_holidayOff: "Regular holiday off (1 day)", type_sil: "Paid leave (1 day)", type_excused: "Excused absence — bereavement (paid 1 day · sick until Nov)", type_excusedUnpaid: "Excused absence — sick / bereavement (unpaid · no attendance problem)", type_absent: "Unexcused absence (unpaid)", type_off: "Off",
    fill: "Fill", fillHelp: "\"Load app clock-ins\" fills each date with the in/out times the employee tapped in the app (the attendance record). Fill the rest with a shift or the Cash Book schedule; tap a date to make it a day off.",
    restDay: "Weekly rest day", dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    custom: "Time card (enter times)", inT: "In", outT: "Out", otDay: "OT", otAuto: "Empty = from the shift (10h base + 1h break, the rest is OT · 12h = 1h OT) · type the card figure to override",
    late: "Tardiness / undertime (minutes)", lateHelp: "daily ÷ 10 ÷ 60 · per minute ₱", lateHelpC: "actual unworked minutes only (daily ÷ 8 ÷ 60) · per minute ₱", incentive: "Manual incentive / allowance (+)", other: "Other deductions (−)",
    deductions: "Deductions · bonuses", payout: "Payout", payoutVia: "Paid via", payoutSplit: "part ₱", payoutRest: "rest in cash", payFee: "Transfer fee (GCash · Maya)", payFeeTot: "₱{a} leaves {v} in total (incl. fee · cash book auto)", payoutHelp: "Shows on the payslip as 'Paid: GCash 5,000 + Cash 2,075'. The number comes from the employee's info (GCash / bank account).", payLine: "Paid", ledgerAuto: "Applied automatically this period (advances · shortage · bonuses)", none: "none",
    gov: "Statutory deductions (employee share)", perMonth: "mo", govFixed: "Fixed statutory deductions (monthly, employee share)", govFixedHelp: "Monthly amount actually remitted — half is deducted each payroll. Leave empty for none (ticking it on the payroll screen uses the table estimate)", govShare: "Half each payroll (15th & 30th)", govFull: "Whole month once, on the 30th payroll", govHelp: "The month's contribution comes out of that month's pay (half each = half on the 15th and half on the 30th / once = all on the 30th). Uses the fixed amount from the Staff tab, otherwise the reference SSS 5% · PhilHealth 2.5% · Pag-IBIG 2% (max ₱200)",
    result: "Computation", basic: "Basic pay (days × daily)", basicC: "Basic pay (hours × hourly)", basicM: "Basic pay (monthly ÷ 2)", premium: "Holiday extra (special +30% · regular +1 day)", premiumC: "Rest-day / holiday premium", ot: "Overtime (hours × daily÷{h})", otC: "Overtime 125%", nd: "Night differential (10%)", otIncl: "Overtime (within the built-in 1h/day · not paid separately)", otExtra: "Overtime (beyond the built-in 1h/day · 125%)", basicSplit: "　└ basic {b} + built-in OT {o}", penalty: "Late penalty (same as late amount)",
    silPay: "Paid leave", holOff: "Regular holiday paid (not worked)", allowance: "Motorcycle maintenance ({d} days × ₱{a})", absentDed: "Absence deduction ({d} days)",
    lateDed: "Tardiness / undertime", gross: "Gross pay", dedHead: "── Deductions ──", dedTotal: "Total deductions", otherManual: "manual entry (payroll screen)", govSSS: "SSS (employee share)", govPH: "PhilHealth (employee share)", govPI: "Pag-IBIG (employee share)", adv: "Cash advances (CA)", shortage: "Cash shortage", bonus: "Bonus (highest-sales day · new menu)", retro: "Back pay (missed in an earlier payroll)", net: "Net pay",
    summary: "{d} days{hd} · OT {o}h · leave {s} days", summaryC: "{d} days · {h}h · OT {o}h · night {n}h · leave {s} days", halfSum: " + {n} half", netLbl: "Net pay",
    for13: "Basic for 13th-month pay", riderNote: "Delivery fee & fuel are paid same day in cash (cash book Staff tab) · not part of payroll", monthlyNote: "₱30,000 = basic 25,945 + built-in OT 4,055 (1h/day within 08–18) · daily 994.70 · hourly 124.34 · other OT (after 18:00), rest day 130%, holidays and night diff paid on top · absence & tardiness at the daily/hourly rate · 13th month on the basic 25,945",
    save: "Save", saved: "Saved", markPaid: "Record as paid", paid: "Paid", draft: "Draft", unpay: "Undo paid", paidOn: "Paid on", paidVia: "Paid via", slip: "Payslip", print: "Print", printSimple: "Print simple (58mm)", printA4: "Print detail (A4)", printBatch: "Print all (6 per A4)", delete: "Delete", confirmDel: "Delete this?", yes: "Delete", cancel: "Cancel", no: "No", ok: "Yes", close: "Close",
    emp_add: "Add employee", emp_name: "Name", emp_pos: "Position", pos_waiter: "Waiter / Server", pos_kitchen: "Kitchen", pos_rider: "Rider", pos_other: "Other",
    emp_status: "Employment status", st_regular: "Regular", st_probationary: "Probationary", st_fixed: "Fixed-term", st_other: "Other", emp_hired: "Date hired", hired_title: "Date hired", hired_help: "Enter your first working day at Paltong exactly as in your contract.", hired_pay: "Your 13th month pay is paid as the amount confirmed by the Pay app. A wrong date can make the amount wrong, so enter it exactly.", hired_save: "Save", hired_need: "Pick a date", hired_bad: "Pick a date up to today", hired_q: "Is your date hired {d}? You cannot change it after saving.", hired_locked: "Already saved. If it is wrong, tell the manager.", hired_selfTag: "🔒 entered by staff {d}", hired_prevTag: "before {d}", emp_bday: "Birthday", emp_active: "Active", emp_note: "Note",
    emp_payType: "Pay type", pt_daily: "Daily", pt_monthly: "Monthly (OT-inclusive)",
    led_add: "Add record", led_kind: "Kind", k_advance: "Advance", k_shortage: "Cash shortage", k_bonus: "Bonus (+)", k_retro: "Back pay (+)", k_other: "Other deduction", led_date: "Date", led_amount: "Amount", led_note: "Note", led_noteKo: "Note (Korean)", led_noteEn: "Note (English)", led_noteHelp: "Shown when the app or payslip is in English (falls back to the Korean note)",
    led_verified: "Investigated · responsibility established", led_auth: "Written authorization on file", led_applies: "→ applied to {p} payroll", led_deducted: "applied", led_pending: "pending", led_filter_all: "All",
    bonusHint: "Contract §6 highest-sales-day bonus = the period's top sales day × 2% ÷ staff who worked that day (button below computes it from the cash book + clock-ins) · kitchen new menu ₱500 (§5) · birthday incentive ₱500 (§3.4, 3 perfect months) · perfect month → 1 paid leave day (§3.2) as day type 'Paid leave'",
    topBonus: "Compute highest-sales-day bonus", topTitle: "Highest-sales-day bonus (contract §6)", topDay: "Highest-sales day", topSales: "Total sales", topPool: "Pool (2%)", topEach: "Each", topStaff: "On duty that day (from clock-ins) — untick to exclude", topSave: "Save as bonuses", topNone: "No cash book sales in this period", topDone: "Saved ₱{a} bonus for {n} staff (applied to the payroll of that period)", topExists: "A highest-sales-day bonus is already saved for this period",
    hist_empty: "No saved payrolls yet. Save one from the Payroll tab.", total: "Total",
    holReg: "regular holiday", holSp: "special day", hol_title: "Holiday calendar", hol_help: "Days listed here are included in payroll automatically. Worked: special day 130% · regular holiday 200% (on a rest day 150% / 260%); a regular holiday not worked is paid 100%. Add new ones (e.g. Eid al-Fitr) when they are announced.", hol_add: "Add", carryIn: "↩ carried", carryInNone: "excluded", carryOut: "→ next pay", carryHelp: "Pay periods are 1–15 (paid on the 15th) and 16–30. The 1–15 pay covers work up to the 14th's night shift (clock-out on the morning of the 15th); all work on the 15th (day or night) is carried into the 16–30 payroll automatically. In a 31-day month the 16–30 pay covers work up to the 29th's night shift (clock-out on the morning of the 30th). All work on the 30th (day or night) and the 31st is carried into the next 1–15 payroll automatically (rows marked ↩).",
    tab_due: "To pay", due_help: "Calculated automatically, nothing to save: Cash Book schedule + app clock-ins (actual times where present) + advances, bonuses, shortages, gov deductions. Staff already saved in the Payroll tab use what was saved. Net = gross − deductions. Tap a name to open it.",
    due_total: "Total to pay", due_people: "{n} payslips", due_payday: "Pay day {d}", due_overdue: "Past pay day", due_byVia: "By payout method",
    due_ppl: "{n} staff", due_auto: "auto", due_saved: "saved", due_days: "Worked", due_calc: "Calculating from the schedule…", due_paidX: "{n} already paid, not included: {names}", due_prev: "Earlier periods not paid yet (saved)", due_cnt: "Staff", due_gross: "Gross", due_ded: "Deductions", due_net: "Net pay", due_list: "Per employee", due_missingHelp: "Save them to include them in the total.",
    due_missing: "Not saved yet this period ({p})", due_empty: "Nothing left to pay — every saved payroll is paid.",
    set_wage: "Default daily rate (minimum wage)", set_break: "Default meal break (hours)", set_gov: "Statutory deduction defaults", set_lang: "Language", set_rider: "Rider maintenance (₱/duty day)", set_kitchen: "Kitchen monthly default", set_mbasic: "Basic part of the monthly salary (rest = built-in OT)", set_mot: "Built-in OT in the monthly (hours/working day)", set_hpd: "Paper method · hours per day (OT hourly = daily ÷ this)", set_penalty: "Paper method · late penalty (extra deduction equal to the late amount)", emp_scheme: "Pay scheme", sch_contract: "₱718 contract (8h · OT 125% · night 10%)", sch_paper: "Paper method · old contract (daily × days · OT daily÷10)", scheme_contract: "contract", scheme_paper: "paper", penOn: "Deduct (paper method)", penOff: "Do not deduct",
    contract: "How pay is computed (chosen per employee in the Staff tab)", contractText: [
      "[₱718 contract (new contracts 2026-10-01, all staff except Erika)] ₱718/day · 8h/day, hourly = daily ÷ 8 · shift hours over 8 (rounded down to ½h) = overtime 125% · night (10pm–6am) +10% · rest day 130% · special holiday 130% · regular holiday 200% (100% if off) · late = actual unworked minutes only (no penalty)",
      "[Paper method · old contract (Erika ₱750, 5-month old contract)] the old daily rate · basic = days worked × daily (shift length doesn't matter, half day ½) · a day = a 10-hour shift · past 10h the first hour is the unpaid break, the rest is overtime (12h shift = 10h base + 1h break + 1h OT, ½h steps) or type the card figure · OT hour = daily ÷ 10 (790 → 79) · no 125%, no night diff · late = minutes × daily ÷ 10 ÷ 60 + a penalty of the same amount · special holiday +30% · regular holiday +1 day (also when off)",
      "Common — paydays 15th & 30th (the 15th pay covers up to the 14th's night shift; work on the 15th goes in the 16–30 pay) · paid leave 1 day = daily · rider motorcycle maintenance ₱100 per duty day in payroll (not in 13th month) · delivery fee paid same day (not payroll) · advance (CA) 1st–15th → 15th payroll, 16th on → 30th · net rounded up to the peso",
      "Kitchen monthly contract (Jonel) — ₱30,000 = basic 25,945 + built-in OT 4,055 (08–18, 1h/day) · daily = 25,945×12÷313 = 994.70, hourly 124.34 · fixed 15,000 per half · OT after 18:00 at 125%, rest day worked 130%, holiday and night extras on top · absence 994.70/day, tardiness 2.07/min · 13th month on the basic 25,945",
      "13th month on basic only (no OT, night diff, premiums, maintenance, incentives) · 1yr+ = one month average",
    ],
    noPerm: "No permission (owner only)", paidLocked: "A paid payroll can only be changed by the owner", loginFail: "Wrong ID or password",
    pickEmp: "Pick an employee first", deleted: "Deleted", weekendHelp: "Fri · Sat = weekend",
    fromSched: "Load Cash Book schedule", fromPunch: "Load app clock-ins", punchLoaded: "Filled {n} days from app clock-ins{x}", punchIncomplete: " · {n} days left empty (missing in or out)", punchNone: "No app clock-ins for this period", punchList: "App clock-ins (this period)", punchAdd: "Add record", punchIn: "In", punchOut: "Out", punchAt: "Time", punchAdmin: "entered by admin",
    clock: "Clock in / out", clockHelp: "Tap when you arrive and when you leave. These records are the basis of your paid hours.", clockedIn: "Clocked in · since {t}", clockedOut: "Clocked out · {t}", notIn: "Not clocked in yet", clockDone: "{k} recorded {t}", clockDup: "Already tapped a moment ago", clockRecent: "Recent", clockToday: "Today", schedLoaded: "Loaded {n} days from the Cash Book schedule", schedNone: "This employee isn’t on the Cash Book schedule for this period", fillAll: "Fill all", tapOff: "Tap a date to make it a day off (tap again to work)",
    cbTitle: "Cash Book shortages · cash · GCash · Maya (to check)", cbHelp: "🔁 Shift check (from 2026-11-16): staff cannot close when the book doesn't match; the next shift hands the difference over and it lands here as the responsibility of the worker who saved the draft → the worker chooses in the payroll app: write a reason (you decide) / salary deduction (own consent) / refill now. Older flow below (e.g. closes saved with the owner account): responsibility goes to the employee who completed (took payment for) the order, not whoever did the closing — suggested from the order app. When counted cash, or the GCash / Maya balance photo, at a mid-close or close is less than the book, it lands here. For GCash / Maya the same shortage carried to the next checkpoints comes in once; only a new increase adds another. Nothing is deducted automatically — investigate, assign the responsible waiter, then tick both 'responsibility established' and 'written authorization' in Advances & shortages before it comes off pay.", cbNone: "No shortages to check", cbDone: "Handled", cbMid: "Mid-close", cbFinal: "Close", cbCounted: "Counted", cbReal: "Balance photo", cbBook: "Book", cbBy: "Counted by", cbReason: "Reason", cbDuty: "On duty", is_open: "To check", is_assigned: "Waiter assigned", is_dismissed: "Resolved (no deduction)", is_wait_emp: "Waiting for the worker", is_wait_owner: "Your decision needed", is_wait_fill: "Waiting for refill", is_filled: "Refilled", is_noted: "Recorded",
    ho_tag: "🔁 Shift check", ho_worker: "worker {w}", ho_checker: "checked by {c}", ho_empReason: "Worker's reason", ho_choice_deduct: "chose salary deduction", ho_choice_fill: "chose to refill now", ho_choice_unknown: "doesn't know why", ho_noEmp: "No payroll employee matched — pick the responsible employee and it goes to them",
    ho_assign: "Send to this employee", ho_decideT: "The worker wrote a reason — please decide", ho_waive: "Waive (no deduction)", ho_charge: "Employee pays (salary deduction or refill)", ho_decNote: "Note (optional)", ho_over: "over", ho_short: "short",
    mc_title: "🧾 Cash Book difference — my responsibility (shift check)", mc_help: "The next shift re-checked the close you saved as a draft and it did not match the book. Anything wrong is the worker's (whoever saved the draft) responsibility.", mc_line: "{d} {s} · {a} {k} ₱{m}", mc_by: "Checked by: {c}",
    mc_know: "✍️ I know why", mc_unknown: "🤷 I don't know why", mc_reasonL: "Why it was wrong", mc_reasonPh: "e.g. gave a customer ₱100 extra change / forgot to enter an expense", mc_send: "Send", mc_sent: "Sent · the owner will check", mc_needR: "Please write the reason",
    mc_pickT: "What do you want to do?", mc_deduct: "💸 Deduct from my salary", mc_fill: "💵 I'll put the money back now", mc_deductQ: "Agree to deduct ₱{m} from your salary? (recorded as your own consent)", mc_fillQ: "Put ₱{m} back into the restaurant {a} now. It is done when the staff who receives it confirms in the Cash Book.", mc_overQ: "Record as 'don't know why'? (no deduction for over)",
    mc_ownerCharge: "The owner decided you pay — choose salary deduction or refill now.", mc_done: "Done", mc_st_wait_owner: "Owner is checking", mc_st_wait_fill: "Waiting for refill — put the money in and ask the staff on duty to tap 'Money received'", mc_st_filled: "Refilled", mc_st_assigned: "Salary deduction", mc_st_dismissed: "Waived (no deduction)", mc_st_noted: "Recorded",
    cbLaw: "Don’t split a shortage among everyone on duty. Give the waiter a chance to explain and assign it only to the one person found responsible. It is deducted only after you tick 'responsibility established' and 'written authorization on file'.", cbWho: "Responsible employee (who completed the order)", cbSug: "Suggested: {n}", cbSugWhy: "Based on who completed the order — not who did the closing", cbSales: "{a} sales since the last checkpoint · who completed each order", cbExact: "amount matches", cbNoSales: "No {a} sales in this window — check by hand", cbNoStaff: "no staff recorded", cbAssign: "Add as this employee’s shortage (unverified)", cbAssigned: "Added — deducted after verification & authorization", cbDismissLbl: "Found it / book mistake (note)", cbFoundPh: "e.g. found in drawer next day / sale entered wrong", cbDismiss: "Resolved — no deduction", notDeducted: "not deducted (needs verification & consent)",
    asStaff: "Staff", asAdmin: "Admin", empNo: "Employee no.", pin: "PIN (numbers)", pinFirst: "First time? PIN is 0000", pinWrong: "Wrong number or PIN", pinLocked: "Locked for 10 minutes after 5 wrong tries",
    newPinTitle: "Set your PIN", newPinHelp: "First sign-in. Choose your own 4–6 digit PIN (not 0000).", newPin: "New PIN", newPin2: "New PIN again", pinMismatch: "The PINs don’t match", pinBad: "Use 4–6 digits (not 0000)", pinSaved: "PIN saved",
    a2h_title: "Add to Home Screen", a2h_btn: "Add to Home Screen", a2h_later: "Later", a2h_ios: "Tap the Share button ⬆️ below → 'Add to Home Screen' to open it like an app.", a2h_other: "Open the browser menu ⋮ → 'Add to Home screen' or 'Install app'.", a2h_inapp: "You can't add it from inside Messenger. Tap ⋯ (top right) → 'Open in browser' (Chrome/Safari), then add it.", awayErr: "You can only clock in/out at the restaurant. Connect to the restaurant Wi-Fi or turn on your phone's location (GPS) and try again.", locWait: "Checking location…", sg_title: "Clock in/out only at the restaurant", sg_help: "When on, clocking works only on the restaurant Wi-Fi (registered internet) or inside the restaurant radius (GPS). If the internet provider changes the restaurant's address, press 'register this internet' again at the restaurant.", sg_on: "On", sg_ips: "Registered restaurant internet", sg_ipAdd: "Register this internet as the restaurant (on the restaurant Wi-Fi)", sg_loc: "Restaurant location", sg_locSet: "Set my current location as the restaurant (at the restaurant)", sg_radius: "Allowed radius (m)", sg_none: "none", sg_locErr: "Couldn't get the location. Please allow location access.", rulesTitle: "Attendance rules (short)", rules: ["Early in: ① your previous-shift coworker left early → pick their name (confirmation; they get an alert) · paid if approved ② to avoid being late (personal) → confirmation, recorded as normal time.", "Late in: write the reason (explanation letter). The late time is deducted, and no perfect-attendance SIL bonus that month.", "Early out: write the reason (explanation letter). Paid only up to your clock-out.", "Late out: ① your next-shift coworker came late → pick their name (confirmation, alert) ② work reason (confirmation) → paid if approved ③ personal reason (explanation letter) → no extra pay.", "Extra pay is counted per minute and only after the manager approves."], rulesHall: "Hall staff: staying late for closing / the Cash Book is rejected. The books must be closed before your shift ends.", eqCover: "My previous shift coworker left early (work) · confirmation", eqPersonal: "To avoid being late (personal) · confirmation · recorded as normal time", liTitle: "You are late", liLbl: "Reason for being late (goes on the explanation letter)", eoTitle: "You are leaving early", eoLbl: "Reason for leaving early (goes on the explanation letter)", loRelief: "My next shift coworker came late (work) · confirmation", loWork: "Work reason · confirmation", loPersonal: "Personal reason · explanation letter (no extra pay)", whoLbl: "For who?", whoHelp: "The coworker you pick gets a confirmation alert.", whoNeed: "Please pick a coworker", whoSent: "Saved · waiting for the manager · {n} got a confirmation alert", mnTitle: "Please confirm", mnCover: "{n} wrote that they came in early on {t} because you (previous shift) left early. Is that right?", mnRelief: "{n} wrote that they stayed late on {t} because you (next shift) came late. Is that right?", mnYes: "Yes, that's right", mnNo: "No", lt_conf: "Confirmation", loTitle: "You are leaving late", loQ: "Why are you leaving late?", loYes: "Yes, for work (overtime agreement · extra pay)", loNo: "No, personal (explanation letter · no extra pay)", cbQ: "Is the work reason the Cash Book (closing the books)?", cbYes: "Yes, Cash Book / closing", cbNo: "No, other work", cbMsg: "The Cash Book must be fully closed before your shift ends, so this is not counted as overtime (rejected). Your clock-out is still recorded.", rsnWork: "What work (goes on the overtime agreement)", rsnPersonal: "Reason (goes on the explanation letter)", lt_ot: "Overtime agreement", lt_ex: "Explanation letter", eqTitle: "You are early", eqQ: "Why did you come in early?", eqYes: "Yes, for work (extra pay · write the reason)", eqNo: "No, personal (e.g. I live nearby) · record as normal time", rsnTitle: "This is different from your schedule", rsnPlan: "Schedule", rsnNow: "Now", rsnLate: "{n} min late", rsnEarly: "{n} min early", rsnNoShift: "No shift scheduled today", rsnLbl: "Reason (required)", rsnPh: "e.g. Heavy traffic / Stayed late because the restaurant was busy", rsnNeed: "Please write the reason", rsnSend: "Save reason and clock", rsnSent: "Saved · waiting for the manager", st_pending: "Waiting", st_approved: "Approved", st_rejected: "Rejected", rv_title: "Clock-in/out reasons", rv_help: "Any clock in/out that differs from the schedule (even 1 minute) needs a written reason from the employee and the manager's approval. An approved late clock-in counts as on time (reason accepted, no deduction); if marked 'Noted' (reason not accepted) or still pending, the late time is deducted. An early clock-in needs approval only when the employee chose 'for work' and wrote a reason; if approved, the early time is paid ('personal' is recorded as normal time). An approved late clock-out is paid as overtime for the extra time (per minute); pending or 'Noted' is not paid.", rv_none: "Nothing to review", rv_void: "Void (pressed by mistake)", rv_ok: "Approve", rv_no: "Noted", rv_st_rejected: "Noted", rv_print: "Print letter", rv_done: "Recently decided (30 days)", rv_letter: "Explanation letter", new_title: "What's new", new_ok: "Got it", r13_btn: "Check my 13th month slip & request", r13_hint: "Check that the amount above is right, then request. The owner gets a notification.", r13_ok: "✅ Amount is right · Request", r13_bad: "⚠️ Amount looks wrong", r13_q: "₱{a} — is the amount right? Request your 13th month pay now? The owner will be notified.", r13_done: "Requested · the owner was notified", r13_req: "💰 Requested {d} · waiting for payment", r13_badT: "Please write why the amount looks wrong", r13_badPh: "e.g. My Aug 16–31 pay seems missing", r13_badSend: "Send to the owner", r13_badDone: "Sent to the owner · you can request after it is checked", r13_disp: "⚠️ Asked: {n}", r13_early: "You can request the 13th month pay from November 7", r13_admReq: "Requested", stab_docs: "Documents", doc_hint: "🖨 Print → choose 'Save as PDF' as the printer to keep it as a file. 📤 Share sends it as an image or saves it to your gallery.", coe_title: "Certificate of Employment (COE)", coe_help: "Pick the purpose and a numbered COE is issued right away (with the owner's signature). Every issue is logged.", coe_staffHelp: "Issue your own Certificate of Employment for a bank, loan, visa, new job, etc. — print it or save it. The owner is notified when you issue one.", coe_purpose: "Purpose", coe_pick: "— choose —", coe_other: "Other (type it)", coe_salary: "Include my rate (daily / monthly)", coe_issue: "Issue COE", coe_needPurpose: "Please choose the purpose", docs_help: "Tap to open. Then 🖨 Print (or save as PDF) or 📤 Share (image).", docs_pay: "Payslips", docs_letters: "Explanation letters · confirmations (last 45 days)", docs_adv: "Cash advance slips", docs_13: "13th month pay", doc_share: "📤 Share (image)", doc_shareAgain: "📤 Tap again to share", doc_saved: "Saved as an image", doc_shareErr: "Couldn't make the image. Check the internet connection and try again.", netErr: "The internet connection is unstable, so it was not saved. Check Wi-Fi or mobile data and try again.", myEst: "Expected pay this period", myEstNote: "Note: based on the schedule, so it may change. If there are deductions (cash advances, statutory contributions, etc.), the amount may be adjusted.", myEstDays: "based on {n} scheduled days", myCalc: "My pay calculator (estimate)", myCalcHelp: "Pre-filled from the schedule (you can change it). Enter your shifts to see an estimate. Advances, bonuses and shortages are not included; the paid payslip is the official amount.", est: "Estimated net pay",
    sched_tap: "Tap to edit this day's clock records", sched_editHelp: "Fix or delete the in/out times, add a missing one below (an overnight clock-out goes on the next date)", sched_help: "Tap a cell to edit that day's clock records. Top line = time that goes into pay (approve / reject applied, ⏳ = waiting), small line = actual clock time (only when different), grey line = plan (waiters: Cash Book schedule; kitchen & riders: roster entered by admin). Yellow = not clocked out / one side missing.", sched_legend: "actual / plan", sched_real: "actual", sched_none: "—", mySched: "My schedule (Cash Book)", mySchedHelp: "Next 2 weeks · as planned in the Cash Book", sched_today: "today",
    myInfo: "My info", myInfoHelp: "You can update your contact, address, payout account and government numbers yourself. Name, position and pay are changed by the admin only.", infoSaved: "Your info is saved", empInfo: "Employee info (the employee can edit this)", i_phone: "Mobile", i_address: "Address", i_gcash: "GCash number", i_maya: "Maya number", i_bank_name: "Bank", i_bank_acct: "Account number", i_sss: "SSS no.", i_philhealth: "PhilHealth no.", i_pagibig: "Pag-IBIG no.", i_tin: "TIN", i_emergency_name: "Emergency contact (name · relation)", i_emergency_phone: "Emergency contact number", myPay: "My payslips", myLedger: "My advances & shortages", myShifts: "My shifts", notPaidYet: "not paid yet", noData: "Nothing yet", empNoLbl: "No.", resetPin: "Reset PIN (0000)", pinReset: "PIN reset to 0000. They set a new one at next sign-in.", pinSet: "PIN set", pinNotSet: "PIN not set (0000)",
  },
};
let lang = "ko"; try { lang = localStorage.getItem("pp-lang") || "ko"; } catch {}
// 직원 서류 문구 — 큰 I18N 줄과 따로 둬서 병합 충돌을 피함
Object.assign(I18N.ko, { doc_title: "📁 서류", doc_help: "COE·계약서 등 PDF나 사진을 보관해요 (1개 최대 8MB). 사장님만 볼 수 있어요.", doc_name: "서류 이름", doc_namePh: "예: COE", doc_file: "파일 (PDF·사진)", doc_up: "올리기", doc_none: "보관된 서류가 없어요", doc_open: "열기", doc_need: "파일을 골라 주세요", doc_big: "파일이 너무 커요 (최대 8MB)", doc_type: "PDF·PNG·JPG·WEBP만 올릴 수 있어요", doc_saved: "서류를 저장했어요", doc_delQ: "이 서류를 삭제할까요?", doc_loading: "불러오는 중…", doc_needTbl: "서류 기능 DB 설정 전이에요 (supabase/pr_docs.sql 실행 필요)" });
Object.assign(I18N.en, { doc_title: "📁 Documents", doc_help: "Keep COE, contracts and other PDFs or photos here (max 8MB each). Only the owner can see them.", doc_name: "Document name", doc_namePh: "e.g. COE", doc_file: "File (PDF / photo)", doc_up: "Upload", doc_none: "No documents yet", doc_open: "Open", doc_need: "Choose a file", doc_big: "The file is too big (max 8MB)", doc_type: "Only PDF, PNG, JPG or WEBP", doc_saved: "Document saved", doc_delQ: "Delete this document?", doc_loading: "Loading…", doc_needTbl: "Documents are not set up in the database yet (run supabase/pr_docs.sql)" });
const t = k => I18N[lang][k] ?? I18N.ko[k] ?? k;
const pinErr = (err, fallback = "pinWrong") => t(err === "locked" ? "pinLocked" : err === "closed" ? "pinClosed" : err === "resigned" ? "punchResigned" : fallback);
// 재직 중이거나, 이 기간 시작일 이후 퇴사한 직원 (마지막 급여 계산용)
const onPayroll = (e, start) => !e.info?.no_payroll && (e.active || (!!e.resigned_on && e.resigned_on >= start));   // no_payroll: paid outside the restaurant payroll (Mina, manager)
const tf = (k, vars) => Object.entries(vars).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, b), t(k));

/* ---------- helpers ---------- */
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; else if (v != null && v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
};
const money = v => (+v || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const noteOf = l => !l ? "" : lang === "en" ? (l.note_en || l.note || "") : (l.note || l.note_en || "");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const periodLabel = (s, e) => `${s.slice(0, 7)} · ${+s.slice(8) === 1 ? t("first") : t("second")}`;
let toastT; function toast(msg) { const el = document.getElementById("toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2200); }
// opts.lock = true → 바깥을 눌러도 안 닫힘 (버튼으로만 닫기)
function sheet(content, opts = {}) {
  const root = document.getElementById("sheetRoot"); root.innerHTML = "";
  const bg = h("div", { class: "sheet-bg", onclick: e => { if (e.target === bg && !opts.lock) close(); } }, h("div", { class: "sheet" }, content));
  const close = () => root.innerHTML = ""; root.append(bg); return close;
}
// opts.ask = true → 질문용 (아니요 / 네), 기본은 삭제 확인 (취소 / 삭제)
function confirmSheet(msg, onYes, opts = {}) {
  const ask = !!opts.ask;
  const close = sheet([h("h3", { style: "white-space:pre-line" }, msg), h("div", { class: "row" }, h("span", { class: "sp" }),
    h("button", { class: "btn", id: ask ? "ask-no" : null, onclick: () => close() }, t(ask ? "no" : "cancel")),
    h("button", { class: "btn " + (ask ? "primary" : "danger"), id: ask ? "ask-yes" : null, onclick: () => { close(); onYes(); } }, t(ask ? "ok" : "yes")))]);
}
function field(label, input, help) { return h("div", { class: "f" }, h("label", {}, label), input, help && h("small", {}, help)); }
function sel(opts, value, attrs = {}) {
  const s = h("select", attrs); for (const [v, l] of opts) s.append(h("option", { value: v }, l)); s.value = value; return s;
}
const isNetErr = e => e instanceof TypeError && /fetch|network|load failed/i.test(e.message || "");
const errMsg = e => isNetErr(e) ? t("netErr") : e.message === "NO_PERMISSION" ? t("noPerm") : e.message === "PAID_LOCKED" ? t("paidLocked") : e.message;
const payTypeOf = emp => emp?.pay_type || "daily";

/* ---------- state ---------- */
const S = { user: null, settings: null, employees: [], tab: "req", pay: null };
const root = document.getElementById("root");

let HOL = {};
async function boot() {
  const ok = await db.init();
  try { HOL = Object.fromEntries((await db.listHolidays()).map(x => [x.day, x])); } catch {}
  if (!ok) {
    // staff phone that signed in before → straight in, until Sign out
    let no = ""; try { no = localStorage.getItem("pp-empno") || ""; } catch {}
    if (loginMode === "staff" && no && savedTok()) return staffSignIn(no, "tok:" + savedTok());
    return renderLogin();
  }
  S.user = await db.me();
  S.settings = await db.getSettings().catch(() => ({ min_wage: 718, break_hours: 1, sss_on: false, philhealth_on: false, pagibig_on: false, gov_share: 0.5, rider_allowance: 100, kitchen_monthly: 30000 }));
  S.employees = await db.listEmployees(true);
  try { S.sigs = await db.listSignatures(); } catch { S.sigs = {}; }
  render();
  autoFinalize().catch(() => {});
}

let loginMode = "staff"; try { loginMode = localStorage.getItem("pp-login") || "staff"; } catch {}
function renderLogin(err) {
  if (loginMode === "staff") return renderStaffLogin(err);
  const id = h("input", { type: "text", id: "lid", autocomplete: "username", placeholder: "admin" });
  const pw = h("input", { type: "password", id: "lpw", autocomplete: "current-password" });
  const form = h("form", { onsubmit: async e => { e.preventDefault(); try { await db.signIn(id.value, pw.value); boot(); } catch { renderLogin(t("loginFail")); } } },
    h("div", { class: "card" }, h("h1", {}, t("app")), modeSwitch(), field(t("id"), id), field(t("pw"), pw), err && h("div", { class: "err" }, err),
      h("button", { class: "btn primary", type: "submit" }, t("login")), langSwitch()));
  root.innerHTML = ""; root.append(h("div", { class: "login" }, form));
}
function modeSwitch() {
  const set = m => { loginMode = m; try { localStorage.setItem("pp-login", m); } catch {} renderLogin(); };
  return h("div", { class: "row seg" },
    h("button", { type: "button", class: "btn sm", id: "mode-staff", "aria-pressed": loginMode === "staff", onclick: () => set("staff") }, t("asStaff")),
    h("button", { type: "button", class: "btn sm", id: "mode-admin", "aria-pressed": loginMode === "admin", onclick: () => set("admin") }, t("asAdmin")));
}
/* ================= 직원 본인 보기 (번호 + PIN) ================= */
const EMP = { no: "", pin: "", data: null, tab: "home" };
function renderStaffLogin(err, typedNo) {
  let last = typedNo || ""; if (!last) try { last = localStorage.getItem("pp-empno") || ""; } catch {}
  const no = h("input", { type: "text", id: "eno", inputmode: "numeric", autocomplete: "username", placeholder: "00001", value: last });
  const pin = h("input", { type: "password", id: "epin", inputmode: "numeric", autocomplete: "current-password", maxlength: 6, placeholder: "••••" });
  const form = h("form", { onsubmit: async e => { e.preventDefault(); await staffSignIn(no.value, pin.value); } },
    h("div", { class: "card" }, h("h1", {}, t("app")), modeSwitch(), field(t("empNo"), no), field(t("pin"), pin, t("pinFirst")), err && h("div", { class: "err", id: "elogin-err" }, err),
      h("button", { class: "btn primary", type: "submit", id: "elogin" }, t("login")), langSwitch()));
  root.innerHTML = ""; root.append(h("div", { class: "login" }, form));
}
/* staying signed in: after a PIN sign-in the phone keeps a device token (never the PIN) until Sign out */
const TOK_KEY = "pp-emp-tok";
const savedTok = () => { try { return localStorage.getItem(TOK_KEY) || ""; } catch { return ""; } };
const saveTok = tok => { try { tok ? localStorage.setItem(TOK_KEY, tok) : localStorage.removeItem(TOK_KEY); } catch {} };
async function staffSignIn(no, pin) {
  const auto = String(pin).startsWith("tok:");
  try {
    await db.init();
    const v = await db.empView(no, pin);
    if (!v.ok) { if (auto) { saveTok(""); return renderStaffLogin(null, no); } return renderStaffLogin(pinErr(v.err), no); }
    EMP.no = String(no).trim(); EMP.pin = String(pin);
    try { localStorage.setItem("pp-empno", EMP.no); } catch {}
    if (v.must_change) return renderSetPin(v.name);
    // Mina (manager, no_payroll): uses the admin login only — none of the staff screens / prompts (owner 2026-11-12)
    if (v.employee?.info?.no_payroll) { saveTok(""); EMP.pin = ""; loginMode = "admin"; try { localStorage.setItem("pp-login", "admin"); } catch {}
      return renderLogin(evL("관리자 로그인으로 들어오세요 (ID: mina)", "Please use the admin login (ID: mina)")); }
    if (!auto) try { const r = await db.empToken(EMP.no, pin); if (r.ok && r.token) { saveTok(r.token); EMP.pin = "tok:" + r.token; } } catch {}
    EMP.data = v; EMP.tab = "home"; renderStaffHome();
  } catch (e) { if (auto) return renderStaffLogin(null, no); renderStaffLogin(String(e.message || e), no); }
}
async function staffLogout() {
  const pin = EMP.pin; EMP.pin = ""; EMP.data = null; saveTok(""); EMP.notices = null; EMP.noticeLater = {}; EMP.newShown = false; EMP.newsIds = null; EMP.newsSeen = null; EMP.warn = null; EMP.warnErr = false; EMP.tcs = undefined; EMP.abs = null; EMP.fold = {}; EMP.brk = undefined; document.getElementById("break-float")?.remove();
  if (pin.startsWith("tok:")) try { await db.empLogout(EMP.no, pin); } catch {}
  renderStaffLogin();
}
function renderSetPin(name, err) {
  const a = h("input", { type: "password", id: "np1", inputmode: "numeric", maxlength: 6 }), b = h("input", { type: "password", id: "np2", inputmode: "numeric", maxlength: 6 });
  const form = h("form", { onsubmit: async e => { e.preventDefault();
      if (a.value !== b.value) return renderSetPin(name, t("pinMismatch"));
      if (!/^[0-9]{4,6}$/.test(a.value) || a.value === "0000") return renderSetPin(name, t("pinBad"));
      try { const r = await db.empSetPin(EMP.no, EMP.pin, a.value); if (!r.ok) return renderSetPin(name, pinErr(r.err, "pinBad"));
        toast(t("pinSaved")); await staffSignIn(EMP.no, a.value); } catch (er) { renderSetPin(name, String(er.message || er)); } } },
    h("div", { class: "card" }, h("h1", {}, t("newPinTitle")), h("p", { class: "muted" }, name ? name + " · " : "", t("newPinHelp")),
      field(t("newPin"), a), field(t("newPin2"), b), err && h("div", { class: "err", id: "np-err" }, err),
      h("button", { class: "btn primary", type: "submit", id: "np-save" }, t("save"))));
  root.innerHTML = ""; root.append(h("div", { class: "login" }, form));
}
const fullName = e => String(e?.info?.full_name || "").trim() || e?.name || "";
// riders have no meal break (they are on the road the whole shift) → every hour of the shift is paid
const breakFor = (emp, base) => emp?.position === "rider" ? 0 : (base == null || base === "" ? 1 : +base);
// payslip note: text after "[[ACK]]" is a separate statement the employee signs (e.g. "computation requested by the employee")
// several "[[ACK]]" parts = several statements, each with its own employee signature line
const noteParts = note => { const [main, ...acks] = String(note || "").split("[[ACK]]"); return { main: main.trim(), acks: acks.map(a => a.trim()).filter(Boolean) }; };
const ackBlock = (acks, name, sig, ackAt) => acks.length ? acks.map(a => h("div", { class: "slipAck" }, h("div", { class: "slipNote" }, a), h("div", { class: "sig one" }, h("div", {}, sig ? sigImg(sig, "") : null, "Employee / " + name, h("br"), "Signature · Date" + (sig ? " · " + fmtD(ackAt) : ""))))) : null;
// employee signature on a payslip: only once the employee has confirmed (ack) that payslip
const empSig = emp => emp?.signature || sigOf(emp?.id);
// employer signature goes on a payslip once it is final (shared with the employee or paid); staff only ever see final payslips
const slipFinal = P => !S.user || P.status === "paid" || !!P.shared_at || !!P.shared;
const slipSig = (emp, ackAt) => ackAt && empSig(emp) ? sigImg(empSig(emp), "") : null; // positioned above the signature line by CSS (.slip .sig .sigImg)
const INFO_KEYS = ["phone", "address", "gcash", "maya", "bank_name", "bank_acct", "sss", "philhealth", "pagibig", "tin", "emergency_name", "emergency_phone"];
const infoInputs = (info, idp) => Object.fromEntries(INFO_KEYS.map(k => [k, h("input", { type: k === "address" ? "text" : /phone|gcash|maya|acct/.test(k) ? "tel" : "text", id: idp + k, value: (info || {})[k] || "", maxlength: 200 })]));
/* ---- signature: drawn once by the employee, printed on letters, advance slips and confirmed payslips ---- */
const sigOf = id => (S.sigs || {})[id] || null;
// manager signature (Jonel, pr_settings.manager_id) — signed automatically on every document that needs a manager / employer signature
const mgrSig = () => (S.user ? sigOf(S.settings?.manager_id) : EMP.data?.mgr_sig) || null;
const mgrName = () => S.user ? (S.employees || []).find(e => e.id === S.settings?.manager_id)?.name || "" : EMP.data?.mgr_sig?.name || "";
const sigImg = (sig, style = "") => sig?.image ? h("img", { src: sig.image, alt: "signature", class: "sigImg", style }) : null;
const fmtD = d => d ? new Date(d).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" }) : "";
function sigPad() {
  const W = 600, H = 220, c = h("canvas", { width: W, height: H, id: "sig-pad", style: "width:100%;max-width:600px;aspect-ratio:600/220;background:#fff;border:2px dashed var(--line2);border-radius:10px;touch-action:none;display:block" });
  const g = c.getContext("2d"); g.lineWidth = 3.2; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#111";
  let down = false, last = null, inked = 0;
  const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  c.addEventListener("pointerdown", e => { down = true; last = pt(e); c.setPointerCapture?.(e.pointerId); e.preventDefault(); });
  c.addEventListener("pointermove", e => { if (!down) return; const p = pt(e); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); inked += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; e.preventDefault(); });
  const up = () => { down = false; }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("pointerleave", up);
  return { el: c, empty: () => inked < 40, clear: () => { g.clearRect(0, 0, W, H); inked = 0; },
    // crop to the ink so the saved image is small and fills the signature line
    data: () => { const d = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
      const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      return o.toDataURL("image/png"); } };
}
const TL = {
  introTitle: "Panoorin muna ang video",
  introSub: "Ito ang paliwanag kung paano gamitin ang app. Panoorin hanggang dulo.",
  introLeft: "Natitira: {s} segundo",
  introDone: "Tapos na ang video ✓",
  introCheck: "Napanood ko ang buong video at naintindihan ko.",
  introNext: "Susunod: pumirma →",
  sigTitle: "Pumirma ka",
  sigContract: "Dapat KAPAREHO ng pirma mo sa KONTRATA.",
  sigLocked: "Hindi na ito mababago pagkatapos i-save.",
  sigQ: "Kapareho ba ito ng pirma mo sa kontrata?",
  hiredTitle: "Petsa ng pagpasok sa trabaho",
  hiredSub: "Isulat nang TAMA ang unang araw mo sa Paltong (ayon sa kontrata).",
  hiredPay: "Ang 13th month pay ay ibibigay AYON SA HALAGANG KINUMPIRMA NG PAY APP. Kung mali ang petsa, maaaring mali rin ang halaga — kaya siguraduhing tama.",
  hiredLocked: "Hindi mo na ito mababago pagkatapos i-save. Kung mali, sabihin sa manager.",
  hiredQ: "Tama ba ang petsang ito? {d}",
  hiredSave: "I-save",
  hiredNow: "Nakatala ngayon: {d}",
  hiredNone: "Wala pang nakatala",
};
const INTRO_SRC = "intro-tl.mp4";
// plays the intro without letting the viewer skip ahead or speed it up; onEnd fires once it has played to the end
function introVideo(onEnd, onProgress) {
  const v = h("video", { src: INTRO_SRC, playsinline: true, controls: true, preload: "auto", controlslist: "nodownload noplaybackrate", disablepictureinpicture: true, id: "intro-video",
    style: "width:100%;max-height:70vh;background:#000;border-radius:10px;display:block" });
  let maxT = 0, ended = false;
  v.addEventListener("timeupdate", () => { if (!v.seeking && v.currentTime > maxT && v.currentTime - maxT < 1.5) maxT = v.currentTime; onProgress && onProgress(maxT, v.duration || 0); });
  v.addEventListener("seeking", () => { if (v.currentTime > maxT + 0.5) v.currentTime = maxT; });
  v.addEventListener("ratechange", () => { if (v.playbackRate !== 1) v.playbackRate = 1; });
  v.addEventListener("ended", () => { maxT = v.duration; if (!ended) { ended = true; onEnd && onEnd(); } });
  return v;
}
function renderIntro() {
  const chk = h("input", { type: "checkbox", id: "intro-ok", disabled: true });
  const next = h("button", { class: "btn primary", type: "button", id: "intro-next", disabled: true }, TL.introNext);
  const prog = h("div", { class: "muted", id: "intro-prog", style: "margin:8px 0" }, "");
  const err = h("div", { class: "err", hidden: true }, t("intro_err"));
  const vid = introVideo(() => { prog.textContent = TL.introDone; chk.disabled = false; },
    (m, d) => { if (d && chk.disabled) prog.textContent = TL.introLeft.replace("{s}", Math.max(0, Math.ceil(d - m))); });
  vid.addEventListener("error", () => { err.hidden = false; });
  chk.onchange = () => { next.disabled = !chk.checked; };
  next.onclick = async () => { next.disabled = true;
    try { const r = await db.empIntroDone(EMP.no, EMP.pin); if (!r.ok) throw new Error(pinErr(r.err));
      EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome();
    } catch (e) { toast(errMsg(e)); next.disabled = false; } };
  root.innerHTML = "";
  root.append(h("div", { class: "login" }, h("div", { class: "card", style: "max-width:640px" },
    h("h1", {}, "🎬 " + TL.introTitle), h("p", { style: "margin:0 0 2px" }, TL.introSub), h("p", { class: "muted", style: "margin:0 0 10px" }, t("intro_sub")),
    vid, prog, err,
    h("label", { class: "check", style: "margin:8px 0 12px" }, chk, " ", h("b", {}, TL.introCheck)),
    h("div", { class: "row" }, h("span", { class: "sp" }), next))));
}
function introSheet() { sheet([h("h3", {}, "🎬 " + t("intro_rewatch")), introVideo(), h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => document.getElementById("sheetRoot").innerHTML = "" }, t("close")))]); }
function renderSignFirst(err) {
  const pad = sigPad(), save = h("button", { class: "btn primary", type: "button", id: "sig-save" }, t("sig_save"));
  const doSave = async img => { save.disabled = true;
    try { const r = await db.empSetSignature(EMP.no, EMP.pin, img);
      if (!r.ok && r.err === "need_intro") { EMP.data = await db.empView(EMP.no, EMP.pin); return renderIntro(); }
      if (!r.ok && r.err !== "sig_locked") throw new Error(r.err === "bad_value" ? t("sig_empty") : pinErr(r.err));
      toast(t("sig_saved")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome();
    } catch (e) { save.disabled = false; renderSignFirst(errMsg(e)); } };
  save.onclick = () => { if (pad.empty()) return toast(t("sig_empty")); const img = pad.data();
    const close = sheet([h("h3", {}, TL.sigQ), h("p", { class: "muted", style: "margin:0 0 8px" }, t("sig_previewQ")),
      h("div", { style: "background:#fff;border:1px solid var(--line);border-radius:8px;padding:10px;text-align:center" }, h("img", { src: img, alt: "signature", id: "sig-preview", style: "max-width:100%;max-height:120px" })),
      h("p", { style: "margin:8px 0;font-weight:700;color:var(--bad)" }, "⚠️ " + TL.sigLocked),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", id: "sig-redo", onclick: () => { close(); pad.clear(); } }, "↺ " + t("sig_clear")),
        h("button", { class: "btn primary", id: "sig-confirm", onclick: () => { close(); doSave(img); } }, "✓ " + t("sig_save")))]); };
  root.innerHTML = "";
  root.append(h("div", { class: "login" }, h("div", { class: "card", style: "max-width:640px" }, h("h1", {}, "✍️ " + TL.sigTitle + " · " + t("sig_title")),
    h("div", { style: "background:#FFF4D6;border:1px solid var(--gold);border-radius:8px;padding:10px;margin-bottom:8px" },
      h("b", { style: "font-size:16px" }, "📄 " + TL.sigContract), h("div", {}, t("sig_contract")), h("div", { style: "margin-top:4px;color:var(--bad);font-weight:700" }, "⚠️ " + TL.sigLocked)),
    h("p", { class: "muted" }, (EMP.data?.employee?.name ? EMP.data.employee.name + " · " : "") + t("sig_help")), pad.el,
    err && h("div", { class: "err" }, err),
    h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "btn", type: "button", onclick: () => pad.clear() }, t("sig_clear")), h("span", { class: "sp" }), save),
    h("div", { class: "row", style: "margin-top:6px" }, langSwitch()))));
}
/* one-time screen: staff re-enter their date hired (owner 2026-11-09 · locked after saving · supabase/pr_hired_self.sql) */
function renderHiredFirst(err) {
  const emp = EMP.data.employee;
  const inp = h("input", { type: "date", id: "hired-self", max: today(), min: "2000-01-01", style: "font-size:20px;padding:10px;width:100%" });
  const save = h("button", { class: "btn primary", type: "button", id: "hired-save", style: "font-size:17px" }, "✓ " + TL.hiredSave + " · " + t("hired_save"));
  save.onclick = () => { const d = inp.value; if (!d) return toast(t("hired_need")); if (d > today() || d < "2000-01-01") return toast(t("hired_bad"));
    confirmSheet(TL.hiredQ.replace("{d}", d) + " · " + tf("hired_q", { d }), async () => {
      try { save.disabled = true; const r = await db.empSetHired(EMP.no, EMP.pin, d);
        // a retried save can answer "locked" when the first try already went through — then it is saved, not an error
        if (!r.ok && r.err === "hired_locked") { const v = await db.empView(EMP.no, EMP.pin); if (v?.employee?.hired_on === d) r.ok = true; }
        if (!r.ok) throw new Error(r.err === "hired_locked" ? t("hired_locked") : pinErr(r.err, "noData"));
        toast(t("saved")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); } catch (e) { save.disabled = false; renderHiredFirst(errMsg(e)); } }, { ask: true }); };
  root.innerHTML = "";
  root.append(h("div", { class: "login" }, h("div", { class: "card", style: "max-width:520px" }, h("h1", {}, "📅 " + TL.hiredTitle),
    h("div", { class: "muted", style: "margin:-6px 0 10px" }, t("hired_title")),
    h("div", { style: "background:#FFF4D6;border:1px solid var(--gold);border-radius:8px;padding:10px;margin-bottom:10px" },
      h("b", { style: "font-size:16px" }, TL.hiredSub), h("div", {}, t("hired_help")),
      h("div", { style: "margin-top:8px;padding:8px;background:#fff;border:2px solid var(--bad);border-radius:6px" }, h("b", { style: "font-size:15px" }, "💰 " + TL.hiredPay), h("div", { class: "muted" }, t("hired_pay"))), h("div", { style: "margin-top:4px;color:var(--bad);font-weight:700" }, "⚠️ " + TL.hiredLocked)),
    h("p", { class: "muted", style: "margin:0 0 6px" }, (emp.name ? emp.name + " · " : "") + (emp.hired_on ? TL.hiredNow.replace("{d}", emp.hired_on) : TL.hiredNone)),
    inp, err && h("div", { class: "err" }, err),
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), save),
    h("div", { class: "row", style: "margin-top:6px" }, langSwitch()))));
}
/* print one document on its own page (letters, advance slips).
   Android Chrome: window.print() returns right away and fires "afterprint" before the preview is drawn, so the
   copy must stay in the page until the next print — otherwise the whole page (every list) gets printed.
   #printOne is hidden on screen, so leaving it there is harmless. */
function clearPrint() {
  document.getElementById("printOne")?.remove(); document.getElementById("batchPrint")?.remove();
  document.body.classList.remove("print-one", "print-simple", "print-batch", "print-signed");
}
function printOneDoc(inner) {
  clearPrint();
  document.body.append(h("div", { id: "printOne" }, inner)); document.body.classList.add("print-one");
  window.print();
}
// 📤 share: turns the document into a PNG and opens the phone's share sheet (KakaoTalk, Messenger, Gallery …);
// browsers without file sharing download the PNG instead. getDoc → the element to capture.
function shareButton(getDoc, fileName, label) {
  let file = null;
  const btn = h("button", { class: "btn primary", type: "button" }, label || t("doc_share"));
  btn.onclick = async () => {
    try {
      btn.disabled = true;
      if (!file) { const doc = getDoc(); if (!doc) return; file = await docImage(doc, fileName); }
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: fileName }); }
        catch (e) { if (e.name === "NotAllowedError") { btn.textContent = t("doc_shareAgain"); return; } if (e.name !== "AbortError") throw e; }
      } else {
        const a = h("a", { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast(t("doc_saved"));
      }
    } catch (e) { console.error(e); toast(t("doc_shareErr")); }
    finally { btn.disabled = false; }
  };
  return btn;
}
// letter / slip preview: shows the document with 🖨 print (or save as PDF) and 📤 share
function docSheet(doc, fileName) {
  const close = sheet([h("div", { style: "overflow-x:auto;background:#fff;border:1px solid var(--line);border-radius:6px" }, doc),
    h("small", { class: "muted noprint", style: "display:block;margin-top:8px" }, t("doc_hint")),
    h("div", { class: "row noprint", style: "margin-top:8px;gap:8px;flex-wrap:wrap" }, h("span", { class: "sp" }),
      h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")),
      h("button", { class: "btn", type: "button", onclick: () => printOneDoc(doc.cloneNode(true)) }, "🖨 " + t("print")), shareButton(() => doc, fileName))]);
  return close;
}
// renders a copy of the document at A4-ish width (off screen) into a PNG file
async function docImage(doc, fileName) {
  const { default: html2canvas } = await import("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/+esm");
  const copy = doc.cloneNode(true); copy.style.maxWidth = "none"; copy.style.width = "720px";
  copy.querySelectorAll(".noprint, .btn").forEach(x => x.remove());   // same as print: no buttons in the picture, it ends at the signatures (owner 2026-12-15)
  const wrap = h("div", { style: "position:fixed;left:-10000px;top:0;width:720px;background:#fff" }, copy); document.body.append(wrap);
  try {
    await Promise.all([...copy.querySelectorAll("img")].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
    const canvas = await html2canvas(copy, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    const blob = await new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error("toBlob")), "image/png"));
    return new File([blob], fileName.replace(/[\\/:*?"<>|]+/g, "_") + ".png", { type: "image/png" });
  } finally { wrap.remove(); }
}
// signature line used on printed letters: signature image above the line, name/date below
const sigLine = (label, sig, date) => h("div", { style: "flex:1;font-size:13px" }, h("div", { style: "height:64px;display:flex;align-items:flex-end;justify-content:center" }, sigImg(sig, "max-height:60px;max-width:100%")),
  h("div", { style: "border-top:1px solid #000;padding-top:4px" }, label + (date ? " · " + date : "")));
function printAdvance(l, emp, sig) { docSheet(advDoc(l, emp, sig), `Cash advance - ${fullName(emp)} - ${l.biz_date}`); }
function advDoc(l, emp, sig) {
  const name = fullName(emp), p = periodForDate(l.biz_date);
  const reason = String(l.note || "").replace(/^📱 가불 신청 \(자동 승인\)( · )?/, "") || "";
  const row = (a, b) => h("tr", {}, h("th", { style: "text-align:left;width:38%;padding:6px;border:1px solid #999;background:#f3f3f3" }, a), h("td", { style: "padding:6px;border:1px solid #999" }, b));
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, "CASH ADVANCE / 가불 확인서"), h("div", { style: "text-align:center;margin-bottom:16px" }, "Paltong Restaurant"),
    h("table", { style: "width:100%;border-collapse:collapse;font-size:14px" },
      row("Employee name", name), row("Position", emp?.position || ""), row("Date", fmtD(l.biz_date + "T12:00:00+08:00")),
      row("Amount", "₱" + money(l.amount)), l.pay_via ? row("Received by", l.pay_via === "GCASH" ? "GCash" : "Cash") : null, row("Deducted from payroll", `${p.start} ~ ${p.end}`),
      row("Requested", l.self_req_at ? "In the app · auto-approved · " + new Date(l.self_req_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) : "Recorded by the manager"),
      reason ? row("Reason", reason) : null),
    h("p", { style: "font-size:13px;margin:14px 0 0" }, `I received a cash advance of ₱${money(l.amount)} and I authorize Paltong Restaurant to deduct this amount from my salary for the payroll period ${p.start} ~ ${p.end}.`),
    h("div", { style: "display:flex;gap:40px;margin-top:36px" }, sigLine("Employee signature", sig, fmtD(l.self_req_at || l.created_at)), sigLine("Manager signature" + (mgrName() ? " / " + mgrName() : ""), mgrSig(), fmtD(l.created_at))));
}
/* ---- Certificate of Employment (COE) — supabase/pr_coe.sql · staff self-issue (Documents tab) or owner (Staff tab) ---- */
const COE_POS = { waiter: "Service Crew", kitchen: "Kitchen Staff", rider: "Delivery Rider", other: "Staff" };
const COE_PURPOSES = ["Bank requirement", "Loan application", "Visa / travel", "New employment", "Government (SSS / PhilHealth / Pag-IBIG)", "School requirement", "Personal record"];
const longDate = d => new Date(String(d).length === 10 ? d + "T12:00:00+08:00" : d).toLocaleDateString("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric" });
const ordDay = n => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
// "Bank requirement" → "bank requirement purposes"; keeps SSS / PhilHealth / Pag-IBIG spelled right
const coePurposeText = p => p.replace(/^[A-Z](?=[a-z])/, ch => ch.toLowerCase()).replace(/^government/i, "government") + (/purpose/i.test(p) ? "" : " purposes");
function coeDoc(emp, c) {
  const name = fullName(emp).toUpperCase(), pos = COE_POS[emp.position] || "Staff";
  const now = new Date(c.issued_at || Date.now()), md = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Manila" }));
  const until = emp.resigned_on ? `until ${longDate(emp.resigned_on)}` : "up to the present";
  const pay = emp.pay_type === "monthly" ? (+emp.monthly_rate ? `₱${money(emp.monthly_rate)} per month` : "") : (+emp.daily_rate ? `₱${money(emp.daily_rate)} per day` : "");
  const P = (txt, st = "") => h("p", { style: "font-size:15px;line-height:1.7;text-align:justify;margin:0 0 14px;" + st }, txt);
  return h("div", { class: "slip", style: "font-family:Georgia,'Times New Roman',serif;color:#000;background:#fff;padding:36px 40px;max-width:720px" },
    h("div", { style: "text-align:center;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:8px" }, h("div", { style: "font-size:20px;font-weight:700;letter-spacing:2px" }, "PALTONG RESTAURANT"), h("div", { style: "font-size:13px" }, "603 Remedios St. Malate, Manila, Philippines")),
    h("div", { style: "display:flex;justify-content:space-between;font-size:12px;margin-bottom:26px" }, h("span", {}, "No. " + (c.no || "—")), h("span", {}, longDate(now.toISOString()))),
    h("h2", { style: "text-align:center;letter-spacing:3px;margin:0 0 28px;font-size:22px" }, "CERTIFICATE OF EMPLOYMENT"),
    P("TO WHOM IT MAY CONCERN:", "font-weight:700"),
    P([`This is to certify that `, h("b", {}, name), ` ${emp.resigned_on ? "was" : "is"} employed by Paltong Restaurant as `, h("b", {}, pos), emp.hired_on ? ` from ` : "", emp.hired_on ? h("b", {}, longDate(emp.hired_on)) : "", ` ${until}.`]),
    c.salary && pay ? P([emp.resigned_on ? "The employee's last rate was " : "The employee's current rate is ", h("b", {}, pay), "."]) : null,
    P(`This certification is issued upon the request of ${emp.resigned_on ? "the former employee" : "the employee"} for ${c.purpose ? coePurposeText(c.purpose) : "whatever legal purpose it may serve"}.`),
    P(`Issued this ${ordDay(md.getDate())} day of ${md.toLocaleString("en-US", { month: "long" })} ${md.getFullYear()} at Manila, Philippines.`),
    h("div", { style: "margin-top:44px;width:260px" }, h("div", { style: "height:64px;display:flex;align-items:flex-end" }, sigImg(mgrSig(), "max-height:60px;max-width:100%")),
      h("div", { style: "border-top:1px solid #000;padding-top:4px;font-size:14px" }, h("b", {}, mgrName() || "Owner"), h("div", { style: "font-size:13px" }, "Owner / Manager, Paltong Restaurant"))),
    h("div", { style: "margin-top:30px;font-size:11px;color:#444" }, `Not valid without signature. Verify with Paltong Restaurant · ${c.no || ""}`));
}
// purpose + salary → issue (numbered + logged on the server) → preview with print / share
function coeSheet(emp, issue) {
  const sel0 = h("select", { id: "coe-purpose" }, h("option", { value: "" }, t("coe_pick")), ...COE_PURPOSES.map(p => h("option", { value: p }, p)), h("option", { value: "_other" }, t("coe_other")));
  const other = h("input", { type: "text", id: "coe-other", maxlength: 80, placeholder: "e.g. Apartment rental", hidden: true });
  sel0.onchange = () => { other.hidden = sel0.value !== "_other"; if (!other.hidden) other.focus(); };
  const sal = h("input", { type: "checkbox", id: "coe-salary" });
  const go = h("button", { class: "btn primary", type: "button", id: "coe-issue" }, t("coe_issue"));
  go.onclick = async () => {
    const purpose = sel0.value === "_other" ? other.value.trim() : sel0.value;
    if (!purpose) return toast(t("coe_needPurpose"));
    try { go.disabled = true; const r = await issue(purpose, sal.checked); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
      close(); docSheet(coeDoc(emp, { no: r.no, issued_at: r.issued_at, purpose, salary: sal.checked }), `COE - ${fullName(emp)} - ${r.no}`);
    } catch (e) { go.disabled = false; toast(errMsg(e)); }
  };
  const close = sheet([h("h3", {}, "📄 " + t("coe_title")), h("small", { class: "muted" }, t("coe_help")),
    field(t("coe_purpose"), sel0), other, h("label", { class: "check", style: "margin-top:8px" }, sal, t("coe_salary")),
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), go)]);
}
/* ---- staff: Documents tab — every paper of their own, to print / save as PDF / share as an image ---- */
function myDocsTab(v, emp) {
  const me = { ...emp, info: emp.info };
  const item = (title, sub, onclick) => h("div", { class: "item", style: "cursor:pointer", onclick }, h("div", { class: "t" }, title), sub ? h("div", { class: "s" }, sub) : null, h("div", { class: "m" }, "📄"));
  const list = (rows, empty = t("noData")) => h("div", { class: "list" }, rows.length ? rows : h("span", { class: "muted" }, empty));
  const paid = (v.payrolls || []).filter(p => (p.status === "paid" || p.shared) && p.result);
  const openSlip = p => payslip({ start: p.period_start, end: p.period_end, daily_rate: p.daily_rate, status: p.status, paid_on: p.paid_on, paid_via: p.paid_via, note: p.note || "", ack_at: p.ack_at, pay_type: p.pay_type || "daily", monthly_rate: p.monthly_rate }, { name: emp.name, position: emp.position, info: emp.info, signature: v.signature }, p.result);
  const letters = (v.punches || []).filter(q => q.reason).map(q => ({ employees: { name: emp.name, position: emp.position, info: emp.info }, punched_at: q.at, kind: q.kind, mode: q.mode, plan_shift: q.plan, dev_min: q.dev, status: q.status, reason: q.reason }));
  const advs = (v.ledger || []).filter(l => l.kind === "advance");
  const year = new Date().getFullYear();
  const P13 = proj13(paid.map(p => ({ start: p.period_start, end: p.period_end, basic: +p.result.basicFor13th || 0 })), year, emp);
  return [
    h("div", { class: "card", id: "my-coe", style: "border:2px solid var(--gold)" }, h("h2", {}, "📄 " + t("coe_title")), h("small", { class: "muted" }, t("coe_staffHelp")),
      h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "my-coe-btn", onclick: () => coeSheet(me, (p, s) => db.empCoe(EMP.no, EMP.pin, p, s)) }, t("coe_issue")))),
    h("div", { class: "card" }, h("h2", {}, t("docs_pay")), h("small", { class: "muted" }, t("docs_help")),
      list(paid.map(p => item(periodLabel(p.period_start, p.period_end), (p.status === "paid" ? t("paid") + " " + (p.paid_on || "") : t("sharedStaff")) + " · ₱" + money(p.result.net), () => openSlip(p))))),
    h("div", { class: "card" }, h("h2", {}, t("docs_letters")),
      list(letters.map(p => item(`${isConf(p) ? t("lt_conf") : t("lt_ex")} · ${fmtDT(p.punched_at)}`, "“" + p.reason + "”", () => docSheet(letterDoc(p, v.signature), letterName(p)))))),
    (() => { const c = h("div", { class: "card", id: "my-abs-docs" }); const fill = rows => { c.innerHTML = ""; c.append(h("h2", {}, "🤒 " + evL("결석 확인서·사유서", "Absence letters")),
        list(patFold(rows).map(a => item(`${isPat(a) ? evL("출산휴가", "Paternity leave") : absIsConf(a) ? t("lt_conf") : t("lt_ex")} · ${absDaysL(a)}`, absKindL(a.kind) + " · " + absStL(a), () => docSheet(absDoc(a, me, v.signature), absDocName(a, me)))))); };
      if (EMP.abs) fill(EMP.abs); else loadMyAbs().then(fill); return c; })(),
    (() => { const c = h("div", { class: "card", id: "my-warn-docs" }); const fill = rows => { c.innerHTML = ""; if (!rows.length) { c.hidden = true; return; } c.hidden = false;
        c.append(h("h2", {}, "⚠️ " + evL("경고 통지서 · IR", "Warning notices · IR")), list(rows.map(w => item(`${absDayL(String(w.day))} · ${warnCatL(w.cat)}`, warnTagL(w) + " · " + (w.ack_at ? evL("사인함 ", "Signed ") + fmtD(w.ack_at) : evL("사인 전", "Not signed yet")), () => docSheet(warnDoc(w, me, v.signature, rows), warnDocName(w, me)))))); };
      c.hidden = true; if (EMP.warn) fill(EMP.warn); else loadMyWarn().then(fill); return c; })(),
    h("div", { class: "card" }, h("h2", {}, t("docs_adv")),
      list(advs.map(l => item(`${l.biz_date} · ₱${money(l.amount)}`, l.deducted ? t("led_deducted") : t("led_pending"), () => printAdvance(l, emp, v.signature))))),
    NOTICES.some(n => noticeAgreed(n.id)) ? h("div", { class: "card", id: "my-notices" }, h("h2", {}, "📢 " + evL("공지 동의서", "Notice agreements")),
      list(NOTICES.filter(n => noticeAgreed(n.id)).map(n => item(n.title[lang] || n.title.en, evL("동의함 ", "Agreed ") + fmtD(noticeAgreed(n.id).agreed_at), () => printNotice(n, emp, v.signature, noticeAgreed(n.id).agreed_at))))) : null,
    emp.info?.no_payroll ? null : h("div", { class: "card" }, h("h2", {}, t("docs_13")),
      list([item(`${year} · ${t("p13_final")} ₱${money(P13.amount)}`, t("p13_open"), () => slip13(emp, year, P13))]))];
}
/* ---- staff: cash advance tab ---- */
function myAdvTab(v, emp) {
  const L = v.adv_limit || null, left = L ? +L.left : 0;
  const amt = h("input", { type: "number", id: "adv-amt", min: 1, max: left || 1, step: 1, inputmode: "numeric", placeholder: "500" });
  const rsn = h("input", { type: "text", id: "adv-rsn", maxlength: 200 });
  const send = h("button", { class: "btn primary", type: "submit", id: "adv-send" }, t("adv_send"));
  let via = "";
  const viaBtn = (code, lbl) => h("button", { class: "btn", type: "button", "data-via": code, style: "flex:1;padding:12px;font-weight:700",
    onclick: ev => { via = code; ev.currentTarget.parentNode.querySelectorAll("[data-via]").forEach(b => { const on = b.dataset.via === via; b.classList.toggle("primary", on); b.setAttribute("aria-pressed", on); }); } }, lbl);
  const viaRow = h("div", { id: "adv-via", style: "margin-top:8px" }, h("label", { style: "display:block;font-size:13px;margin-bottom:4px" }, t("adv_via")),
    h("div", { class: "row", style: "gap:8px" }, viaBtn("CASH", t("adv_cash")), viaBtn("GCASH", t("adv_gcash"))));
  const viaName = v => v === "GCASH" ? "GCash" : t("adv_cash").replace(/^\S+\s/, "");
  const td = today(), per = periodForDate(td);
  const form = h("form", { class: "card", id: "adv-form", onsubmit: e => { e.preventDefault();
      const a = +amt.value; if (!(a >= 1)) return toast(t("adv_bad"));
      if (L && a > left) return toast(tf("adv_over", { a: money(left) }));
      if (!via) return toast(t("adv_viaNeed"));
      confirmSheet(tf("adv_q", { a: money(a), v: viaName(via), p: periodLabel(per.start, per.end) }), async () => { send.disabled = true;
        try { const r = await db.empAdvance(EMP.no, EMP.pin, a, rsn.value.trim(), via);
          if (!r.ok) { if (r.err === "need_sig") { toast(t("adv_needSig")); return renderSignFirst(); }
            throw new Error(r.err === "over_limit" ? tf("adv_over", { a: money(r.limit?.left || 0) }) : r.err === "bad_value" ? t("adv_bad") : r.err === "bad_via" ? t("adv_viaNeed") : pinErr(r.err)); }
          toast(t("adv_done")); EMP.data = await db.empView(EMP.no, EMP.pin); EMP.tab = "pay"; renderStaffHome();
        } catch (er) { toast(errMsg(er)); send.disabled = false; } }, { ask: true }); } },
    h("h2", {}, t("adv_title")), h("small", { class: "muted" }, t("adv_help")),
    L ? h("div", { id: "adv-limit", style: "margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:8px" },
      h("div", { class: "row", style: "align-items:baseline;flex-wrap:wrap" }, h("b", {}, t("adv_lim")), h("span", { class: "muted" }, " " + periodLabel(L.start, L.end)), h("span", { class: "sp" }),
        h("span", { class: "muted" }, t("adv_left") + " "), h("span", { class: "money", style: "font-size:24px;font-weight:800" }, "₱" + money(left))),
      h("small", { class: "muted" }, emp.pay_type === "monthly" ? t("adv_limM") : tf("adv_limHelp", { d: L.days })),
      h("table", { class: "lines", style: "width:100%;font-size:13px;margin-top:6px" },
        [[t("adv_pay"), L.pay ?? L.limit, ""], [tf("adv_dLate", { m: L.late_min || 0 }), L.late, "−"], [t("adv_dShort"), L.shortage, "−"], [t("adv_dOther"), L.other, "−"], [t("adv_dGov"), L.gov, "−"], [t("adv_usedL"), L.used, "−"]]
          .filter(([, val, sg], i) => i === 0 || +val > 0).map(([lbl, val, sg]) => h("tr", {}, h("td", {}, lbl), h("td", { class: "r money" }, sg + "₱" + money(val)))))) : null,
    left > 0 || !L ? h("div", { class: "grid2", style: "margin-top:8px" }, field(t("adv_amount"), amt), field(t("adv_reason"), rsn)) : h("p", { class: "muted" }, t("adv_none")),
    left > 0 || !L ? viaRow : null,
    left > 0 || !L ? send : null);
  const advs = (v.ledger || []).filter(l => l.kind === "advance");
  const list = h("div", { class: "card", id: "adv-list" }, h("h2", {}, t("adv_list")), advs.length ? h("div", { class: "list" }, advs.map(l => { const p = periodForDate(l.biz_date);
    const why = noteOf(l).replace(/^📱 (가불 신청 \(자동 승인\)|Advance request \(auto-approved\))( · )?/, "");
    return h("div", { class: "item" }, h("div", { class: "t" }, l.biz_date, " ", h("span", { class: "pill " + (l.deducted ? "paid" : "draft") }, l.deducted ? t("led_deducted") : t("led_pending")), l.self_req_at ? " " + t("adv_app") : ""),
      h("div", { class: "s" }, tf("led_applies", { p: periodLabel(p.start, p.end) }), l.pay_via ? " · " + tf("adv_viaL", { v: viaName(l.pay_via) }) : "", why ? ` · ${why}` : "",
        h("div", {}, h("button", { class: "btn sm", type: "button", style: "margin-top:6px", onclick: () => printAdvance(l, emp, v.signature) }, "🖨 " + t("adv_print")))),
      h("div", { class: "m money neg" }, "−" + money(l.amount))); })) : h("span", { class: "muted" }, t("noData")));
  return [form, list];
}
/* ---- staff: own info (contact, payout, gov numbers) — pay fields are admin-only ---- */
function myInfoCard(emp) {
  const inp = infoInputs(emp.info, "mi-");
  const bday = h("input", { type: "date", id: "mi-bday", value: emp.birthday || "" });
  const save = h("button", { class: "btn primary", type: "submit", id: "mi-save" }, t("save"));
  return h("details", { class: "card", id: "my-info" }, h("summary", {}, h("b", {}, t("myInfo"))),
    h("small", { class: "muted" }, t("myInfoHelp")),
    h("form", { onsubmit: async e => { e.preventDefault(); save.disabled = true;
        try { const info = Object.fromEntries(INFO_KEYS.map(k => [k, inp[k].value.trim()]));
          const r = await db.empUpdateInfo(EMP.no, EMP.pin, info, bday.value || null);
          if (!r.ok) throw new Error(["locked", "closed", "resigned"].includes(r.err) ? pinErr(r.err) : r.err);
          emp.info = { ...(emp.info || {}), ...info }; if (bday.value) emp.birthday = bday.value; toast(t("infoSaved"));
        } catch (er) { toast(errMsg(er)); } save.disabled = false; } },
      h("div", { class: "grid2" }, field(t("emp_name"), h("div", { style: "padding:9px 0" }, emp.name)), field(t("emp_bday"), bday), ...INFO_KEYS.map(k => field(t("i_" + k), inp[k]))),
      save),
    mySilSelf(EMP.data?.sil_sum),
    h("div", { style: "margin-top:12px" }, h("button", { class: "btn sm", type: "button", id: "mi-intro", onclick: introSheet }, "🎬 " + t("intro_rewatch")), " ", h("button", { class: "btn sm", type: "button", id: "mi-new", onclick: () => { EMP.tab = "board"; renderStaffHome(); window.scrollTo(0, 0); } }, "🆕 " + t("new_title"))),
    EMP.data?.signature ? h("div", { id: "mi-sig", style: "margin-top:14px;padding-top:12px;border-top:1px solid var(--line)" }, h("b", {}, t("sig_mine")), h("div", {}, sigImg(EMP.data.signature, "max-height:70px;background:#fff;border-radius:6px;padding:4px")), h("small", { class: "muted" }, tf("sig_on", { d: fmtD(EMP.data.signature.signed_at) }))) : null);
}
/* ---- staff: SIL days LEFT — re-entered once (owner 2026-11-14: "마지막이고 이번에 적는 것만 인정"), then locked (owner can still change it).
   Server sets used_before = allowance − app-used − planned − left (pr_emp_set_sil_left, supabase/pr_sil_redo.sql). card=true → Home card until saved. */
function mySilSelf(x, card) {
  if (!x) return null;
  if (x.self_left_at && card) return null;
  if (x.sil_from) return null;   // under 1 year: no SIL yet (owner 11/17)
  const md = a => (a || []).slice().sort().map(d => d.slice(5).replace("-", "/")).join(", ");
  const box = card ? h("div", { class: "card", id: "my-sil-redo", style: "border:2px solid var(--gold)" }, h("h2", {}, t("sil_redoT")))
    : h("div", { id: "mi-sil", style: "margin-top:14px;padding-top:12px;border-top:1px solid var(--line)" }, h("b", {}, t("sil_redoT")));
  if (x.self_left_at) return box.append(h("p", { class: "muted", style: "margin:6px 0 0" }, tf("sil_redoDone", { n: +x.self_left || 0, d: new Date(x.self_left_at).toLocaleDateString() }))), box;
  const inp = h("input", { type: "number", id: card ? "home-sil-n" : "mi-sil-n", step: 0.5, min: 0, max: 30, inputmode: "decimal", value: "", style: "width:90px;text-align:right" });
  const btn = h("button", { class: "btn primary", type: "button", id: card ? "home-sil-save" : "mi-sil-save", onclick: () => {
    const n = inp.value === "" ? NaN : +inp.value;
    if (!(n >= 0 && n <= 30 && n * 2 === Math.floor(n * 2))) return toast(t("sil_bad"));
    confirmSheet(tf("sil_redoQ", { n }), async () => { btn.disabled = true;
      try { const r = await db.empSetSilLeft(EMP.no, EMP.pin, n);
        if (!r.ok) throw new Error(r.err === "sil_locked" ? t("sil_locked") : r.err === "bad_value" ? t("sil_bad") : pinErr(r.err));
        toast(t("saved")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome();
      } catch (er) { toast(errMsg(er)); btn.disabled = false; } }, { ask: true }); } }, t("save"));
  box.append(h("small", { class: "muted", style: "display:block;margin:4px 0 6px" }, t("sil_redoHelp")),
    (x.used || []).length || (x.planned || []).length ? h("div", { style: "margin:0 0 8px;padding:6px 8px;border-radius:6px;background:#FFF4D6;font-size:13px" },
      (x.used || []).length ? h("div", {}, tf("sil_redoUsed", { d: md(x.used) + ` (${x.used.length})` })) : null,
      (x.planned || []).length ? h("div", {}, tf("sil_redoPl", { d: md(x.planned) + ` (${x.planned.length})` })) : null) : null,
    h("div", { class: "row", style: "gap:8px;align-items:center" }, inp, btn));
  return box;
}
/* ---- 🎆 New Year special shift sign-up (owner 2026-11-10: "12-31 따로 1-1 따로", 근무 원함 / 휴무 원함 → 자동 반영).
   The owner's notice is shown as written (English). Each day is answered separately; the answer goes straight into the
   schedule (pr_emp_event_set → pr_plan: work = event shift, off = 'off') and the owner gets a push.
   Worked event days are paid separately (₱5,000 for 12/31, meal + a day's pay for 1/1) → left out of the regular payroll. ---- */
const EVENT = { id: "ny2027", until: "2027-01-01", closed: true,   // owner 12/28: sign-up closed → hidden from staff (server: supabase/pr_event_ny_close.sql)
  notice: ["Hello everyone,",
    "Our original plan was to close on December 31. However, we have decided to adjust the schedule and operate for 12 hours only, from 5:00 PM on December 31 until 5:00 AM on January 1. The store will be closed for the rest of January 1.",
    "For those working during this 12-hour shift, payment will be as follows:",
    ["Regular Salary: ₱2,000", "Incentive: ₱3,000", "Total Payment: ₱5,000"],
    "The full amount will be paid upon completion of the shift and will not be included in the regular payroll cutoff.",
    "Additionally, we are looking for someone who can stay at the store on January 1 to look after the business.",
    "For this duty, we will provide a meal and a separate day’s pay.",
    "If anyone is available and interested, please let us know.",
    "Thank you!"],
  days: [
    { day: "2026-12-31", shift: "17-5", max: 5, ko: "12/31 (목) 17:00–05:00 특근 · ₱5,000", en: "Dec 31 (Thu) 5:00 PM – 5:00 AM shift · ₱5,000" },
    { day: "2027-01-01", shift: "5-32", max: 2, ko: "1/1 (금) 매장 지키기 · 식사 + 일당 별도", en: "Jan 1 (Fri) stay at the store · meal + separate day's pay",
      // owner 11/10: 1 person 05:00 – 08:00 next day; 2 people 05:00–17:00 and 17:00–08:00 (first to sign up takes the morning)
      note: { ko: "1명: 05:00 ~ 다음날 08:00 · 2명: 05:00–17:00 / 17:00–08:00 (먼저 신청한 사람이 05:00) · 최대 2명", en: "1 person: 5:00 AM – 8:00 AM next day · 2 people: 5 AM–5 PM / 5 PM–8 AM (first to sign up takes 5 AM) · max 2" } }] };
const EV_DAYS = new Set(EVENT.days.map(d => d.day));
/* 👨‍🍳 Kitchen picks its 12/31 shift again (owner 2026-12-16 · supabase/pr_event_ny_kitchen.sql): 3 shifts with their own caps.
   Same people as pr_team_of() = 'kitchen'. Answer = "work:<shift>" / "off". Popup after login until answered. */
const EV_KIT = { day: "2026-12-31", emp_nos: ["00001", "00002", "00003", "00004", "00005"],
  intro: { ko: "주방 12/31 근무 시간이 바뀌었어요. 전에 고른 것은 취소됐으니 아래에서 다시 골라 주세요. 먼저 고른 사람이 자리를 가져가요.",
    en: "The kitchen shifts for December 31 have changed. Your earlier answer was cleared, so please choose again below. First come, first served." },
  slots: [
    { shift: "8-15", max: 1, pay: "₱3,000", ko: "오전 8시 – 오후 3시", en: "8:00 AM – 3:00 PM", note: { ko: "가게 지키기 · 청소 · 재료 준비 (장사 안 함)", en: "Watch the store, cleaning, food prep (store not open for business)" } },
    { shift: "15-3", max: 2, pay: "₱5,000", ko: "오후 3시 – 새벽 3시", en: "3:00 PM – 3:00 AM", note: { ko: "기본급 + 인센티브", en: "Basic pay + incentive" } },
    { shift: "17-5", max: 2, pay: "₱5,000", ko: "오후 5시 – 새벽 5시", en: "5:00 PM – 5:00 AM", note: { ko: "기본급 + 인센티브", en: "Basic pay + incentive" } }] };
const isKit = emp => EV_KIT.emp_nos.includes(emp?.emp_no);
function kitPick(r, after) {
  const cur = ((r.resp || []).find(x => x.day === EV_KIT.day)) || null, open = today() < EV_KIT.day;
  const key = cur ? (cur.choice === "work" ? "work:" + cur.slot : "off") : "";
  const go = async (choice, ev) => { if (choice === key) return; const b = ev.currentTarget; b.disabled = true;
    try { const x = await db.empEventSet(EMP.no, EMP.pin, EVENT.id, EV_KIT.day, choice);
      if (!x.ok) throw new Error(x.err === "ev_closed" ? evL("마감됐어요", "Closed") : x.err === "ev_full" ? evL("방금 마감됐어요. 다른 시간을 골라 주세요", "This shift just got full. Please choose another") : pinErr(x.err, "noData"));
      toast(evL("반영됐어요 · 스케줄에 저장", "Saved · added to the schedule"));
      db.empView(EMP.no, EMP.pin).then(v => { EMP.data = v; }).catch(() => { });
      after(true);
    } catch (er) { toast(errMsg(er)); b.disabled = false; after(false); } };
  const row = (choice, off, kids) => h("button", { class: "btn" + (key === choice ? " primary" : ""), type: "button", "data-pick": choice, disabled: !open || off,
    style: "display:block;width:100%;padding:12px;margin:0 0 8px;text-align:left;line-height:1.45;white-space:normal;height:auto", onclick: ev => go(choice, ev) }, kids);
  return h("div", { class: "ev-kit" }, EV_KIT.slots.map(s => {
    const n = +((r.slots || {})[s.shift] || 0), left = Math.max(0, s.max - n), me = key === "work:" + s.shift;
    return row("work:" + s.shift, !me && left === 0, [
      h("div", { style: "font-weight:700;font-size:16px" }, (me ? "✓ " : "") + evL(s.ko, s.en) + " · " + s.pay),
      h("div", { style: "font-size:13px" }, evL(s.note.ko, s.note.en)),
      h("div", { style: "font-size:13px;font-weight:700" }, left === 0 ? evL(`마감 (${n}/${s.max}명)`, `Full (${n}/${s.max})`) : evL(`자리 ${left}개 남음 (최대 ${s.max}명)`, `${left} spot${left > 1 ? "s" : ""} left (max ${s.max})`))]);
  }), row("off", false, h("div", { style: "font-weight:700;font-size:16px" }, (key === "off" ? "✓ " : "") + evL("휴무 원함", "I want the day off"))),
    h("small", { class: "muted" }, !cur ? evL("아직 선택 안 함", "Not answered yet") : open ? evL("12/30까지 바꿀 수 있어요 (자리가 있을 때)", "You can change it until Dec 30 (if a spot is open)") : ""));
}
/* popup for kitchen staff who have not chosen yet. "Later" closes it (clock-in is never blocked); it comes back the next time the app opens. */
async function kitchenEventPopup(next) {
  if (EVENT.closed || EMP.preview || !isKit(EMP.data?.employee) || today() >= EV_KIT.day) return next();
  let r; try { r = await db.empEventGet(EMP.no, EMP.pin, EVENT.id); } catch { return next(); }
  if (!r?.ok || (r.resp || []).some(x => x.day === EV_KIT.day)) return next();
  let close; const body = h("div", {});
  const fin = () => { close(); renderStaffHome(); next(); };
  const draw = x => body.replaceChildren(kitPick(x, ok => ok ? fin() : db.empEventGet(EMP.no, EMP.pin, EVENT.id).then(y => { if (y.ok) draw(y); }).catch(() => { })));
  draw(r);
  close = sheet([h("div", { id: "kit-pop" }, h("h3", { style: "margin-top:0" }, "🎆 " + evL("12/31 주방 근무를 다시 골라 주세요", "Kitchen: please choose your Dec 31 shift again")),
    h("p", { style: "font-size:15px;line-height:1.55" }, evL(EV_KIT.intro.ko, EV_KIT.intro.en)), body,
    h("button", { class: "btn", type: "button", id: "kit-later", style: "width:100%;margin-top:10px", onclick: fin }, evL("나중에 (앱을 열면 다시 떠요)", "Later (shows again when you open the app)")))], { lock: true });
}
const evL = (ko, en) => lang === "ko" ? ko : en;
function myEventCard() {
  if (EVENT.closed || today() > EVENT.until) return null;
  const kit = isKit(EMP.data?.employee);
  const card = h("div", { class: "card", id: "my-event", style: "border:2px solid var(--gold)" }, h("h2", {}, "🎆 " + evL("12/31 · 1/1 근무 안내", "Dec 31 · Jan 1 schedule")));
  card.append(h("div", { style: "font-size:14px;line-height:1.55;margin-bottom:10px" }, (kit ? [evL(EV_KIT.intro.ko, EV_KIT.intro.en), evL("12/31 급여는 근무가 끝나면 바로 전액 드려요. 정규 급여에는 안 들어가요.", "Your December 31 pay is given in full after the shift. It is not included in the regular payroll."), ...EVENT.notice.slice(5, 7)] : EVENT.notice).map(x => Array.isArray(x)
    ? h("ul", { style: "margin:4px 0 8px;padding-left:20px" }, x.map(y => h("li", {}, h("b", {}, y))))
    : h("p", { style: "margin:0 0 8px" }, x))));
  const body = h("div", {}, h("span", { class: "muted" }, "…")); card.append(body);
  const draw = (resp, work, maxes, slots) => { body.innerHTML = "";
    const mine = Object.fromEntries((resp || []).map(r => [r.day, r.choice])), shOf = Object.fromEntries((resp || []).map(r => [r.day, r.shift]));
    for (const d of EVENT.days) {
      if (kit && d.day === EV_KIT.day) { body.append(h("div", { style: "border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px" },
        h("div", { style: "font-weight:700;margin-bottom:6px" }, evL("12/31 (목) 주방 근무", "Dec 31 (Thu) kitchen shift")), kitPick({ resp, slots }, () => load()))); continue; }
      // owner 11/10 17:39: 12/31 closed at 8, 1/1 max 2 → show "마감" or "N자리 남음"; a spot reopens when someone switches to off
      const mx = +((maxes || {})[d.day] || d.max || 0), n = +((work || {})[d.day] || 0), left = mx ? Math.max(0, mx - n) : null;
      const cur = mine[d.day], open = today() < d.day, full = mx && cur !== "work" && left === 0;
      const btn = (choice, label) => h("button", { class: "btn" + (cur === choice ? " primary" : ""), type: "button", id: `ev-${d.day}-${choice}`, disabled: !open,
        style: "flex:1;padding:12px 6px;font-weight:700", onclick: async ev => { if (cur === choice) return; ev.target.disabled = true;
          try { const r = await db.empEventSet(EMP.no, EMP.pin, EVENT.id, d.day, choice);
            if (!r.ok) throw new Error(r.err === "ev_closed" ? evL("마감됐어요", "Closed") : r.err === "ev_full" ? evL("마감됐어요 (자리 없음)", "Full — no spots left") : pinErr(r.err, "noData"));
            toast(evL("반영됐어요 · 스케줄에 저장", "Saved · added to the schedule")); load();
            db.empView(EMP.no, EMP.pin).then(v => { EMP.data = v; }).catch(() => { });
          } catch (er) { toast(errMsg(er)); ev.target.disabled = false; } } }, (cur === choice ? "✓ " : "") + label);
      body.append(h("div", { style: "border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px" },
        h("div", { style: "font-weight:700;margin-bottom:6px" }, evL(d.ko, d.en)),
        d.note ? h("small", { class: "muted", style: "display:block;margin:-2px 0 6px" }, evL(d.note.ko, d.note.en)) : null,
        mx && open ? (left === 0
          ? h("div", { style: "margin:0 0 6px;font-weight:700;color:var(--bad)" }, evL(`마감 (${n}/${mx}명)`, `Full (${n}/${mx})`) + (cur === "work" ? "" : evL(" · 누가 빠지면 자리가 열려요", " · a spot opens if someone drops out")))
          : h("div", { style: "margin:0 0 6px;padding:4px 8px;border-radius:6px;background:#E6F6EA;font-weight:700;color:var(--good,#1a7f37)" }, evL(`자리 ${left}개 남았어요 (${n}/${mx}명)`, `${left} spot${left > 1 ? "s" : ""} left (${n}/${mx})`))) : null,
        h("div", { class: "row", style: "gap:8px;flex-wrap:nowrap" }, (full ? (x => (x.disabled = true, x))(btn("work", evL("근무 원함", "I want to work"))) : btn("work", evL("근무 원함", "I want to work"))), btn("off", evL("휴무 원함", "I want the day off"))),
        h("small", { class: "muted", style: "display:block;margin-top:4px" }, !cur ? evL("아직 선택 안 함", "Not answered yet")
          : (cur === "work" ? evL("근무 원함 → 스케줄 ", "Work → schedule ") + SHIFT_LABEL(shOf[d.day] || d.shift) : evL("휴무 원함 → 스케줄 휴무", "Day off → schedule OFF")) + (open ? evL(" · 전날까지 바꿀 수 있어요", " · you can change it until the day before") : ""))));
    } };
  const load = () => db.empEventGet(EMP.no, EMP.pin, EVENT.id).then(r => draw(r.ok ? r.resp : [], r.ok ? r.work : {}, r.ok ? r.max : {}, r.ok ? r.slots : {})).catch(() => draw([], {}, {}));
  load();
  return card;
}
/* owner: who answered what (schedule tab) */
async function eventAdminCard() {
  if (today() > EVENT.until) return null;
  let rows = [], plan = {}; try { rows = await db.listEventResp(EVENT.id);
    plan = Object.fromEntries((await db.cashbookShifts(EVENT.days[0].day, EVENT.days[EVENT.days.length - 1].day)).map(r => [String(r.staff_name).trim().toLowerCase() + "|" + r.day, r.shift])); } catch (e) { return null; }
  const emps = S.employees.filter(e => e.active && !e.resigned_on && e.name !== "test" && !e.info?.no_payroll);
  const nm = id => S.employees.find(e => e.id === id)?.name || "?";
  const card = h("div", { class: "card", id: "event-admin", style: "border:2px solid var(--gold)" }, h("h2", {}, "🎆 " + evL("연말 근무 신청 (직원 앱)", "New Year shift sign-up (staff app)") + (EVENT.closed ? evL(" · 마감", " · closed") : "")),
    h("small", { class: "muted" }, evL("직원이 누르면 스케줄에 자동 반영 (근무 → 해당 시간, 휴무 → OFF). 근무한 날은 정규 급여에서 빠지고 별도 지급.", "Answers go into the schedule automatically (work → event shift, off → OFF). Worked days are left out of the regular payroll (paid separately).")));
  for (const d of EVENT.days) {
    const mine = rows.filter(r => r.day === d.day), work = mine.filter(r => r.choice === "work").map(r => { const n = nm(r.employee_id), sh = plan[n.trim().toLowerCase() + "|" + d.day]; return n + (sh && sh !== "off" ? ` (${SHIFT_LABEL(sh)})` : ""); }), off = mine.filter(r => r.choice === "off").map(r => nm(r.employee_id));
    const none = emps.filter(e => !mine.some(r => r.employee_id === e.id)).map(e => e.name);
    const line = (lbl, list, color) => h("div", { style: "font-size:14px;margin-top:2px" }, h("b", { style: color ? "color:" + color : "" }, `${lbl} ${list.length}`), list.length ? " · " + list.join(", ") : "");
    const split = d.day === EV_KIT.day, nOther = split ? mine.filter(r => r.choice === "work" && !r.slot).length : work.length;
    const left = d.max ? Math.max(0, d.max - nOther) : null;
    const kitLines = split ? EV_KIT.slots.map(s => { const w = mine.filter(r => r.choice === "work" && r.slot === s.shift).map(r => nm(r.employee_id));
      return h("div", { style: "font-size:14px;margin-top:2px" }, h("b", {}, evL("👨‍🍳 주방 ", "👨‍🍳 Kitchen ") + `${SHIFT_LABEL(s.shift)} · ${s.pay} · ${w.length}/${s.max}`), w.length ? " · " + w.join(", ") : ""); }) : [];
    card.append(h("div", { style: "border:1px solid var(--line);border-radius:8px;padding:8px;margin-top:8px" }, h("div", { style: "font-weight:700" }, evL(d.ko, d.en),
        left === null ? null : h("span", { style: "margin-left:6px;color:" + (left ? "var(--good,#1a7f37)" : "var(--bad)") }, (split ? evL(" · 홀·라이더", " · hall / riders") : "") + (left ? evL(` · ${left}자리 남음`, ` · ${left} left`) : evL(` · 마감 ${nOther}/${d.max}`, ` · full ${nOther}/${d.max}`)))), ...kitLines, d.note ? h("small", { class: "muted" }, evL(d.note.ko, d.note.en)) : null,
      line(evL("근무 원함", "Work"), work, "var(--good,#1a7f37)"), line(evL("휴무 원함", "Off"), off), line(evL("미응답", "No answer"), none, "var(--bad)")));
  }
  return card;
}
/* ---- 🆕 What's new for staff (owner 2026-11-09: "새 기능이 생길 때마다 직원에게 안내해줘").
   Every staff-facing change adds an entry at the TOP (id = date, newest first). Staff see the unseen entries once
   after login (remembered per phone + employee no.), and can reopen them from "My info". ---- */
const WHATS_NEW = [
  { id: "2026-12-29-pay-early",   // Dec 16–30 pay ready before the 30th, on request (owner 12/29)
    ko: ["💰 12/16–30 급여가 마감됐어요. 12월 30일 근무까지 모두 계산해서 미리 드려요.",
      "🙋 급여가 지금 필요한 분은 사장님께 말해 주세요. 급하지 않으면 원래대로 12월 30일에 받으면 돼요.",
      "받기 전에 앱에서 급여명세서를 보고 '확인했어요'를 눌러 주세요.",
      "🎆 12월 31일 근무는 이 급여에 안 들어가요. 12/31 근무가 끝나면 당일에 따로 드려요."],
    en: ["💰 The December 16–30 payroll is closed. Work up to December 30 is already counted, so you can get your pay early.",
      "🙋 If you need your pay now, please tell the owner. If it is not urgent, you will get it on December 30 as usual.",
      "Before you receive it, please check your payslip in the app and press 'I checked it'.",
      "🎆 Work on December 31 is not in this payroll. It is paid separately on the same day, after your shift."] },
  { id: "2026-12-28-paternity-rules",   // who gets paid paternity leave + options if not married (owner 12/28)
    ko: ["🍼 출산휴가 기준 안내: 유급 7일은 법(RA 8187)에 따라 법적으로 결혼한 직원만 돼요 (혼인증명서 필요). 동거 중인 경우는 유급 대상이 아니에요. 출산 후 60일 안에 써야 해요.",
      "결혼하지 않았다면 ① 무급휴무: 출산 증빙 서류가 있으면 최대 7일까지 조정할 수 있어요. '출산휴가' 버튼 말고 사장님께 메시지로 날짜를 알려 주세요.",
      "② 아기 엄마의 휴가 나눠 받기 (RA 11210): 엄마가 SSS 출산휴가 대상이면 결혼하지 않았어도 본인 휴가 중 최대 7일을 아빠에게 나눠 줄 수 있어요. 이 방법은 본인이 직접 SSS에 절차와 급여 처리 방법을 알아본 뒤 사장님께 알려 주고, 증빙 서류(나눠 줄 날짜 수를 적은 엄마의 서면 통지, SSS 서류)를 가져와 주세요."],
    en: ["🍼 Paternity leave rules: the 7 paid days are only for legally married staff, as the law says (RA 8187). A marriage certificate is needed. Living together is not covered. Use it within 60 days after the birth.",
      "Not legally married? Option 1 – Unpaid leave: up to 7 days can be arranged if you have proof of the birth. Please message the manager with your dates (do not use the 'Paternity leave' button).",
      "Option 2 – Days shared by the baby's mother (RA 11210): if she qualifies for SSS maternity leave, she can give you up to 7 days of her leave, even if you are not married. For this option, please ask SSS yourself how it works and how it is paid, tell the manager what they said, and bring the proof (her written notice with the number of days, and the SSS documents)."] },
  { id: "2026-12-28-nyclosed", popup: false, ko: ["🎆 12/31 · 1/1 근무 신청은 마감됐어요. 내 근무는 근태 → 내 스케줄에서 확인하세요."],
    en: ["🎆 Sign-up for Dec 31 · Jan 1 is closed. See your shift in Attendance → My schedule."] },
  { id: "2026-12-28-team", positions: ["kitchen", "waiter", "rider"],   // same-part schedule (owner 12/28)
    ko: ["👥 같은 파트 동료의 스케줄을 볼 수 있어요: 근태 → '우리 파트 스케줄' (어제부터 2주 뒤까지).", "홈에도 놓을 수 있어요: 홈 맨 아래 '홈 꾸미기'에서 고르세요."],
    en: ["👥 You can now see the schedule of everyone in your team: Attendance → 'Team schedule' (yesterday to 2 weeks ahead).", "You can also put it on Home: tap 'Customize Home' at the bottom of Home."] },
  { id: "2026-12-27-paternity",   // paternity leave in the app (owner 12/27)
    ko: ["🍼 남편 출산휴가를 앱에서 신청할 수 있어요: 근태 → 결석 → '출산휴가'.",
      "결혼한 남자 직원이 아내의 출산(유산 포함) 때 근무일 7일까지 유급으로 쉴 수 있어요 (네 번째 출산까지).",
      "혼인증명서와 출산 증빙(진단서 또는 출생증명서) 사진을 올려 주세요. 사장님이 승인하면 유급이에요. 서류가 아직 없으면 먼저 신청하고 나중에 올려도 돼요."],
    en: ["🍼 You can now request paternity leave in the app: Attendance → Absence → 'Paternity leave'.",
      "Married male staff can take up to 7 paid work days when their wife gives birth or has a miscarriage (first 4 deliveries).",
      "Add photos of your marriage certificate and proof of delivery (medical certificate or birth certificate). It is paid once the manager approves. If you do not have the documents yet, you can send the request first and add them later."] },
  { id: "2026-12-23-midnight", positions: ["waiter"],   // Cash Book day ends at midnight from 1/2 (owner 12/23)
    ko: ["🌙 1월 2일부터 캐시북 하루가 00시에 끝나요. 근무 시간(8시 교대)은 그대로예요.",
      "🌙 00시 (야간 근무자): 캐시북 맨 위 '마감 세기'를 눌러 현금을 세고, GCash·Maya 사진을 찍고 저장하세요. 23:30부터 할 수 있고, 바쁘면 조금 늦게 해도 돼요. 새벽 2시까지 저장하지 않으면 새 날짜 지출을 넣을 수 없어요.",
      "☀️ 08시 (아침 근무자): '마감 확정'을 눌러 다시 세고 사진도 다시 찍으세요. 지출 확인과 세이빙박스는 이때 해요. 낮 12시까지 꼭 끝내세요.",
      "서랍에는 앱에 나온 금액을 남기세요. 00시 이후에 받은 돈이 있어서 ₱30,000과 다를 수 있어요.",
      "20시 중간마감은 그대로예요. 주문번호도 00시에 1번부터 다시 시작해요."],
    en: ["🌙 From January 2, the Cash Book day ends at 12 midnight. Your shift hours (change at 8) stay the same.",
      "🌙 12 AM (night staff): tap 'Count for … close' at the top of the Cash Book. Count the cash, take the GCash and Maya photos, and save. You can start at 11:30 PM, and a little late is OK if you are busy. If it is not saved by 2 AM, you cannot add expenses for the new day.",
      "☀️ 8 AM (morning staff): tap 'Confirm … close'. Count again and take the photos again. Check the expenses and do the saving box at this time. Please finish before 12 noon.",
      "Leave the amount shown in the app in the drawer. It can be different from ₱30,000 because of cash received after midnight.",
      "The 8 PM mid-close is the same. Order numbers also start again from 1 at midnight."] },
  { id: "2026-12-22-part13", emp_nos: ["00006", "00012"],   // partly paid 13th month: Genifer, June (owner 12/22)
    ko: ["🎁 13th month를 일부 먼저 받으셨으면, 이제 앱에 정확한 남은 금액이 나와요.", "올해 급여로 다시 계산한 금액에서 먼저 받은 돈을 뺀 금액이에요. 그래서 11월에 확인한 금액과 조금 다를 수 있어요."],
    en: ["🎁 You already received part of your 13th month pay. The app now shows the exact amount still to be paid.", "It is calculated again from your payrolls this year, minus the part you received. So it can be a little different from the amount you confirmed in November."] },
  { id: "2026-12-22-leave2027",
    ko: ["📢 2027년 1월 1일에 휴가가 새로 시작돼요.",
      "🌴 SIL (유급휴가): 입사 1년이 넘은 직원만 5일. 12월 31일까지 못 쓴 날은 일당으로 받아요.",
      "🤒 병가: 전 직원 5일 (무급 · 승인되면 근태 문제 없음). 진단서를 꼭 내야 하고, 진단서에 '00부터 00까지 (ㅇ일)' 문구가 꼭 있어야 해요. 이 문구가 없으면 병가로 인정되지 않아요. 병원에서 꼭 적어 달라고 하세요.",
      "⭐ 개근휴가 (MPV): 전 직원. 한 달 동안 무단결근·지각·조퇴가 없으면 그 달 급여가 확정된 뒤 자동으로 1일이 생겨요.",
      "🗓 MPV는 모아서 쓸 수 있어요. 생긴 날부터 같은 해 12월 31일까지 아무 때나 쓰면 돼요. 예: 3개를 모아 3일 연속으로 쓰기. 평소처럼 앱에서 신청하고, 휴가 신청 규칙은 그대로예요.",
      "⏰ 12월 31일까지 안 쓴 병가와 개근휴가는 없어져요 (돈으로 안 바꿔요)."],
    en: ["📢 Leave starts fresh on January 1, 2027.",
      "🌴 SIL (paid leave): 5 days, only for staff with 1 year of service or more. Days not used by December 31 are paid at your daily rate.",
      "🤒 Sick leave: 5 days for all staff (unpaid · no attendance problem once approved). A medical certificate is required, and it must say 'from __ to __ (_ days)'. Without these words it is not accepted as sick leave, so please ask the clinic to write them.",
      "⭐ Monthly paid vacation (MPV): all staff. No unexcused absence, late or undertime for the whole month → 1 day is added automatically after that month's payroll is final.",
      "🗓 You can save up your MPV days and use them any time in the same year, until December 31. Example: save 3 days and take 3 days in a row. Request them in the app as usual; the normal leave request rules still apply.",
      "⏰ Sick leave and MPV not used by December 31 expire (no cash)."] },
  { id: "2026-12-20-payfinal", popup: false,   // owner 2026-12-20: notice board only (see NOTICES 2026-12-20-payfinal)
    ko: ["📢 12/16–30 급여는 12월 30일까지 확정된 스케줄 기준으로 확정돼요 (12/30 근무 포함). 스케줄 변경·엑스트라 근무·가불·공제는 지급 전에 이번 급여에 반영되고, 내년 급여로 넘어가지 않아요."],
    en: ["📢 The December 16–30 payroll is finalized from the confirmed schedule up to December 30 (Dec 30 included). Schedule changes, extra work, advances and deductions are applied to this payroll before it is paid — nothing moves to next year."] },
  { id: "2026-12-17-timecard",
    ko: ["🕗 타임카드는 실제 시간에 맞춰 찍으세요. 예: 8시 출근이면 실제 시간(휴대폰 시계) 8시까지 찍기.", "타임카드 기계 시계가 실제보다 5~6분 느려요. 이 차이는 이미 반영해서 확인하니, 기계 시계가 아니라 실제 시간을 보세요."],
    en: ["🕗 Punch your time card by the REAL time. Example: for an 8:00 shift, punch by 8:00 real time (your phone clock).", "The time card machine is 5–6 minutes slow. We already count this difference when we check, so follow the real time, not the machine's clock."] },
  { id: "2026-12-16-kitchen31", popup: false, emp_nos: ["00001", "00002", "00003", "00004", "00005"],
    ko: ["🎆 12/31 주방 근무를 다시 골라 주세요 (홈 탭).", "오전 8시–오후 3시: 가게 지키기·청소·재료 준비 (장사 안 함) · 1명 · ₱3,000", "오후 3시–새벽 3시: 최대 2명 · ₱5,000 (기본급 + 인센티브)", "오후 5시–새벽 5시: 최대 2명 · ₱5,000 (기본급 + 인센티브)"],
    en: ["🎆 Kitchen: please choose your December 31 shift again (Home tab).", "8:00 AM – 3:00 PM: watch the store, cleaning, food prep (not open for business) · 1 person · ₱3,000", "3:00 PM – 3:00 AM: max 2 people · ₱5,000 (basic pay + incentive)", "5:00 PM – 5:00 AM: max 2 people · ₱5,000 (basic pay + incentive)"] },
  { id: "2026-12-15-share",
    ko: ["📤 급여명세서를 사진으로 공유하면 이제 서명까지만 나와요 (아래 버튼은 안 찍혀요)."],
    en: ["📤 When you share your payslip as a picture, it now ends at the signatures (the buttons are no longer in the picture)."] },
  { id: "2026-12-15-break",
    ko: ["☕ 근무 중 테이블(홀) 손님이 있었으면 휴게 사유서(IR)를 안 써도 돼요. 못 쉰 휴게 시간은 급여에 자동으로 들어가요.", "🛵 배달·포장 주문만 있을 때는 쉬어도 돼요. 테이블 손님이 한 번도 없던 근무에서 안 쉬면 전처럼 지급되지 않고 사유서가 와요.", "쉴 때는 꼭 '쉬는 시간 시작 / 끝'을 누르세요. '끝'을 안 누르면 사유서가 와요."],
    en: ["☕ If there were table (dine-in) customers during your shift, you do not need to write a break IR. The break time you could not take is added to your pay automatically.", "🛵 When there are only delivery / pickup orders, you can take your break. If your shift had no table customers at all and you did not rest, it is still not paid and an IR comes.", "Always press 'Break start / end' when you rest. Not pressing 'Break end' still brings an IR."] },
  { id: "2026-12-14",
    ko: ["⏱ IR(해명 요청)이 있어도 출근·퇴근·휴게를 찍을 수 있어요.", "IR은 앱을 열 때마다 다시 뜨지만 '나중에'를 누르고 출퇴근할 수 있어요. 기한 안에 꼭 제출하세요. (사인 안 한 경고는 그대로 출근이 막혀요)"],
    en: ["⏱ You can clock in / out and take breaks even with an open IR.", "The IR still opens every time you open the app, but you can press 'later' and clock in. Submit it before the deadline. (An unsigned warning still blocks clocking in.)"] },
  { id: "2026-12-13c",
    ko: ["📝 해명 요청(IR)이 '둘 중 하나'로 올 수 있어요.", "A(영수증을 다 찾아서 지출마다 사진 넣기) 또는 B(질문에 정확하게 설명하기) 중 하나를 골라서 끝내면 돼요. 중간에 💾 임시저장할 수 있어요."],
    en: ["📝 A notice to explain (IR) can now be 'choose one'.", "Choose A (find every receipt and add a photo for each expense) or B (answer the questions exactly) and finish that one. You can 💾 save a draft and continue later."] },
  { id: "2026-12-12i",
    ko: ["📝 해명 요청(IR)이 항목별로 올 수 있어요.", "항목마다 칸이 따로 있어요. 하나씩 답하고, 증빙 사진이 있으면 항목마다 올리세요. 중간에 💾 임시저장하고 나중에 이어서 쓸 수 있어요. 모든 항목을 적어야 제출(사인)돼요.", "🚫 '해명 포기'를 고르거나 기한까지 안 내면 해명 포기로 기록돼요. 그 뒤 캐시북 문제가 다시 생기면 무조건 경고로 넘어가요."],
    en: ["📝 Notices to explain (IR) can now come item by item.", "Each item has its own box. Answer one by one and add proof photos to each item if you have them. You can 💾 save a draft and continue later. You can submit (sign) only after every item is answered.", "🚫 If you choose 'Waive explanation' or do not submit by the deadline, it is recorded as waived. If a cash book problem happens again after that, it becomes a warning automatically."] },
  { id: "2026-12-09s",
    ko: ["⛔ 스케줄에 '정직' 표시가 생겼어요.",
      "정직(징계)으로 일을 못 하는 날은 휴무가 아니라 '⛔ 정직'으로 보여요. 정직일은 무급이에요.",
      "정직은 근무일 기준으로 세요 (달력일 아님). 정직 통지에 정직하는 날짜가 정확히 적혀 있고, 그 사이 휴무일은 그대로 휴무예요."],
    en: ["⛔ The schedule now shows 'Suspended'.",
      "Days you cannot work because of a disciplinary suspension show as '⛔ Suspended', not as a day off. Suspension days are unpaid.",
      "Suspension is counted in work days (not calendar days). The notice of suspension lists the exact dates; rest days in between stay rest days."] },
  { id: "2026-12-08s",
    ko: ["🤒 병가는 무급이에요 (12월 1일부터).",
      "병가로 쉰 날은 급여가 없어요. 진단서를 올리고 사장님이 승인해도 급여는 없어요.",
      "무단결근과 다른 점은 하나: 승인된 병가는 근태 문제가 아니에요 (개근휴가·생일 인센티브에 안 걸려요).",
      "11월까지 병가로 받은 급여는 그대로예요.",
      "⚖️ 근거: 필리핀 노동법(Labor Code) 제95조 — 법으로 정한 유급휴가는 SIL 연 5일뿐이고, 아플 때는 SIL을 쓸 수 있어요 (시행규칙 Book III, Rule V, Sec. 8). 그 밖의 쉰 날은 '일 안 하면 급여 없음(no work, no pay)'.",
      "🏥 4일 이상 아파서 쉬면 SSS 병가 수당(Sickness Benefit)을 받을 수 있어요 (RA 11199 제14조 · 최근 12개월 SSS 3개월 이상 납부). 쉬기 시작한 날부터 5일 안에 진단서와 함께 사장님께 알려 주세요."],
    en: ["🤒 Sick leave is unpaid (from December 1).",
      "Sick days are not paid — even with a medical certificate approved by the manager.",
      "The only difference from an unexcused absence: an approved sick day is not an attendance problem (no effect on monthly paid vacation or the birthday incentive).",
      "Sick days paid up to November stay as they are.",
      "⚖️ Legal basis: Labor Code Art. 95 — the only paid leave required by law is SIL, 5 days a year, which you can use when you are sick (Implementing Rules Book III, Rule V, Sec. 8). Other days off follow 'no work, no pay'.",
      "🏥 If you are sick and off for 4 days or more, you can get the SSS Sickness Benefit (RA 11199 Sec. 14 · at least 3 SSS contributions in the last 12 months). Tell the owner with a medical certificate within 5 days from the first day off."] },
  { id: "2026-12-07-lilian13", emp_nos: ["00008"],
    ko: ["🎁 13월급 남은 금액을 신청해 주세요.",
      "11/25에 ₱10,000은 먼저 받았어요. 남은 금액은 약 ₱7,889.68이에요.",
      "💰 급여 탭 → 13월급 칸에서 받을 날을 고르거나, 더 일찍 필요하면 \"🙏 꼭 일찍 받아야 해요\"를 눌러 주세요."],
    en: ["🎁 Please request the rest of your 13th month pay.",
      "You already got ₱10,000 on Nov 25. The rest is about ₱7,889.68.",
      "💰 Payroll tab → 13th month: pick the date you want to get it, or tap \"🙏 I really need it earlier\" if you need it sooner."] },
  { id: "2026-12-06l",
    ko: ["📢 2027년 1월 1일부터 휴가 규정이 바뀌어요.",
      "1️⃣ SIL (유급휴가): 1년 5일, 유급. 다 못 쓰면 연말에 남은 날만큼 돈으로 받아요.",
      "2️⃣ 병가: 1년 5일, 무급 (무급은 2026년 12월 1일부터 이미 적용). 병원 진단서가 꼭 필요해요. 승인되면 근태 문제 없음. 6일째부터는 무단결근이에요.",
      "3️⃣ 경조사: 사촌까지 가족의 사망(사망진단서)·결혼(청첩장), 당일 1일만, 무급. 승인되면 근태 문제 없음.",
      "4️⃣ 월 개근 휴가: 한 달 동안 무단결근·지각·조퇴가 하나도 없으면 다음 달에 유급휴가 1일. 원하는 날 신청해서 쓰고, 안 쓰면 다음 달로 넘어가요. 12월 31일에 남은 건 없어져요 (돈으로 안 바꿔요).",
      "✅ 승인된 SIL·병가·경조사·개근 휴가로 쉰 날은 개근에 영향 없어요."],
    en: ["📢 New leave policy from January 1, 2027.",
      "1️⃣ SIL (Service Incentive Leave): 5 days a year, paid. Unused SIL days are converted to cash at year end.",
      "2️⃣ Sick leave: 5 days a year, unpaid (unpaid already from December 1, 2026). A doctor's medical certificate is required. Once approved it is not an attendance problem. From the 6th sick day it is an unexcused absence.",
      "3️⃣ Bereavement / family leave: death (death certificate) or wedding (invitation) of family up to cousins, the day itself only, unpaid. Once approved it is not an attendance problem.",
      "4️⃣ Monthly paid vacation: no unexcused absence, no late and no undertime for the whole month → 1 paid leave day the next month. Request it for any day you want; unused days carry over to the next month and expire on December 31 (no cash conversion).",
      "✅ Approved SIL, sick, bereavement and monthly paid vacation days do not affect perfect attendance."] },
  { id: "2026-12-04q",
    ko: ["❓ 사장님 질문 창: 사장님이 몇몇 직원에게 짧은 질문을 보낼 수 있어요. 앱을 열면 창이 뜨고, 하나를 골라 [보내기]를 누르면 끝나요. '잘 모르겠음' 같은 항목은 이유를 꼭 적어야 해요."],
    en: ["❓ Owner question: the owner can send a short question to some staff. It pops up when you open the app — pick one answer and press [Send]. Some answers (like 'I'm not sure') need a reason."] },
  { id: "2026-12-01c",
    ko: ["💳 급여 받는 방법을 직접 골라요: 급여 탭 → [💳 급여 받는 방법]에서 급여와 13th month를 현금 · GCash · Maya 중 고르고, 나눠 받을 수도 있어요 (예: GCash ₱5,000 + 나머지 현금). GCash · Maya는 번호를 정확히 적어 주세요. 사장님이 이대로 줘요. 받기 전까지 언제든 바꿀 수 있어요."],
    en: ["💳 Pick how you get paid: Payroll tab → [💳 How you get paid]. Choose Cash · GCash · Maya for your salary and your 13th month — you can also split it (e.g. GCash ₱5,000 + the rest cash). For GCash · Maya, enter your number exactly. The owner pays you like this. You can change it any time before you are paid."] },
  { id: "2026-12-01b",
    ko: ["🗂 타임카드 직접 올리기: 급여 기간이 끝나면 급여 탭에 [🗂 타임카드 올리기]가 나와요. 타임카드 사진을 올리면 앱 출퇴근 기록과 대조하고, 맞으면 급여가 확정돼서 알림이 와요. 다른 날이 있으면 사장님이 확인해요."],
    en: ["🗂 Upload your own time card: when a pay period ends, [🗂 Upload your time card] shows in the Payroll tab. Upload a photo of your time card — it is checked against your app clock-ins. If it matches, your payslip becomes final and you get a notice. If some days differ, the manager checks them."] },
  { id: "2026-12-01",
    ko: ["☕ 쉬는 시간 규칙 변경: 손님 없는 시간이 30분 이상 이어졌을 때만 \"쉴 수 있었는데 안 쉼\"으로 봐요 (전엔 10분). 그때 안 쉰 휴게는 따로 지급하지 않고, 휴게 규칙을 안 지킨 것으로 사유서(IR)가 와요. 손님이 계속 있어서 못 쉰 휴게는 지금처럼 지급돼요."],
    en: ["☕ Break rule update: only a quiet time with no customers of 30 minutes or more counts as \"could have rested but did not\" (before: 10 minutes). Break time not taken then is not paid as extra, and an IR comes for not following the break rule. Break time you could not take because customers were there the whole time is still paid."] },
  { id: "2026-11-30e",
    ko: ["💵 캐시북 현금 세기: 이제 장부 금액이 안 보여요. 지폐·동전을 전부 센 뒤 [장부와 맞는지 확인]을 누르세요. 2번 틀리면 사장님께 알림이 가요.",
      "💱 ₱100 이하 잔돈이 ₱1,000보다 적으면 잔돈을 바꾸고 바꿔 준 직원을 골라야 해요. 그 직원에게 \"얼마 바꿨나요?\" 질문이 와요. 뒤로 가면 IR이 발행돼요."],
    en: ["💵 Cashbook cash count: the book amount is now hidden. Count every bill and coin, then tap [Check with the book]. If it is wrong twice, the owner is told.",
      "💱 If bills and coins of ₱100 and below are less than ₱1,000, get change and pick the employee who gave it. That employee is asked \"How much did you change?\". Going back sends you an IR."] },
  { id: "2026-11-30d",
    ko: ["🧾 지난 급여에서 빠진 근무는 이제 명세서에 '소급 (지난 급여 누락분)'으로 따로 나와요 (보너스와 구분)."],
    en: ["🧾 Shifts missed in an earlier payroll now show on your payslip as 'Back pay (missed in an earlier payroll)', separate from bonuses."] },
  { id: "2026-11-30b",
    ko: ["🗂 급여 기간: 1일 급여 = 전달 말일 ~ 14일 근무 · 16일 급여 = 15일 ~ 29일 근무.", "✅ 사장님이 타임카드를 올리고 앱 출퇴근과 맞으면 급여가 확정돼요 → 앱을 열면 바로 '급여명세서가 확정됐어요' 창이 떠요. 명세서와 타임카드 사진을 보고 '확인했어요'를 눌러 주세요."],
    en: ["🗂 Pay periods: the 1st-half pay = last day of the previous month to the 14th · the 2nd-half pay = the 15th to the 29th.", "✅ When the manager uploads your time card and it matches your app clock-ins, your payslip is finalized → a 'Your payslip is final' window opens in the app. Check the payslip and the time-card photo, then press 'I checked it'."] },
  { id: "2026-11-30",
    ko: ["📅 16–30일 급여는 29일 근무(밤 근무 포함)까지예요. 30일 근무는 다음 1–15일 급여에 들어가요 (11/30 근무 → 12/15 급여).", "✅ 기간이 끝나고 출퇴근 기록이 다 있으면 급여가 자동으로 확정돼요 → Payroll 탭 맨 위 '확인했어요'를 눌러 주세요.", "💰 '이번 급여 예상'에 이번 기간 보너스(예: ☕ 못 쉰 휴게 지급)도 같이 보여요."],
    en: ["📅 The 16–30 pay covers shifts up to the 29th (night shift included). Shifts on the 30th go in the next 1–15 pay (Nov 30 shift → Dec 15 pay).", "✅ When the period ends and all your clock-ins/outs are complete, your payslip is finalized automatically → tap 'I confirm' at the top of the Payroll tab.", "💰 'Expected pay this period' now also shows this period's bonuses (e.g. ☕ paid missed break)."] },
  { id: "2026-11-28",
    ko: ["⏰ 20:00–04:00 (20-4) 근무와 라이더는 식사 휴게가 없어요 — 8시간 전부 급여로 계산해요. 이 근무에는 '휴게 안 씀' 사유서가 나가지 않아요."],
    en: ["⏰ The 20:00–04:00 (20-4) shift and riders have no meal break — all 8 hours are paid. No 'break not taken' explanation letter for these shifts."] },
  { id: "2026-11-26", popup: true,
    ko: ["☕ 출퇴근 화면에 '쉬는 시간 시작 / 끝' 버튼이 생겼어요. 쉴 때마다 꼭 누르세요 — 손님·주문 시간과 자동으로 대조해요. 나눠서 쉬어도 되고 합계 1시간, 넘으면 끝을 누를 때까지 1분마다 알림이 와요. 깜박하고 안 누르면 부주의 사유서예요.", "📢 새 공지 '쉬는 시간 규칙 (11/26 오전부터)': 손님 있을 때 휴식 = IR 자동 요청 · 손님 때문에 못 쉰 휴게 = 급여 포함 · 손님 없는데 일부러 안 쉼 = 미지급 + 사유서(IR) 자동 요청. 읽고 동의해 주세요."],
    en: ["☕ The Clock in / out screen now has 'Break start / end'. Press it every time you rest — it is checked against customer / order time automatically. You may split breaks (1 hour in total); past 1 hour you get an alert every minute until you press end. Forgetting to press = carelessness → explanation letter.", "📢 New notice 'Break Time Rules (from Nov 26, morning)': break while customers = automatic IR · meal break not possible because of customers = paid · no break on purpose when there were no customers = not paid + automatic IR (explanation letter). Please read and agree."] },
  { id: "2026-11-24e",
    ko: ["🔔 동료가 '당신 때문에 늦게 퇴근/일찍 출근했다'고 적으면, 확인 요청이 어느 탭에서든 맨 위에 떠요. '맞아요' 또는 '아니에요'를 눌러 주세요."],
    en: ["🔔 When a coworker writes that they stayed late / came early because of you, the confirmation now shows at the very top of every tab. Please tap 'Yes' or 'No'."] },
  { id: "2026-11-24d", popup: true,
    ko: ["✏️ 홈 꾸미기: 홈 맨 아래 '홈 꾸미기'를 눌러 자주 쓰는 것(출퇴근 · 스케줄 · 휴가 신청 · 가불 · 급여명세서 · COE 등)을 홈에 바로 놓을 수 있어요.", "✍️ 사인·동의·확인해야 하는 것은 항상 홈 맨 위에 나와요."],
    en: ["✏️ Customize Home: tap 'Customize Home' at the bottom of Home to put what you use often (clock in/out · schedule · leave request · advance · payslips · COE…) right on Home.", "✍️ Things you must sign, agree or confirm always show at the top of Home."] },
  { id: "2026-11-24c", popup: false,
    ko: ["📢 공지 탭: 업데이트와 모든 공지가 여기 있어요. NEW 공지는 읽고 '✅ 확인했어요'를 눌러야 확인돼요 (안 누르면 계속 NEW).", "🔄 앱이 새로 업데이트되면 자동으로 새로고침돼요."],
    en: ["📢 Notices tab: all updates and notices are here. A NEW notice counts as read only after you press '✅ I read it' (it stays NEW until you do).", "🔄 When the app is updated, it refreshes by itself."] },
  { id: "2026-11-24b", popup: true,
    ko: ["🗂 앱 메뉴가 바뀌었어요: 🏠 홈 (빨리 할 것 · 출퇴근) · 📢 공지 (업데이트 · 모든 공지) · 💰 급여 (급여명세서 · 13월급 · 가불) · 🗓 출석 (휴가 신청 · 스케줄 · 근무 기록 · 결석) · ⚠️ 경고 (경고 · IR) · 🔧 수리 · 📄 서류 (COE · 동의서 다시 보기) · 👤 내 정보 (연락처 · 생일 · 비상 연락처).",
      "📂 칸은 모두 접혀 있어요. 제목을 누르면 열려요. 빨리 해야 하는 건 홈 맨 위에 나오고, 해야 할 게 있는 메뉴에는 빨간 점이 떠요."],
    en: ["🗂 The app menu changed: 🏠 Home (do this first · clock in/out) · 📢 Notices (updates · all notices) · 💰 Payroll (payslips · 13th month · advance) · 🗓 Attendance (leave request · schedule · work record · absence) · ⚠️ Warnings (warnings · IR) · 🔧 Repairs · 📄 Documents (COE · agreements to view again) · 👤 My page (contact · birthday · emergency contact).",
      "📂 All boxes are closed. Tap the title to open one. Things to do quickly are at the top of Home, and a menu with something to do shows a red dot."] },
  { id: "2026-11-24", popup: false,
    ko: ["⛔ 사인 안 한 경고나 제출 안 한 IR이 있으면 출근을 찍을 수 없어요. 출근을 누르면 안내가 뜨고 바로 확인 화면으로 가요 → 사인(경고) 또는 제출(IR)한 뒤 다시 출근을 누르세요. 퇴근은 그대로 찍을 수 있어요.", "⏰ 5일 기한 안에 해명(IR)을 안 내면 '해명 포기'로 기록되고, 있는 증거로 결정돼요."],
    en: ["⛔ You can't clock in while a warning is unsigned or an IR is not submitted. When you tap Clock in, a notice opens it for you → sign (warning) or submit (IR), then tap Clock in again. Clock out still works.", "⏰ If you don't send your explanation (or IR) within 5 days, it is recorded as 'Explanation waived' and decided on the evidence."] },
  { id: "2026-11-23b", popup: false,
    ko: ["🔔 이제 이 폰으로 알림을 받을 수 있어요. 앱을 열면 '알림 받을까요?'가 떠요 → '알림 허용' → 폰에서 '허용'. 경고·IR 요청이 오면 바로 알려 드려요."],
    en: ["🔔 You can now get notifications on this phone. When you open the app it asks 'Get notifications?' → tap 'Allow notifications' → tap 'Allow' on your phone. You will be told right away about warnings and IR requests."] },
  { id: "2026-11-23", popup: false,
    ko: ["⚠️📝 경고 통지·IR 요청은 이제 '나중에'가 없어요. 사인(경고) 또는 제출(IR)해야 앱을 쓸 수 있어요 (출퇴근 포함). 경고는 사인만 하면 되고 해명은 선택이에요."],
    en: ["⚠️📝 Warning notices and IR requests no longer have 'Later'. You need to sign (warning) or submit (IR) before using the app, including clock in / out. For a warning, signing is enough — the explanation is optional."] },
  { id: "2026-11-21d", popup: false,
    ko: ["📝 IR(경위서) 요청이 생겼어요. 사장님이 IR을 요청하면 앱을 열 때 뜨고, 무슨 일이 있었는지 써서 제출하면 돼요. 경고가 아니라 횟수에 안 들어가요 (서류 탭에서 인쇄)."],
    en: ["📝 New: IR (incident report) requests. When the owner asks for an IR it pops up when you open the app — write what happened and submit. It is not a warning and is not counted (print it in the Documents tab)."] },
  { id: "2026-11-21c", popup: false,
    ko: ["🎁 13th month를 일부 먼저 받았으면 이제 앱에 보여요 (홈 급여 내역 · 13th month 날짜 카드). '받으셨나요?' 카드는 남은 금액만 물어봐요."],
    en: ["🎁 If you got part of your 13th month first, the app now shows it (pay history on Home · 13th month date card). The 'Did you receive it?' card asks only about the rest."] },
  { id: "2026-11-21b", popup: false,
    ko: ["⚠️ 경고 통지가 이제 앱으로 와요. 앱을 열면 뜨고, 내용을 확인한 뒤 '확인했어요 (사인)'을 눌러 주세요. 사인은 받았다는 확인일 뿐이에요. 할 말이 있으면 5일 안에 해명을 쓸 수 있어요. 통지서는 서류 탭에서 인쇄할 수 있어요."],
    en: ["⚠️ Warning notices now come through the app. One shows when you open the app — read it and press 'I received it (sign)'. Signing only confirms you received it. If you want to explain, you can write it within 5 days. You can print the notice in the Documents tab."] },
  { id: "2026-11-21a", popup: true, positions: ["waiter", "rider"],
    ko: ["⛽ 유류비(Fuel)는 기사 근무 시간 안 영수증만 인정해요. 홀 직원: 돈 주기 전에 캐시북 직원 지출 → Fuel에서 영수증 사진을 찍고 이름·날짜·시간을 넣으면 바로 확인돼요. ✅ 나오면 지급, ⛔ 나오면 주지 마세요 (저장도 안 돼요)."],
    en: ["⛽ Fuel is only paid for receipts inside the rider's work schedule. Hall staff: BEFORE giving the money, open Cash book → Staff → Fuel, take the receipt photo and enter the name, date and time — it checks right away. ✅ = pay, ⛔ = do not pay (it can't be saved either)."] },
  { id: "2026-11-20f", popup: false, emp_nos: ["00010", "00012", "00009", "00005", "00002", "00011"],
    ko: ["📢 정부기여금 공지: 이제 '✅ 동의' 또는 '📄 서류 내고 가입할게요' 중 하나만 고를 수 있어요. 서류를 고르면 가입 서류를 관리자에게 내 주세요. 3번 이상 동의하지 않으면 11/30까지 서류 제출이 필수이고, 그때까지 안 내면 12/1부터 스케줄이 자동으로 최대한 줄어요."],
    en: ["📢 Government contributions notice: you can now only choose '✅ I agree' or '📄 I will hand in my documents and register'. If you choose documents, hand in your registration documents to the manager. After 3 times without agreeing, the documents are required by Nov 30 — if not handed in by then, your schedule is automatically reduced as much as possible from Dec 1."] },
  { id: "2026-11-20e", popup: false, ko: ["🔔 동료가 내 이름으로 적은 '확인 요청'(맞아요 / 아니에요)이 이제 화면 맨 위에 떠요. 이미 답한 건 아래 '확인한 요청'에 있어요."], en: ["🔔 'Please confirm' requests (a coworker wrote your name) now show at the very top of the screen. Ones you already answered are under 'Confirmed requests' further down."] },
  { id: "2026-11-20d", popup: false, ko: ["📢 공지 탭: 확인해야 할 것(⚠️ 동의 필요 · NEW)이 맨 위, 그다음 최신 순. 확인할 게 있으면 홈 맨 위에 빨간 안내가 떠요."], en: ["📢 Notices tab: things to check (⚠️ please agree · NEW) are at the top, then newest first. If something needs checking, a red banner shows at the top of Home."] },
  { id: "2026-11-20c", popup: false, emp_nos: ["00010", "00012", "00009", "00005", "00002", "00011"],
    ko: ["📢 정부기여금 (SSS · PhilHealth · Pag-IBIG) 미가입 공지가 떠요. 동의하면 사인이 들어간 동의서가 서류 탭에 저장돼요. 동의하지 않으면 가입 서류를 관리자에게 내 주세요."],
    en: ["📢 A notice about government contributions (SSS · PhilHealth · Pag-IBIG) will show. If you agree, a signed agreement is saved in the Documents tab. If you do not agree, please hand in your registration documents to the manager."] },
  { id: "2026-11-20b", ko: ["🎁 13th month 일찍 받기 요청에 '받고 싶은 금액' 칸이 생겼어요. 일부만 필요하면 금액을 적어 주세요 (비우면 전액)."],
    en: ["🎁 The 13th month early request now has an 'Amount you need' box. If you need only part of it, write the amount (empty = all)."] },
  { id: "2026-11-20a", ko: ["⛔ 휴가 신청 규칙 추가 (휴무·SIL·개근 휴가 모두): 평일에 쉬면 스케줄에 빈자리(일할 사람이 없는 시프트)가 생기는 날은 자동으로 반려돼요. 다른 날로 다시 신청해 주세요.",
      "📅 금·토 휴가: 10일 전에 신청하면 허용돼요. 10일이 안 남았으면 사유를 꼭 적어야 하고 사장님이 승인해요."],
    en: ["⛔ New leave rule (Day off, SIL and monthly paid vacation): on weekdays, leave that would leave a shift in the schedule with nobody is rejected automatically. Please request another day.",
      "📅 Friday / Saturday leave: allowed if you request 10 or more days ahead. Less than 10 days ahead you must write a reason and the manager approves it."] },
  { id: "2026-11-18e", ko: ["💰 13th month 날짜 변경: 이번 달 나갈 돈이 많아서 아직 못 받은 13th month는 12/19 이후로 옮겼어요. 홈 13th month 날짜 카드에서 12/19–12/24 중 다시 골라 주세요 (안 고르면 12/24에 다 같이).",
      "🙏 12/19 전에 꼭 받아야 할 이유가 있으면 날짜 카드 아래 '꼭 일찍 받아야 해요'로 날짜와 이유를 보내 주세요. 사장님이 승인하면 그 날짜에 받아요.",
      "🎁 받은 13th month는 홈 급여 내역에 '13th month'로 나와요."],
    en: ["💰 13th month date change: there are many payments this month, so 13th month pay not received yet is moved to Dec 19 or later. Choose again from Dec 19 – Dec 24 in the 13th month date card on Home (no choice = Dec 24 with everyone).",
      "🙏 If you really need it before Dec 19, send the date and reason with 'I really need it earlier' under the date card. If the owner approves, you get it on that date.",
      "🎁 13th month pay you received is now listed in your pay history on Home as '13th month'."] },
  { id: "2026-11-18d", ko: ["🤒 병가·경조사로 결석을 알렸는데 증빙이 없으면 7일 동안 보류돼요. 결석일부터 7일 안에 증빙 사진을 올리면 확인서(사장님 확인 후 근태 문제 없음 · 병가는 12/1부터 무급), 안 올리면 자동으로 무단결근이에요.",
      "🤒 아파서 조퇴한 경우 사장님이 확인하면 근태 문제 없음으로 처리돼요 (생일 인센티브에 안 걸려요). 급여는 실제 퇴근 시간까지예요.",
      "📢 새 '공지' 탭이 생겼어요. 지난 공지와 규정은 모두 거기서 볼 수 있어요. 중요한 새 공지만 팝업으로 떠요."],
    en: ["🤒 If you report a sick / bereavement absence without proof, it is on hold for 7 days. Add a proof photo within 7 days of the absence for a confirmation (no attendance problem after the manager approves · sick leave is unpaid from Dec 1); otherwise it becomes an unexcused absence automatically.",
      "🤒 If you leave early because you are sick and the manager confirms it, it is not counted as an attendance problem (no effect on the birthday incentive). Pay is up to your actual clock-out.",
      "📢 New 'Notices' tab: all past notices and policies are there. Only important new notices pop up."] },
  { id: "2026-11-18d", ko: ["💰 13th month 바뀜: 고른 날짜에 받으려면 그 날짜 전에 홈 13th month 카드에서 금액을 확인하고 '요청'을 눌러야 해요. 요청하지 않으면 날짜를 골랐어도 12/24에 다 같이 받아요."],
    en: ["💰 13th month change: to get it on the date you chose, check the amount in the 13th month card on Home and press 'Request' before that date. If you do not request it, you get it on Dec 24 with everyone, even if you chose a date."] },
  { id: "2026-11-18c", ko: ["💵 급여 기간이 바뀌어요: 15일 급여는 그대로 15일에 받고, 14일 야간 근무 퇴근(15일 아침)까지 들어가요. 15일 근무(주간·야간 모두)는 16–30일 급여에 들어가요. 16–30일 급여는 그대로예요. (11/15 근무를 이번 1–15일 급여에서 못 받은 사람은 11/16–30 급여에 들어가요.)"],
    en: ["💵 Pay period change: the 15th pay is still given on the 15th and covers work up to the 14th's night shift (clock-out on the morning of the 15th); all work on the 15th (day or night) goes in the 16–30 pay. The 16–30 pay stays the same. (If your Nov 15 work was not in the Nov 1–15 pay, it is in the Nov 16–30 pay.)"] },
  // ---- older entries: notice board only (popup: false), owner 2026-11-18 ----
  { id: "2026-11-17h", popup: false, ko: ["💰 퇴사한 직원의 13th month는 근무 기간과 상관없이 법대로 계산해요: 올해 기본급 합계 ÷ 12 (12월까지 예상은 넣지 않아요)."],
    en: ["💰 For employees who resigned, the 13th month is computed by law regardless of length of service: total basic pay this year ÷ 12 (no estimate up to December)."] },
  { id: "2026-11-17g", popup: false, ko: ["🤒 홈에 '결석 알리기' 버튼이 생겼어요. 병가·경조사는 증빙 사진(진단서, 부고 등)을 올리면 확인서 → 사장님 확인 후 근태 문제 없음 (병가는 12/1부터 무급, 경조사는 2026년까지 유급 1일). 증빙이 없으면 사유서 → 무단결근 (무급, 그 달 개근휴가 없음). 증빙은 7일 안에 나중에 올려도 돼요."],
    en: ["🤒 New 'Report absence' button on Home. Sick or bereavement: attach a proof photo (medical certificate, death notice…) → confirmation, no attendance problem after the manager approves (sick leave is unpaid from Dec 1; bereavement paid 1 day until 2026). No proof → explanation letter → unexcused absence (unpaid, no monthly paid vacation that month). You can add the proof later, within 7 days."] },
  { id: "2026-11-17f", popup: false, positions: ["waiter"], ko: ["💵🏦 캐시북 하루 마감: 포스(서랍)는 전부 장수로 세서 장부와 맞추고, 세이빙박스는 오늘 넣는 돈만 장수로 세요. 박스 전체는 Mina가 확인해요. 공지에 동의해 주세요."],
    en: ["💵🏦 Cash Book Close day: count the whole drawer bill by bill to match the book; for the saving box count only today's money going in. Mina checks the whole box. Please agree to the notice."] },
  { id: "2026-11-17e", popup: false, ko: ["💸 캐시북에 수리·청소·기사 같은 지출이 올라오면 '수리 맞나요?'가 모두에게 떠요. 한 명이 답하면 끝나요. 수리면 어떤 수리인지 골라 주세요."],
    en: ["💸 When the Cash Book has an expense that looks like a repair (repair, cleaning, technician…), everyone sees 'Is this a repair?'. One answer closes it. If it is a repair, pick which one."] },
  { id: "2026-11-17d", popup: false, ko: ["🏷 스케줄·급여명세서에서 SIL(법정 유급휴가)과 MPV(개근휴가, 계약서 3.2조)를 따로 보여줘요."],
    en: ["🏷 The schedule and payslips now show SIL (legal paid leave) and MPV (monthly paid vacation, contract §3.2) separately."] },
  { id: "2026-11-17c", popup: false, ko: ["🔒 SIL(유급휴가)은 법대로 입사 1년 후부터 생겨요. 1년 미만이면 SIL 칸에 사용 가능 날짜가 보여요. 개근휴가는 그대로예요."],
    en: ["🔒 SIL (paid leave) starts after 1 year of service, as the law says. Under 1 year, the SIL card shows the date it starts. Monthly perfect-attendance leave is not affected."] },
  { id: "2026-11-17b", popup: false, ko: ["🔧 홈의 '수리' 칸: 고장·재고 문제가 생기면 '수리 필요' → 무엇인지 적기 → 기사 날짜 넣기 또는 '찾는 중'. 찾는 중이면 앱을 열 때마다 '찾았나요?' 알림, 날짜가 되면 '고쳤어요' 알림이 떠요. '고쳤어요'까지 눌러야 보너스에 문제가 없어요. 금액이 ₱10,000 이상이면 사장님께 알림이 가요."],
    en: ["🔧 'Repairs' on Home: if something breaks or there is a stock problem → 'Needs repair' → write what it is → enter the technician date or 'Still looking'. While looking, the app asks 'found a technician?' each time you open it; on the repair date it asks 'fixed?'. Press 'Fixed' at the end so bonuses are not affected. ₱10,000 or more → the owner is notified."] },
  { id: "2026-11-17", popup: false, ko: ["📢 급여 공지(장비 수리 규칙)가 팝업으로 떠요. 읽고 '동의'를 누르면 다시 안 떠요. 동의서는 서류 탭에서 인쇄할 수 있어요."],
    en: ["📢 A payroll notice (equipment repair policy) shows as a popup. Read it and press 'I agree' — then it does not show again. You can print the agreement in the Documents tab."] },
  { id: "2026-11-16", popup: false, ko: [
      "🧾 캐시북 마감 규칙: 장부와 1페소라도 다르면 마감할 수 없어요. 근무자(중간마감 = 오전 파트, 마감 = 저녁 파트)는 임시저장만 하고, 교대자가 현금을 다시 세고 잔고 사진을 다시 찍어서 마감해요.",
      "📦 하루 마감 때 세이빙박스 안의 돈도 전부 세요. 장부와 다르면 마감할 수 없어요.",
      "🔁 교대자가 확인했는데 다르면 그 차이는 임시저장한 근무자 책임이에요. 근무자 앱 홈 맨 위에 카드가 떠요: 이유를 알면 적기(사장님이 결정) · 이유 모름 → 💸 급여에서 차감 또는 💵 바로 채워두기."],
    en: [
      "🧾 Cash Book closing rule: if it is off from the book by even ₱1, you cannot close. The worker (mid-close = morning part, close = evening part) only saves a draft; the next shift counts the cash again, retakes the balance photos and closes.",
      "📦 At the day close, also count all the money in the saving box. If it does not match the book, you cannot close.",
      "🔁 If the next shift finds a difference, it is the responsibility of the worker who saved the draft. A card shows at the top of that worker's Home: write the reason if you know it (the owner decides) · don't know → 💸 deduct from salary or 💵 put the money back now."] },
  { id: "2026-11-14f", popup: false, ko: ["⏳ 출퇴근 사유에서 다른 직원(교대자·심부름 시킨 사람)을 골랐는데 그 직원이 아직 확인하지 않았으면 홈 맨 위에 카드가 떠요. 확인이 안 되면 인정되지 않으니 그 직원에게 빨리 확인해 달라고 요청하세요."],
    en: ["⏳ If you picked a coworker for a clock-in/out reason (next/previous shift, or who asked for an errand) and they have not confirmed yet, a card shows at the top of Home. It is not accepted until they confirm, so ask them to confirm soon."] },
  { id: "2026-11-14e", popup: false, ko: [
      "💰 캐시 어드밴스(가불) 안내: 화면에 표시된 한도 안에서 자유롭게 가져가시면 됩니다. 스케줄이 바뀌면 한도가 달라질 수 있으며, 줄어든 한도보다 많이 가져간 금액은 다음 급여에서 공제됩니다.",
      "📱 신청 방법: 위쪽 '가불' 탭 → '신청 가능' 금액 확인 → 받는 방법(💵 현금 / 📱 GCash) 고르기 → 금액 적기 (사유는 선택) → '가불 신청'. 바로 자동 승인돼요. 신청 후 승인된 것을 확인하고 홀 직원에게 요청하세요 (현금은 매장에서 · GCash는 GCash로 받아요). 처음이면 사인을 먼저 등록해야 해요."],
    en: [
      "💰 Cash advance: you can take any amount up to the limit shown on the screen. Your limit may go up or down if your schedule changes. If it goes down and you have already taken more than the new limit, the extra amount will be deducted from your next salary.",
      "📱 How to request: tap the 'Advance' tab at the top → check 'You can request' → choose how to receive it (💵 Cash / 📱 GCash) → enter the amount (reason is optional) → tap 'Request advance'. It is approved right away. After requesting, check that it is approved, then ask the hall staff to give it to you (cash at the restaurant, or sent to your GCash). If it is your first time, register your signature first."] },
  { id: "2026-11-14b", popup: false, ko: ["📅 급여날(15일·30일) 3일 전 ~ 3일 후에는 13th month를 받을 수 없어요. 그 날을 골랐던 사람은 홈 맨 위 카드에서 다른 날짜를 다시 골라 주세요."],
    en: ["📅 13th month pay cannot be given from 3 days before to 3 days after payday (15th and 30th). If you chose one of those days, please choose another date in the card at the top of Home."] },
  { id: "2026-11-14", popup: false, ko: [
      "📝 모두 내 남은 SIL(유급휴가) 일수를 다시 적어 주세요. 홈 맨 위 카드에서 적어요. 마지막 입력이고, 이번에 적은 숫자만 인정돼요 (저장하면 직접 못 고쳐요).",
      "📍 출퇴근은 매장 와이파이뿐 아니라 GPS(위치)로도 돼요. 앱에 다시 들어가서 휴대폰 위치(GPS)를 꼭 켜 두세요."],
    en: [
      "📝 Everyone: please enter your SIL (paid leave) days left again, in the card at the top of Home. This is the last time, and only what you enter now counts (you cannot change it after saving).",
      "📍 Clock in/out works with the restaurant Wi-Fi and also with GPS (location). Open the app again and keep your phone's location (GPS) turned on."] },
  { id: "2026-11-13b", popup: false, ko: ["📅 모두 13th month 받을 날짜를 다시 골라 주세요 (이미 골랐어도 다시). 홈 맨 위 카드에서 골라요. 안 고르면 12/24에 다 같이 받아요."],
    en: ["📅 Everyone: please choose your 13th month date again (even if you already chose). Use the card at the top of Home. If you do not choose, you get it on Dec 24 with everyone."] },
  { id: "2026-11-13", popup: false, ko: ["📅 13th month를 요청하면 받고 싶은 날짜도 꼭 골라요. 홈 맨 위 카드에서 날짜를 고르면 사장님께 알림이 가요 (12/23까지는 하루 한 명, 12/24는 다 같이)."],
    en: ["📅 When you request your 13th month, you also choose the exact date you want it. Pick it in the card at the top of Home — the owner is notified (one person per day until Dec 23, everyone on Dec 24)."] },
  { id: "2026-11-12c", popup: false, ko: [
      "📝 사유서·확인서는 이제 직접 쓰지 않고 골라요. 사유서(지각·늦게/일찍 퇴근, 개인 이유)는 교통 체증 · 개인 사유 (홀은 장부 검사도) — 지각은 공제되고 초과근무는 인정 안 돼요.",
      "✅ 확인서(업무 이유)만 추가 지급 또는 지각 정상참작: 교대자 지각(교대자가 확인) · 배달 후 오버타임(기사: 주문 앱 배달을 고르면 픽업·배달완료 시간이 자동으로 들어가요) · 업무상 심부름(기사: 주문 앱 심부름 / 그 외: 시킨 사람이 확인). 확인되면 자동으로 승인돼요."],
    en: [
      "📝 Explanation letters / confirmations are now chosen, not typed. Explanation letter (late, staying late / leaving early for personal reasons): Traffic · Personal (hall: also Cash Book check) — late time is deducted and it is not overtime.",
      "✅ Only a confirmation (work reason) gets extra pay or the late time excused: next shift was late (they confirm) · overtime after delivery (riders: pick the delivery from the order app — pick-up / delivered times are filled in) · work errand (riders: errand from the order app / others: the person who asked confirms). Approved automatically once confirmed."] },
  { id: "2026-11-12b", popup: false, ko: [
      "🎁 13th month: 1년 이상 근무한 사람은 한 달치(보름 평균 기본급 × 2)만, 1년 미만은 올해 기본급 ÷ 12만 보여요. 명세서 상세도 같아요. 오버타임·야간 등은 빠지고 기본급만 들어가요."],
    en: [
      "🎁 13th month: 1 year+ of service shows only one month (half-month average basic × 2); under 1 year shows only this year's basic ÷ 12. The slip details match. Basic pay only — no OT, night diff, etc."] },
  { id: "2026-11-12", popup: false, ko: [
      "💵 받으셨나요?: 급여일(15일·30일)이나 13th month 받는 날이 되면 화면 맨 위에 카드가 떠요. 받았으면 '받았어요'를 눌러 주세요 (13th month는 받은 방법도 골라요). 누를 때까지 카드가 계속 맨 위에 있어요."],
    en: [
      "💵 Did you receive it?: on pay day (15th & 30th) and on your 13th month date, a card shows at the very top. When you get the money, press \"I received it\" (for the 13th month, also choose how you got it). The card stays on top until you press it."] },
  { id: "2026-11-11", popup: false, ko: [
      "📅 13th month 받을 날짜: 사장님이 날짜를 다시 정해 달라고 한 경우 홈 맨 위에 카드가 떠요. 12/23까지는 하루에 한 명, 12/24는 다 같이 받는 날이에요. 지급 전까지 바꿀 수 있어요."],
    en: [
      "📅 13th month pay date: if the owner asks you to choose another date, a card shows at the top of Home. Up to Dec 23 one person per day; Dec 24 is the day everyone receives it together. You can change it until you are paid."] },
  { id: "2026-11-10b", popup: false, ko: [
      "🎆 12/31 근무는 마감됐어요 (8명). 1/1 매장 지키기는 1자리 남았어요. 누가 빠지면 홈 카드에 '자리 남았어요'가 뜨고 그때 '근무 원함'을 누를 수 있어요."],
    en: [
      "🎆 Dec 31 shift is now full (8 people). Jan 1 store duty has 1 spot left. If someone drops out, the Home card shows 'spot left' and you can tap 'I want to work' then."] },
  { id: "2026-11-10", popup: false, ko: [
      "🎆 12/31 · 1/1 근무 안내: 홈 맨 위 카드에서 날짜별로 '근무 원함' / '휴무 원함'을 눌러 주세요. 누르면 스케줄에 바로 반영되고, 전날까지 바꿀 수 있어요. 1/1 매장 지키기는 최대 2명 (1명: 05:00~다음날 08:00, 2명: 05:00–17:00 / 17:00–08:00). 12/31·1/1은 당일 지급이라 가불 한도에 안 들어가요."],
    en: [
      "🎆 Dec 31 · Jan 1: on the card at the top of Home, tap 'I want to work' or 'I want the day off' for each day. Your answer goes straight into the schedule, and you can change it until the day before. Jan 1 store duty is max 2 people (1 person: 5 AM – 8 AM next day; 2 people: 5 AM–5 PM / 5 PM–8 AM). Dec 31 and Jan 1 are paid on the day, so they are not part of the cash advance limit."] },
  { id: "2026-11-09b", popup: false, ko: [
      "🛵 기사님: 이 앱에서 출근(IN)을 누르면 기사앱 근무가 자동으로 시작되고, 퇴근(OUT)하면 자동으로 끝나요. 기사앱 화면은 켜 두어야 위치가 전송돼요."],
    en: [
      "🛵 Riders: tap IN here and your rider app shift starts automatically; tap OUT and it ends. Keep the rider app screen open so your location is shared."] },
  { id: "2026-11-09", popup: false, ko: [
      "📄 새 '서류' 탭: 내 급여명세서 · 사유서/확인서 · 가불 확인서 · 13월급 명세서를 직접 인쇄(PDF 저장)하거나 사진으로 공유할 수 있어요.",
      "📄 재직증명서(COE)를 직접 발행할 수 있어요 — 서류 탭 맨 위. 용도를 고르면 사장님 사인이 들어간 COE가 나와요.",
      "💰 13월급 요청: 홈 → 13월급 카드 → 명세서에서 금액을 확인하고 '금액이 맞아요 · 요청'을 누르면 사장님께 알림이 가요. 금액이 다르면 '금액이 달라요'로 이유를 보내 주세요.",
      "📶 인터넷이 잠깐 끊겨도 입사일·사인 같은 저장은 자동으로 다시 시도해요."],
    en: [
      "📄 New 'Documents' tab: print (or save as PDF) or share as an image your payslips, explanation letters / confirmations, cash advance slips and 13th month slip.",
      "📄 Issue your own Certificate of Employment (COE) — top of the Documents tab. Pick the purpose and you get a COE with the owner's signature.",
      "💰 13th month request: Home → 13th month card → check the amount on the slip and tap 'Amount is right · Request' — the owner is notified. If it looks wrong, tap 'Amount looks wrong' and send the reason.",
      "📶 If the internet drops for a moment, saves like date hired and signature are retried automatically."] },
];
const newSeenKey = () => "pr_new_seen_" + (EMP.no || "");
// last confirmed "what's new" id: this phone OR the server (owner 2026-11-21: confirmed notices never pop up again,
// even on another phone — they stay on the 📢 notice tab). supabase/pr_news_seen.sql
const newSeen = () => { let s = ""; try { s = localStorage.getItem(newSeenKey()) || ""; } catch (e) {} const v = EMP.newsSeen || ""; return v > s ? v : s; };
// owner 2026-11-24: an update is read only when "✅ 확인했어요" is pressed on it (supabase/pr_news_ack.sql).
// newSeen() = old "seen up to" mark from before this change (no longer moved) · EMP.newsIds = ids confirmed one by one.
const newIdsKey = () => "pr_news_ids_" + (EMP.no || "");
const newsIds = () => { if (!EMP.newsIds) { let a = []; try { a = JSON.parse(localStorage.getItem(newIdsKey()) || "[]"); } catch (e) {} EMP.newsIds = new Set(a); } return EMP.newsIds; };
const isNewSeen = n => n.id <= newSeen() || newsIds().has(n.id);
function ackNews(ids) {
  ids = ids.filter(id => !newsIds().has(id)); if (!ids.length) return;
  ids.forEach(id => EMP.newsIds.add(id));
  try { localStorage.setItem(newIdsKey(), JSON.stringify([...EMP.newsIds])); } catch (e) {}
  if (!EMP.preview) db.empNewsAck(EMP.no, EMP.pin, ids).catch(() => {});
}
/* ---- 📢 staff notice board (owner 2026-11-18): every notice in one tab — policies (NOTICES) + all WHATS_NEW entries,
   newest first. Entries with popup: false (old / resolved) are only here. ---- */
function myBoardTab(emp) {
  const pol = (typeof NOTICES !== "undefined" ? NOTICES : []).filter(n => forEmp(n, emp) && !(n.from && today() < n.from));   // from = show from that day (Erika quitclaim 11/27)
  const news = WHATS_NEW.filter(n => forEmp(n, emp));
  const ul = lines => h("ul", { style: "margin:6px 0 0;padding-left:20px;line-height:1.5" }, lines.map(x => h("li", { style: "margin-bottom:4px" }, x)));
  const day = id => { const d = id.slice(0, 10); return `${+d.slice(5, 7)}/${+d.slice(8)}`; };
  // owner 2026-11-20: staff don't scroll — what needs checking first (⚠️ policy not agreed yet → NEW unseen), then newest first
  const key = n => n.title ? n.id.slice(0, 10) + "~" : n.id;   // a policy goes above that day's news
  const rank = x => x.pol ? (noticeDone(x.n.id) ? 2 : 0) : (isNewSeen(x.n) ? 2 : 1);
  const all = [...pol.map(n => ({ n, pol: true })), ...news.map(n => ({ n, pol: false }))]
    .sort((a, b) => rank(a) - rank(b) || (key(b.n) < key(a.n) ? -1 : key(b.n) > key(a.n) ? 1 : 0));
  const openSheet = n => { EMP.afterNotice = () => renderStaffHome(); noticeSheet(n); };
  const unread = all.filter(x => rank(x) === 1).map(x => x.n.id);
  const okBtn = ids => h("button", { class: "btn" + (ids.length > 1 ? "" : " primary"), type: "button", style: "margin-top:6px", onclick: () => { ackNews(ids); renderStaffHome(); } },
    "✅ " + (ids.length > 1 ? evL(`새 공지 ${ids.length}개 모두 확인했어요`, `I read all ${ids.length} new notices`) : t("new_ok")));
  return [h("div", { class: "card", id: "board-news" }, h("h2", {}, "📢 " + evL("공지사항 · 확인할 것 먼저", "Notices · to check first")),
    h("small", { class: "muted" }, evL("NEW 공지는 읽고 '✅ 확인했어요'를 눌러야 확인돼요.", "A NEW notice counts as read only after you press '✅ I read it'.")),
    unread.length > 1 && !EMP.preview ? okBtn(unread) : null,
    h("div", { class: "list" }, all.map((x, i) => { const { n, pol } = x, r = rank(x);
      return h("details", { class: "item", style: "display:block" + (r === 0 ? ";border-left:4px solid var(--accent)" : r === 1 ? ";border-left:4px solid var(--gold)" : ""), open: r === 0 || i < 3 },
      h("summary", {}, h("b", {}, day(n.id)),
        r === 0 ? h("span", { class: "pill", style: "margin-left:6px;background:var(--accent);color:var(--accent-ink)" }, "⚠️ " + evL("동의 필요", "Please agree")) : pol ? h("span", { class: "pill", style: "margin-left:6px" }, "📌 " + evL("규정", "Policy")) : null,
        r === 1 ? h("span", { class: "pill draft", style: "margin-left:6px" }, "NEW") : null,
        pol ? h("b", { style: "margin-left:6px" }, n.title?.[lang] || n.title?.en || n.id)
          : n.popup !== false && n.id.slice(0, 10) >= addD(today(), -7) ? null : h("small", { class: "muted", style: "margin-left:6px" }, " " + ((n[lang] || n.en)[0] || "").slice(0, 40) + "…")),
      ul(n[lang] || n.en),
      r === 0 && noticePast(n) ? h("p", { style: "margin:6px 0 0;color:var(--bad,#c00)" }, n.cutText[lang] || n.cutText.en)
        : r === 0 && noticeWarn(n) ? h("p", { style: "margin:6px 0 0;color:var(--bad,#c00)" }, n.warnText[lang] || n.warnText.en) : null,
      r === 0 && !EMP.preview ? h("button", { class: "btn primary", type: "button", style: "margin-top:6px", onclick: () => openSheet(n) }, "✅ " + evL("읽고 동의하기", "Read and agree")) : null,
      r === 1 && !EMP.preview ? okBtn([n.id]) : null); }))),
  ];
}
/* home: banner at the very top when something on the 📢 tab still needs checking (owner 2026-11-20 "확인해야하는게 맨위로") */
function myBoardAlert(emp) {
  // owner 2026-11-21: only things staff must act on (agree / documents) — new-feature news no longer shows here
  // (it pops up once, then stays on the 📢 tab). Pay received, 13th month and 'Please confirm' have their own top cards.
  const nPol = NOTICES.filter(n => forEmp(n, emp) && !(n.from && today() < n.from) && !noticeDone(n.id) && !noticePast(n)).length;   // past the deadline: no more alerts
  if (!nPol) return null;
  return h("div", { class: "card", id: "board-alert", style: "border:2px solid var(--accent);cursor:pointer", onclick: () => { EMP.tab = "board"; renderStaffHome(); window.scrollTo(0, 0); } },
    h("b", {}, "⚠️ " + evL("동의해야 할 공지가 있어요", "You have a notice to agree to")), " ",
    h("span", {}, evL(`동의 필요 ${nPol}개`, `${nPol} to agree`)),
    h("div", { class: "muted", style: "margin-top:4px" }, "👉 " + evL("눌러서 공지 탭 보기", "Tap to open the Notices tab")));
}
function whatsNewSheet(all) {
  const mine = WHATS_NEW.filter(n => forEmp(n, EMP.data?.employee));
  // popup only for important new entries (owner 2026-11-18): popup !== false and less than 7 days old; the rest live on the 📢 notice tab
  const list = all ? mine : mine.filter(n => !isNewSeen(n) && n.popup !== false && n.id.slice(0, 10) >= addD(today(), -7)); if (!list.length) return false;
  const done = () => { ackNews(list.map(n => n.id)); close(); if (EMP.data && !document.getElementById("sheetRoot")?.children.length) renderStaffHome(); };   // only the updates shown here (owner 2026-11-24)
  const close = sheet([h("h3", {}, "🆕 " + t("new_title")),
    ...list.map(n => h("div", { style: "margin-bottom:10px" }, h("b", {}, n.id), h("ul", { style: "margin:4px 0 0;padding-left:20px;line-height:1.5" }, (n[lang] || n.en).map(x => h("li", { style: "margin-bottom:4px" }, x))))),
    h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "new-ok", onclick: done }, t("new_ok")))], { lock: !all });   // 처음 뜰 때는 '확인했어요'를 눌러야만 닫힘
  return true;
}
/* ---- 📢 payroll notice popup (owner 2026-11-17 · supabase/pr_notice.sql).
   Locked popup after login until the employee presses Agree. Agree → saved, never shows again, printable agreement
   (Documents tab / owner Requests tab). Disagree → "contact the manager", closes for now and shows again the next
   time the app is opened (or comes back after 30 min). A new notice = a new entry with a new id at the top. ---- */
const NOTICES = [
  // owner 2026-12-20 22:33: Dec 16–30 payroll finalized early from the confirmed schedule (Dec 30 included) · notice board only (no agreement).
  // 22:41: nothing from December moves to next year → schedule changes / extra work: owner presses 🔄 (re-finalize with the real clock-ins) before paying;
  // advances, shortages, other deductions, bonuses up to Dec 30 are added to the finalized payslip (supabase/pr_late_adv.sql).
  { id: "2026-12-20-payfinal", noAgree: true, title: { en: "December 16–30 Payroll — Finalized by Schedule", ko: "12/16–30 급여 확정 안내" },
    en: [
      "Your December 16–30 payroll is finalized now, based on the confirmed schedule up to December 30.",
      "Work on December 30 is included in this payroll. (December 31 is paid separately on the same day, after the shift.)",
      "If your schedule changes or you work extra, the difference (added or deducted) is applied to this December 30 payroll before it is paid. December pay and deductions do not move to next year's payroll.",
      "Cash advances, shortages and other deductions or bonuses dated up to December 30 are also applied to this December 30 payroll."],
    ko: [
      "12/16–30 급여는 12월 30일까지 확정된 스케줄 기준으로 지금 확정됩니다.",
      "12월 30일 근무까지 이번 급여에 들어가요. (12월 31일 근무는 당일에 따로 지급)",
      "스케줄 변경이나 엑스트라 근무가 있으면, 추가·공제는 지급 전에 이번 12/30 급여에 반영돼요. 12월 급여·공제는 내년(1월) 급여로 넘어가지 않아요.",
      "12월 30일까지의 가불·부족분·기타 공제·보너스도 이번 12/30 급여에 반영돼요."] },
  // owner 2026-11-26 05:22: Erika (resigned 10/28) — 13th month ready, pick up 11/27 · then a quitclaim "nothing more to receive".
  // ₱12,503.01 = 2026 basic ₱150,036.13 ÷ 12 (resigned → ÷12, 11/17). pr_13_ack.pay_date = 11/27 → "Did you receive it?" card from 11/27.
  { id: "2026-11-26-erika13", emp_nos: ["00013"], title: { en: "Your 13th Month Pay Is Ready — Pick It Up on November 27", ko: "13th month 준비 완료 — 11월 27일에 받으러 오세요" },
    yesBtn: { en: "✅ OK, I understand", ko: "✅ 확인했어요" }, noBtn: { en: "I have a question", ko: "궁금한 게 있어요" },
    docTitle: "13TH MONTH PAY — PICK-UP NOTICE", docLine: "I have read and understood the notice above.",
    en: [
      "Your pro-rated 13th month pay for 2026 is ready: ₱12,503.01.",
      "Computation: your total basic pay from January 1 to October 28, 2026 (₱150,036.13) ÷ 12 = ₱12,503.01, as required by law for employees who resigned.",
      "Please come to the store to pick it up on Thursday, November 27, 2026.",
      "When you receive it, press 'I received it' in this app and sign the Release, Waiver and Quitclaim. It will appear in the app on November 27.",
      "This is the last payment. Your final pay for October 16–30 (₱2,761.00) was already paid on October 31, 2026. After the 13th month pay, the company has no other amount to pay you.",
      "Your app login closes 7 days after the 13th month is paid. Before then, save or print any documents you need (payslips, certificate of employment)."],
    ko: [
      "2026년 13th month(비례 계산)가 준비됐어요: ₱12,503.01.",
      "계산: 2026년 1월 1일 ~ 10월 28일 기본급 합계 ₱150,036.13 ÷ 12 = ₱12,503.01 (퇴사자 법정 계산).",
      "2026년 11월 27일(목)에 매장으로 받으러 오세요.",
      "받으면 앱에서 '받았어요'를 누르고 권리포기서(Release, Waiver and Quitclaim)에 사인해 주세요. 11월 27일에 앱에 떠요.",
      "이번이 마지막 지급이에요. 10/16–30 마지막 급여(₱2,761.00)는 10월 31일에 이미 지급됐어요. 13th month 이후에는 회사가 더 지급할 돈이 없어요.",
      "13th month 지급 7일 뒤 앱 로그인이 막혀요. 그 전에 필요한 서류(급여명세서·재직증명서)를 저장하거나 인쇄하세요."] },
  { id: "2026-11-27-erika-quitclaim", emp_nos: ["00013"], from: "2026-11-27", title: { en: "Release, Waiver and Quitclaim", ko: "권리포기서 (Release, Waiver and Quitclaim)" },
    yesBtn: { en: "✅ I received it — I sign", ko: "✅ 받았어요 — 사인" }, noBtn: { en: "I have not received it yet", ko: "아직 못 받았어요" },
    noTitle: { en: "📞 Please talk to the manager", ko: "📞 관리자에게 말하세요" },
    noText: { en: "Sign this after you receive your 13th month pay. It will show again each time you open the app.", ko: "13th month를 받은 뒤 사인하세요. 앱을 열 때마다 다시 떠요." },
    docTitle: "RELEASE, WAIVER AND QUITCLAIM", docLine: "I have read and understood this Release, Waiver and Quitclaim, and I sign it voluntarily.",
    en: [
      "I, Erika Fernandez, worked at Paltong Restaurant as a waiter from August 1, 2025 until I resigned on October 28, 2026.",
      "I received my final pay for October 16–30, 2026 (₱2,761.00, paid October 31, 2026), and I received my pro-rated 13th month pay for 2026 in the amount of ₱12,503.01 (₱150,036.13 ÷ 12).",
      "With these payments, I have received in full everything due to me from my employment — salary, overtime, holiday pay, 13th month pay, allowances, bonuses, incentives and any other benefits.",
      "I release and forever discharge Paltong Restaurant, its owner and its managers from any and all claims, demands or complaints of any kind related to my employment and its end. I will not file any case or complaint about these matters.",
      "I sign this voluntarily. I have read and understood it, and nobody forced or pressured me.",
      "(Tagalog) Natanggap ko nang buo ang aking huling sahod at ang aking 13th month pay na ₱12,503.01. Wala na akong anumang hahabulin sa Paltong Restaurant tungkol sa aking trabaho. Kusang-loob ko itong pinipirmahan."],
    ko: [
      "저 Erika Fernandez는 2025년 8월 1일부터 2026년 10월 28일 퇴사할 때까지 Paltong 레스토랑에서 홀 직원으로 일했습니다.",
      "10/16–30 마지막 급여(₱2,761.00, 10월 31일 지급)와 2026년 13th month ₱12,503.01(₱150,036.13 ÷ 12)을 받았습니다.",
      "이로써 근무와 관련해 받을 돈(급여·초과근무·공휴일 수당·13th month·수당·보너스·인센티브 등)을 모두 받았습니다.",
      "근무와 퇴사에 관한 어떤 청구·요구·민원도 Paltong 레스토랑, 사장, 매니저에게 하지 않으며, 소송이나 진정도 하지 않습니다.",
      "강요 없이 내용을 이해하고 자발적으로 사인합니다.",
      "(따갈로그어) 마지막 급여와 13th month ₱12,503.01을 다 받았고, 더 이상 청구할 것이 없으며, 자발적으로 사인합니다."] },
  // owner 2026-11-26 04:06: all staff — no breaks / personal phone while customers are in the store (→ IR from now on).
  // Came from 11/26 03:24–03:29 (Lilian on break with many customers, did not follow instructions → IR).
  // 04:10–04:13: + ☕ break start/end in the app, checked against customer time (supabase/pr_breaks.sql), from 11/26 morning;
  // meal break not possible because of customers → paid · not rested although no customers (30+ min quiet, owner 2026-12-01) → break rule not followed → explanation letter (record only).
  { id: "2026-11-26-break", title: { en: "Break Time Rules (from Nov 26, morning)", ko: "쉬는 시간 규칙 (11/26 오전부터)" },
    en: [
      "These rules start on November 26, 2026 (morning).",
      "When your work is done, or when there are no customers, you are free to rest however you like — sleep, use your phone, rest inside or outside the store.",
      "When there are customers, please do NOT take a break. If customers come in while you are resting, come back to work as quickly as possible. If you need to keep resting, stay outside the store.",
      "When there are customers, do not make personal calls or messages and do not do personal things. If you really must, go outside the store to do it.",
      "☕ Every time you rest, press 'Break start' in the app (Clock in / out), and 'Break end' when you come back. You can only do this while clocked in. You may split your rest into several short breaks — the total for the shift is 1 hour.",
      "When your total break passes 1 hour, the app alerts you (sound / vibration / notification) every minute until you press 'Break end'.",
      "'I forgot to press it' is not an excuse. Not pressing Break end (it then counts until you clock out) or resting without pressing Break start is carelessness, and an IR (explanation letter) request is sent automatically.",
      "Your break times are checked automatically against the times when there are dine-in customers (tables open) in the order app.",
      "If you press 'Break start' while there are table customers, the app warns you first — please take care of them first. When there are only delivery / pickup orders, you can take your break. (Changed Dec 15: no IR for this.)",
      "If there were table customers during your shift and you could not take your full break, the break time you could not take is added to your pay. No IR is needed. (Changed Dec 15)",
      "If there were no table customers at all during your shift (only deliveries / pickup, or no orders) but you did not take your break, that break time is not paid as extra. This is a break rule not followed, and an IR (explanation letter) request is sent to you automatically after you clock out.",
      "Customers are not here all day — every day there are always two or three hours with no customers. Please take your rest at those times, not when customers are here."],
    ko: [
      "이 규칙은 2026년 11월 26일 오전부터 시행해요.",
      "내 할 일을 다 했거나 손님이 없을 때는 자든, 폰을 하든, 매장 안이든 밖이든 자유롭게 쉬어도 돼요.",
      "손님이 있을 때는 제발 쉬는 시간을 갖지 마세요. 쉬다가 손님이 오면 최대한 빨리 일하러 돌아오세요. 계속 쉬어야 하면 매장 밖에 계세요.",
      "손님이 있을 때는 개인 연락(전화·문자 등)이나 개인적인 행동을 하지 마세요. 꼭 해야 하면 매장 밖에 나가서 하세요.",
      "☕ 쉴 때마다 앱(출퇴근 화면)에서 '쉬는 시간 시작'을 누르고, 돌아오면 '쉬는 시간 끝'을 누르세요. 출근 중일 때만 누를 수 있어요. 나눠서 여러 번 쉬어도 돼요 (퐁당퐁당) — 한 근무 합계 1시간이에요.",
      "쉬는 시간 합계가 1시간을 넘으면 '쉬는 시간 끝'을 누를 때까지 앱이 1분마다 알림(소리·진동·푸시)을 보내요.",
      "'깜박하고 안 눌렀다'는 변명이 안 돼요. '끝'을 안 누르면(퇴근할 때까지 쉰 것으로 기록) 또는 '시작'을 안 누르고 쉬면, 왜 신경 쓰지 않았는지 부주의로 보고 사유서(IR) 요청이 자동으로 와요.",
      "쉬는 시간은 주문 앱의 홀 손님(테이블 열림) 시간과 자동으로 대조해요.",
      "테이블 손님이 있을 때 '쉬는 시간 시작'을 누르면 앱이 먼저 알려줘요 — 손님을 먼저 챙겨 주세요. 배달·포장 주문만 있을 때는 쉬어도 돼요. (12/15 변경: 이걸로 IR은 안 나가요)",
      "근무 중 테이블 손님이 있어서 휴게를 다 못 쉬었으면, 못 쉰 시간만큼 급여에 포함돼요. 사유서는 안 써도 돼요. (12/15 변경)",
      "근무 내내 테이블 손님이 한 번도 없었는데(배달·포장만 있거나 주문 없음) 쉬지 않았으면, 그 휴게 시간은 따로 지급하지 않아요. 휴게 규칙을 안 지킨 것으로 보고, 퇴근 후 사유서(IR) 요청이 자동으로 와요.",
      "손님이 하루 종일 있는 것도 아니고, 하루에 두세 시간은 꼭 손님이 없는 시간이 있어요. 쉬는 건 그때 하고, 손님이 있을 때는 일해 주세요."] },
  // owner 2026-11-20: staff who keep refusing government contributions. Agree → signed waiver (print). Disagree → "hand in your documents".
  // owner 2026-11-20 22:45: only two choices — agree, or "I will hand in my documents and register" (counted as not agreeing).
  // 3+ times not agreeing → "documents required by 11/30". Not agreed and no documents after 11/30 → schedule cut as much as
  // possible from 12/1 (supabase/pr_gov_waiver.sql pr_gov_cut → tools/schedule "fewer"), one last notice, then no more popups.
  // Documents handed in → owner presses "📄 서류 받음" on the Requests tab (pr_notice_docs) → popup and schedule cut stop.
  { id: "2026-11-20-govwaiver", emp_nos: ["00010", "00012", "00009", "00005", "00002", "00011"],   // Jhonvik · June · Felipe · Lorence · Archie · Wilbert
    title: { en: "Government Contributions (SSS · PhilHealth · Pag-IBIG) — Employee Pays Any Fine", ko: "정부기여금 (SSS · PhilHealth · Pag-IBIG) 미가입 — 벌금은 직원 본인 부담" },
    en: [
      "The company has asked me several times to register for government contributions (SSS, PhilHealth and Pag-IBIG) and to hand in the documents needed for registration.",
      "I have continuously refused, and I have not given the registration documents to the company.",
      "Therefore, if any fine, penalty or charge is claimed because I am not registered, I (the employee) am fully responsible for it. If it is charged to the company, I will pay the company back the full amount.",
      "If I want to register later, I will hand in my documents to the manager, and the company will register me."],
    ko: [
      "회사는 나에게 정부기여금 (SSS · PhilHealth · Pag-IBIG) 가입과 가입 서류 제출을 여러 차례 권유했어요.",
      "나는 계속 가입을 거부했고, 가입 서류를 회사에 넘겨주지 않았어요.",
      "그러므로 미가입 때문에 벌금·과태료 등이 청구되면, 그 책임은 전부 직원인 나에게 있어요. 회사에 청구되면 그 금액 전부를 내가 회사에 갚아요.",
      "나중에 가입하고 싶으면 관리자에게 서류를 내고, 회사가 가입시켜 줘요."],
    noBtn: { ko: "📄 서류 내고 가입할게요", en: "📄 I will hand in my documents and register" },
    noTitle: { ko: "📄 서류를 내주세요", en: "📄 Please hand in your documents" },
    noText: { ko: "SSS · PhilHealth · Pag-IBIG 가입에 필요한 서류를 관리자에게 내 주세요. 관리자가 서류를 받으면 이 공지는 더 이상 안 떠요. 그 전까지는 앱을 열 때마다 다시 떠요.",
      en: "Please hand in the documents needed to register for SSS, PhilHealth and Pag-IBIG to the manager. Once the manager has your documents, this notice stops. Until then it shows again each time you open the app." },
    warnAfter: 3, deadline: "2026-11-30",
    warnText: { ko: "⚠️ 3번 이상 동의하지 않았어요. 11/30까지 SSS · PhilHealth · Pag-IBIG 가입 서류를 관리자에게 꼭 내야 해요 (필수). 기한 안에 내지 않으면 12/1부터 이후 스케줄이 자동으로 최대한 빠져요.",
      en: "⚠️ You have not agreed 3 or more times. You MUST hand in your SSS, PhilHealth and Pag-IBIG registration documents to the manager by November 30. If you do not hand them in by then, from December 1 your schedule will automatically be reduced as much as possible." },
    cutTitle: { ko: "✂️ 서류 제출 기한(11/30)이 지났어요", en: "✂️ The document deadline (Nov 30) has passed" },
    cutText: { ko: "기한까지 가입 서류를 내지 않아서, 12/1부터 이후 스케줄이 자동으로 최대한 빠져요. 이 알림은 이제 다시 뜨지 않아요. 서류를 관리자에게 내거나 공지 탭에서 동의하면 다시 정상적으로 스케줄이 짜여요.",
      en: "You did not hand in your registration documents by the deadline, so from December 1 your schedule is automatically reduced as much as possible. This alert will not show again. If you hand in your documents to the manager, or agree on the Notices tab, you will be scheduled normally again." } },
  { id: "2026-11-17-dayclose", positions: ["waiter"], title: { en: "Day Close — POS & Saving Box", ko: "하루 마감 — 포스 · 세이빙박스" },
    en: [
      "The Cash Book 'Close day' screen has 2 parts: 💵 POS (cash drawer) and 🏦 Saving box. You enter how many of EACH bill and coin (₱1000, 500, 200, 100, 50, 20, 10, 5, 1). The totals fill in automatically — you cannot type a total. Centavos are not counted.",
      "💵 POS: count ALL the cash in the drawer. It must match the book exactly. The app checks: drawer + today's cash expenses (receipts) − today's cash sales = the ₱30,000 start float.",
      "The app then shows how much to move to the saving box so the drawer keeps ₱30,000 (or how much to take out of the box if the drawer is short).",
      "🏦 Saving box: do NOT count the money already in the box. Count only the money you put into the box today (or take out of it), bill by bill. It must equal the move amount. ✓ = OK.",
      "Take photos of the GCash and Maya balance screens. They must match the book.",
      "The worker only presses 'Save draft'. The next shift opens it, counts again themselves, retakes the photos, then saves the close. If the next shift's count is different, they press '🔁 Hand over the difference' — the difference is the responsibility of the worker who saved the draft.",
      "Mina counts the whole saving box against the book total. After Mina's check, those closed days are locked — only the owner can change them."],
    ko: [
      "캐시북 '하루 마감' 화면은 💵 포스 (서랍)와 🏦 세이빙박스 두 칸이에요. 지폐·동전마다 장수를 넣어요 (₱1000, 500, 200, 100, 50, 20, 10, 5, 1). 합계는 자동으로 들어가고 직접 쓸 수 없어요. 센타보는 세지 않아요.",
      "💵 포스: 서랍 돈을 전부 세세요. 장부와 정확히 맞아야 해요. 앱이 확인해요: 서랍 돈 + 오늘 현금 지출(영수증) − 오늘 현금 매출 = 시작 시재 ₱30,000.",
      "그다음 서랍에 ₱30,000이 남도록 박스로 옮길 금액이 나와요 (서랍이 모자라면 박스에서 꺼낼 금액).",
      "🏦 세이빙박스: 박스 안에 이미 있는 돈은 세지 마세요. 오늘 박스에 넣는(또는 꺼내는) 돈만 장수로 세세요. 이동 금액과 같아야 해요. ✓ = 맞음.",
      "GCash·Maya 잔고 화면 사진을 찍으세요. 장부와 맞아야 해요.",
      "근무자는 '임시저장'만 눌러요. 다음 교대자가 열어서 직접 다시 세고, 사진도 다시 찍고 마감을 저장해요. 교대자가 센 금액이 다르면 '🔁 차이 넘기기'를 눌러요 — 차이는 임시저장한 근무자 책임이에요.",
      "Mina가 세이빙박스 전체를 장부 총액과 맞춰 세요. Mina 확인이 끝나면 그 마감된 날들은 잠겨서 관리자만 고칠 수 있어요."] },
  // owner 2026-11-21: moved back to a normal notice — no agreement needed anymore (no popup, no "Please agree", no Home banner).
  // Agreements already signed stay printable; Felipe's "not agreed" is kept for the owner to handle.
  { id: "2026-11-17-equip", noAgree: true, title: { en: "Equipment & Stock Policy", ko: "장비 · 재고 규칙" },
    en: [
      "If kitchen equipment, aircon or anything else the business needs or uses breaks down, or there is a stock problem, report it right away in the app (Home → 🔧 Repairs → Needs repair). If the repair costs less than ₱10,000, call a technician and get it fixed right away. You do not need to wait for the owner's approval. If it is ₱10,000 or more, enter the amount in the app — the owner is notified.",
      "Manage stock properly and on time. If stock is not managed well, it hurts ALL your coworkers, because everyone loses their incentives.",
      "Within 3 days, press 'Fixed' in the app. If you enter a technician (or delivery) date within those 3 days, that date becomes the deadline. You must press 'Fixed' when the repair is done, or it is treated as not fixed.",
      "If there is no report by the deadline, it is treated as not fixed. The business loss is counted from the day it was reported until it is fixed: each day, the average sales for that weekday minus that day's sales (only days below average).",
      "To cover this loss, ALL incentives and bonuses will be cancelled for ALL staff until the loss has been fully covered.",
      "This does not affect your salary, 13th month pay, SIL, overtime, holiday pay or any other pay required by law."],
    ko: [
      "주방기기·에어컨 등 장사에 필요하거나 쓰고 있는 물건이 고장 나거나 재고에 문제가 생기면 바로 앱에서 통보하세요 (홈 → 🔧 수리 → 수리 필요). 수리비가 ₱10,000 미만이면 사장님 승인을 기다리지 말고 바로 기사를 불러 고치세요. ₱10,000 이상이면 앱에 금액을 적으세요 — 사장님께 알림이 가요.",
      "재고 관리는 제대로, 제때 하세요. 재고 관리를 안 하면 모두의 인센티브가 취소되니 다른 직원 모두에게 피해가 가요.",
      "3일 안에 앱에서 '고쳤어요'를 누르세요. 3일 안에 기사(또는 입고) 날짜를 넣으면 그 날짜가 기한이 돼요. 수리가 끝나면 반드시 '고쳤어요'를 눌러야 해요. 안 누르면 안 고친 것으로 봐요.",
      "기한까지 보고가 없으면 안 고친 것으로 판단해요. 통보한 날부터 고쳐질 때까지 손해금을 계산해요: 하루마다 그 요일 평균 매출 − 그날 매출 (평균보다 낮은 날만).",
      "이 손해금이 다 처리될 때까지 직원 전원의 모든 인센티브·보너스가 취소돼요.",
      "급여, 13th month, SIL, 오버타임, 공휴일 수당 등 법으로 정해진 돈은 영향이 없어요."] }];
const noticeText = n => n.title.en + "\n" + n.en.map((x, i) => `${i + 1}. ${x}`).join("\n");
const noticeAgreed = id => (EMP.notices || []).find(a => a.notice_id === id && a.agreed_at);
const noticeAck = id => (EMP.notices || []).find(a => a.notice_id === id) || {};
// done = agreed, or the owner marked the documents as handed in (gov waiver)
// noAgree = a policy shown on the notice board only (no agreement asked) → always counts as done
const noticeDone = id => !!(NOTICES.find(n => n.id === id)?.noAgree || noticeAgreed(id) || noticeAck(id).docs_at);
const noticeWarn = n => !!(n.warnAfter && (noticeAck(n.id).disagree_n || 0) >= n.warnAfter);
const noticePast = n => !!(n.deadline && today() > n.deadline);   // after the deadline: one last notice, then no more popups
const cutSeenKey = n => "pr_notice_cut_" + (EMP.no || "") + "_" + n.id;
// positions가 있으면 그 직책 직원에게만 (예: 하루 마감 공지 = 홀 직원 waiter만)
// emp_nos가 있으면 그 직원 번호만 (예: 정부기여금 미가입 동의 = 6명)
const forEmp = (n, emp) => (!n.positions || n.positions.includes(emp?.position)) && (!n.emp_nos || n.emp_nos.includes(emp?.emp_no));
// ❓ owner question popup (owner 2026-12-04 · supabase/pr_question.sql): locked until answered; a choice with reason:true needs a written reason.
function questionSheet(q) {
  const L = o => o ? (o[lang] || o.en || "") : "";
  let pick = null;
  const why = h("textarea", { id: "q-reason", rows: 3, style: "width:100%;margin-top:8px;font-size:15px", placeholder: evL("이유를 적어 주세요", "Write the reason"), hidden: true });
  const send = h("button", { class: "btn primary", type: "button", id: "q-send", disabled: true, style: "width:100%;padding:12px;font-size:16px;margin-top:10px" }, evL("보내기", "Send"));
  const btns = q.choices.map(c => h("button", { class: "btn", type: "button", "data-key": c.key, style: "width:100%;padding:12px;font-size:16px;margin:4px 0;text-align:left",
    onclick: e => { pick = c; btns.forEach(b => b.classList.toggle("primary", b === e.currentTarget)); why.hidden = !c.reason; send.disabled = false; if (c.reason) why.focus(); } }, L(c)));
  let close;
  send.onclick = async () => {
    if (!pick) return;
    if (pick.reason && why.value.trim().length < 5) { toast(evL("이유를 적어 주세요", "Please write the reason")); why.focus(); return; }
    try { send.disabled = true; const r = await db.empQuestionAnswer(EMP.no, EMP.pin, q.id, pick.key, pick.reason ? why.value.trim() : null);
      if (!r.ok) throw new Error(r.err === "need_reason" ? evL("이유를 적어 주세요", "Please write the reason") : pinErr(r.err, "noData"));
      toast(evL("보냈어요. 고마워요", "Sent. Thank you")); close(); checkNotices().then(shown => { if (!shown) { const f = EMP.afterNotice; EMP.afterNotice = null; if (f) f(); } });
    } catch (e) { send.disabled = false; toast(errMsg(e)); } };
  close = sheet([h("div", { id: "question-pop" }, h("h3", { style: "margin-top:0" }, "❓ " + L(q.title)),
    q.body ? h("p", { style: "font-size:15px;line-height:1.55;white-space:pre-line" }, L(q.body)) : null,
    ...btns, why, send)], { lock: true });
}
async function checkNotices() {
  if (EMP.preview) return false;
  try { const qr = await db.empQuestionGet(EMP.no, EMP.pin);
    if (qr?.ok && qr.questions?.length) { if (!document.querySelector("#question-pop")) questionSheet(qr.questions[0]); return true; } } catch { }
  let r; try { r = await db.empNoticeGet(EMP.no, EMP.pin); } catch { return false; }
  if (!r?.ok) return false;
  EMP.notices = r.acks || []; EMP.noticeLater ||= {}; if (r.news_seen && r.news_seen > (EMP.newsSeen || "")) EMP.newsSeen = r.news_seen;
  (r.news_ids || []).forEach(id => newsIds().add(id));
  let cutSeen = n => { try { return !!localStorage.getItem(cutSeenKey(n)); } catch { return false; } };
  const n = NOTICES.find(n => forEmp(n, EMP.data?.employee) && !(n.from && today() < n.from) && !noticeDone(n.id) && !(noticePast(n) && cutSeen(n)) && !(EMP.noticeLater[n.id] > Date.now() - 30 * 60000));
  if (!n || document.querySelector("#notice-pop")) return !!n;
  if (noticePast(n)) { noticeCutSheet(n); return true; }
  noticeSheet(n); return true;
}
function noticeSheet(n) {
  const list = arr => h("ol", { style: "margin:6px 0 0;padding-left:22px;line-height:1.55;font-size:15px" }, arr.map(x => h("li", { style: "margin-bottom:6px" }, x)));
  const agree = h("button", { class: "btn primary", type: "button", id: "notice-agree", style: "flex:1;padding:12px;font-size:16px" }, n.yesBtn ? (n.yesBtn[lang] || n.yesBtn.en) : "✅ " + evL("동의", "I agree"));
  const no = h("button", { class: "btn", type: "button", id: "notice-disagree", style: "flex:1;padding:12px;font-size:16px" }, n.noBtn ? (n.noBtn[lang] || n.noBtn.en) : evL("미동의", "I do not agree"));
  const warnBox = () => h("p", { class: "notice-warn", style: "font-size:15px;line-height:1.55;border:2px solid var(--bad,#c00);border-radius:8px;padding:8px 10px;margin:8px 0" }, n.warnText[lang] || n.warnText.en);
  let close;
  const done = () => { close(); const f = EMP.afterNotice; EMP.afterNotice = null; if (f) f(); };
  agree.onclick = async () => { try { agree.disabled = no.disabled = true;
      const r = await db.empNoticeAnswer(EMP.no, EMP.pin, n.id, true, noticeText(n)); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
      EMP.notices = [...(EMP.notices || []).filter(a => a.notice_id !== n.id), { notice_id: n.id, agreed_at: r.agreed_at || new Date().toISOString() }];
      toast(evL("동의했어요 · 서류 탭에서 동의서를 인쇄할 수 있어요", "Agreed · you can print it in the Documents tab")); done();
      if (EMP.tab === "docs") renderStaffHome();
    } catch (e) { agree.disabled = no.disabled = false; toast(errMsg(e)); } };
  no.onclick = async () => { try { agree.disabled = no.disabled = true; const r = await db.empNoticeAnswer(EMP.no, EMP.pin, n.id, false);
      if (r?.ok) EMP.notices = [...(EMP.notices || []).filter(a => a.notice_id !== n.id), { ...noticeAck(n.id), notice_id: n.id, disagree_n: r.disagree_n }]; } catch { }
    EMP.noticeLater[n.id] = Date.now(); close();
    close = sheet([h("h3", { id: "notice-contact" }, n.noTitle ? (n.noTitle[lang] || n.noTitle.en) : "📞 " + evL("관리자에게 연락하세요", "Please contact the manager")),
      h("p", { class: n.noText ? "" : "muted", style: n.noText ? "font-size:15px;line-height:1.55" : "" }, n.noText ? (n.noText[lang] || n.noText.en) : evL("동의할 때까지 앱을 열 때마다 이 공지가 다시 떠요.", "This notice will show again each time you open the app until you agree.")),
      noticeWarn(n) ? warnBox() : null,
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "notice-ok", onclick: done }, t("close")))], { lock: true }); };
  close = sheet([h("div", { id: "notice-pop" }, h("h3", { style: "margin-top:0" }, "📢 " + evL("급여 공지", "Payroll notice") + " · " + (n.title[lang] || n.title.en)),
    list(n[lang] || n.en),
    lang === "ko" ? h("details", { style: "margin-top:6px" }, h("summary", { class: "muted" }, "English (원문)"), list(n.en)) : null,
    noticeWarn(n) ? warnBox() : null,
    h("p", { class: "muted", style: "font-size:13px;margin:10px 0" }, evL("동의를 누르면 내 사인이 들어간 동의서가 저장돼요.", "When you press I agree, an agreement with your signature is saved.")),
    h("div", { class: "row", style: "gap:8px" }, no, agree))], { lock: true });
}
// after the deadline (gov waiver): shown once — "your schedule is reduced" — then never pops up again (owner 2026-11-20)
function noticeCutSheet(n) {
  try { localStorage.setItem(cutSeenKey(n), new Date().toISOString()); } catch { }
  const close = sheet([h("div", { id: "notice-pop" }, h("h3", { style: "margin-top:0", id: "notice-cut" }, n.cutTitle[lang] || n.cutTitle.en),
    h("p", { style: "font-size:15px;line-height:1.55" }, n.cutText[lang] || n.cutText.en),
    h("p", { class: "muted", style: "font-size:13px" }, n.title[lang] || n.title.en),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "notice-cut-ok", onclick: () => close() }, t("close"))))], { lock: true });
}
function noticeDoc(n, emp, sig, agreedAt) {
  const d = agreedAt ? new Date(agreedAt) : null, ds = d ? d.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric" }) : "";
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, n.docTitle || "NOTICE AGREEMENT / 공지 동의서"), h("div", { style: "text-align:center;margin-bottom:16px" }, "Paltong"),
    h("table", { style: "width:100%;border-collapse:collapse;font-size:14px" }, ...[["Employee name", fullName(emp)], ["Position", emp.position || ""], ["Notice", n.title.en], ["Agreed", d ? d.toLocaleString("en-PH", { timeZone: "Asia/Manila" }) : "Not agreed"]].map(([a, b]) =>
      h("tr", {}, h("th", { style: "text-align:left;width:38%;padding:6px;border:1px solid #999;background:#f3f3f3" }, a), h("td", { style: "padding:6px;border:1px solid #999" }, b)))),
    h("h3", { style: "margin:18px 0 6px" }, n.title.en), h("ol", { style: "font-size:14px;line-height:1.55;padding-left:22px;margin:0" }, n.en.map(x => h("li", { style: "margin-bottom:6px" }, x))),
    h("p", { style: "font-size:13px;margin:14px 0 0" }, n.docLine || "I have read and understood the notice above, and I agree to it."),
    h("div", { style: "display:flex;gap:40px;margin-top:36px" }, sigLine("Employee signature / Date", d ? sig : null, ds), h("div", { style: "flex:1" })));
}
// app comes back to the screen → show the notice again if it was put off more than 30 min ago
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && EMP.data && EMP.pin && !EMP.preview && EMP.notices && !document.getElementById("sheetRoot")?.children.length) checkNotices(); });
// app comes back → unsigned warning / IR pops up again (owner 11/23)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && EMP.data && EMP.pin && !EMP.preview && EMP.newShown)
  setTimeout(() => { if (!document.getElementById("sheetRoot")?.children.length) warnReminder().then(shown => { if (shown) EMP.afterWarn = () => renderStaffHome(); }); }, 600); });
const printNotice = (n, emp, sig, at) => docSheet(noticeDoc(n, emp, sig, at), `Notice agreement - ${fullName(emp)} - ${n.id}`);
// owner: who agreed (🖨 each) / who has not
async function noticeAdminCard() {
  let sigs = {}; try { sigs = await db.listSignatures(); } catch { }
  const card = h("div", { class: "card", id: "notice-admin" }, h("h2", {}, "📢 " + evL("급여 공지 동의", "Payroll notice — agreement")));
  for (const n of NOTICES) {
    let acks = []; try { acks = await db.listNoticeAcks(n.id); } catch { return null; }
    const emps = S.employees.filter(e => (e.active || n.emp_nos?.includes(e.emp_no)) && !e.info?.no_payroll && forEmp(n, e));   // named notices: resigned staff too (Erika)
    const yes = emps.filter(e => acks.some(a => a.employee_id === e.id && a.agreed_at));
    const docs = emps.filter(e => !yes.includes(e) && acks.some(a => a.employee_id === e.id && a.docs_at)), notYet = emps.filter(e => !yes.includes(e) && !docs.includes(e));
    const setDocs = (e, on) => confirmSheet(on ? evL(`${e.name}: 가입 서류 받았어요? 공지와 스케줄 축소가 멈춰요.`, `${e.name}: documents received? The notice and schedule cut stop.`) : evL(`${e.name}: 서류 받음 취소?`, `${e.name}: undo documents received?`), async () => {
      try { const r = await db.noticeDocs(e.id, n.id, on); if (!r?.ok) throw new Error(r?.err || "noData"); toast(evL("저장했어요", "Saved")); render(); } catch (x) { toast(errMsg(x)); } }, { ask: true });
    const fmt = a => new Date(a).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    card.append(h("div", { style: "border-top:1px dashed var(--line);padding-top:6px;margin-top:6px" }, h("b", {}, `${n.title.ko} · ${n.id.slice(0, 10)}`), h("span", { class: "muted" }, ` · ${evL("동의", "agreed")} ${yes.length}/${emps.length}`),
      n.noAgree ? h("div", { class: "muted", style: "font-size:13px" }, "📌 " + evL("공지사항으로 옮김 — 이제 동의 안 받음 (팝업·동의 버튼 없음)", "Moved to the notice board — no agreement asked anymore (no popup or agree button)")) : null,
      ...yes.map(e => { const a = acks.find(x => x.employee_id === e.id);
        return h("div", { class: "row", style: "align-items:center;padding:4px 0" }, h("span", {}, "✅ " + e.name), h("small", { class: "muted" }, " " + fmt(a.agreed_at)), h("span", { class: "sp" }),
          h("button", { class: "btn sm", type: "button", onclick: () => printNotice(n, e, sigs[e.id], a.agreed_at) }, "🖨 " + evL("동의서", "Agreement"))); }),
      ...docs.map(e => h("div", { class: "row", style: "align-items:center;padding:4px 0" }, h("span", {}, "📄 " + e.name + " · " + evL("서류 받음", "documents received")), h("span", { class: "sp" }),
        h("button", { class: "btn sm", type: "button", onclick: () => setDocs(e, false) }, evL("취소", "Undo")))),
      notYet.length && !n.deadline ? h("p", { class: "muted", style: "margin:6px 0 0;font-size:13px" }, "⏳ " + evL("아직 동의 안 함: ", "Not agreed yet: ") + notYet.map(e => { const a = acks.find(x => x.employee_id === e.id);
        return e.name + (a?.disagree_n ? ` (${evL("미동의", "disagreed")} ${a.disagree_n})` : ""); }).join(", ")) : null,
      ...(n.deadline ? notYet.map(e => { const a = acks.find(x => x.employee_id === e.id), k = a?.disagree_n || 0;
        return h("div", { class: "row", style: "align-items:center;padding:4px 0" }, h("span", {}, "⏳ " + e.name),
          h("small", { class: "muted" }, " " + (k ? evL(`서류 선택 ${k}번`, `chose documents ${k}×`) : evL("응답 없음", "no answer")) + (today() > n.deadline ? evL(" · ✂️ 스케줄 축소 중", " · ✂️ schedule cut") : k >= (n.warnAfter || 99) ? evL(` · ${+n.deadline.slice(5, 7)}/${+n.deadline.slice(8)}까지 서류 필수 안내됨`, ` · told: documents by ${n.deadline}`) : "")),
          h("span", { class: "sp" }), h("button", { class: "btn sm", type: "button", onclick: () => setDocs(e, true) }, "📄 " + evL("서류 받음", "Docs received"))); }) : [])));
  }
  return card;
}
/* ---- 🔧 equipment / stock problems (owner 2026-11-17 · supabase/pr_equip.sql).
   Staff report → within 3 days "fixed" (or book a technician/delivery date within 3 days → that date is the deadline).
   No report by the deadline = not fixed → loss (weekday average − sales) from the report day until fixed, covered by
   cancelling incentives/bonuses for all staff. ---- */
const EQ_CAT = { kitchen: ["🍳", "주방기기", "Kitchen equipment"], aircon: ["❄️", "에어컨·전기", "Aircon / electric"], other: ["🧰", "기타 장사 물건", "Other business item"], stock: ["📦", "재고", "Stock / inventory"] };
const eqCat = c => { const x = EQ_CAT[c] || EQ_CAT.other; return x[0] + " " + evL(x[1], x[2]); };
const eqState = s => ({ open: ["var(--gold)", evL("진행 중", "In progress")], late: ["var(--bad)", evL("기한 지남 · 손해금 계산", "Deadline passed · loss counted")], fixed: ["var(--good,#1a7f37)", evL("해결", "Fixed")], waived: ["var(--muted,#888)", evL("면제", "Waived")] }[s] || ["", s]);
// 🔧 staff: repair card (owner 11/17 00:39) — 수리 필요 → 무엇인지 → 기사 날짜 또는 '찾는 중' (+ 예상 금액) → 고쳤어요 (+ 금액).
// ≥ ₱10,000 → owner push. Reminders pop up when the app opens: searching → "found a technician?" · date reached → "fixed?"
const eqNeeds = i => i.state !== "fixed" && i.state !== "waived" && !i.fixed_date && (i.searching || !i.sched_date || i.sched_date <= today());
function eqFixedSheet(i, done) {
  const cost = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "₱", id: "eq-cost" });
  const close = sheet([h("h3", {}, "✅ " + evL("수리 완료", "Repair done") + " · " + i.item), field(evL("수리 금액 (₱)", "Repair cost (₱)"), cost, evL("₱10,000 이상이면 사장님께 알림이 가요.", "₱10,000 or more → the owner is notified.")),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")),
      h("button", { class: "btn primary", type: "button", id: "eq-fixed-go", onclick: () => { close(); done({ cost: cost.value === "" ? null : +cost.value }); } }, "✅ " + evL("고쳤어요", "Fixed")))]);
}
function eqSchedSheet(i, done) {
  const d = h("input", { type: "date", min: today(), id: "eq-date", style: "font-size:18px;padding:8px;width:100%" });
  const cost = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "₱", value: i.est_cost ?? "" });
  const close = sheet([h("h3", {}, "📅 " + evL("기사 찾았어요 · 날짜 넣기", "Found a technician · enter the date") + " · " + i.item), field(evL("수리(입고) 날짜", "Repair / delivery date"), d),
    field(evL("예상 금액 (₱)", "Estimated cost (₱)"), cost, evL("₱10,000 이상이면 사장님께 알림이 가요.", "₱10,000 or more → the owner is notified.")),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")),
      h("button", { class: "btn primary", type: "button", id: "eq-sched-go", onclick: () => { if (!d.value) return toast(evL("날짜를 골라 주세요", "Pick a date")); close(); done({ date: d.value, cost: cost.value === "" ? null : +cost.value }); } }, evL("저장", "Save")))]);
}
async function eqAct(a, id, extra) {
  try { const x = await db.empEquipAct(EMP.no, EMP.pin, a, id, extra); if (!x.ok) throw new Error(pinErr(x.err, "noData")); toast(t("saved"));
    if ((extra?.cost ?? 0) >= 10000) toast(evL("₱10,000 이상 — 사장님께 알렸어요", "₱10,000 or more — the owner was notified"));
    EMP.equipReload?.(); return true; } catch (e) { toast(errMsg(e)); return false; }
}
function eqStatusLine(i) {
  return i.searching ? "🔎 " + evL("기사 찾는 중", "Looking for a technician")
    : i.sched_date ? (i.sched_date <= today() ? "⏰ " : "📅 ") + evL(`수리 날짜 ${i.sched_date.slice(5)}`, `Repair date ${i.sched_date.slice(5)}`) : "";
}
// 💸 Cash Book expense that looks like a repair → "is this a repair?" for every staff; first answer closes it (owner 11/17)
function cbCheckBox(k, issues, after) {
  const open = (issues || []).filter(i => !i.fixed_date && i.state !== "waived");
  const ans = async (a, issue) => { try { const r = await db.empEquipCb(EMP.no, EMP.pin, k.entry_id, a, issue); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
      toast(r.done ? evL("다른 직원이 이미 답했어요", "Someone already answered") : t("saved")); EMP.equipReload?.(); after?.(); } catch (e) { toast(errMsg(e)); } };
  const yes = () => { if (!open.length) return ans("repair", null);
    const close = sheet([h("h3", {}, evL("어떤 수리예요?", "Which repair is it?")), h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, `${k.label || ""} · ₱${money(k.amount)}`),
      ...open.map(i => h("button", { class: "btn", type: "button", style: "display:block;width:100%;text-align:left;margin-bottom:6px", onclick: () => { close(); ans("repair", i.id); } }, `${eqCat(i.cat)} · ${i.item} (${evL("통보", "rep.")} ${i.start_date.slice(5)})`)),
      h("button", { class: "btn", type: "button", style: "display:block;width:100%;text-align:left;margin-bottom:6px", onclick: () => { close(); ans("repair", null); } }, "➕ " + evL("앱에 통보 안 했던 수리", "A repair nobody reported in the app")),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")))]); };
  return h("div", { class: "cb-check", style: "border:2px solid var(--gold);background:#FFF4D6;border-radius:8px;padding:8px;margin:6px 0" },
    h("div", {}, "💸 " + evL("캐시북 지출", "Cash Book expense") + ` ${k.biz_date.slice(5)} · `, h("b", {}, k.label || ""), ` · ₱${money(k.amount)}`),
    h("div", { style: "font-weight:700;margin:4px 0" }, evL("이 지출, 수리인 것 같은데 맞나요?", "This looks like a repair — is it?")),
    h("div", { class: "row", style: "gap:6px" }, h("button", { class: "btn sm", type: "button", onclick: () => ans("not") }, evL("아니요, 수리 아님", "No, not a repair")), h("span", { class: "sp" }),
      h("button", { class: "btn sm primary", type: "button", onclick: yes }, "✅ " + evL("네, 수리예요", "Yes, a repair"))));
}
function myEquipCard() {
  const card = h("div", { class: "card", id: "my-equip" }, h("h2", {}, "🔧 " + evL("수리", "Repairs")));
  const body = h("div", {}, h("small", { class: "muted" }, "…")); card.append(body);
  const load = async () => {
    let r; try { r = await db.empEquipList(EMP.no, EMP.pin); } catch { body.innerHTML = ""; return; }
    if (!r?.ok) { body.innerHTML = ""; return; }
    body.innerHTML = "";
    body.append(h("small", { class: "muted", style: "display:block;margin-bottom:6px" }, evL("주방기기·에어컨 등 장사에 쓰는 물건이 고장 나거나 재고 문제가 생기면 '수리 필요'를 누르세요. 3일 안에 기사 날짜를 넣거나 '고쳤어요'를 눌러야 해요. '고쳤어요'까지 눌러야 보너스에 문제가 없어요.",
      "If kitchen equipment, aircon or anything the business uses breaks, or there is a stock problem, press 'Needs repair'. Within 3 days enter the technician date or press 'Fixed'. Press 'Fixed' at the end so bonuses are not affected.")));
    for (const k of r.checks || []) body.append(cbCheckBox(k, r.issues));
    for (const i of r.issues.filter(i => !i.fixed_date && i.state !== "waived")) {
      const [col, lbl] = eqState(i.state), need = eqNeeds(i);
      body.append(h("div", { class: "eq-item", style: `border:2px solid ${col};border-radius:8px;padding:8px;margin:6px 0;${need ? "background:#FFF4D6" : ""}` },
        h("div", {}, h("b", {}, i.item), " · ", h("small", {}, eqCat(i.cat)), " ", h("span", { style: `color:${col};font-weight:700` }, lbl)),
        h("div", { style: "font-weight:700;margin-top:2px" }, eqStatusLine(i)),
        h("small", { class: "muted", style: "display:block" }, `${evL("통보", "Reported")} ${i.start_date.slice(5)} ${i.reported_by || ""} · ${evL("기한", "Deadline")} ${i.deadline.slice(5)}` + (i.est_cost != null ? ` · ${evL("예상", "est.")} ₱${money(i.est_cost)}` : "")),
        h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
          h("button", { class: "btn sm", type: "button", onclick: () => eqSchedSheet(i, x => eqAct("sched", i.id, x)) }, "📅 " + (i.searching ? evL("찾았어요 · 날짜 넣기", "Found · enter date") : evL("날짜 바꾸기", "Change date"))),
          h("span", { class: "sp" }),
          h("button", { class: "btn sm primary", type: "button", onclick: () => eqFixedSheet(i, x => eqAct("fixed", i.id, x)) }, "✅ " + evL("고쳤어요", "Fixed")))));
    }
    if (+r.bal?.balance > 0) body.append(h("div", { style: "background:#FDECEC;border:1px solid var(--bad);border-radius:8px;padding:8px;margin:6px 0;font-weight:700" },
      "⚠️ " + evL(`장비·재고 손해금 ₱${money(r.bal.balance)} 처리 중 — 다 처리될 때까지 모든 인센티브·보너스가 취소돼요.`, `Equipment / stock loss ₱${money(r.bal.balance)} — all incentives and bonuses are cancelled until it is covered.`)));
    body.append(h("div", { class: "row", style: "margin-top:6px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "equip-report", onclick: eqReportSheet }, "🔧 " + evL("수리 필요", "Needs repair"))));
  };
  EMP.equipReload = load;
  if (!EMP.preview) load(); else body.innerHTML = "";
  return card;
}
function eqReportSheet() {
  let cat = "", mode = "";
  const item = h("input", { type: "text", maxlength: 200, id: "eq-item", placeholder: evL("예: 냉동고 온도 안 내려감 / 김치 재고 없음", "e.g. Freezer not cold / out of kimchi") });
  const catBtns = h("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px" }, Object.keys(EQ_CAT).map(k => h("button", { class: "btn", type: "button", "data-cat": k, onclick: () => { cat = k;
    catBtns.querySelectorAll("[data-cat]").forEach(b => b.classList.toggle("primary", b.dataset.cat === k)); } }, eqCat(k))));
  const d = h("input", { type: "date", min: today(), id: "eq-rdate", style: "font-size:18px;padding:8px;width:100%" });
  const dWrap = h("div", { hidden: true, style: "margin-top:6px" }, field(evL("수리(입고) 날짜", "Repair / delivery date"), d));
  const modeBtns = h("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:6px" }, [["date", "📅 " + evL("기사 날짜 있음", "Have a date")], ["search", "🔎 " + evL("기사 찾는 중", "Still looking")]].map(([k, l]) =>
    h("button", { class: "btn", type: "button", "data-mode": k, onclick: () => { mode = k; dWrap.hidden = k !== "date"; modeBtns.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("primary", b.dataset.mode === k)); } }, l)));
  const cost = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "₱", id: "eq-est" });
  const close = sheet([h("h3", {}, "🔧 " + evL("수리 필요", "Needs repair")),
    h("b", {}, "1. " + evL("종류", "Type")), catBtns,
    field("2. " + evL("어떤 것이 어떻게?", "What and how?"), item),
    h("b", {}, "3. " + evL("기사 (또는 입고)", "Technician (or delivery)")), modeBtns, dWrap,
    field("4. " + evL("예상 금액 (₱, 알면)", "Estimated cost (₱, if known)"), cost, evL("₱10,000 미만은 승인 없이 바로 수리. ₱10,000 이상이면 사장님께 알림이 가요.", "Under ₱10,000: fix it now, no approval needed. ₱10,000 or more → the owner is notified.")),
    h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")),
      h("button", { class: "btn primary", type: "button", id: "eq-report-go", onclick: async () => {
        if (!cat) return toast(evL("종류를 골라 주세요", "Pick the type")); if (!item.value.trim()) return toast(evL("무엇이 고장 났는지 적어 주세요", "Write what is broken"));
        if (!mode) return toast(evL("기사 날짜가 있는지 골라 주세요", "Choose: date or still looking")); if (mode === "date" && !d.value) return toast(evL("날짜를 골라 주세요", "Pick a date"));
        close(); await eqAct("report", null, { cat, item: item.value.trim(), date: mode === "date" ? d.value : null, cost: cost.value === "" ? null : +cost.value }); } }, evL("통보", "Report")))]);
}
// app open: remind about repairs that need action (after the notice popup)
async function equipReminder() {
  if (EMP.preview || EMP.data?.employee?.info?.no_payroll) return false;
  let r; try { r = await db.empEquipList(EMP.no, EMP.pin); } catch { return false; }
  const list = (r?.issues || []).filter(eqNeeds), checks = r?.checks || []; if (!(list.length + checks.length) || document.getElementById("sheetRoot")?.children.length) return false;
  const close = sheet([h("h3", { id: "eq-remind" }, "🔧 " + evL("수리 확인", "Repair check")),
    ...checks.map(k => cbCheckBox(k, r.issues, () => close())),
    ...list.map(i => h("div", { style: "border:1px solid var(--line);border-radius:8px;padding:8px;margin-bottom:8px" }, h("b", {}, i.item), " · ", h("small", {}, eqCat(i.cat)),
      h("div", { style: "margin:4px 0" }, i.searching || !i.sched_date ? evL("🔎 기사 찾았나요? 찾았으면 날짜를 넣어 주세요.", "🔎 Did you find a technician? If yes, enter the date.")
        : evL(`⏰ 수리 날짜(${i.sched_date.slice(5)})가 됐어요. 고쳤으면 '고쳤어요'를 눌러 주세요.`, `⏰ The repair date (${i.sched_date.slice(5)}) has come. If it is fixed, press 'Fixed'.`)),
      h("small", { class: "muted", style: "display:block" }, evL(`기한 ${i.deadline.slice(5)} — 기한까지 보고가 없으면 안 고친 것으로 판단해요.`, `Deadline ${i.deadline.slice(5)} — no report by then = not fixed.`)),
      h("div", { class: "row", style: "gap:6px;margin-top:6px" },
        h("button", { class: "btn sm", type: "button", onclick: () => { close(); eqSchedSheet(i, x => eqAct("sched", i.id, x)); } }, "📅 " + (i.searching ? evL("찾았어요 · 날짜 넣기", "Found · enter date") : evL("날짜 바꾸기", "Change date"))),
        h("span", { class: "sp" }), h("button", { class: "btn sm primary", type: "button", onclick: () => { close(); eqFixedSheet(i, x => eqAct("fixed", i.id, x)); } }, "✅ " + evL("고쳤어요", "Fixed"))))),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", id: "eq-later", onclick: () => { close(); const f = EMP.afterEquip; EMP.afterEquip = null; f?.(); } }, evL("나중에", "Later")))], { lock: true });
  return true;
}
// owner: problems, loss, recovered incentives
async function equipAdminCard() {
  let r; try { r = await db.equipAdmin(); } catch { return null; }
  const card = h("div", { class: "card", id: "equip-admin", style: +r.bal.balance > 0 ? "border:2px solid var(--bad)" : "" },
    h("h2", {}, "🔧 " + evL("고장 · 재고 문제 / 손해금", "Equipment · stock / loss")),
    h("div", { style: "font-size:15px" }, evL("손해금 ", "Loss "), h("b", {}, "₱" + money(r.bal.loss)), evL(" · 인센티브 취소로 처리 ", " · covered by cancelled incentives "), h("b", {}, "₱" + money(r.bal.recovered)), " · ",
      h("b", { style: "color:var(--bad)" }, evL("남은 금액 ₱", "Left ₱") + money(r.bal.balance))),
    h("small", { class: "muted", style: "display:block;margin:4px 0 6px" }, evL("하루 손해 = 요일 평균(9/1–11/15) − 그날 매출 (평균보다 낮은 날만). 남은 금액이 있으면 생일 인센티브는 자동 취소돼요. 다른 보너스도 넣지 마세요.", "Daily loss = weekday average (9/1–11/15) − that day's sales (only below average). While money is left, the birthday incentive is cancelled automatically. Do not add other bonuses.")));
  if (!r.issues.length) card.append(h("span", { class: "muted" }, evL("통보된 문제 없음", "No problems reported")));
  for (const i of r.issues.slice(0, 20)) { const [col, lbl] = eqState(i.state);
    card.append(h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;padding:5px 0;border-top:1px dashed var(--line)" },
      h("div", {}, h("b", {}, i.item), " · ", h("small", {}, eqCat(i.cat)), " ", h("span", { style: `color:${col};font-weight:700` }, lbl),
        h("div", { class: "muted", style: "font-size:13px" }, `${evL("통보", "rep.")} ${i.start_date.slice(5)} ${i.reported_by || ""} · ${evL("기한", "due")} ${i.deadline.slice(5)}` + (i.searching ? " · 🔎 " + evL("기사 찾는 중", "searching") : i.sched_date ? ` · 📅 ${i.sched_date.slice(5)}` : "") + (i.est_cost != null ? ` · ${evL("예상", "est.")} ₱${money(i.est_cost)}` : "") + (i.fixed_date ? ` · ✅ ${i.fixed_date.slice(5)} ${i.fixed_by || ""}${i.cost != null ? " ₱" + money(i.cost) : ""}` : "") + (i.waive_note ? ` · ${i.waive_note}` : ""))),
      h("span", { class: "sp" }), i.state === "waived" ? null : h("button", { class: "btn sm", type: "button", onclick: () => {
        const note = h("input", { type: "text", maxlength: 200, placeholder: evL("면제 이유", "Reason") });
        const close = sheet([h("h3", {}, evL(`${i.item} — 면제할까요? 손해금에서 빠져요.`, `${i.item} — waive? It is removed from the loss.`)), note,
          h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("no")),
            h("button", { class: "btn primary", type: "button", onclick: async () => { close(); try { await db.equipWaive(i.id, note.value || null); render(); } catch (e) { toast(errMsg(e)); } } }, evL("면제", "Waive")))]); } }, evL("면제", "Waive"))));
  }
  if ((r.checks || []).length) card.append(h("details", { style: "margin-top:6px", open: r.checks.some(k => k.status === "ask") }, h("summary", {}, evL("💸 캐시북 수리 같은 지출", "💸 Cash Book expenses that look like repairs") + ` (${r.checks.filter(k => k.status === "ask").length} ${evL("대기", "waiting")})`),
    h("ul", { style: "margin:4px 0;padding-left:18px" }, r.checks.slice(0, 30).map(k => h("li", {}, `${k.biz_date.slice(5)} · ${k.label || ""} · ₱${money(k.amount)} — `,
      h("b", { style: k.status === "ask" ? "color:var(--bad)" : "" }, k.status === "ask" ? evL("직원 답 대기", "waiting for staff") : k.status === "repair" ? evL("수리", "repair") + (k.issue ? " → " + k.issue : "") : evL("수리 아님", "not a repair")),
      k.answered_by ? ` (${k.answered_by})` : "")))));
  if (r.days.length) card.append(h("details", { style: "margin-top:6px" }, h("summary", {}, evL(`손해 계산 ${r.days.length}일`, `Loss by day (${r.days.length})`)),
    h("div", { class: "tbl" }, h("table", {}, h("tr", {}, ...[evL("날짜", "Date"), evL("요일 평균", "Avg"), evL("매출", "Sales"), evL("손해", "Loss")].map(x => h("th", {}, x))),
      ...r.days.map(d => h("tr", {}, h("td", {}, d.d.slice(5) + " " + t("dow")[new Date(d.d + "T00:00:00").getDay()]), h("td", { class: "money" }, money(d.avg_sales)), h("td", { class: "money" }, money(d.sales)), h("td", { class: "money" }, money(d.loss))))))));
  if (r.recover.length) card.append(h("details", {}, h("summary", {}, evL("취소된 인센티브", "Cancelled incentives")),
    h("ul", {}, r.recover.map(x => h("li", {}, `${x.name || ""} · ${x.source} · ₱${money(x.amount)}`)))));
  return card;
}
/* ---- staff tabs: fold cards (owner 2026-11-24 "모든 칸은 접고있는걸 기본으로") ---- */
// Tap the card title to open/close. Cards with a solid 2px border (= need action) start open; the choice is remembered until the app is closed.
function foldCards(main, tab, store = EMP, isOpen = null) {
  const F = store.fold = store.fold || {};
  const cards = [...main.children].filter(n => n.classList.contains("card") && n.tagName !== "DETAILS" && !n.dataset.nofold && !n.classList.contains("fold"));
  cards.forEach((n, i) => {
    const title = n.querySelector("h2")?.textContent.trim() || "";
    const key = tab + ":" + (n.id || title || i);
    const hot = /border:\s*2px solid/.test(n.getAttribute("style") || "") && n.id !== "my-coe";
    const open = key in F ? F[key] : hot || cards.length === 1 || !!(isOpen && isOpen(n, title));
    n.classList.add("fold"); n.classList.toggle("shut", !open);
    n.addEventListener("click", e => {
      const head = n.firstElementChild;
      if (!head || !head.contains(e.target) || e.target.closest("button,a,input,select,textarea,label,summary")) return;
      F[key] = !n.classList.toggle("shut");
    });
  });
}
/* ---- staff Home shortcuts (owner 2026-11-24 "홈화면은 직원들이 편하게 조정 가능하게"): saved per phone + employee ---- */
const pinKey = () => "pr_home_pins_" + (EMP.no || "");
const homePins = () => { try { const a = JSON.parse(localStorage.getItem(pinKey()) || "null"); if (Array.isArray(a)) return a; } catch (e) {} return ["clock", "sched"]; };
function homeEditSheet() {
  const cur = new Set(homePins());
  const boxes = (EMP.PIN || []).map(([k, l]) => { const c = h("input", { type: "checkbox", value: k, checked: cur.has(k) });
    return h("label", { style: "display:flex;gap:10px;align-items:center;padding:10px;border:1px solid var(--line);border-radius:10px;font-size:16px" }, c, l); });
  const close = sheet([h("h3", {}, "✏️ " + evL("홈 꾸미기", "Customize Home")),
    h("p", { class: "muted" }, evL("홈에 바로 보일 것을 골라 주세요. 사인·동의·확인해야 하는 것은 항상 홈 맨 위에 나와요 (뺄 수 없어요).", "Pick what you want on Home. Things to sign, agree or confirm always show at the top of Home (they can't be removed).")),
    h("div", { style: "display:grid;gap:8px" }, boxes),
    h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), h("span", { class: "sp" }),
      h("button", { class: "btn primary", type: "button", id: "home-edit-save", onclick: () => {
        const pick = boxes.map(b => b.querySelector("input")).filter(c => c.checked).map(c => c.value);
        try { localStorage.setItem(pinKey(), JSON.stringify(pick)); } catch (e) {}
        close(); renderStaffHome(); } }, t("save")))]);
}
/* staff: time-card photo of a final payslip (pr_emp_timecards) */
async function myCardPhotos(p) {
  try { const r = await db.empTimecards(EMP.no, EMP.pin, p.period_start); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
    photoView(r.photos, `🗂 ${evL("타임카드", "Time card")} · ${periodLabel(p.period_start, p.period_end)}`); } catch (e) { toast(errMsg(e)); }
}
/* staff: 🗂 upload own time card (owner 2026-12-01 "직원들이 알아서 업로드 > 확인하고 자동 업데이트 후 확정") — supabase/pr_timecard_staff.sql.
   Periods whose last paid day has come (night shift ends next morning) and whose payslip is not final yet. Claude's scheduled check compares
   the photo with the app clock-ins → 'ok' → finalized when the owner opens the app. Cards the owner gave Claude in chat (💬) are locked. */
function myTcPers(v) {
  const now = today(), cur = periodForDate(now), prev = periodForDate(addDays(cur.start, -1));
  const final = per => (v.payrolls || []).some(p => p.period_start === per.start && (p.status === "paid" || p.shared));
  return [prev, cur].map(per => ({ ...per, lastPaid: datesBetween(per.start, per.end).filter(d => !carriesOver(d)).pop() })).filter(per => per.lastPaid && now >= per.lastPaid && !final(per));
}
async function loadMyTc(v) {
  const pers = myTcPers(v); if (!pers.length) { EMP.tcs = []; return; }
  try { const r = await db.empTimecardState(EMP.no, EMP.pin, pers.map(p => p.start)); if (!r.ok) throw new Error(r.err); EMP.tcs = r.rows || []; EMP.tcErr = false; } catch { EMP.tcs = []; EMP.tcErr = true; }
}
function myTcEnsure(v) { if (EMP.tcs === undefined && !EMP.preview) { EMP.tcs = null; loadMyTc(v).then(() => { if (EMP.data === v) renderStaffHome(); }); } }
const tcUpErr = e => ({ final: evL("이 기간 급여가 이미 확정됐어요", "This payslip is already final"), owner_done: evL("사장님이 이미 확인했어요", "The manager already checked it"),
  bad_photo: evL("사진을 다시 골라 주세요 (최대 4장)", "Please pick the photos again (up to 4)"), bad_period: evL("올릴 수 없는 기간이에요", "You cannot upload for this period") })[e] || pinErr(e, "noData");
function myTcCard(v, emp) {
  if (emp.info?.no_payroll || EMP.preview) return null;
  const pers = myTcPers(v); if (!pers.length) return null;
  myTcEnsure(v);
  const rows = pers.map(per => {
    const tc = (EMP.tcs || []).find(x => x.period_start === per.start);
    const work = [...(per.carry || []), ...datesBetween(per.start, per.end).filter(d => !carriesOver(d))];
    const st = !tc ? h("span", { class: "muted" }, evL("아직 안 올렸어요", "Not uploaded yet"))
      : tc.owner_done ? h("span", { class: "pill paid" }, evL("✅ 사장님이 확인함", "✅ Checked by the manager"))
      : tc.status === "ok" ? h("span", { class: "pill paid" }, evL("✅ 앱 기록과 일치 — 곧 급여 확정", "✅ Matches the app — payslip will be final soon"))
      : tc.status === "mismatch" ? h("span", { class: "pill late" }, evL("⚠️ 앱 기록과 다른 날 — 사장님 확인 중", "⚠️ Some days differ — the manager will check"))
      : h("span", { class: "pill draft" }, evL("🤖 확인 중", "🤖 Being checked"));
    const input = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none", onchange: async e => {
      const files = [...e.target.files].slice(0, 4); e.target.value = ""; if (!files.length) return;
      btn.disabled = true; btn.textContent = "…";
      try { const photos = []; for (const f of files) photos.push(await absShrink(f));
        const r = await db.empTimecardUp(EMP.no, EMP.pin, per.start, photos); if (!r.ok) throw new Error(tcUpErr(r.err));
        toast(evL("올렸어요 — 앱 기록과 대조할게요", "Uploaded — it will be checked against the app")); await loadMyTc(v); }
      catch (er) { toast(errMsg(er)); }
      renderStaffHome(); } });
    const btn = h("button", { class: "btn sm" + (tc ? "" : " primary"), type: "button", onclick: () => input.click() }, "📷 " + (tc ? evL("다시 올리기", "Upload again") : evL("사진 올리기", "Upload photo")));
    return h("div", { class: "item", style: "display:block" },
      h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("b", {}, periodLabel(per.start, per.end)), st, h("span", { class: "sp" }), input, tc?.owner_done ? null : btn),
      h("div", { class: "muted", style: "font-size:13px;margin-top:2px" }, evL(`근무 ${work[0].slice(5)} ~ ${work[work.length - 1].slice(5)} · 지급 ${payDayOf(per.start, per.end).slice(5)}`, `Work days ${work[0].slice(5)} ~ ${work[work.length - 1].slice(5)} · pay day ${payDayOf(per.start, per.end).slice(5)}`)),
      tc?.status === "mismatch" && tc.note && !tc.owner_done ? h("div", { class: "muted", style: "font-size:13px;white-space:pre-wrap;margin-top:4px" }, tc.note) : null);
  });
  return h("div", { class: "card", id: "my-tc", style: "border:2px solid var(--accent)" }, h("h2", {}, "🗂 " + evL("타임카드 올리기", "Upload your time card")),
    h("p", { class: "muted", style: "margin:0 0 8px" }, evL("타임카드 사진을 올리면 앱 출퇴근 기록과 대조해요. 맞으면 급여가 확정되고 알림이 와요. 사진이 잘 보이게 찍어 주세요 (최대 4장).",
      "Upload a photo of your time card. It is checked against your app clock-ins. If it matches, your payslip becomes final and you get a notice. Take a clear photo (up to 4).")),
    EMP.tcs === null ? h("p", { class: "muted" }, h("span", { class: "spin" })) : h("div", { class: "list" }, rows));
}
/* staff: payslip just finalized → shows first thing after opening the app (owner 2026-11-30 "확인하게 바로 뜨게") */
function finalPopup(list, openSlip, next) {
  const p = list[0];
  const close = sheet([h("h3", {}, "💰 " + evL("급여명세서가 확정됐어요", "Your payslip is final")),
    h("p", { style: "margin:0 0 4px" }, h("b", {}, periodLabel(p.period_start, p.period_end))),
    h("div", { class: "money", style: "font:800 30px var(--mono);margin:4px 0 8px" }, "₱" + money(p.result.net)),
    h("p", { class: "muted", style: "margin:0 0 10px" }, evL("명세서와 타임카드를 보고 맞으면 \"확인했어요\"를 눌러 주세요. 틀린 곳이 있으면 사장님께 말해 주세요.",
      "Open the payslip and your time card. If everything is right, press \"I checked it\". If something is wrong, tell the manager.")),
    h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
      h("button", { class: "btn", type: "button", onclick: () => { close(); next(); } }, evL("나중에", "Later")), h("span", { class: "sp" }),
      h("button", { class: "btn", type: "button", onclick: () => myCardPhotos(p) }, "🗂 " + evL("타임카드", "Time card")),
      h("button", { class: "btn primary", type: "button", id: "final-pop-open", onclick: () => { close(); (EMP.slipSeen ||= new Set()).add(p.period_start); EMP.tab = "pay"; renderStaffHome(); openSlip(p); } }, t("myFinalOpen")))], { lock: true });
}
function renderStaffHome() {
  const v = EMP.data, emp = v.employee;
  if (!EMP.preview && !emp.intro_seen_at) return renderIntro();
  if (!EMP.preview && !v.signature) return renderSignFirst();
  if (!EMP.preview && !emp.hired_self_at) return renderHiredFirst();
  root.innerHTML = "";
  if (EMP.brk === undefined) { EMP.brk = null; loadMyBreaks().then(() => { if (EMP.brk && document.getElementById("break-box")) renderStaffHome(); }); } else breakFloat();
  const paid = v.payrolls.filter(p => (p.status === "paid" || p.shared) && p.result);
  // owner 2026-11-18 night: paid 13th month also listed in the pay history (as "13th month")
  const pay13 = (v.thirteenth || []).filter(x => x.paid_on).map(x => h("div", { class: "item", id: "my-pay-13-" + x.year }, h("div", { class: "t" }, `🎁 13th month ${x.year}`),
    h("div", { class: "s" }, `${t("paid")} ${x.paid_on} · ${viaLabel(slipVia(x.paid_via || ""))}`), h("div", { class: "m money" }, "₱" + money(x.amount))));
  const paidYears = new Set((v.thirteenth || []).map(x => x.year));
  const part13 = (v.parts13 || []).map(p => h("div", { class: "item", id: "my-pay-13p-" + p.paid_on }, h("div", { class: "t" }, `🎁 13th month ${p.year} · ${evL("일부", "part")}`),
    h("div", { class: "s" }, `${t("paid")} ${p.paid_on} · ${viaLabel(slipVia(p.paid_via || ""))}` + (paidYears.has(p.year) ? "" : " · " + evL("나머지는 아직", "rest not yet"))), h("div", { class: "m money" }, "₱" + money(p.amount))));
  const payList = h("div", { class: "list", id: "my-pay" }, ...pay13, ...part13, paid.length ? paid.map(p => h("div", { class: "item", onclick: () => {
      const P = { start: p.period_start, end: p.period_end, daily_rate: p.daily_rate, status: p.status, paid_on: p.paid_on, paid_via: p.paid_via, note: p.note || "" };
      payslip({ ...P, ack_at: p.ack_at, pay_type: p.pay_type || 'daily', monthly_rate: p.monthly_rate }, { name: emp.name, position: emp.position, info: emp.info, signature: v.signature }, p.result); } },
    h("div", { class: "t" }, periodLabel(p.period_start, p.period_end)), h("div", { class: "s" }, p.status === "paid" ? `${t("paid")} ${p.paid_on || ""} · ${viaLabel(slipVia(p.paid_via || ""))}` : t("sharedStaff")), h("div", { class: "m money" }, "₱" + money(p.result.net))))
    : pay13.length ? null : h("span", { class: "muted" }, t("noData")));
  const ledList = h("div", { class: "list", id: "my-ledger" }, v.ledger.length ? v.ledger.map(l => { const p = periodForDate(l.biz_date);
    return h("div", { class: "item" }, h("div", { class: "t" }, t("k_" + l.kind), " ", h("span", { class: "pill " + (l.deducted ? "paid" : "draft") }, l.deducted ? t("led_deducted") : t("led_pending"))),
      h("div", { class: "s" }, l.biz_date, " ", t("led_applies").replace("{p}", periodLabel(p.start, p.end)), noteOf(l) ? ` · ${noteOf(l)}` : ""), h("div", { class: "m money " + (PLUS_KINDS.has(l.kind) ? "pos" : "neg") }, (PLUS_KINDS.has(l.kind) ? "+" : "−") + money(l.amount))); })
    : h("span", { class: "muted" }, t("noData")));
  const mpvMine = new Set((v.sil_reqs || []).filter(r => r.status === "approved" && r.kind === "mpv").map(r => String(r.day)));
  const shifts = h("div", { id: "my-shifts" }, v.payrolls.length ? v.payrolls.map(p => h("details", { class: "card", style: "margin:0 0 8px" },
      h("summary", {}, h("b", {}, periodLabel(p.period_start, p.period_end)), " ", h("span", { class: "pill " + (p.status === "paid" || p.shared ? "paid" : "draft") }, p.status === "paid" ? t("paid") : p.shared ? t("sharedStaff") : t("notPaidYet"))),
      h("div", { class: "tbl" }, h("table", {}, (p.days || []).filter(d => d.type !== "off" || d.shift).map(d => h("tr", {}, h("td", {}, d.date.slice(5) + " " + t("dow")[new Date(d.date + "T00:00:00").getDay()]),
        h("td", {}, d.card || (d.shift ? SHIFT_LABEL(d.shift) : "—")), h("td", {}, d.type === "sil" && (d.mpv || mpvMine.has(d.date)) ? "MPV · " + evL("개근휴가", "Monthly paid vacation") : d.type === "sil" ? "SIL · " + t("type_sil") : t("type_" + d.type)))))))) : h("span", { class: "muted" }, t("noData")));
  const openSlip = p => payslip({ start: p.period_start, end: p.period_end, daily_rate: p.daily_rate, status: p.status, paid_on: p.paid_on, paid_via: p.paid_via, note: p.note || "", ack_at: p.ack_at, pay_type: p.pay_type || "daily", monthly_rate: p.monthly_rate }, { name: emp.name, position: emp.position, info: emp.info, signature: v.signature }, p.result);
  const finals = v.payrolls.filter(p => p.shared && p.status !== "paid" && p.result);
  const finalCard = finals.length ? h("div", { class: "card", id: "my-final", style: "border:2px solid var(--gold)" }, h("h2", {}, t("myFinal")),
    ...finals.map(p => { const seenSet = EMP.slipSeen ||= new Set();
      const ack = p.ack_at ? h("span", { class: "pill paid", id: "my-ack-done" }, tf("ackDone", { d: new Date(p.ack_at).toLocaleDateString() }))
        : h("button", { class: "btn", type: "button", id: "my-ack", onclick: () => { if (!seenSet.has(p.period_start)) return toast(t("ackFirst"));
            confirmSheet(t("ackQ"), async () => { try { const r = await db.empAck(EMP.no, EMP.pin, p.period_start); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
              p.ack_at = new Date().toISOString(); renderStaffHome(); } catch (er) { toast(errMsg(er)); } }, { ask: true }); } }, t("ackBtn"));
      return h("div", { class: "row", style: "align-items:center;flex-wrap:wrap" },
        h("div", {}, h("b", {}, periodLabel(p.period_start, p.period_end)), h("div", { class: "muted" }, t("sharedStaff"))),
        h("span", { class: "sp" }), h("div", { class: "money", style: "font-size:26px;font-weight:800" }, "₱" + money(p.result.net)),
        h("button", { class: "btn primary", type: "button", onclick: () => { seenSet.add(p.period_start); openSlip(p); } }, t("myFinalOpen")),
        h("button", { class: "btn", type: "button", onclick: () => myCardPhotos(p) }, "🗂 " + evL("타임카드", "Time card")), ack); })) : null;
  // owner 2026-11-24: 7 tabs so staff find things fast — 홈 · 급여 · 출석 · 경고 · 수리 · 서류 · 내 정보.
  // Every card starts folded (tap the title to open); cards that need action (solid border) stay open. Urgent things sit at the top of Home.
  const noPay = !!emp.info?.no_payroll, year = new Date().getFullYear();
  const TABS = [["home", "🏠 " + evL("홈", "Home")], ["board", "📢 " + evL("공지", "Notices")], ...(noPay ? [] : [["pay", "💰 " + evL("급여", "Payroll")]]), ["att", "🗓 " + evL("출석", "Attendance")],
    ...(noPay ? [] : [["warn", "⚠️ " + evL("경고", "Warnings")], ["repair", "🔧 " + evL("수리", "Repairs")]]), ["docs", "📄 " + evL("서류", "Documents")], ["me", "👤 " + evL("내 정보", "My page")]];
  let tab = { adv: "pay" }[EMP.tab] || EMP.tab || "home";
  if (!TABS.some(([k]) => k === tab)) tab = "home";
  EMP.tab = tab;
  // things waiting in other tabs → red dot on the tab + a line in Home's "do this first" card
  const ack13 = (v.ack13 || []).find(a => a.year === year);
  if (!noPay && !EMP.warn && !EMP.warnLoading) { EMP.warnLoading = true;   // warnings load in the background → dot on ⚠️ + line in "do this first"
    loadMyWarn().then(r => { EMP.warnLoading = false; if (EMP.data === v && (r.length || EMP.tab === "warn")) renderStaffHome(); }); }
  const todo = [];
  const nNew = WHATS_NEW.filter(n => forEmp(n, emp) && !isNewSeen(n)).length;
  if (nNew) todo.push({ tab: "board", txt: evL(`새 공지 ${nNew}개 읽고 확인하기`, `Read ${nNew} new notice(s)`) });
  if (!noPay && finals.some(p => !p.ack_at)) todo.push({ tab: "pay", txt: evL("급여명세서 확인하기", "Check and confirm your payslip") });
  if (!noPay && !EMP.preview) { myTcEnsure(v); if (EMP.tcs && myTcPers(v).some(p => !EMP.tcs.some(x => x.period_start === p.start))) todo.push({ tab: "pay", txt: evL("타임카드 사진 올리기", "Upload your time card photo") }); }
  if (!noPay && ack13?.date_ask_at && !ack13.requested_at && !(v.thirteenth || []).some(x => x.year === year)) todo.push({ tab: "pay", txt: evL("13월급 확인하고 요청하기", "Check and request your 13th month pay") });
  // owner 2026-12-07: part of the 13th month already paid → ask the staff to request the rest (pick a date or ask early)
  if (!noPay && ack13?.requested_at && !(v.thirteenth || []).some(x => x.year === year)) {
    const left13 = rest13Of(v, year);
    if (parts13Of(v, year).length && left13 > 0 && !ack13.early_at && !(ack13.pay_date && ack13.pay_date >= today()))
      todo.push({ tab: "pay", txt: evL(`13월급 남은 금액 약 ₱${money(left13)} 신청하기 (받을 날 고르기 · 일찍 받기 요청)`, `Request the rest of your 13th month pay, about ₱${money(left13)} (pick a date or ask to get it early)`) });
  }
  if (!noPay && !emp.info?.recv) todo.push({ tab: "pay", txt: evL("급여 받는 방법 고르기 (현금 · GCash · Maya)", "Pick how you get paid (Cash · GCash · Maya)") });
  if (!noPay && v.sil_sum && !v.sil_sum.self_left_at && !v.sil_sum.sil_from) todo.push({ tab: "att", txt: evL("남은 SIL 적기", "Write your SIL days left") });
  if (!noPay && (EMP.warn || []).some(w => !w.ack_at)) todo.push({ tab: "warn", txt: evL("경고 사인 · IR 제출하기", "Sign the warning · hand in the IR") });
  const todoCard = todo.length ? h("div", { class: "card", id: "my-todo", style: "border:2px solid var(--accent)" }, h("h2", {}, "🔥 " + evL("먼저 할 것", "Do this first")),
    h("div", { class: "list" }, todo.map(x => h("div", { class: "item", style: "cursor:pointer", onclick: () => { EMP.tab = x.tab; renderStaffHome(); window.scrollTo(0, 0); } },
      h("div", { class: "t" }, x.txt), h("div", { class: "s" }, TABS.find(([k]) => k === x.tab)?.[1] || ""), h("div", { class: "m" }, "👉"))))) : null;
  const card = (title, body, id) => h("div", { class: "card", id }, h("h2", {}, title), body);
  const warnBox = () => { const w = myWarnCard(v, emp); if (w) return w;
    if (!EMP.warn && EMP.warnErr) return card("⚠️ " + evL("경고 · IR", "Warnings · IR"), h("div", {}, h("p", { style: "margin:0 0 8px;color:var(--accent)" }, evL("불러오지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.", "Could not load. Check the internet and try again.")),
      h("button", { class: "btn", type: "button", onclick: async () => { await loadMyWarn(); renderStaffHome(); } }, "🔄 " + evL("다시 불러오기", "Try again"))), "my-warn-none");
    return card("⚠️ " + evL("경고 · IR", "Warnings · IR"), h("span", { class: "muted" }, EMP.warn ? "✅ " + evL("경고나 IR이 없어요", "No warnings or IR") : "…"), "my-warn-none"); };
  // shortcuts staff can put on Home (✏️ 홈 꾸미기) — [key, label, card]
  const PIN = [["clock", "⏱ " + evL("출퇴근", "Clock in / out"), () => clockCard()],
    ["sched", "🗓 " + evL("내 스케줄", "My schedule"), () => mySchedCard(v, emp)],
    ...((v.team || []).length ? [["team", "👥 " + evL("우리 파트 스케줄", "Team schedule"), () => teamSchedCard(v, emp)]] : []),
    ...(noPay ? [] : [["leave", "🌴 " + evL("휴가 신청 · SIL", "Leave request · SIL"), () => mySilCard(v)],
      ["est", "💰 " + evL("이번 급여 예상", "This pay estimate"), () => myEstCard(emp, v)],
      ["pay", "🧾 " + evL("급여명세서", "Payslips"), () => card(t("myPay"), payList, "my-pay-card")],
      ["adv", "💵 " + evL("가불 신청", "Cash advance"), () => myAdvTab(v, emp)[0]],
      ["m13", "🎁 " + evL("13월급", "13th month pay"), () => my13Card(v, emp)],
      ["recv", "💳 " + evL("급여 받는 방법", "How you get paid"), () => myRecvPrefCard(v, emp)]]),
    ["shifts", "📋 " + evL("근무 기록", "Work record"), () => card(t("myShifts"), shifts, "my-shifts-card")],
    ...(noPay ? [] : [["abs", "🤒 " + evL("결석 알리기", "Report absence"), () => myAbsCard(v, emp)],
      ["equip", "🔧 " + evL("수리", "Repairs"), () => myEquipCard()],
      ["coe", "📄 " + evL("재직증명서 (COE)", "Certificate of employment (COE)"), () => myDocsTab(v, emp)[0]]]),
    ["info", "👤 " + evL("내 정보", "My info"), () => myInfoCard(emp)]];
  EMP.PIN = PIN;
  const content = tab === "pay" ? [finalCard, myTcCard(v, emp), emp.info?.recv ? null : myRecvPrefCard(v, emp), my13DateCard(v), myEstCard(emp, v), card(t("myPay"), payList, "my-pay-card"), card(t("myLedger"), ledList, "my-ledger-card"), ...myAdvTab(v, emp), my13Card(v, emp), emp.info?.recv ? myRecvPrefCard(v, emp) : null]
    : tab === "att" ? (noPay ? [card(t("myShifts"), shifts, "my-shifts-card"), mySchedCard(v, emp), teamSchedCard(v, emp)]
      : [mySilSelf(v.sil_sum, true), mySilCard(v), mySchedCard(v, emp), teamSchedCard(v, emp), card(t("myShifts"), shifts, "my-shifts-card"), myAbsCard(v, emp), mentionsCard(v, false)])
    : tab === "warn" ? [warnBox()]
    : tab === "repair" ? [myEquipCard()]
    : tab === "docs" ? myDocsTab(v, emp)
    : tab === "board" ? myBoardTab(emp)
    : tab === "me" ? [(() => { const c = myInfoCard(emp); c.open = true; return c; })()]
    // 홈: urgent first (not folded), then clock in/out (notices: 📢 tab)
    // 홈 (owner 2026-11-24): fixed = things to sign / answer (not removable) · below = shortcuts each person picks (✏️ 홈 꾸미기)
    : [mentionsCard(v, true), noPay ? null : myCashCard(), myBoardAlert(emp), myRecvCard(v), noPay ? null : myWaitCard(v), todoCard,
      noPay ? null : finals.some(p => !p.ack_at) ? finalCard : null, noPay ? null : mySilSelf(v.sil_sum, true), myEventCard()];
  // owner 2026-11-24: a coworker's "is that right?" request sits at the very top of every tab until answered
  if (tab !== "home") content.unshift(mentionsCard(v, true));
  if (tab === "home") content.push(...homePins().map(k => PIN.find(x => x[0] === k)).filter(Boolean).map(x => x[2]()),
    h("button", { class: "btn", type: "button", id: "home-edit", style: "justify-self:center", onclick: homeEditSheet }, "✏️ " + evL("홈 꾸미기 · 바로가기 고르기", "Customize Home · pick shortcuts")));
  const main = h("main", { id: "main" }, ...content.filter(Boolean));
  // urgent cards on Home are never folded
  main.querySelectorAll(":scope > #my-cash, :scope > #my-mentions, :scope > #board-alert, :scope > #my-recv, :scope > #my-wait, :scope > #my-todo, :scope > #my-final, :scope > #my-sil-redo, :scope > #home-edit").forEach(n => n.dataset.nofold = "1");
  root.append(
    h("div", { class: "top" }, h("span", { class: "brand" }, t("app")), h("span", { class: "sp" }),
      h("span", { style: "opacity:.85;font-size:13px" }, `${emp.name} · ${t("empNoLbl")} ${emp.emp_no}`),
      h("button", { onclick: () => { setLangOnly(lang === "ko" ? "en" : "ko"); renderStaffHome(); } }, lang === "ko" ? "EN" : "한"),
      h("button", { id: "e-logout", onclick: EMP.preview ? endPreview : staffLogout }, EMP.preview ? evL("관리자로", "Admin") : t("logout"))),
    h("div", { class: "tabs", role: "tablist", id: "staff-tabs" }, TABS.map(([k, l]) => h("button", { role: "tab", id: "stab-" + k, "aria-selected": String(tab === k), onclick: () => { EMP.tab = k; renderStaffHome(); window.scrollTo(0, 0); } }, l, todo.some(x => x.tab === k) || (k === "board" && NOTICES.some(n => forEmp(n, emp) && !noticeDone(n.id) && !noticePast(n))) ? h("span", { class: "tabdot" }) : null))),
    EMP.preview ? h("div", { id: "preview-bar", style: "background:var(--gold);color:#2a1c00;padding:8px 14px;font-weight:700;font-size:14px;display:flex;align-items:center;gap:8px" }, "👀 " + evL("직원 화면 미리보기 · 보기만 돼요 (버튼은 작동 안 함)", "Staff screen preview · view only (buttons do not work)"), h("span", { class: "sp" }), h("button", { class: "btn sm", type: "button", onclick: endPreview }, evL("닫기", "Close"))) : "",   // root.append(null) would print "null"
    main);
  foldCards(main, tab);
  if (!EMP.newShown) { EMP.newShown = true;   // 📢 notice first, then what's new
    const eq = async () => { if (await equipReminder()) EMP.afterEquip = () => whatsNewSheet(false); else whatsNewSheet(false); };
    const kitEv = () => kitchenEventPopup(eq);   // 👨‍🍳 12/31 shift (owner 12/16)
    const rest = async () => { if (await warnReminder()) EMP.afterWarn = () => { renderStaffHome(); kitEv(); }; else kitEv(); };
    const notices = () => checkNotices().then(shown => { if (shown) EMP.afterNotice = rest; else rest(); });
    const begin = () => { if (!noPay && !EMP.preview && finals.some(p => !p.ack_at)) finalPopup(finals.filter(p => !p.ack_at), openSlip, notices); else notices(); };
    exchangeReminder(begin).then(shown => { if (!shown) begin(); });   // 💱 잔돈 교환 질문이 먼저
    setTimeout(empPushCheck, 1200); }   // asks once per app open, after the other popups
}
const addD = (d, n) => { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const isSusp = r => r && (r.note === "pr_suspend" || /^Suspension \(정직\)/.test(r.reason || ""));   // 정직 day (owner 12/9)
const SUSP_L = () => "⛔ " + evL("정직", "Suspended");
const planLabel = (v, req, mpv, susp) => v === "off" ? (susp ? SUSP_L() : req ? "Off(R)" : t("off")) : v === "sil" ? (mpv ? "MPV" : "SIL") : SHIFT_LABEL(v);   // mpv = approved monthly paid vacation (stored as sil, owner 11/17)   // req = approved day-off request (owner 11/6)
/* ---- staff: Cash Book plan for the next two weeks + own clock-ins ---- */
function mySchedCard(v, emp) {
  const lo = addD(today(), -1), hi = addD(today(), 14);
  const plan = (v.schedule || []).filter(r => r.day >= lo && r.day <= hi).sort((a, b) => a.day < b.day ? -1 : 1);
  const by = pairPunches((v.punches || []).map(q => ({ kind: q.kind, at: q.at })));
  const todayS = today();
  const reqOff = new Set((v.sil_reqs || []).filter(r => r.status === "approved" && r.kind === "off").map(r => String(r.day)));
  const mpvSet = new Set((v.sil_reqs || []).filter(r => r.status === "approved" && r.kind === "mpv").map(r => String(r.day)));
  const suspSet = new Set((v.sil_reqs || []).filter(r => r.status === "approved" && isSusp(r)).map(r => String(r.day)));
  const rows = plan.map(r => h("tr", { class: r.day === todayS ? "today" : "" }, h("td", {}, r.day.slice(5) + " " + t("dow")[new Date(r.day + "T00:00:00").getDay()] + (r.day === todayS ? " · " + t("sched_today") : "")),
    h("td", { class: r.shift === "off" && suspSet.has(r.day) ? "susp" : r.shift === "off" && reqOff.has(r.day) ? "reqoff" : "" }, planLabel(r.shift, reqOff.has(r.day), mpvSet.has(r.day), r.shift === "off" && suspSet.has(r.day))), h("td", { class: "muted" }, by[r.day]?.shift ? by[r.day].shift.replace("-", "–") : by[r.day]?.in ? fmtT(by[r.day].in) + "–?" : "")));
  return h("div", { class: "card" }, h("h2", {}, t("mySched")), h("small", { class: "muted" }, t("mySchedHelp")),
    rows.length ? h("div", { class: "tbl" }, h("table", {}, h("tr", {}, h("th", {}, t("month")), h("th", {}, t("roster")), h("th", {}, t("clock"))), ...rows)) : h("span", { class: "muted" }, t("noData")));
}
/* ---- staff: same-position coworkers' plan (pr_emp_view.team, supabase/pr_team_sched.sql, owner 12/28) — any leave shows only as off ---- */
function teamSchedCard(v, emp) {
  if (!(v.team || []).length) return null;
  const td = today(), days = Array.from({ length: 16 }, (_, i) => addD(td, i - 1));
  const mine = Object.fromEntries((v.schedule || []).map(r => [String(r.day), r.shift]));
  const ppl = [{ name: emp.name, days: mine, me: true }, ...v.team.map(p => ({ name: p.name, days: p.days || {} }))];
  const cell = s => { if (!s) return "–"; if (s === "off" || s === "sil") return t("off"); const m = /^(\d+)-(\d+)$/.exec(s); return m ? `${m[1]}–${m[2] % 24 || 24}` : SHIFT_LABEL(s); };
  const rows = days.filter(d => ppl.some(p => p.days[d])).map(d => h("tr", { class: d === td ? "today" : "" },
    h("td", {}, `${+d.slice(5, 7)}/${+d.slice(8)} ` + t("dow")[new Date(d + "T00:00:00").getDay()]),
    ...ppl.map(p => { const s = p.days[d], off = !s || s === "off" || s === "sil"; return h("td", { class: (p.me ? "me " : "") + (off ? "muted" : "") }, cell(s)); })));
  return h("div", { class: "card", id: "my-team-sched" }, h("h2", {}, "👥 " + evL("우리 파트 스케줄", "Team schedule")),
    h("small", { class: "muted" }, t("pos_" + (emp.position || "other")) + " · " + evL("시간은 24시간제 (18–4 = 저녁 6시~새벽 4시) · – 는 아직 안 정해짐", "24-hour time (18–4 = 6 PM to 4 AM) · – = not set yet")),
    rows.length ? h("div", { class: "tbl" }, h("table", { class: "team" }, h("tr", {}, h("th", {}, evL("날짜", "Date")), ...ppl.map(p => h("th", { class: p.me ? "me" : "" }, p.me ? evL("나", "Me") : p.name))), ...rows)) : h("span", { class: "muted" }, t("noData")));
}
/* ---- staff 13th-month: estimate from paid payrolls this year (same math as the admin tab) ---- */
/* ---- 13th month projected to December 31 (same math on the staff screen and the admin due tab) ---- */
function proj13(periods, year, emp) {
  // periods: [{ start, end, basic }] from finalized / paid payrolls of `year`
  const got = periods.filter(x => x.start.startsWith(year + "-")).sort((a, b) => a.start < b.start ? -1 : 1);
  const before = +emp.basic_before_year === year ? +emp.basic_before_app || 0 : 0;
  const avg = got.length ? got.reduce((a, x) => a + x.basic, 0) / got.length : 0;
  const last = got.length ? got[got.length - 1].start : null;
  const rest = [];
  for (let m = 1; m <= 12; m++) for (const half of [1, 2]) { const pp = periodOf(year, m, half); if (last && pp.start > last && !resigned13(emp, year)) rest.push({ start: pp.start, end: pp.end, basic: Math.round(avg * 100) / 100, est: true }); }
  const rows = [...got, ...rest];
  const total = Math.round((rows.reduce((a, x) => a + x.basic, 0) + before) * 100) / 100;
  const by12 = Math.round(total / 12 * 100) / 100, monthAvg = Math.round(avg * 2 * 100) / 100;
  const hired = emp.hired_on ? new Date(emp.hired_on + "T00:00:00") : null;
  const oneYear = oneYear13(emp, year);
  const amount = oneYear === true ? monthAvg : oneYear === false ? by12 : Math.max(by12, monthAvg);   // owner 11/12: 1 year+ → one-month average only · under 1 year → ÷12 only · hire date unknown → the larger
  const toDate = Math.round((got.reduce((a, x) => a + x.basic, 0) + before) * 100) / 100;
  return { rows, got, before, total, by12, avg: Math.round(avg * 100) / 100, monthAvg, oneYear, amount, toDate };
}
function slip13(emp, year, P, extra) {
  const tb = h("table", { class: "lines" }, h("tr", {}, h("th", {}, t("p13_period")), h("th", { class: "r" }, t("p13_basic"))),
    // owner 11/12: 1 year+ → only the one-month average (half-month average × 2) · under 1 year → only ÷12 · hire date unknown → both
    ...(P.oneYear === true ? P.got || [] : P.rows).map(x => h("tr", { class: x.est ? "muted" : "" }, h("td", {}, periodLabel(x.start, x.end) + (x.est ? ` (${t("p13_estRow")})` : "")), h("td", { class: "r" }, money(x.basic)))),
    P.oneYear === true ? h("tr", { class: "sum" }, h("td", {}, evL("보름 평균 기본급", "Half-month average basic")), h("td", { class: "r" }, money(P.avg))) : null,
    P.oneYear !== true && P.before ? h("tr", {}, h("td", {}, t("c13_basicBefore")), h("td", { class: "r" }, money(P.before))) : null,
    P.oneYear !== true ? h("tr", { class: "sum" }, h("td", {}, t("p13_sum")), h("td", { class: "r" }, money(P.total))) : null,
    P.oneYear !== true ? h("tr", {}, h("td", {}, t("p13_by12")), h("td", { class: "r" }, money(P.by12))) : null,
    P.oneYear !== false ? h("tr", {}, h("td", {}, P.oneYear === true ? evL("한 달치 (보름 평균 × 2) · 1년 이상 근무", "One month (half-month average × 2) · 1 year+ of service") : t("p13_avgM")), h("td", { class: "r" }, money(P.monthAvg))) : null,
    h("tr", { class: "net" }, h("td", {}, t("p13_final")), h("td", { class: "r" }, "₱" + money(P.amount))));
  const slip = h("div", { class: "slip" }, h("div", { class: "slipHead" }, h("b", {}, "PALTONG RESTAURANT"), h("div", {}, `13th Month Pay · ${year}`)),
    h("div", {}, h("b", {}, emp.info?.full_name || emp.name), " · ", t("pos_" + (emp.position || "other"))),
    h("div", { class: "tbl" }, tb), h("p", { class: "muted", style: "font-size:13px" }, t("p13_note")), h("p", { style: "font-weight:700" }, "📅 " + t("p13_req")));
  const close = sheet([slip, h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close") || "Close"), h("button", { class: "btn", type: "button", onclick: () => printSlip() }, "🖨 " + t("print")),
    shareButton(() => slip, `13th month - ${emp.info?.full_name || emp.name} - ${year}`)), extra ? extra(() => close()) : null]);
}
/* ---- 13th month pay date (supabase/pr_13_date.sql, owner 2026-11-11): staff asked by the owner choose another date ---- */
// owner 2026-11-18 (2nd): the chosen date counts only if requested by that date, else Dec 24 (= SQL pr_13_due)
const reqDay13 = a => a?.requested_at ? new Date(a.requested_at).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) : null;
const due13 = (a, year) => { const r = reqDay13(a); return r && a.pay_date && r <= a.pay_date ? a.pay_date : `${year}-12-24`; };
function my13DateCard(v) {
  const year = new Date().getFullYear();
  const ack = (v.ack13 || []).find(a => a.year === year);
  if (!ack?.date_ask_at || (v.thirteenth || []).some(x => x.year === year)) return null;
  const fmt = d => fmtLvDay(d) + (d.slice(5) === "12-24" ? " · " + t("d13_all") : "");
  const card = h("div", { class: "card", id: "my-13date", style: "border:2px solid var(--gold)" }, h("h2", {}, t("d13_title")));
  const body = h("div", {}); card.append(body);
  // owner 2026-11-18 (2nd): no request by the chosen date → Dec 24 with everyone
  if (ack.requested_at && ack.pay_date && ack.pay_date.slice(5) !== "12-24" && reqDay13(ack) > ack.pay_date)
    card.append(h("p", { id: "d13-late", style: "margin-top:10px;color:var(--accent);font-weight:700" }, t("d13_late")));
  if (!ack.requested_at) card.append(h("div", { id: "d13-noreq", style: "margin-top:10px;padding:10px;border-radius:10px;background:#fdecea;color:var(--accent);font-weight:700" },
    h("p", { style: "margin:0 0 8px" }, t("d13_noReq")),
    h("button", { class: "btn primary", type: "button", onclick: () => { const b = document.getElementById("my13-open"); if (b) { b.scrollIntoView({ behavior: "smooth", block: "center" }); b.click(); } } }, t("r13_btn"))));
  // owner 2026-11-18 night (supabase/pr_13_after_mid_dec.sql): dates before Dec 19 moved — choose again from Dec 19, or ask early with a reason
  const parts = parts13Of(v, year), partSum = parts.reduce((s, p) => s + +p.amount, 0);
  if (partSum) card.append(h("div", { id: "d13-parts", style: "margin-top:10px;padding:10px;border-radius:10px;background:#eef7ee;font-weight:700" },
    "💸 " + partsTxt(parts), h("br"), h("small", { style: "font-weight:400" }, evL(`남은 금액 약 ₱${money(rest13Of(v, year))}는 아래에서 고른 날짜에 받아요 (안 고르면 12/24).`, `The rest, about ₱${money(rest13Of(v, year))}, comes on the date you choose below (Dec 24 if you don't choose).`))));
  else if (ack.moved_from && !ack.pay_date) card.append(h("div", { id: "d13-moved", style: "margin-top:10px;padding:10px;border-radius:10px;background:#fdecea;color:var(--accent);font-weight:700" },
    tf("d13_moved", { d: fmtLvDay(ack.moved_from) })));
  const early = h("div", { id: "d13-early", style: "margin-top:12px;padding-top:10px;border-top:1px solid var(--line)" });
  const earlySheet = () => {
    if (!ack.requested_at) { toast(t("d13_earlyReqFirst")); return; }
    const dIn = h("input", { type: "date", id: "d13e-day", min: addDays(today(), 1), max: `${year}-12-23`, value: ack.early_date || "" });
    const rIn = h("textarea", { id: "d13e-reason", rows: 3, maxlength: 300, placeholder: t("d13_earlyPh") }, ack.early_reason || "");
    // owner 2026-11-20: how much they want now (empty = all)
    const aIn = h("input", { type: "number", id: "d13e-amt", min: 1, step: 1, inputmode: "decimal", placeholder: evL("비우면 전액", "Leave empty = all"), value: ack.early_amount ?? "" });
    const close = sheet([h("h3", {}, "🙏 " + t("d13_earlyTitle")), h("p", { class: "muted" }, t("d13_earlyHelp")), field(t("d13_earlyDay"), dIn),
      field(evL("받고 싶은 금액 (₱) · 일부만 필요하면 적어 주세요", "Amount you need (₱) · fill in if you need only part"), aIn), field(t("d13_earlyWhy"), rIn),
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), h("span", { class: "sp" }),
        h("button", { class: "btn primary", type: "button", id: "d13e-send", onclick: async ev => {
          const d = dIn.value, why = rIn.value.trim(), amt = aIn.value.trim() === "" ? null : Math.round(+aIn.value * 100) / 100;
          if (!d || d <= today() || d > `${year}-12-23` || !why || (amt !== null && !(amt > 0))) { toast(t("d13_earlyBad")); return; }
          try { ev.currentTarget.disabled = true; const r = await db.empEarly13(EMP.no, EMP.pin, year, d, why, amt);
            if (!r.ok) throw new Error(r.err === "bad_value" ? t("d13_earlyBad") : r.err === "not_requested" ? t("d13_earlyReqFirst") : pinErr(r.err, "noData"));
            Object.assign(ack, { early_date: d, early_reason: why, early_amount: amt, early_at: new Date().toISOString(), early_ok: null }); toast(t("d13_earlySent")); close(); renderStaffHome();
          } catch (er) { ev.currentTarget.disabled = false; toast(errMsg(er)); } } }, t("d13_earlySend")))]);
  };
  early.append(ack.early_at && !partSum ? h("p", { id: "d13-early-st", style: "margin:0 0 8px;font-weight:700" },
      tf(ack.early_ok === true ? "d13_earlyOk" : ack.early_ok === false ? "d13_earlyNo" : "d13_earlyWait", { d: fmtLvDay(ack.early_date) }), " · " + (ack.early_amount != null ? "₱" + money(ack.early_amount) : evL("전액", "full amount")), h("br"), h("small", { class: "muted" }, "“" + (ack.early_reason || "") + "”")) : null,
    // owner 2026-11-20: still open after approval so the amount can be added / changed (re-request → owner checks again; pay date stays)
    h("button", { class: "btn", type: "button", id: "d13-early-btn", onclick: earlySheet }, "🙏 " + (ack.early_ok === true ? evL("금액 넣기 · 바꾸기 (다시 요청)", "Add / change amount (request again)") : t(ack.early_at ? "d13_earlyAgain" : "d13_earlyBtn"))));
  let bad = null;   // chosen date that is now blocked (pr_13_hold, e.g. payday ±3 days — owner 2026-11-14)
  const picker = () => { body.innerHTML = ""; body.append(h("small", { class: "muted" }, "…"));
    db.empDays13(EMP.no, EMP.pin, year).then(r => { body.innerHTML = "";
      if (bad) body.append(h("p", { id: "d13-bad", style: "color:var(--accent);font-weight:700;margin:4px 0 8px" }, tf("d13_payday", { d: fmt(bad) })));
      const days = r.ok ? r.days || [] : [];
      if (!days.length) return body.append(h("p", {}, t("d13_none")));
      // taken days stay in the list, greyed and not selectable (owner 2026-11-13: no double booking)
      const taken = new Set(r.ok ? r.taken || [] : []), all = [...new Set([...days, ...taken])].sort();
      const sel = h("select", { id: "d13-day" }, ...all.map(d => taken.has(d) && !days.includes(d)
        ? h("option", { value: d, disabled: true }, `${fmt(d)} — ❌ ${evL("이미 선택됨", "taken")}`)
        : h("option", { value: d, selected: d === ack.pay_date }, fmt(d))));
      if (sel.selectedIndex < 0 || sel.options[sel.selectedIndex]?.disabled) { const i = [...sel.options].findIndex(o => !o.disabled); if (i >= 0) sel.selectedIndex = i; }
      body.append(h("p", { style: "margin:6px 0" }, t("d13_help")), field(t("d13_pick"), sel),
        h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }),
          ack.pay_date ? h("button", { class: "btn", type: "button", onclick: () => mine() }, t("cancel")) : null,
          h("button", { class: "btn primary", type: "button", id: "d13-save", onclick: () => { const d = sel.value;
            if (taken.has(d) && !days.includes(d)) { toast(t("d13_taken")); return; }
            confirmSheet(tf("d13_q", { d: fmt(d) }), async () => { try { const x = await db.empDate13(EMP.no, EMP.pin, year, d);
                if (!x.ok) { if (x.err === "taken") { toast(t("d13_taken")); return picker(); } throw new Error(pinErr(x.err, "noData")); }
                ack.pay_date = d; bad = null; toast(t("d13_done")); mine(); } catch (er) { toast(errMsg(er)); } }, { ask: true }); } }, t("d13_save"))));
    }).catch(er => { body.innerHTML = ""; body.append(h("p", { class: "muted" }, errMsg(er))); }); };
  const mine = () => { body.innerHTML = "";
    body.append(h("div", { class: "row", style: "align-items:center;flex-wrap:wrap" }, h("b", { id: "d13-mine", style: "font-size:18px" }, tf("d13_mine", { d: fmt(ack.pay_date) })),
      h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => picker() }, t("d13_change")))); };
  if (!ack.pay_date || ack.pay_date.slice(5) === "12-24" || ack.pay_date < today() || (ack.early_ok === true && ack.pay_date === ack.early_date)) ack.pay_date ? mine() : picker();
  else { body.append(h("small", { class: "muted" }, "…"));
    db.empDays13(EMP.no, EMP.pin, year).then(r => { if (r.ok && !(r.days || []).includes(ack.pay_date)) { bad = ack.pay_date; picker(); } else mine(); }).catch(() => mine()); }
  card.append(early);
  return card;
}
/* ---- "받으셨나요?" (supabase/pr_recv.sql, owner 2026-11-12): on pay day the staff confirm they received it.
   Top of every tab until they press "받았어요" → owner approves → paid + cash book. Salary from the 11/1–15 payroll on
   (bonuses are inside the payroll); 13th month on the chosen date (Dec 24 when none) once requested. ---- */
const RECV_FROM = "2026-11-15";
// 13th month parts paid earlier (pr_13_part via pr_emp_view.parts13, owner 11/21)
/* ---- 💳 받는 방법 — staff pick how they get salary and 13th month (owner 2026-12-01 "직원들이 뭘로 받을지 직접 정확하게").
   Saved in pr_employees.info.recv via pr_emp_set_recv (supabase/pr_recv_pref.sql): unpaid payslips follow it at once, owner gets a push. ---- */
function myRecvPrefCard(v, emp) {
  const cur = emp.info?.recv || null;
  const st = { pay: { via: "CASH", split: 0, rest: "CASH", ...(cur?.pay || {}) }, th13: { via: "CASH", split: 0, rest: "CASH", ...(cur?.th13 || cur?.pay || {}) } };
  for (const k of ["pay", "th13"]) { st[k].split = +st[k].split || 0; if (!st[k].rest || st[k].rest === st[k].via) st[k].rest = st[k].via === "CASH" ? "GCASH" : "CASH"; st[k].on = st[k].split > 0; }
  let same = !cur || JSON.stringify(cur.pay || {}) === JSON.stringify(cur.th13 || {});
  const gIn = h("input", { type: "tel", id: "rp-gcash", value: emp.info?.gcash || "", placeholder: "09XXXXXXXXX", maxlength: 13, inputmode: "numeric", style: "width:160px" });
  const mIn = h("input", { type: "tel", id: "rp-maya", value: emp.info?.maya || "", placeholder: "09XXXXXXXXX", maxlength: 13, inputmode: "numeric", style: "width:160px" });
  const gRow = h("div", { class: "row", style: "align-items:center;gap:6px" }, h("b", {}, "📱 " + t("i_gcash")), gIn);
  const mRow = h("div", { class: "row", style: "align-items:center;gap:6px" }, h("b", {}, "📱 " + t("i_maya")), mIn);
  const box = h("div", { id: "rp-body" });
  const out = k => st[k].on && st[k].split > 0 ? { via: st[k].via, split: st[k].split, rest: st[k].rest } : { via: st[k].via, split: null, rest: null };
  const seg = (k, f, opts, id) => h("div", { class: "row", style: "gap:6px;flex-wrap:wrap" }, opts.map(([val, lbl]) => h("button", { type: "button", id: `${id}-${val}`, class: "btn" + (st[k][f] === val ? " primary" : ""), style: "min-width:92px",
    onclick: () => { st[k][f] = val; if (f === "via" && st[k].rest === val) st[k].rest = RECV_OPTS.find(([x]) => x !== val)[0]; draw(); } }, lbl)));
  const block = (k, title) => {
    const s = st[k], id = "rp-" + k;
    const amt = h("input", { type: "number", id: id + "-amt", value: s.split || "", min: 1, step: 100, inputmode: "numeric", placeholder: "₱", style: "width:110px",
      oninput: e => { s.split = Math.round((+e.target.value || 0) * 100) / 100; prev(); } });
    return h("div", { style: title ? "padding:10px 0;border-top:1px dashed var(--line)" : "padding:0 0 10px" }, title ? h("b", { style: "display:block;margin-bottom:6px" }, title) : null,
      seg(k, "via", RECV_OPTS, id),
      h("label", { class: "check", style: "margin-top:8px" }, h("input", { type: "checkbox", id: id + "-split", checked: s.on, onchange: e => { s.on = e.target.checked; draw(); } }), evL("두 가지로 나눠 받기", "Split it in two (e.g. part GCash, the rest cash)")),
      s.on ? h("div", { style: "margin:6px 0 0 4px;padding:8px;border-radius:8px;background:#F5F7FA" },
        h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("span", {}, viaLabel(s.via)), amt, h("span", { class: "muted" }, evL("(정확한 금액)", "(exact amount)"))),
        h("div", { style: "margin-top:6px" }, h("span", { style: "margin-right:6px" }, evL("나머지는", "The rest by")), seg(k, "rest", RECV_OPTS.filter(([x]) => x !== s.via), id + "-rest"))) : null);
  };
  const pv = h("div", { id: "rp-preview", style: "margin:10px 0;padding:8px 10px;border-radius:8px;background:#FFF4D6;font-size:14px" });
  const used = () => new Set([out("pay"), same ? out("pay") : out("th13")].flatMap(x => [x.via, x.rest]).filter(Boolean));
  const numOk = v => /^09\d{9}$/.test(String(v).replace(/\D/g, ""));
  function prev() {
    const fake = { info: { gcash: gIn.value.replace(/\D/g, ""), maya: mIn.value.replace(/\D/g, "") } };
    pv.innerHTML = ""; pv.append(h("div", {}, h("b", {}, evL("급여: ", "Salary: ")), recvText(out("pay"), fake)), h("div", {}, h("b", {}, "13th month: "), recvText(same ? out("pay") : out("th13"), fake)));
    const u = used(); gRow.style.display = u.has("GCASH") ? "" : "none"; mRow.style.display = u.has("MAYA") ? "" : "none";
  }
  function draw() {
    box.innerHTML = "";
    box.append(block("pay", "💰 " + evL("급여 (15일 · 30일)", "Salary (15th · 30th)")),
      h("div", { style: "padding:10px 0;border-top:1px dashed var(--line)" }, h("b", { style: "display:block;margin-bottom:6px" }, "🎁 13th month"),
        h("label", { class: "check" }, h("input", { type: "checkbox", id: "rp-same", checked: same, onchange: e => { same = e.target.checked; draw(); } }), evL("급여와 똑같이", "Same as salary"))),
      same ? null : block("th13", null), gRow, mRow, pv);
    prev();
  }
  const save = h("button", { class: "btn primary", type: "button", id: "rp-save", onclick: () => {
    const p1 = out("pay"), p2 = same ? p1 : out("th13");
    for (const [k, x] of [["pay", p1], ["th13", p2]]) if (st[k === "th13" && same ? "pay" : k].on && !(+x.split > 0)) return toast(evL("나눠 받을 금액을 넣어 주세요", "Enter the exact amount for the split"));
    const u = used();
    if (u.has("GCASH") && !numOk(gIn.value)) return toast(evL("GCash 번호를 정확히 (09로 시작 11자리)", "Enter your GCash number (11 digits, starts with 09)"));
    if (u.has("MAYA") && !numOk(mIn.value)) return toast(evL("Maya 번호를 정확히 (09로 시작 11자리)", "Enter your Maya number (11 digits, starts with 09)"));
    const fake = { info: { gcash: gIn.value.replace(/\D/g, ""), maya: mIn.value.replace(/\D/g, "") } };
    confirmSheet(evL("이렇게 받을까요?", "Get paid like this?") + "\n\n" + evL("급여: ", "Salary: ") + recvText(p1, fake) + "\n13th month: " + recvText(p2, fake), async () => { save.disabled = true;
      try { const r = await db.empSetRecv(EMP.no, EMP.pin, p1, p2, u.has("GCASH") ? gIn.value : null, u.has("MAYA") ? mIn.value : null);
        if (!r.ok) throw new Error(r.err === "need_gcash" ? evL("GCash 번호를 확인해 주세요", "Check your GCash number") : r.err === "need_maya" ? evL("Maya 번호를 확인해 주세요", "Check your Maya number") : ["bad_via", "bad_rest", "bad_split"].includes(r.err) ? evL("받는 방법을 다시 확인해 주세요", "Check how you want to get paid") : pinErr(r.err));
        toast(evL("저장했어요 · 사장님께 알렸어요", "Saved · the owner was told")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome();
      } catch (er) { toast(errMsg(er)); save.disabled = false; } }, { ask: true }); } }, "💾 " + evL("저장", "Save"));
  draw();
  const el = h("div", { class: "card", id: "my-recvpref", style: cur ? "" : "border:2px solid var(--gold)" }, h("h2", {}, "💳 " + evL("급여 받는 방법", "How you get paid")),
    h("small", { class: "muted", style: "display:block" }, evL("직접 골라 주세요. 사장님이 이대로 줘요. 받기 전까지 언제든 바꿀 수 있어요.", "Pick it yourself — the owner pays you exactly like this. You can change it any time before you are paid.")),
    cur ? h("div", { id: "rp-now", style: "margin-top:6px;font-size:13px" }, "✅ " + evL("지금: ", "Now: ") + evL("급여 ", "Salary ") + recvText(cur.pay, emp) + " · 13th " + recvText(cur.th13, emp)) : null,
    box, save);
  if (!cur) el.dataset.nofold = "1";   // not picked yet → stays open
  return el;
}
// owner 2026-12-22: partly paid → the rest is always today's calculated amount (same as the 13th card and the admin due list), not the amount confirmed in November
const now13Of = (v, year) => proj13((v.payrolls || []).filter(p => (p.status === "paid" || p.shared) && p.result).map(p => ({ start: p.period_start, end: p.period_end, basic: +p.result.basicFor13th || 0 })), year, v.employee || {}).amount;
const rest13Of = (v, year) => Math.max(0, Math.round((now13Of(v, year) - parts13Of(v, year).reduce((s, p) => s + +p.amount, 0)) * 100) / 100);
const parts13Of = (v, year) => (v.parts13 || []).filter(p => p.year === year);
const partsTxt = parts => evL("먼저 받음 ", "Received first ") + parts.map(p => `${fmtLvDay(p.paid_on)} ₱${money(p.amount)} ${viaLabel(slipVia(p.paid_via || ""))}`).join(", ");
function myRecvCard(v) {
  const td = today(), year = +td.slice(0, 4);
  const pays = (v.payrolls || []).filter(p => (p.status === "paid" || p.shared) && p.result && p.period_end >= RECV_FROM && td >= payDayOf(p.period_start, p.period_end) && !p.recv_at);
  const ack = (v.ack13 || []).find(a => a.year === year), x13 = (v.thirteenth || []).find(x => x.year === year);
  // due = chosen date if requested by then, else Dec 24 for everyone (requested or not) — owner 2026-11-18 (2nd)
  const ask13 = ack ? !ack.recv_at && ((td >= due13(ack, year) && (!x13?.paid_on || x13.paid_on >= "2026-11-12")) || (ack.recv_ask_at && x13?.paid_on))
    : td >= `${year}-12-24` && (!x13?.paid_on || x13.paid_on >= "2026-11-12");   // never opened the 13th month card: Dec 24 too   // recv_ask_at: owner asked someone already paid to confirm (Lorence 11/13)
  if (!pays.length && !ask13) return null;
  const card = h("div", { class: "card", id: "my-recv", style: "border:3px solid var(--gold);background:#fffbea" }, h("h2", {}, "💵 " + evL("받으셨나요?", "Did you receive it?")),
    h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, evL("받았으면 '받았어요'를 눌러 주세요. 누를 때까지 이 카드가 맨 위에 있어요.", "If you got it, press \"I received it\". This card stays on top until you do.")));
  const viaTxt = p => { const parts = (p.result?.payout?.parts || []).filter(x => +x.amount > 0);
    return parts.length > 1 ? parts.map(x => `${viaLabel(slipVia(x.via || ""))} ₱${money(x.amount)}`).join(" + ") : viaLabel(slipVia(p.paid_via || parts[0]?.via || "CASH")); };
  const send = async (kind, key, via, done, label) => {
    confirmSheet(evL(`${label} — 정말 받으셨나요?`, `${label} — did you really receive it?`), async () => { try {
      const r = await db.empRecv(EMP.no, EMP.pin, kind, key, via); if (!r.ok) throw new Error(pinErr(r.err, "noData"));
      done(); toast(evL("고마워요! 사장님께 알렸어요", "Thank you! The owner was told")); renderStaffHome(); } catch (er) { toast(errMsg(er)); } }, { ask: true }); };
  for (const p of pays) {
    const label = `${periodLabel(p.period_start, p.period_end)} ${evL("급여", "salary")} ₱${money(p.result.net)}`;
    card.append(h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px dashed var(--line)" },
      h("div", {}, h("b", {}, periodLabel(p.period_start, p.period_end) + " · " + evL("급여", "Salary")), h("div", { class: "muted" }, viaTxt(p))),
      h("span", { class: "sp" }), h("div", { class: "money", style: "font-size:24px;font-weight:800" }, "₱" + money(p.result.net)),
      h("button", { class: "btn primary", type: "button", id: "recv-pay-" + p.period_start, onclick: () => send("pay", p.period_start, null, () => { p.recv_at = new Date().toISOString(); }, label) }, "✅ " + evL("받았어요", "I received it"))));
  }
  if (ask13) {
    const a13 = ack || {};
    const amt = x13?.amount ?? (parts13Of(v, year).length ? null : a13.amount) ?? now13Of(v, year);
    const vSel = sel([["CASH", "Cash"], ["GCASH", "GCash"], ["MAYA", "Maya"]], x13?.paid_via && x13.paid_via !== "SAVINGBOX" ? x13.paid_via : recvPref(v.employee, "th13")?.via || "CASH", { id: "recv-13-via" });
    // owner 11/21 (June got ₱9,000 first): parts paid earlier are shown, card asks only for the rest
    const parts = x13 ? [] : parts13Of(v, year), partSum = parts.reduce((s, p) => s + +p.amount, 0);
    const rest = Math.max(0, Math.round((amt - partSum) * 100) / 100);
    const label = `13th month ₱${money(rest)}`;
    card.append(h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px dashed var(--line)" },
      h("div", {}, h("b", {}, `13th month · ${year}`), h("div", { class: "muted" }, x13?.paid_on ? evL("지급 기록", "Recorded paid") + " " + fmtLvDay(x13.paid_on) : fmtLvDay(due13(a13, year))),
        partSum ? h("div", { class: "muted", id: "recv-13-parts" }, partsTxt(parts) + " · " + evL("남은 금액", "the rest")) : null),
      h("span", { class: "sp" }), h("div", { class: "money", style: "font-size:24px;font-weight:800" }, "₱" + money(rest)),
      field(evL("받은 방법", "How did you get it?"), vSel),
      h("button", { class: "btn primary", type: "button", id: "recv-13", onclick: () => send("13", year, vSel.value, () => { a13.recv_at = new Date().toISOString(); a13.recv_via = vSel.value; if (!ack) EMP.data.ack13 = [...(EMP.data.ack13 || []), { ...a13, year }]; }, label) }, "✅ " + evL("받았어요", "I received it"))));
  }
  return card;
}
function my13Card(v, emp) {
  const year = new Date().getFullYear();
  const periods = (v.payrolls || []).filter(p => (p.status === "paid" || p.shared) && p.result).map(p => ({ start: p.period_start, end: p.period_end, basic: +p.result.basicFor13th || 0 }));
  const P = proj13(periods, year, emp);
  const ack = (v.ack13 || []).find(a => a.year === year);
  let seen = false;
  const paidList = (v.thirteenth || []).map(x => h("div", { class: "item" }, h("div", { class: "t" }, `${x.year} · ${t("tab_13")} · ${t("c13_paid")}`), h("div", { class: "s" }, `${t("c13_total")} ₱${money(x.basic_total)} · ${x.paid_on || ""} ${viaLabel(slipVia(x.paid_via || ""))}`), h("div", { class: "m money" }, "₱" + money(x.amount))));
  // 13th month request (supabase/pr_13_request.sql): open the slip → "amount is right → request" or "amount looks wrong"
  const paidThis = (v.thirteenth || []).some(x => x.year === year);
  const early = today() < `${year}-11-07`;
  const markReq = patch => { const L = (EMP.data.ack13 || []).filter(a => a.year !== year); EMP.data.ack13 = [...L, { ...(ack || {}), year, amount: P.amount, ack_at: new Date().toISOString(), ...patch }]; renderStaffHome(); };
  const sendReq = async (ok, note) => { const r = await db.empReq13(EMP.no, EMP.pin, year, P.amount, ok, note);
    if (!r.ok && r.err !== "already") throw new Error(r.err === "too_early" ? t("r13_early") : pinErr(r.err, "noData")); };
  const reqActions = closeSlip => h("div", { class: "noprint", style: "margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)" },
    h("small", { class: "muted", style: "display:block;margin-bottom:6px" }, early ? "📅 " + t("r13_early") : t("r13_hint")),
    h("div", { class: "row", style: "flex-wrap:wrap;gap:8px" },
      h("button", { class: "btn", type: "button", id: "r13-bad", onclick: () => { closeSlip(); badSheet(); } }, t("r13_bad")), h("span", { class: "sp" }),
      h("button", { class: "btn primary", type: "button", id: "r13-ok", disabled: early, onclick: () => confirmSheet(tf("r13_q", { a: money(P.amount) }), async () => {
        try { await sendReq(true); toast(t("r13_done")); closeSlip(); markReq({ requested_at: new Date().toISOString(), date_ask_at: new Date().toISOString(), ok: true, issue_note: null }); setTimeout(() => document.getElementById("my-13date")?.scrollIntoView({ behavior: "smooth" }), 300); } catch (er) { toast(errMsg(er)); } }, { ask: true }) }, t("r13_ok"))));
  function badSheet() {
    const ta = h("textarea", { id: "r13-note", rows: 3, maxlength: 300, placeholder: t("r13_badPh"), style: "width:100%" });
    const close = sheet([h("h3", {}, t("r13_bad")), field(t("r13_badT"), ta),
      h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")),
        h("button", { class: "btn primary", type: "button", onclick: async ev => { const note = ta.value.trim(); if (!note) return toast(t("r13_badT"));
          try { ev.currentTarget.disabled = true; await sendReq(false, note); toast(t("r13_badDone")); close(); markReq({ ok: false, issue_note: note }); } catch (er) { ev.currentTarget.disabled = false; toast(errMsg(er)); } } }, t("r13_badSend")))]);
  }
  const ackEl = paidThis ? null
    : ack?.requested_at ? h("span", { class: "pill paid", id: "my13-requested" }, tf("r13_req", { d: new Date(ack.requested_at).toLocaleDateString() }))
    : h("span", {}, ack?.ok === false ? h("span", { class: "pill late", id: "my13-disputed", style: "margin-right:6px" }, tf("r13_disp", { n: ack.issue_note || "" })) : null);
  const openBtn = h("button", { class: "btn primary", type: "button", id: "my13-open", onclick: () => slip13(emp, year, P, paidThis || ack?.requested_at ? null : reqActions) },
    paidThis || ack?.requested_at ? t("p13_open") : t("r13_btn"));
  return h("div", { class: "card", id: "my-13" },
    h("div", { class: "row", style: "align-items:center;flex-wrap:wrap" },
      h("div", {}, h("h2", { style: "margin:0" }, t("p13_title")), h("div", { class: "muted" }, P.oneYear === true ? `${year} · ${evL("1년 이상 · 한 달치 (보름 평균 × 2)", "1 year+ · one month (half-month average × 2)")}` : `${year} · ${t("p13_toDate")} ₱${money(P.toDate)}${P.oneYear === false ? " · ÷12" : ""}`)),
      h("span", { class: "sp" }), h("div", { class: "money", style: "font-size:26px;font-weight:800" }, "₱" + money(P.amount))),
    h("p", { style: "margin:6px 0;font-weight:700" }, "📅 " + t("p13_req")),
    !paidThis && !ack?.requested_at && !early ? h("p", { id: "my13-must", style: "margin:6px 0;color:var(--accent);font-weight:700" }, t("r13_must")) : null,
    h("div", { class: "row", style: "flex-wrap:wrap" }, openBtn, ackEl),
    h("small", { class: "muted" }, P.oneYear === true ? evL("1년 이상 근무: 올해 확정·지급된 급여의 보름 평균 기본급 × 2 (한 달치). 초과·야간·가산·인센티브는 빠져요.", "1 year+ of service: half-month average basic pay of this year's finalized/paid payrolls × 2 (one month). No OT, night diff, premiums or incentives.") : t("p13_help")),
    paidList.length ? h("div", { class: "list" }, paidList) : null);
}
/* ---- SIL (paid leave) balance: base − used (monthly paid vacation §3.2 is separate) ---- */
const silNums = x => { const used = (x.used || []).length + (+x.used_before || 0), pl = (x.planned || []).length;
  return { base: +x.allowance || 0, earned: 0, used, planned: pl, left: (+x.allowance || 0) - used - pl }; };
const fmtLvDay = d => d.slice(5).replace("-", "/") + " " + t("dow")[new Date(d + "T00:00:00").getDay()];
const lvRange = days => days.length === 1 ? fmtLvDay(days[0]) : fmtLvDay(days[0]) + " ~ " + fmtLvDay(days[days.length - 1]);
const lvGroups = rows => { const m = new Map(); rows.forEach(r => { const k = r.grp || r.id; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.values()].map(g => g.sort((p, q) => (p.day < q.day ? -1 : 1))); };
const lvKind = r => r.kind || "sil";
const mpvAvail = x => (x.mpv || []).reduce((n, m) => n + (m.status === "available" ? +m.left || 0 : 0), 0);
function mpvBox(x) {
  const list = (x.mpv || []).slice().reverse(); if (!list.length) return null;
  const st = m => tf("mpv_st_" + m.status, { e: (m.expires || "").slice(5).replace("-", "/"), d: (m.used || []).map(d => d.slice(5).replace("-", "/")).join(", ") });
  return h("div", { id: "my-mpv", style: "margin-top:14px;padding-top:12px;border-top:1px solid var(--line)" },
    h("div", { class: "row", style: "align-items:baseline" }, h("b", {}, t("mpv_title")), h("span", { class: "sp" }), h("span", { class: "money", style: "font-weight:800" }, String(mpvAvail(x)))),
    h("small", { class: "muted", style: "display:block;margin:4px 0 6px" }, t("mpv_help")),
    list.length ? h("div", { class: "list" }, list.map(m => h("div", { class: "item" }, h("div", { class: "t" }, tf("mpv_row", { m: m.month, c: m.credit })),
      h("div", { class: "s" }, h("span", { class: "pill " + (m.status === "available" ? "paid" : m.status === "none" || m.status === "expired" ? "late" : "draft") }, st(m)))))) : null);
}
function mySilCard(v) {
  const x = v.sil_sum; if (!x) return null; const n = silNums(x);
  const box = (k, val, strong) => h("div", { style: "flex:1;min-width:70px;border:1px solid var(--line);border-radius:8px;padding:8px;text-align:center" }, h("small", { class: "muted" }, t(k)), h("div", { style: `font:700 ${strong ? 26 : 20}px var(--mono)` }, String(val)));
  return h("div", { class: "card", id: "my-sil" }, h("h2", {}, `${t("sil_title")} · ${x.year}`),
    x.sil_from ? h("p", { id: "my-sil-1y", style: "margin:4px 0;font-weight:700" }, "🔒 " + evL(`SIL(유급휴가)은 입사 1년 후부터 생겨요 — ${x.sil_from}부터 사용 가능`, `SIL (paid leave) starts after 1 year of service — from ${x.sil_from}`))
      : h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, box("sil_base", n.base), box("sil_used", n.used), box("sil_planned", n.planned), box("sil_left", n.left, true)),
    (x.used || []).length ? h("p", { class: "muted", style: "margin:8px 0 0" }, t("sil_dates") + ": " + x.used.slice().sort().map(d => d.slice(5).replace("-", "/")).join(", ")) : null,
    (x.planned || []).length ? h("p", { class: "muted", style: "margin:4px 0 0" }, t("sil_plDates") + ": " + x.planned.map(d => d.slice(5).replace("-", "/")).join(", ")) : null,
    h("small", { class: "muted" }, t("sil_help")),
    mpvBox(x),
    silReqBox(v, n));
}
/* ---- staff: leave request — 1 day off / SIL / monthly paid vacation, a whole period at once (owner approves) ---- */
function silReqBox(v, n) {
  const reqs = v.sil_reqs || [], x = v.sil_sum || {};
  const pendSil = reqs.filter(r => r.status === "pending" && lvKind(r) === "sil").length;
  const avail = { off: null, sil: Math.max(0, n.left - pendSil), mpv: mpvAvail(x) };
  const minD = addD(today(), 1), maxD = addD(today(), 180);
  let kind = "";
  const fromIn = h("input", { type: "date", id: "lv-from", min: minD, max: maxD });
  const toIn = h("input", { type: "date", id: "lv-to", min: minD, max: maxD });
  const prev = h("div", { class: "muted", id: "lv-prev", style: "font-size:13px;margin-top:4px" });
  const rangeDays = () => { const f = fromIn.value, to = toIn.value || f; if (!f) return []; const out = []; for (let d = f; d <= to && out.length < 15; d = addD(d, 1)) out.push(d); return out; };
  const draw = () => { const ds = rangeDays(); prev.textContent = ds.length ? tf("lv_days", { n: ds.length, d: lvRange(ds) }) : ""; };
  fromIn.onchange = () => { if (toIn.value && toIn.value < fromIn.value) toIn.value = ""; toIn.min = fromIn.value || minD; draw(); };
  toIn.onchange = draw;
  const offMin = addD(today(), 7);
  const kBtn = (k, sub) => h("button", { class: "btn", type: "button", "data-kind": k, style: "flex:1;min-width:96px;padding:10px 6px;display:block;text-align:center",
    onclick: ev => { kind = k; ev.currentTarget.parentNode.querySelectorAll("[data-kind]").forEach(b => { const on = b.dataset.kind === kind; b.classList.toggle("primary", on); b.setAttribute("aria-pressed", on); }); } },
    h("div", { style: "font-weight:700" }, t("lv_" + k)), h("small", {}, sub));
  const kinds = h("div", { class: "row", id: "lv-kinds", style: "gap:6px;flex-wrap:wrap" },
    kBtn("off", t("lv_offS")), x.sil_from ? null : kBtn("sil", tf("lv_silS", { n: avail.sil })), (x.mpv || []).length ? kBtn("mpv", tf("lv_mpvS", { n: avail.mpv })) : null);
  const rsn = h("input", { type: "text", id: "sr-reason", maxlength: 200 });
  const send = h("button", { class: "btn primary", type: "button", id: "sr-send", onclick: () => {
    if (!kind) return toast(t("lv_pickKind"));
    if (!fromIn.value) return toast(t("sr_need"));
    if (toIn.value && toIn.value < fromIn.value) return toast(t("lv_order"));
    const ds = rangeDays(); if (ds.length > 14) return toast(t("lv_max"));
    if (ds[0] < minD || ds[ds.length - 1] > maxD) return toast(tf("sr_past", { d: fmtLvDay(ds[0] < minD ? ds[0] : ds[ds.length - 1]) }));
    if (kind === "sil" && ds.length > avail.sil) return toast(tf("sr_nobal", { n: avail.sil }));
    const w = ds.length >= 5 ? t("lv_qLong") : ds[0] < offMin ? t("lv_qShort") : t("lv_qAuto");
    confirmSheet(tf("lv_q", { k: t("k_lv_" + kind), d: lvRange(ds), n: ds.length, w }), async () => { send.disabled = true;
      try { const r = await db.empLeaveRequest(EMP.no, EMP.pin, kind, ds[0], ds[ds.length - 1], rsn.value.trim());
        if (!r.ok && r.code === "need_reason") { toast(tf("lv_needReason", { d: fmtLvDay(String(r.day)) })); send.disabled = false; rsn.focus(); return; }
        if (!r.ok && (r.code === "gap" || r.gap)) { toast(tf("lv_gap", { d: fmtLvDay(String(r.day)) })); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); return; }
        if (!r.ok) throw new Error(r.err === "locked" ? tf("lv_locked", { d: fmtLvDay(String(r.day)) }) : r.err === "past" ? tf("sr_past", { d: fmtLvDay(String(r.day)) }) : r.err === "dup" ? tf("sr_dup", { d: fmtLvDay(String(r.day)) })
          : r.err === "already_off" ? tf("lv_alreadyOff", { d: fmtLvDay(String(r.day)) }) : r.err === "no_balance" ? tf("sr_nobal", { n: r.left })
          : r.err === "no_mpv" ? tf("lv_noMpv", { m: r.month, n: r.left }) : r.err === "off_7days" ? tf("lv_off7", { d: fmtLvDay(String(r.min)) }) : r.err === "bad_value" ? t("lv_max") : pinErr(r.err));
        toast(r.auto ? t("lv_auto") : t("lv_manual")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); setTimeout(() => document.getElementById("sil-req")?.scrollIntoView({ block: "center" }), 50);
      } catch (e) { toast(errMsg(e)); send.disabled = false; } }, { ask: true }); } }, t("sr_send"));
  const pill = st => h("span", { class: "pill " + (st === "approved" ? "paid" : st === "rejected" ? "late" : "draft") }, t("st_" + st));
  const groups = lvGroups(reqs).sort((p, q) => (p[0].day < q[0].day ? 1 : -1));
  return h("div", { id: "sil-req", style: "margin-top:14px;padding-top:12px;border-top:1px solid var(--line)" },
    h("b", {}, t("lv_title")), h("small", { class: "muted", style: "display:block;margin:4px 0 8px" }, t("lv_help")),
    h("label", { style: "display:block;font-size:13px;margin-bottom:4px" }, t("lv_kind")), kinds,
    h("div", { class: "grid2", style: "margin-top:8px" }, field(t("lv_from"), fromIn), field(t("lv_to"), toIn)), prev,
    field(t("sr_reason"), rsn), h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }), send),
    groups.length ? h("div", { style: "margin-top:10px" }, h("div", { class: "muted", style: "font-size:13px" }, t("sr_list")), h("div", { class: "list" }, groups.map(g => {
      const r = g[0], pend = g.some(z => z.status === "pending"), st = pend ? "pending" : r.status;
      return h("div", { class: "item" },
        h("div", { class: "t" }, h("b", {}, isSusp(r) ? SUSP_L() : t("k_lv_" + lvKind(r))), " · ", lvRange(g.map(z => String(z.day))), g.length > 1 ? ` (${g.length})` : "", " ", pill(st)),
        h("div", { class: "s" }, [r.reason, r.note === "pr_suspend" ? "" : r.note].filter(Boolean).join(" · ")),
        pend ? h("button", { class: "btn sm ghost", type: "button", onclick: async () => { try {
          const x2 = r.grp ? await db.empLeaveCancel(EMP.no, EMP.pin, r.grp) : await db.empSilCancel(EMP.no, EMP.pin, r.id); if (!x2.ok) throw new Error(x2.err);
          EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); } catch (e) { toast(errMsg(e)); } } }, t("sr_cancel")) : null); }))) : null);
}
async function silAdminCard() {
  const year = new Date().getFullYear(), owner = S.user?.role === "owner";
  const card = h("div", { class: "card", id: "sil-admin" }, h("h2", {}, `${t("sil_title")} · ${year}`), h("small", { class: "muted" }, t("sil_help")));
  let all = {}; try { all = await db.silAll(year); } catch (e) { card.append(h("p", { class: "muted" }, errMsg(e))); return card; }
  const tb = h("table", {}, h("tr", {}, h("th", {}, t("employee")), h("th", { class: "r" }, t("sil_base")), h("th", { class: "r" }, t("sil_before")), h("th", { class: "r" }, t("mpv_col")), h("th", { class: "r" }, t("sil_used")), h("th", { class: "r" }, t("sil_planned")), h("th", { class: "r" }, t("sil_left")), year >= 2027 ? h("th", { class: "r" }, evL("연말 환산", "Year-end cash")) : null));
  // from 2027 (owner 12/6): unused SIL is paid in cash at year end → ledger "bonus" dated 12/30 (16–30 payroll), one row per employee and year
  const silDaily = e => e.pay_type === "monthly" ? (+S.settings?.monthly_basic || 25945) / MONTHLY_FACTOR : +e.daily_rate || 0;
  const silCashNote = n => `미사용 SIL ${n}일 환산 (${year})`;
  let silCashDone = new Set(); const toCash = [];
  if (year >= 2027) { try { silCashDone = new Set((await db.listLedger({ from: `${year}-12-01`, to: `${year}-12-31`, kind: "bonus" })).filter(l => String(l.note || "").startsWith("미사용 SIL")).map(l => l.employee_id)); } catch { } }
  for (const e of S.employees.filter(e => !e.info?.no_payroll && (e.active && e.name !== "test"))) {
    const x = all[e.id]; if (!x) continue; const n = silNums(x);
    const inp = (k, val) => h("input", { type: "number", step: 0.5, min: 0, value: val, disabled: !owner, style: "width:64px;text-align:right", onchange: async ev => {
      try { await db.saveSil({ employee_id: e.id, year, allowance: k === "allowance" ? +ev.target.value : n.base, used_before: k === "used_before" ? +ev.target.value : +x.used_before || 0 }); toast(t("saved")); render(); } catch (er) { toast(errMsg(er)); } } });
    const title = [(x.used || []).length ? t("sil_dates") + ": " + x.used.slice().sort().join(", ") : "", (x.planned || []).length ? t("sil_plDates") + ": " + x.planned.join(", ") : ""].filter(Boolean).join(" · ");
    tb.append(h("tr", { title }, h("td", {}, e.name), h("td", { class: "r" }, x.sil_from ? h("span", { class: "muted", title: evL("입사 1년 미만", "under 1 year") }, "0 · " + evL("1년 후 ", "from ") + x.sil_from.slice(2).replace(/-/g, "/")) : inp("allowance", n.base)), h("td", { class: "r" }, inp("used_before", +x.used_before || 0), x.self_left_at ? h("div", { class: "muted", style: "font-size:11px" }, "🔒 " + tf("sil_redoAdm", { n: +x.self_left || 0, d: x.self_left_at.slice(5, 10).replace("-", "/") })) : x.self_set_at ? h("div", { class: "muted", style: "font-size:11px" }, "🔒 " + tf("sil_selfAdm", { d: x.self_set_at.slice(5, 10).replace("-", "/") })) : null),
      h("td", { class: "r", title: (x.mpv || []).map(m => m.month + " " + m.status).join(" · ") }, String(mpvAvail(x))), h("td", { class: "r" }, String(n.used)), h("td", { class: "r" }, String(n.planned)), h("td", { class: "r" }, h("b", { style: n.left < 0 ? "color:var(--bad)" : "" }, String(n.left))),
      year >= 2027 ? h("td", { class: "r" }, x.sil_from || n.left <= 0 ? "—" : silCashDone.has(e.id) ? "✅" : "₱" + money(n.left * silDaily(e))) : null));
    if (year >= 2027 && !x.sil_from && n.left > 0 && !silCashDone.has(e.id)) toCash.push({ e, n: n.left, amt: Math.round(n.left * silDaily(e) * 100) / 100 });
  }
  card.append(h("div", { class: "tbl" }, tb));
  if (owner && toCash.length && new Date().getMonth() === 11) card.append(h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }),
    h("button", { class: "btn primary", type: "button", id: "sil-cash", onclick: () => confirmSheet(evL(`남은 SIL을 돈으로 지급할까요? ${toCash.map(z => `${z.e.name} ${z.n}일 ₱${money(z.amt)}`).join(", ")} → 12/16–30 급여에 보너스로 들어가요.`,
      `Pay unused SIL in cash? ${toCash.map(z => `${z.e.name} ${z.n} day(s) ₱${money(z.amt)}`).join(", ")} → added as a bonus to the Dec 16–30 payroll.`), async () => {
      try { for (const z of toCash) await db.saveLedger({ employee_id: z.e.id, kind: "bonus", biz_date: `${year}-12-30`, amount: z.amt, note: silCashNote(z.n), note_en: `Unused SIL ${z.n} day(s) paid in cash (${year})`, verified: true, authorized: true });
        toast(t("saved")); render(); } catch (er) { toast(errMsg(er)); } }, { ask: true }) }, evL("💵 미사용 SIL 연말 환산 지급", "💵 Pay unused SIL in cash (year end)"))));
  return card;
}
/* ---- owner: 13th month section in the due tab ---- */
/* ---- owner: staff pressed "받았어요" (supabase/pr_recv.sql) → approve = paid + cash book row · send back = ask again ---- */
async function recvCard() {
  let L; try { L = await db.recvList(); } catch { return null; }
  if (!L || !(L.pay.length + L.th.length)) return null;
  const wait = [...L.pay.filter(x => x.recv_at && x.status !== "paid"), ...L.th.filter(x => x.recv_at && !x.paid)];
  const notYet = [...L.pay.filter(x => !x.recv_at).map(x => `${x.name} (${evL("급여", "salary")} ${x.period_end.slice(5)})`), ...L.th.filter(x => !x.recv_at).map(x => `${x.name} (13th)`)];
  const card = h("div", { class: "card", id: "recv-admin", style: wait.length ? "border:2px solid var(--gold)" : "" },
    h("h2", {}, "📥 " + evL("받음 확인", "Received — confirm")),
    h("small", { class: "muted", style: "display:block;margin-bottom:6px" }, evL("직원이 '받았어요'를 누른 것. 승인하면 지급 완료로 기록되고 캐시북에 자동으로 들어가요.", "Staff pressed \"I received it\". Approve → recorded as paid and written to the cash book.")));
  const fmtAt = a => new Date(a).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const year = new Date().getFullYear();
  let rows = null;
  const P13 = e => proj13(rows.filter(r => r.employee_id === e.id && (r.status === "paid" || r.shared_at) && r.result).map(r => ({ start: r.period_start, end: r.period_end, basic: +r.result.basicFor13th || 0 })), year, e);
  // partly paid 13th month: the rest = today's calculated amount − parts (owner 12/22)
  if (wait.some(x => !x.period_start && +x.part)) rows = await db.listPayrollsYear(year).catch(() => null);
  for (const x of wait) {
    const is13 = !x.period_start, e13 = is13 && +x.part && rows ? S.employees.find(q => q.id === x.employee_id) : null;
    const amt13 = e13 ? P13(e13).amount : +x.amount;
    const via = is13 ? viaLabel(x.recv_via) : (x.parts || []).filter(q => +q.amount > 0).length > 1 ? x.parts.filter(q => +q.amount > 0).map(q => `${viaLabel(q.via)} ₱${money(q.amount)}`).join(" + ") : viaLabel(x.paid_via || x.parts?.[0]?.via || "CASH");
    const ok = async () => { try {
      if (!is13) { await db.recvDecide(x.id, true); toast(evL("지급 완료 · 캐시북 기록됨", "Paid · in the cash book")); return render(); }
      const e = S.employees.find(q => q.id === x.employee_id); if (!e) return;
      rows ||= await db.listPayrollsYear(year);
      const P = P13(e);
      pay13(e, year, P.total, P.amount, P.monthAvg, P.oneYear, { date: new Date(x.recv_at).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }), via: x.recv_via, amount: +x.part ? P.amount : +x.amount });
    } catch (er) { toast(errMsg(er)); } };
    const back = () => confirmSheet(evL(`${x.name} — 아직 안 줬어요? (직원 화면에 다시 '받으셨나요?'가 떠요)`, `${x.name} — not paid yet? (the card shows again for the staff)`), async () => { try {
      if (is13) await db.recv13Back(x.employee_id, x.year); else await db.recvDecide(x.id, false); render(); } catch (er) { toast(errMsg(er)); } }, { ask: true });
    card.append(h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px dashed var(--line)" },
      h("div", {}, h("b", {}, x.name), " · ", is13 ? `13th month ${x.year}` : periodLabel(x.period_start, x.period_end), h("div", { class: "muted" }, `${via} · ${evL("받음", "received")} ${fmtAt(x.recv_at)}`)),
      h("span", { class: "sp" }), h("b", { class: "money" }, "₱" + money(is13 ? Math.max(0, amt13 - (+x.part || 0)) : x.net), is13 && +x.part ? h("div", { class: "muted", style: "font-size:12px;font-weight:400" }, evL(`먼저 준 ₱${money(x.part)} 뺀 나머지`, `rest after ₱${money(x.part)} paid earlier`)) : null),
      h("button", { class: "btn sm", type: "button", onclick: back }, evL("아직 안 줬어요", "Not paid yet")),
      h("button", { class: "btn sm primary", type: "button", onclick: ok }, "✅ " + evL("승인", "Approve"))));
  }
  if (notYet.length) card.append(h("p", { class: "muted", style: "margin:8px 0 0;font-size:13px" }, "⏳ " + evL("아직 안 누름: ", "Not pressed yet: ") + notYet.join(", ")));
  return card;
}
async function due13Card() {
  const year = new Date().getFullYear();
  const card = h("div", { class: "card", id: "due-13" }, h("h2", {}, `${t("p13_due")} · ${year}`), h("small", { class: "muted" }, t("p13_dueHelp")));
  let rows = [], paid = [], acks = [];
  let parts = [];
  try { [rows, paid, acks, parts] = await Promise.all([db.listPayrollsYear(year), db.listThirteenth(year).catch(() => []), db.listAck13(year).catch(() => []), db.list13Part(year).catch(() => [])]); } catch (e) { card.append(h("p", { class: "muted" }, errMsg(e))); return card; }
  const tb = h("table", {}, h("tr", {}, h("th", {}, t("employee")), h("th", { class: "r" }, t("p13_toDate")), h("th", { class: "r" }, t("p13_final")), h("th", {}, t("ackBtn")), h("th", {}, t("c13_status"))));
  let tot = 0; const paidNames = [];
  for (const e of S.employees.filter(e => !e.info?.no_payroll && (e.active && !e.resigned_on && e.name !== "test"))) {
    const periods = rows.filter(r => r.employee_id === e.id && (r.status === "paid" || r.shared_at) && r.result).map(r => ({ start: r.period_start, end: r.period_end, basic: +r.result.basicFor13th || 0 }));
    const P = proj13(periods, year, e); tot += P.amount;
    const a = acks.find(x => x.employee_id === e.id), pd = paid.find(x => x.employee_id === e.id);
    // owner 2026-11-18 night: paid 13th month leaves Requests — it stays in the 13th month tab and History
    if (pd) { paidNames.push(e.name); tot -= P.amount; continue; }
    const decide = ok => confirmSheet(ok ? tf("e13_okQ", { n: e.name, d: fmtLvDay(a.early_date) }) : tf("e13_noQ", { n: e.name }), async () => {
      try { const r = await db.early13Decide(e.id, year, ok); if (!r.ok) throw new Error(r.err === "taken" ? t("d13_taken") : r.err); toast(t("saved")); render(); } catch (er) { toast(errMsg(er)); } });
    const myParts = parts.filter(x => x.employee_id === e.id), partSum = myParts.reduce((a, x) => a + +x.amount, 0);
    // owner 2026-12-22: part already paid → the row and the total show exactly what is still to be paid
    const left = Math.max(0, Math.round((P.amount - partSum) * 100) / 100); tot -= P.amount - left;
    const earlyDone = !!a?.early_decided_at && myParts.some(x => x.created_at > a.early_decided_at);   // the approved early part was already paid → no second pay button
    const extra = h("div", { style: "font-size:12px;margin-top:4px" },
      partSum ? h("div", { style: "font-weight:700" }, "💸 " + evL(`일부 먼저 지급 ₱${money(partSum)} → 남은 ₱${money(left)}`, `Paid earlier ₱${money(partSum)} → left ₱${money(left)}`)) : null,
      a?.moved_from && !a.pay_date ? h("div", { class: "muted" }, "↪ " + tf("e13_moved", { d: fmtLvDay(a.moved_from) })) : null,
      a?.early_at ? h("div", { style: "margin-top:4px;padding:6px;border-radius:8px;background:" + (a.early_ok == null ? "#fff4d6" : "transparent") },
        h("b", {}, "🙏 " + tf("e13_req", { d: fmtLvDay(a.early_date) }) + " · " + (a.early_amount != null ? "₱" + money(a.early_amount) : evL("전액", "full"))), " “" + (a.early_reason || "") + "” ",
        a.early_ok === true && a.early_amount != null && !earlyDone ? h("button", { class: "btn sm", type: "button", style: "margin-left:4px", onclick: () => part13(e, year, P.amount, partSum, +a.early_amount) }, "＋ " + evL(`일부 지급 ₱${money(a.early_amount)}`, `Pay part ₱${money(a.early_amount)}`)) : null,
        a.early_ok === true ? h("span", { class: "pill paid" }, "✅ " + evL("승인", "approved")) : a.early_ok === false ? h("span", { class: "pill late" }, "❌ " + evL("거절", "declined")) : null,
        a.early_ok !== true ? h("button", { class: "btn sm primary", type: "button", style: "margin-left:4px", onclick: () => decide(true) }, "✅ " + evL("승인", "Approve")) : null,
        a.early_ok == null ? h("button", { class: "btn sm", type: "button", style: "margin-left:4px", onclick: () => decide(false) }, evL("거절", "Decline")) : null) : null);
    tb.append(h("tr", {}, h("td", {}, h("a", { href: "#", onclick: ev => { ev.preventDefault(); slip13(e, year, P); } }, e.name), extra),
      h("td", { class: "r" }, money(P.toDate)), h("td", { class: "r" }, h("b", {}, money(left)), partSum ? h("div", { class: "muted", style: "font-size:12px" }, `${money(P.amount)} − ${money(partSum)}`) : null),
      // owner 2026-11-13: request day + the exact day they want it (or the day it was paid), always shown
      h("td", {}, a?.requested_at ? h("span", {}, h("span", { class: "pill paid" }, "💰 " + t("r13_admReq") + " " + fmtLvDay(new Date(a.requested_at).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }))),
          pd ? h("span", { class: "pill paid", style: "margin-left:4px" }, "✅ " + evL("지급", "paid") + " " + fmtLvDay(pd.paid_on))
            : a.pay_date && due13(a, year) !== a.pay_date ? h("span", { class: "pill late", style: "margin-left:4px;font-weight:700" }, tf("d13_adm", { d: fmtLvDay(a.pay_date) }) + " · " + t("d13_admLate"))
            : h("span", { class: "pill " + (a.pay_date ? "paid" : "late"), style: "margin-left:4px;font-weight:700" }, a.pay_date ? tf("d13_adm", { d: fmtLvDay(a.pay_date) }) : t("d13_admAsk")))
        : a?.ok === false ? h("span", { class: "pill late", title: a.issue_note || "" }, "⚠️ " + (a.issue_note || ""))
        : h("span", {}, a?.amount != null ? h("span", { class: "pill draft" }, "✓ " + fmtLvDay(new Date(a.ack_at).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }))) : h("span", { class: "pill draft" }, t("p13_notAck")),
            a?.date_ask_at && !pd ? h("span", { class: "pill " + (a.pay_date ? "paid" : "late"), style: "margin-left:4px;font-weight:700" }, a.pay_date ? tf("d13_adm", { d: fmtLvDay(a.pay_date) }) : t("d13_admAsk")) : null,
            !pd ? h("span", { class: "pill late", style: "margin-left:4px;font-weight:700" }, t("d13_admNoReq")) : null)),
      h("td", {}, pd ? h("span", { class: "pill paid" }, `${t("c13_paid")} ₱${money(pd.amount)}`) : h("button", { class: "btn sm", type: "button", onclick: () => pay13(e, year, P.total, P.amount, P.monthAvg, P.oneYear) }, t("c13_pay")),
        !pd ? h("div", { style: "font-size:12px;margin-top:3px" }, recvPref(e, "th13") ? "💳 " + recvText(recvPref(e, "th13"), e) : h("span", { class: "muted" }, "💳 " + evL("받는 방법 안 고름", "no method picked"))) : null)));
  }
  tb.append(h("tr", { class: "sum" }, h("td", {}, t("c13_total_row")), h("td", {}), h("td", { class: "r" }, h("b", {}, money(tot))), h("td", {}), h("td", {})));
  card.append(h("div", { class: "tbl" }, tb));
  if (paidNames.length) card.append(h("small", { class: "muted", id: "due13-paid" }, "✅ " + tf("e13_paidX", { names: paidNames.join(", ") })));
  return card;
}
/* ---- staff clock in / out: the app record is the attendance basis ---- */
const fmtT = d => { d = new Date(d); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fmtDT = d => { d = new Date(d); return `${d.getMonth() + 1}/${d.getDate()} ${t("dow")[d.getDay()]} ${fmtT(d)}`; };
const getLoc = () => new Promise(res => { if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }); });
const devText = (plan, dev) => plan == null || plan === "off" || plan === "sil" || dev == null ? t("rsnNoShift") : dev > 0 ? tf("rsnLate", { n: dev }) : tf("rsnEarly", { n: -dev });
/* clock in / out outside the schedule → why?  (cover/relief/work → 확인서 · personal / late / early-out → 사유서) */
function askReason(kind, r, loc) {
  const head = () => h("p", {}, h("b", {}, t(kind === "in" ? "punchIn" : "punchOut")), " · ", t("rsnPlan"), " ", r.plan && !/^(off|sil)$/.test(r.plan) ? SHIFT_LABEL(r.plan) : "—",
    " · ", t("rsnNow"), " ", fmtT(r.at), h("br"), h("b", { style: "color:var(--bad)" }, devText(r.plan, r.dev)));
  const send = async (reason, msg, close) => { try { const x = await db.punch(EMP.no, EMP.pin, kind, reason, loc || await getLoc());
      if (!x.ok && x.err === "warn_pending") { close && close(); return warnPunchBlocked(); }
      if (!x.ok) return toast(x.err === "away" ? t("awayErr") : x.need_reason ? t("rsnNeed") : pinErr(x.err)); close && close();
      toast(x.dup ? t("clockDup") : msg || t("rsnSent")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); } catch (e) { toast(errMsg(e)); } };
  const choose = (title, q, opts) => { const close = sheet([h("h3", {}, title), head(), h("p", { style: "font-weight:700" }, q),
      h("div", { style: "display:grid;gap:8px" }, ...opts.map(([id, label, fn, primary]) => h("button", { class: "btn" + (primary ? " primary" : ""), type: "button", id, onclick: () => { close(); fn(); } }, label)),
        h("button", { class: "btn ghost", type: "button", onclick: () => close() }, t("cancel")))]); };
  const write = (title, label, prefix) => { const ta = h("textarea", { id: "rsn-text", rows: 3, placeholder: t("rsnPh"), style: "width:100%" });
    const close = sheet([h("h3", {}, title), head(), field(label, ta),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("cancel")),
        h("button", { class: "btn primary", id: "rsn-send", onclick: () => { const txt = ta.value.trim(); if (!txt) return toast(t("rsnNeed")); send(prefix + txt, null, close); } }, t("rsnSend")))]);
    setTimeout(() => ta.focus(), 50); };
  const who = (title, prefix) => { const list = (EMP.data?.coworkers || []);
    const pick = sel([["", "—"], ...list.map(c => [c.id, `${c.name} (${t("pos_" + (c.position || "other"))})`])], "", { id: "who-sel" });
    const close = sheet([h("h3", {}, title), head(), field(t("whoLbl"), pick), h("small", { class: "muted" }, t("whoHelp")),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("cancel")),
        h("button", { class: "btn primary", id: "who-send", onclick: () => { if (!pick.value) return toast(t("whoNeed"));
          const nm = list.find(c => c.id === pick.value)?.name || ""; send(prefix + pick.value, tf("whoSent", { n: nm }), close); } }, t("rsnSend")))]); };
  /* owner 2026-11-12: choose, never type. 사유서 (personal: traffic / personal / hall Cash Book check) → noted automatically:
     late minutes deducted, staying late not overtime. 확인서 (work only: next shift late · delivery · errand) → extra pay /
     late excused — decided by the coworker's answer or the order app's delivery / errand times. */
  const me = EMP.data?.employee || {}, hall = me.position === "waiter", rider = me.position === "rider";
  const EX = "📝 " + evL("사유서 — 지각 공제 · 초과근무 인정 안 됨", "Explanation letter — late time deducted · not overtime");
  const CF = "✅ " + evL("확인서 — 업무 이유: 승인되면 추가 지급 · 지각 정상참작", "Confirmation — work reason: extra pay / late excused when approved");
  const group = (label, items) => [h("div", { class: "muted", style: "font-size:13px;margin-top:6px" }, label), ...items];
  const pickSheet = (title, items) => { const close = sheet([h("h3", {}, title), head(),
      h("div", { style: "display:grid;gap:8px" }, ...items.map(x => x.nodeType ? x : h("button", { class: "btn" + (x[3] ? " primary" : ""), type: "button", id: x[0], onclick: () => { close(); x[2](); } }, x[1])),
        h("button", { class: "btn ghost", type: "button", onclick: () => close() }, t("cancel")))]); };
  const exBtn = (id, label, code) => [id, label, () => send(code, evL("사유서로 기록됐어요", "Recorded as an explanation letter"))];
  const hm = x => x ? fmtT(x) : "—";
  const jobs = async kind => {   // rider: pick the delivery / errand from the order app
    let j; try { j = await db.empJobs(EMP.no, EMP.pin); } catch (e) { j = { ok: false }; }
    const list = j?.ok ? (kind === "delivery" ? j.deliveries : j.errands) || [] : [];
    const title = kind === "delivery" ? "🛵 " + evL("배달 후 오버타임", "Overtime after delivery") : "📦 " + evL("업무상 심부름", "Work errand");
    if (!list.length) {
      if (kind === "errand") return pickSheet(title, [h("p", { class: "muted" }, evL("주문 앱에 오늘 심부름 기록이 없어요. 심부름을 시킨 사람을 고르면 그 사람이 확인해요.", "No errand in the order app today. Pick who asked you — they will confirm.")),
        ["job-who", evL("시킨 사람 고르기", "Pick who asked"), () => who(title, "#errandby:"), true]]);
      return pickSheet(title, [h("p", { class: "muted" }, evL("주문 앱에 오늘 배달 기록이 없어요 (기사 앱에서 픽업·배달완료를 눌렀는지 확인해 주세요).", "No delivery in the order app today (check you pressed picked up / delivered in the rider app)."))]);
    }
    pickSheet(title, [h("small", { class: "muted" }, evL("주문 앱 기록이에요. 하나를 고르면 시간이 확인서에 자동으로 들어가요.", "From the order app. Pick one — the times go on the confirmation automatically.")),
      ...list.slice(0, 15).map(x => [`job-${x.id}`, kind === "delivery" ? `#${x.no}${x.zone ? " · " + x.zone : ""} · ${evL("픽업", "picked up")} ${hm(x.picked)} → ${evL("배달완료", "delivered")} ${hm(x.delivered)}`
        : `${x.title || ""}${x.place ? " · " + x.place : ""} · ${hm(x.started)} → ${hm(x.done)}`, () => send(`#${kind}:${x.id}`, evL("확인서로 기록됐어요", "Recorded as a confirmation"))]),
      ...(kind === "errand" ? [["job-who", evL("목록에 없어요 → 시킨 사람 고르기", "Not in the list → pick who asked"), () => who(title, "#errandby:")]] : [])]);
  };
  const errand = () => rider ? jobs("errand") : who("📦 " + evL("업무상 심부름 — 시킨 사람", "Work errand — who asked you"), "#errandby:");
  if (r.early) return choose(t("eqTitle"), t("eqQ"), [
    ["eq-cover", t("eqCover"), () => who(t("eqCover"), "#cover:"), true],
    ["eq-personal", t("eqPersonal"), () => send("#personal", tf("clockDone", { k: t("punchIn"), t: fmtT(r.at) }))]]);
  if (r.late_in) return pickSheet(t("liTitle"), [
    ...group(EX, [exBtn("li-traffic", "🚗 " + evL("교통 체증 (트래픽)", "Traffic"), "#traffic"), exBtn("li-personal", "🙋 " + evL("개인 사유", "Personal reason"), "#personal")]),
    ...group(CF, [["li-errand", "📦 " + evL("업무상 심부름", "Work errand"), errand]])]);
  if (r.early_out) return pickSheet(t("eoTitle"), group(EX, [exBtn("eo-personal", "🙋 " + evL("개인 사유", "Personal reason"), "#personal"), exBtn("eo-traffic", "🚗 " + evL("교통 체증 (트래픽)", "Traffic"), "#traffic")]));
  if (r.late_out) return pickSheet(t("loTitle"), [
    ...group(CF, [["lo-relief", "👥 " + evL("교대자 지각 (교대자가 확인)", "Next shift was late (they confirm)"), () => who(t("loRelief"), "#relief:"), true],
      rider ? ["lo-delivery", "🛵 " + evL("배달 후 오버타임", "Overtime after delivery"), () => jobs("delivery"), true] : null,
      ["lo-errand", "📦 " + evL("업무상 심부름", "Work errand"), errand]].filter(Boolean)),
    ...group(EX, [exBtn("lo-personal", "🙋 " + evL("개인 사유", "Personal reason"), "#personal"), exBtn("lo-traffic", "🚗 " + evL("교통 체증 (트래픽)", "Traffic"), "#traffic"),
      hall ? exBtn("lo-cashbook", "📒 " + evL("장부 검사", "Cash Book check"), "#cashbook") : null].filter(Boolean))]);
  return pickSheet(t("rsnTitle"), [   // no shift that day
    ...group("✅ " + evL("확인서 — 사장님이 승인", "Confirmation — the owner approves"), [["ns-boss", "📞 " + evL("사장님·매니저가 불러서 (업무)", "Called in for work by the owner / manager"), () => send("#boss"), true]]),
    ...group(EX, [exBtn("ns-personal", "🙋 " + evL("개인 사유", "Personal reason"), "#personal")])]);
}
/* ---- staff: a coworker wrote your name (covered for you / stayed because you were late) → confirm ---- */
/* ---- staff: coworker I picked has not confirmed yet (owner 2026-11-14) ---- */
function myWaitCard(v) {
  const list = (v.punches || []).filter(q => q.other && !q.other_ack_at && q.status === "pending" && ["cover", "relief", "errand"].includes(q.mode));
  if (!list.length) return null;
  return h("div", { class: "card", id: "my-wait", style: "border:2px solid var(--bad)" }, h("h2", {}, "⏳ " + evL("아직 확인 안 됐어요", "Not confirmed yet")),
    ...list.map(q => h("div", { style: "margin-bottom:8px;line-height:1.5" },
      h("b", {}, `${fmtDT(q.at)} · ${q.kind === "in" ? evL("출근", "IN") : evL("퇴근", "OUT")}`), h("br"),
      evL(`${q.other}님이 아직 확인하지 않았어요. 확인이 안 되면 인정되지 않아요. ${q.other}님에게 앱에서 빨리 확인해 달라고 요청하세요.`,
          `${q.other} has not confirmed yet. If it is not confirmed, it will not be accepted. Please ask ${q.other} to confirm it in the app soon.`))));
}
// owner 2026-11-20: unanswered ones go to the very top of the screen (every tab); answered ones stay lower as history
function mentionsCard(v, open) {
  const list = (v.mentions || []).filter(m => open ? !m.ack_at : !!m.ack_at); if (!list.length) return null;
  return h("div", { class: "card", id: open ? "my-mentions" : "my-mentions-done", style: open ? "border:2px solid var(--gold)" : "" }, h("h2", {}, open ? "🔔 " + t("mnTitle") + ` (${list.length})` : "✔️ " + evL("확인한 요청", "Confirmed requests")),
    h("div", { class: "list" }, list.map(m => h("div", { class: "item", style: "display:block" },
      h("div", {}, m.mode === "errand" ? evL(`${m.by}님이 ${fmtDT(m.at)}에 "당신이 업무상 심부름을 시켰다"고 했어요. 맞나요?`, `${m.by} said you asked them to do a work errand (${fmtDT(m.at)}). Is that right?`) : tf(m.mode === "cover" ? "mnCover" : "mnRelief", { n: m.by, t: fmtDT(m.at) })),
      m.ack_at ? h("span", { class: "pill " + (m.ok ? "paid" : "late") }, m.ok ? t("mnYes") : t("mnNo"))
        : h("div", { class: "row", style: "gap:6px;margin-top:6px" },
            h("button", { class: "btn sm primary", type: "button", onclick: async () => { try { const r = await db.mentionAck(EMP.no, EMP.pin, m.id, true); if (!r.ok) throw new Error(pinErr(r.err, "noData")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); } catch (e) { toast(errMsg(e)); } } }, t("mnYes")),
            h("button", { class: "btn sm", type: "button", onclick: async () => { try { const r = await db.mentionAck(EMP.no, EMP.pin, m.id, false); if (!r.ok) throw new Error(pinErr(r.err, "noData")); EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome(); } catch (e) { toast(errMsg(e)); } } }, t("mnNo")))))));
}
/* ---- owner: leave requests from the staff app (a period is decided at once) ---- */
async function silReqCard() {
  let rows = []; try { rows = await db.silReqList(); } catch (e) { return h("span"); }
  const decide = async (g, ok) => { const r = g[0]; try { const x = r.grp ? await db.leaveDecide(r.grp, ok) : await db.silDecide(r.id, ok); if (!x.ok) throw new Error(x.err); toast(t("saved")); render(); } catch (e) { toast(errMsg(e)); } };
  const line = g => { const r = g[0], k = lvKind(r), pend = g.some(z => z.status === "pending"), st = pend ? "pending" : r.status, warn = pend ? (r.warn || []) : [];
    const plans = [...new Set(g.map(z => z.plan ? planLabel(z.plan) : "—"))].join(", ");
    return h("div", { class: "item", style: "display:block" + (warn.length ? ";border-left:3px solid var(--gold);padding-left:8px" : "") },
      h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;gap:6px" }, h("b", {}, r.name),
        h("span", { class: "pill " + (isSusp(r) ? "late" : k === "off" ? "draft" : "paid") }, isSusp(r) ? SUSP_L() : t("k_lv_" + k)), h("span", {}, lvRange(g.map(z => String(z.day))) + (g.length > 1 ? ` (${g.length})` : "")),
        h("span", { class: "pill " + (st === "approved" ? "paid" : st === "rejected" ? "late" : "draft") }, t("st_" + st)), h("span", { class: "sp" }),
        pend ? h("button", { class: "btn sm primary", onclick: () => decide(g, true) }, t("rv_ok")) : null,
        pend ? h("button", { class: "btn sm", onclick: () => decide(g, false) }, t("rv_no")) : null),
      h("div", { class: "muted", style: "font-size:13px" }, [r.reason ? "“" + r.reason + "”" : "", t("sr_curPlan") + " " + plans,
        k === "sil" ? tf("sr_leftAfter", { n: Math.max(0, +r.left) }) : k === "mpv" ? tf("lv_mpvS", { n: Math.max(0, +r.left) }) : ""].filter(Boolean).join(" · ")),
      warn.length ? h("div", { style: "font-size:13px;color:var(--bad);margin-top:4px" }, h("b", {}, t("lv_warn")), h("div", {}, warn.map(w => h("div", {}, "• " + w)))) : null); };
  const pend = lvGroups(rows.filter(r => r.status === "pending")), done = lvGroups(rows.filter(r => r.status !== "pending"));
  return h("div", { class: "card", id: "sil-req-admin" }, h("div", { class: "row" }, h("h2", {}, t("sr_adminTitle")), h("span", { class: "sp" }), pend.length ? h("span", { class: "pill draft" }, pend.length) : null),
    h("small", { class: "muted" }, t("sr_adminHelp")),
    pend.length ? h("div", { class: "list" }, pend.map(line)) : h("p", { class: "muted" }, t("sr_none")),
    done.length ? h("details", {}, h("summary", { class: "muted" }, t("rv_done") + ` (${done.length})`), h("div", { class: "list" }, done.map(line))) : null);
}
/* ---- owner: review clock-ins/outs outside the schedule + printable explanation letter ---- */
async function reviewCard() {
  const card = h("div", { class: "card", id: "punch-review" }, h("h2", {}, t("rv_title")), h("small", { class: "muted" }, t("rv_help")));
  let rows = []; try { rows = await db.listPunchReview(30); } catch (e) { card.append(h("p", { class: "muted" }, errMsg(e))); return card; }
  const line = p => { const nm = p.employees?.name || "?";
    return h("div", { class: "item", style: "display:block" },
      h("div", { class: "row", style: "align-items:center;flex-wrap:wrap;gap:6px" }, h("b", {}, nm), h("span", {}, t(p.kind === "in" ? "punchIn" : "punchOut") + " " + fmtDT(p.punched_at)),
        h("span", { class: "pill " + (p.status === "approved" ? "paid" : p.status === "rejected" ? "late" : "draft") }, t(p.status === "rejected" ? "rv_st_rejected" : "st_" + p.status)), h("span", { class: "sp" }),
        p.status === "pending" ? h("button", { class: "btn sm primary", onclick: async () => { try { await db.decidePunch(p.id, "approved"); render(); } catch (e) { toast(errMsg(e)); } } }, t("rv_ok")) : null,
        p.status === "pending" ? h("button", { class: "btn sm", onclick: async () => { try { await db.decidePunch(p.id, "rejected"); render(); } catch (e) { toast(errMsg(e)); } } }, t("rv_no")) : null,
        p.kind === "out" && (p.dev_min ?? 0) < 0 && p.status !== "void" && p.mode !== "sick" ? h("button", { class: "btn sm", type: "button", onclick: () => confirmSheet(evL(`${nm} — 아파서 조퇴: 근태 문제 없음으로 처리할까요? (생일 인센티브 등에 안 걸려요 · 급여는 실제 퇴근까지)`, `${nm} — left early sick: mark as no attendance problem? (not counted for the birthday incentive · pay still up to the actual clock-out)`), async () => { try { await db.excusePunch(p.id); render(); } catch (e) { toast(errMsg(e)); } }, { ask: true }) }, "🤒 " + evL("병가 조퇴 · 문제없음", "Sick · excused")) : null,
        p.mode === "sick" && p.status === "approved" ? h("span", { class: "pill paid" }, "🤒 " + evL("병가 조퇴 · 근태 문제 없음", "sick early-out · excused")) : null,
        h("button", { class: "btn sm", onclick: () => printLetter(p) }, "🖨 " + (isConf(p) ? t("lt_conf") : t("lt_ex"))),
        h("button", { class: "btn sm ghost", onclick: () => confirmSheet(t("rv_void") + "?", async () => { try { await db.decidePunch(p.id, "void"); render(); } catch (e) { toast(errMsg(e)); } }, { ask: true }) }, t("rv_void"))),
      h("div", { class: "muted", style: "font-size:13px" }, t("rsnPlan") + " " + (p.plan_shift && !/^(off|sil)$/.test(p.plan_shift) ? SHIFT_LABEL(p.plan_shift) : "—") + " · " + devText(p.plan_shift, p.dev_min)),
      h("div", { style: "margin-top:2px" }, "“" + (p.reason || "—") + "”"),
      p.other?.name ? h("div", { class: "muted", style: "font-size:13px" }, "👤 " + p.other.name + " · " + (p.other_ack_at ? (p.other_ok ? "✓ " + t("mnYes") : "✗ " + t("mnNo")) : t("p13_notAck"))) : null); };
  const pend = rows.filter(p => p.status === "pending"), done = rows.filter(p => p.status !== "pending");
  card.append(pend.length ? h("div", { class: "list" }, pend.map(line)) : h("p", { class: "muted" }, t("rv_none")));
  if (done.length) card.append(h("details", {}, h("summary", { class: "muted" }, t("rv_done") + ` (${done.length})`), h("div", { class: "list" }, done.map(line))));
  return card;
}
/* ================= 결석 알리기 (owner 2026-11-17) =================
   staff: scheduled day + reason → proof photo (sick / bereavement) = 확인서, owner approves → paid 1 day (not SIL, not unexcused)
          no proof (or personal) = 사유서 → unexcused absence (unpaid, monthly deducted, no MPV). Proof can be added later (7 days).
   payroll: applyAbsences marks the day excused / absent when there is no clock-in that day. */
const ABS_KIND = { sick: ["🤒", "병가", "Sick"], family: ["🕯", "경조사", "Bereavement / family"], personal: ["🙋", "개인 사유", "Personal reason"], paternity: ["🍼", "출산휴가", "Paternity leave"] };
const absKindL = k => (ABS_KIND[k] || ABS_KIND.personal)[0] + " " + evL((ABS_KIND[k] || ABS_KIND.personal)[1], (ABS_KIND[k] || ABS_KIND.personal)[2]);
const absIsConf = a => a.status === "pending" || a.status === "approved";
// owner 2026-11-18: sick / bereavement reported without proof → on hold for 7 days (proof can still be added);
// after the 7th day with no proof it is an unexcused absence automatically
const absHoldTo = a => addD(String(a.day), 7);
const absHold = a => a.status === "noted" && a.kind !== "personal" && a.kind !== "paternity" && today() <= absHoldTo(a);
// 🍼 paternity leave (owner 2026-12-27 · supabase/pr_paternity.sql): one request = rows with the same grp, the photos are on the first day's row
const isPat = a => a.kind === "paternity";
const patFold = rows => { const by = {}; const out = [];
  for (const a of rows || []) { if (!isPat(a) || !a.grp) { out.push(a); continue; }
    const g = by[a.grp]; if (g) g.push(a); else { by[a.grp] = [a]; out.push(by[a.grp]); } }
  return out.map(x => { if (!Array.isArray(x)) return x; const l = x.slice().sort((p, q) => String(p.day) < String(q.day) ? -1 : 1), withP = l.find(p => (p.proof || []).length || p.proof_n) || l[0];
    return { ...l[0], proof: withP.proof, proof_n: withP.proof_n, days: l.map(p => String(p.day)) }; }); };
const absDaysL = a => a.days?.length > 1 ? `${absDayL(a.days[0])} ~ ${absDayL(a.days[a.days.length - 1])} · ${evL(`근무일 ${a.days.length}일`, `${a.days.length} work days`)}` : absDayL(String(a.day));
const patStL = a => a.status === "approved" ? evL("승인 · 유급", "Approved · paid") : a.status === "pending" ? evL("사장님 확인 대기", "Waiting for the manager") : a.status === "rejected" ? evL("반려 · 무급 휴무", "Rejected · unpaid day off") : evL("서류 필요", "Documents needed");
const absStL = a => isPat(a) ? patStL(a) : absHold(a) ? evL(`⏳ 보류 · ${absDayL(absHoldTo(a))}까지 증빙 없으면 무단결근`, `⏳ On hold · unexcused if no proof by ${absDayL(absHoldTo(a))}`) : a.status === "approved" ? (absPaid(a) ? evL("확인서 승인 · 유급", "Approved · paid") : evL("확인서 승인 · 무급 · 근태 문제 없음", "Approved · unpaid · no attendance problem")) : a.status === "pending" ? evL("확인서 · 사장님 확인 대기", "Confirmation · waiting for the manager")
  : a.status === "rejected" ? evL("반려 · 무단결근", "Rejected · unexcused") : evL("사유서 · 무단결근", "Explanation · unexcused");
const absPill = a => h("span", { class: "pill " + (a.status === "approved" ? "paid" : a.status === "pending" || absHold(a) || (isPat(a) && a.status === "noted") ? "draft" : "late") }, absStL(a));
const absDayL = d => `${+d.slice(5, 7)}/${+d.slice(8)} (${t("dow")[new Date(d + "T00:00:00").getDay()]})`;
const absErr = e => ({ abs_range: evL("결석은 3일 전 ~ 7일 뒤 날짜만 알릴 수 있어요 (증빙은 7일 안에)", "Only from 3 days ago to 7 days ahead (proof within 7 days)"),
  abs_noshift: evL("그날은 스케줄이 없어요", "No shift scheduled that day"), abs_worked: evL("그날은 이미 출근 기록이 있어요", "You already clocked in that day"),
  abs_decided: evL("이미 처리된 결석이에요. 관리자에게 문의하세요.", "Already decided. Please ask the manager."), abs_locked: evL("그 기간 급여가 이미 확정됐어요. 관리자에게 문의하세요.", "That payroll is already final. Please ask the manager."),
  need_cert: evL("진단서에 적힌 기간(부터~까지)을 넣어 주세요", "Enter the period written on the medical certificate (from – to)"), cert_day: evL("결석한 날이 진단서 기간 안에 없어요", "The day of absence is not inside the period on the certificate"),
  pat_exists: evL("이미 신청한 출산휴가가 있어요. 서류 사진을 올려 주세요.", "You already have a paternity leave request. Please add the document photos."), pat_range: evL("날짜를 확인해 주세요 (7일 전 ~ 60일 뒤 시작, 최대 14일 기간)", "Please check the dates (start from 7 days ago to 60 days ahead, up to a 14-day period)"),
  pat_max: evL("출산휴가는 근무일 7일까지예요. 기간을 줄여 주세요.", "Paternity leave is up to 7 work days. Please shorten the period."),
  bad_proof: evL("사진을 다시 올려 주세요 (최대 3장)", "Please attach the photo again (up to 3)"), need_sig: t("adv_needSig") })[e] || pinErr(e, "noData");
// sick leave from 2027 (owner 2026-12-22): the certificate must say "from 00 to 00 (N days)" — staff type that period, server checks the day is inside
const certNeed = a => a.kind === "sick" && String(a.day) >= LEAVE2027;
const certDays = (f, to) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(f + "T00:00:00Z")) / 864e5) + 1;
const certL = a => a.cert_from && a.cert_to ? evL(`진단서 ${absDayL(String(a.cert_from))}부터 ${absDayL(String(a.cert_to))}까지 (${certDays(a.cert_from, a.cert_to)}일)`,
  `Certificate: from ${absDayL(String(a.cert_from))} to ${absDayL(String(a.cert_to))} (${certDays(a.cert_from, a.cert_to)} day(s))`) : "";
// photo → JPEG data URL, longest side ≤ 1400px, under ~850 KB
async function absShrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    let max = 1400, q = 0.72, out = "";
    for (let k = 0; k < 6; k++) {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL("image/jpeg", q); if (out.length < 850000) return out;
      max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.08);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
function absPhotoPicker(photos, onChange) {
  const box = h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" });
  const input = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none", onchange: async e => {
    const files = [...e.target.files].slice(0, 3 - photos.length); e.target.value = "";
    for (const f of files) { try { photos.push(await absShrink(f)); } catch { toast(evL("사진을 읽을 수 없어요", "Could not read the photo")); } }
    draw(); onChange(); } });
  const draw = () => { box.innerHTML = "";
    photos.forEach((p, i) => box.append(h("div", { style: "position:relative" }, h("img", { src: p, style: "width:84px;height:84px;object-fit:cover;border-radius:6px;border:1px solid var(--line)" }),
      h("button", { class: "btn sm", type: "button", style: "position:absolute;top:-6px;right:-6px;padding:0 7px", onclick: () => { photos.splice(i, 1); draw(); onChange(); } }, "✕"))));
    if (photos.length < 3) box.append(h("button", { class: "btn", type: "button", id: "abs-photo", style: "height:84px", onclick: () => input.click() }, "📷 " + evL("증빙 사진", "Proof photo"))); };
  draw(); return h("div", {}, input, box);
}
async function loadMyAbs() { try { const r = await db.empAbsences(EMP.no, EMP.pin); EMP.abs = r.ok ? r.rows || [] : []; EMP.sickUsed = r.ok && r.sick_used != null ? +r.sick_used : null; } catch { EMP.abs = EMP.abs || []; } return EMP.abs; }
function myAbsCard(v, emp) {
  const card = h("div", { class: "card", id: "my-abs" });
  const draw = () => { card.innerHTML = ""; const rows = patFold(EMP.abs || []); const td = today();
    card.append(h("div", { class: "row" }, h("h2", {}, "🤒 " + evL("결석", "Absence")), h("span", { class: "sp" }),
        h("button", { class: "btn", type: "button", id: "pat-btn", onclick: () => patSheet(rows.find(a => isPat(a) && a.status !== "approved" && a.days[0] >= addD(td, -60)), draw) }, "🍼 " + evL("출산휴가", "Paternity leave")),
        h("button", { class: "btn primary", type: "button", id: "abs-btn", onclick: () => absSheet(v, null, draw) }, evL("결석 알리기", "Report absence"))),
      h("small", { class: "muted" }, td >= LEAVE2027 ? evL("병가(연 5일 · 병원 진단서)·경조사(사촌까지 가족 사망·결혼 · 당일 1일 · 사망진단서·청첩장)는 증빙을 올리면 확인서 → 사장님이 확인하면 무급이지만 근태 문제 없음 (개근휴가 유지). 병가 6일째부터는 무단결근. 증빙이 없으면 7일 동안 보류 — 7일 안에 증빙을 올리면 확인서, 안 올리면 자동으로 무단결근.",
        "Sick (5 days a year · medical certificate) or bereavement / family (up to cousins: death or wedding · the day itself only · death certificate / invitation): attach proof → confirmation; once the manager approves it is unpaid but no attendance problem (monthly paid vacation kept). From the 6th sick day it is an unexcused absence. No proof → on hold for 7 days; add proof within 7 days, otherwise unexcused automatically.")
        : evL("🤒 병가는 무급이에요 (12/1부터). 진단서 사진을 올리면 확인서 → 사장님이 확인하면 근태 문제 없음 (개근휴가 유지). 무단결근과 다른 건 근태 문제가 없다는 것뿐, 급여는 둘 다 없어요. 경조사는 증빙(부고 등)을 올리고 사장님이 확인하면 유급 1일 (2026년까지). 증빙이 없으면 7일 동안 보류 — 결석일부터 7일 안에 증빙을 올리면 확인서, 안 올리면 자동으로 무단결근 (그 달 개근휴가 없음). 📢 2027년 1월 1일부터: 경조사도 무급 (근태 문제 없음), 병가 연 5일까지, 진단서에 '00부터 00까지 (ㅇ일)' 문구 필수.",
        "🤒 Sick leave is unpaid (from Dec 1). Attach a medical certificate photo → confirmation; once the manager approves it is not an attendance problem (monthly paid vacation kept). The only difference from an unexcused absence is the attendance record — neither one is paid. Bereavement: attach proof (death notice…) → paid 1 day once the manager approves (until 2026). No proof → on hold for 7 days; add proof within 7 days, otherwise unexcused automatically (no monthly paid vacation that month). 📢 From January 1, 2027: bereavement is unpaid too (no attendance problem), sick leave up to 5 days a year, and the certificate must say 'from __ to __ (_ days)'.")),
      td >= LEAVE2027 ? h("p", { id: "my-sick", style: "margin:8px 0 0;font-weight:700" }, EMP.sickUsed != null ? evL(`🤒 ${td.slice(0, 4)}년 병가: 5일 중 ${Math.max(0, 5 - EMP.sickUsed)}일 남음`, `🤒 Sick leave ${td.slice(0, 4)}: ${Math.max(0, 5 - EMP.sickUsed)} of 5 days left`) : "",
        h("small", { class: "muted", style: "display:block;font-weight:400" }, evL("진단서에 '00부터 00까지 (ㅇ일)' 문구가 꼭 있어야 해요. 남은 병가는 12월 31일에 없어져요.", "The certificate must say 'from __ to __ (_ days)'. Unused sick days expire on December 31."))) : "",
      rows.length ? h("div", { class: "list", style: "margin-top:8px" }, rows.slice(0, 8).map(a => h("div", { class: "item", style: "display:block" },
        h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("b", {}, absDaysL(a)), h("span", {}, absKindL(a.kind)), absPill(a), h("span", { class: "sp" }),
          isPat(a) && a.status !== "approved" ? h("button", { class: "btn sm primary", type: "button", onclick: () => patSheet(a, draw) }, "📷 " + evL("서류 올리기", "Add documents")) : null,
          a.status === "noted" && a.kind !== "personal" && !isPat(a) && a.day >= addD(td, -7) ? h("button", { class: "btn sm primary", type: "button", onclick: () => absSheet(v, a, draw) }, "📷 " + evL("증빙 올리기", "Add proof")) : null,
          !isPat(a) && a.day >= td && (a.status === "noted" || a.status === "pending") ? h("button", { class: "btn sm ghost", type: "button", onclick: () => confirmSheet(evL("결석 알림을 취소할까요?", "Cancel this absence?"), async () => {
            try { const r = await db.empAbsenceCancel(EMP.no, EMP.pin, a.id); if (!r.ok) throw new Error(absErr(r.err)); await loadMyAbs(); draw(); } catch (e) { toast(errMsg(e)); } }, { ask: true }) }, evL("취소", "Cancel")) : null,
          h("button", { class: "btn sm", type: "button", onclick: () => docSheet(absDoc(a, emp, v.signature), absDocName(a, emp)) }, "🖨 " + (isPat(a) ? evL("출산휴가서", "Leave form") : absIsConf(a) ? t("lt_conf") : t("lt_ex")))),
        a.decided_note ? h("div", { class: "muted", style: "font-size:13px" }, "💬 " + a.decided_note) : null))) : ""); };
  if (EMP.abs) draw(); else { draw(); loadMyAbs().then(draw); }
  return card;
}
// 🍼 paternity leave: new request (cur = undefined) or add the documents to an existing one
function patSheet(cur, done) {
  const st = { from: cur ? cur.days[0] : today(), to: cur ? cur.days[cur.days.length - 1] : addD(today(), 6), photos: [] };
  const inp = (k, id) => h("input", { type: "date", id, value: st[k], disabled: !!cur, style: "flex:1;min-width:130px", onchange: e => { st[k] = e.target.value; } });
  const note = h("textarea", { rows: 2, maxlength: 200, placeholder: evL("메모 (선택)", "Note (optional)"), style: "width:100%;margin-top:10px" });
  const send = () => {
    if (cur && !st.photos.length) return toast(evL("사진을 올려 주세요", "Attach a photo"));
    if (!st.from || !st.to || st.to < st.from) return toast(absErr("pat_range"));
    confirmSheet(st.photos.length ? evL("서류와 함께 보낼까요? 사장님이 승인하면 유급이에요.", "Send with your documents? It is paid once the manager approves.") : evL("서류 없이 먼저 보낼까요? 나중에 여기서 서류를 올려 주세요.", "Send without documents for now? Please add them here later."), async () => {
      try { const r = await db.empPaternity(EMP.no, EMP.pin, st.from, st.to, cur ? null : note.value, st.photos); if (!r.ok) throw new Error(absErr(r.err));
        close(); toast(r.status === "pending" ? evL("보냈어요 · 사장님 확인 대기", "Sent · waiting for the manager") : evL("보냈어요 · 서류를 꼭 올려 주세요", "Sent · please add your documents")); await loadMyAbs(); done && done(); } catch (e) { toast(errMsg(e)); } }, { ask: true }); };
  const close = sheet([h("h3", {}, "🍼 " + (cur ? evL("출산휴가 서류 올리기", "Paternity leave documents") : evL("출산휴가 신청", "Paternity leave request"))),
    h("p", { class: "muted", style: "margin:0 0 10px;font-size:14px" }, evL("결혼한 남자 직원이 아내의 출산(유산 포함) 때 쓰는 유급 휴가예요. 근무일 7일까지, 네 번째 출산까지예요.", "Paid leave for married male staff when their wife gives birth (or has a miscarriage). Up to 7 work days, for the first 4 deliveries.")),
    h("p", { class: "muted", id: "pat-unmarried", style: "margin:0 0 10px;font-size:14px" }, evL("법적으로 결혼한 직원만 신청할 수 있고, 출산 후 60일 안에 써야 해요. 결혼하지 않았다면 여기서 신청하지 말고 사장님께 메시지해 주세요: ① 출산 증빙이 있으면 무급휴무 최대 7일 ② 아기 엄마가 SSS 출산휴가 중 최대 7일을 나눠 주는 방법 (직접 SSS에 알아보고 엄마의 서면 통지와 SSS 서류를 가져와 주세요).", "Only for legally married staff, and must be used within 60 days after the birth. Not married? Do not send this form. Message the manager instead: ① up to 7 days unpaid leave with proof of birth, or ② up to 7 days shared from the mother's SSS maternity leave (ask SSS yourself, then bring her written notice and the SSS documents).")),
    h("label", { style: "font-weight:700" }, evL("첫날 ~ 마지막 날", "First day – last day")),
    h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin:6px 0 12px" }, inp("from", "pat-from"), h("span", {}, "~"), inp("to", "pat-to")),
    h("label", { style: "font-weight:700" }, evL("서류 사진 (최대 3장)", "Document photos (up to 3)")),
    h("small", { class: "muted", style: "display:block" }, evL("① 혼인증명서 ② 출산 증빙 (진단서 또는 아기 출생증명서) — 두 가지를 같이 올려 주세요.", "① Marriage certificate ② Proof of delivery (medical certificate or the baby's birth certificate) — please add both together.")),
    absPhotoPicker(st.photos, () => { }), cur ? null : note,
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")), h("button", { class: "btn primary", type: "button", id: "pat-send", onclick: send }, evL("보내기", "Send")))]);
}
// new absence (cur = null) or add proof to an existing one
function absSheet(v, cur, done) {
  const td = today(); const taken = new Set((EMP.abs || []).map(a => String(a.day)));
  const days = cur ? [String(cur.day)] : (v.schedule || []).filter(r => r.day >= addD(td, -3) && r.day <= addD(td, 7) && r.shift && !/^(off|sil)$/.test(r.shift) && !taken.has(String(r.day)))
    .map(r => String(r.day)).sort();
  const shOf = d => (v.schedule || []).find(r => String(r.day) === d)?.shift;
  const st = { day: cur ? String(cur.day) : (days.includes(td) ? td : days[0] || null), kind: cur ? cur.kind : null, photos: [], certFrom: "", certTo: "" };
  const body = h("div");
  const chip = (on, label, fn, id) => h("button", { class: "btn" + (on ? " primary" : ""), type: "button", id, onclick: fn }, label);
  const note = h("textarea", { rows: 2, maxlength: 200, placeholder: evL("메모 (선택)", "Note (optional)"), style: "width:100%" });
  const result = h("div", { style: "margin-top:10px;padding:10px;border-radius:8px;font-weight:700" });
  let certBox = null;
  const certFields = () => { const n = h("b", { id: "abs-cert-n" });
    const upd = () => { n.textContent = st.certFrom && st.certTo && st.certTo >= st.certFrom ? evL(`→ ${certDays(st.certFrom, st.certTo)}일`, `→ ${certDays(st.certFrom, st.certTo)} day(s)`) : ""; };
    const f = (k, id) => h("input", { type: "date", id, value: st[k], style: "flex:1;min-width:130px", onchange: e => { st[k] = e.target.value; upd(); } });
    const el = h("div", { id: "abs-cert", hidden: !st.photos.length, style: "margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:8px" },
      h("label", { style: "font-weight:700" }, evL("진단서에 적힌 기간", "Period written on the certificate")),
      h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center" }, f("certFrom", "abs-cert-from"), h("span", {}, evL("부터", "to")), f("certTo", "abs-cert-to"), evL("까지", "") ? h("span", {}, evL("까지", "")) : null, n),
      h("small", { class: "muted", style: "display:block;margin-top:4px" }, evL("진단서에 기간이 없으면 병원에서 적어 달라고 한 다음 올려 주세요. 기간이 없으면 반려돼요.", "If the certificate has no period, ask the clinic to write it first. Without it, it will be rejected.")));
    upd(); return el; };
  const showResult = () => { const conf = st.kind && st.kind !== "personal" && st.photos.length > 0;
    result.style.background = conf ? "#e8f7ec" : "#fdecec"; result.style.color = conf ? "#11632b" : "#8a1c1c";
    result.textContent = !st.kind ? "" : conf ? "✅ " + (absPaid(st) ? evL("확인서 → 사장님이 확인하면 유급 1일 (SIL 안 씀)", "Confirmation → paid 1 day once the manager approves (SIL not used)") : evL("확인서 → 사장님이 확인하면 근태 문제 없음 (무급 · SIL 안 씀)", "Confirmation → no attendance problem once the manager approves (unpaid · SIL not used)"))
      : st.kind !== "personal" ? "⏳ " + evL("증빙 없음 → 7일 보류: 7일 안에 증빙을 올리면 확인서, 안 올리면 무단결근 (무급, 그 달 개근휴가 없음)", "No proof → on hold for 7 days: add proof within 7 days for a confirmation, otherwise unexcused absence (unpaid, no monthly paid vacation)")
      : "⚠️ " + evL("사유서 → 무단결근: 그날 무급, 그 달 개근휴가 없음", "Explanation letter → unexcused absence: unpaid, no monthly paid vacation that month");
    result.hidden = !st.kind; };
  const draw = () => { body.innerHTML = "";
    if (!days.length) { body.append(h("p", { class: "muted" }, evL("3일 전 ~ 7일 뒤 중 알릴 수 있는 근무일이 없어요.", "No scheduled work day from 3 days ago to 7 days ahead."))); return; }
    body.append(h("label", { style: "font-weight:700" }, evL("어느 날?", "Which day?")),
      h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin:6px 0 12px" }, days.map(d => chip(st.day === d, `${absDayL(d)} · ${SHIFT_LABEL(shOf(d) || cur?.plan_shift || "")}`, () => { if (!cur) { st.day = d; draw(); } }))),
      h("label", { style: "font-weight:700" }, evL("이유", "Reason")),
      h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin:6px 0 12px" }, Object.keys(ABS_KIND).filter(k => k !== "paternity" && (!cur || k !== "personal")).map(k => chip(st.kind === k, absKindL(k), () => { st.kind = k; if (k === "personal") st.photos.length = 0; draw(); }, "abs-k-" + k))),
      st.kind && st.kind !== "personal" ? h("div", {}, h("label", { style: "font-weight:700" }, evL("증빙 사진 (최대 3장)", "Proof photo (up to 3)")),
        h("small", { class: "muted", style: "display:block" }, st.kind === "sick" ? (absPaid(st) ? evL("진단서·처방전·병원 영수증 등", "Medical certificate, prescription, hospital receipt…") : certNeed(st) ? evL("병원 진단서 (연 5일까지) · '00부터 00까지 (ㅇ일)' 문구가 꼭 있어야 해요", "Medical certificate from the doctor (up to 5 days a year) · it must say 'from __ to __ (_ days)'") : evL("병원 진단서 (연 5일까지)", "Medical certificate from the doctor (up to 5 days a year)")) : (absPaid(st) ? evL("부고·사망진단서·청첩장 등", "Death notice / certificate, invitation…") : evL("사촌까지 가족 · 사망진단서 또는 청첩장 · 당일 1일만", "Family up to cousins · death certificate or wedding invitation · the day itself only"))),
        absPhotoPicker(st.photos, () => { showResult(); if (certBox) certBox.hidden = !st.photos.length; }), certBox = certNeed(st) ? certFields() : null) : null,
      cur ? null : h("div", { style: "margin-top:10px" }, note), result);
    showResult(); };
  draw();
  const send = async () => {
    if (!st.day) return toast(evL("날짜를 골라 주세요", "Pick the day")); if (!st.kind) return toast(evL("이유를 골라 주세요", "Pick the reason"));
    if (cur && !st.photos.length) return toast(evL("사진을 올려 주세요", "Attach a photo"));
    const conf = st.kind !== "personal" && st.photos.length > 0, cert = conf && certNeed(st);
    if (cert && !(st.certFrom && st.certTo && st.certTo >= st.certFrom)) return toast(absErr("need_cert"));
    if (cert && (st.day < st.certFrom || st.day > st.certTo)) return toast(absErr("cert_day"));
    confirmSheet(`${absDayL(st.day)} · ${absKindL(st.kind)} — ` + (conf ? (absPaid(st) ? evL("확인서로 보낼까요? 사장님 확인 후 유급이에요.", "Send as a confirmation? Paid after the manager approves.") : evL("확인서로 보낼까요? 사장님이 확인하면 근태 문제 없음 (무급)이에요.", "Send as a confirmation? Once the manager approves: no attendance problem (unpaid)."))
      : st.kind !== "personal" ? evL("증빙 없이 보낼까요? 7일 동안 보류되고, 그 안에 증빙을 안 올리면 무단결근이 돼요.", "Send without proof? It is on hold for 7 days; without proof by then it becomes an unexcused absence.")
      : evL("증빙 없이 보낼까요? 무단결근(사유서)으로 처리돼요.", "Send without proof? It is recorded as an unexcused absence (explanation letter).")), async () => {
      try { const r = await db.empAbsence(EMP.no, EMP.pin, st.day, st.kind, cur ? null : note.value, conf ? st.photos : [], cert ? st.certFrom : null, cert ? st.certTo : null); if (!r.ok) throw new Error(absErr(r.err));
        close(); toast(r.status === "pending" ? evL("보냈어요 · 사장님 확인 대기", "Sent · waiting for the manager") : evL("보냈어요 · 사유서", "Sent · explanation letter"));
        await loadMyAbs(); done && done(); } catch (e) { toast(errMsg(e)); } }, { ask: true }); };
  const close = sheet([h("h3", {}, cur ? "📷 " + evL("증빙 올리기", "Add proof") : "🤒 " + evL("결석 알리기", "Report absence")), body,
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")),
      days.length ? h("button", { class: "btn primary", type: "button", id: "abs-send", onclick: send }, evL("보내기", "Send")) : null)]);
}
const absDocName = (a, e) => `${absIsConf(a) ? "Confirmation" : "Explanation letter"} (absence) - ${e?.info?.full_name || e?.name || ""} - ${a.day}`;
function absDoc(a, e, sig) {
  e = e || {}; const name = e.info?.full_name || e.name || "";
  const row = (x, y) => h("tr", {}, h("th", { style: "text-align:left;width:38%;padding:6px;border:1px solid #999;background:#f3f3f3" }, x), h("td", { style: "padding:6px;border:1px solid #999" }, y));
  const kindEn = { sick: "Sick leave", family: "Bereavement / family emergency", personal: "Personal reason", paternity: "Paternity leave (RA 8187)" }[a.kind] || "";
  const conf = absIsConf(a) || isPat(a); const dL = d => new Date(d + "T00:00:00").toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, isPat(a) ? "PATERNITY LEAVE / 출산휴가" : conf ? "CONFIRMATION OF ABSENCE / 확인서" : "EXPLANATION LETTER — ABSENCE / 사유서"), h("div", { style: "text-align:center;margin-bottom:16px" }, "Paltong"),
    h("table", { style: "width:100%;border-collapse:collapse;font-size:14px" },
      row("Employee name", name), row("Position", e.position || ""),
      row(a.days?.length > 1 ? `Work days on leave (${a.days.length})` : "Date of absence", (a.days || [String(a.day)]).map(dL).join(" · ")),
      isPat(a) ? null : row("Scheduled shift", a.plan_shift ? SHIFT_LABEL(a.plan_shift) : "—"), row("Reason", kindEn),
      row("Proof attached", (a.proof_n ?? (a.proof || []).length) ? `${a.proof_n ?? a.proof.length} photo(s)${a.proof_at ? " · " + fmtD(a.proof_at) : ""}` : "None"),
      a.cert_from && a.cert_to ? row("Medical certificate", `From ${a.cert_from} to ${a.cert_to} (${certDays(a.cert_from, a.cert_to)} day(s))`) : null,
      row("Status", isPat(a) ? { approved: "Approved — paid leave", pending: "Waiting for approval", rejected: "Rejected — unpaid day off" }[a.status] || "Documents needed" : a.status === "approved" ? (absPaid(a) ? "Approved — excused absence, paid 1 day" : "Approved — excused absence, unpaid (no attendance problem)") : a.status === "pending" ? "Waiting for approval" : a.status === "rejected" ? "Rejected — unexcused absence" : "Noted — unexcused absence (no proof)")),
    h("h3", { style: "margin:18px 0 6px" }, "Note / 메모"), h("div", { style: "border:1px solid #999;min-height:70px;padding:10px;white-space:pre-wrap;font-size:14px" }, [a.note, a.decided_note ? "Manager: " + a.decided_note : ""].filter(Boolean).join("\n")),
    h("p", { style: "font-size:13px;margin:14px 0 0" }, isPat(a) ? "I request paternity leave on the work days above for the delivery (or miscarriage) of my legal wife, with whom I live. I understand it is paid only after the manager approves my marriage certificate and proof of delivery."
      : conf
      ? (absPaid(a) ? "I was absent on the date above for the reason stated and I attached proof. I understand the day is paid as an excused absence only if the manager approves the proof; otherwise it is an unexcused absence."
        : "I was absent on the date above for the reason stated and I attached proof. I understand the day is unpaid, and it is an excused absence (no attendance problem) only if the manager approves the proof; otherwise it is an unexcused absence.")
      : "I confirm that I was absent on the date above without proof. I understand this is an unexcused absence: the day is not paid (monthly salary: deducted) and I do not earn the monthly paid vacation (Contract §3.2) for that month."),
    h("div", { style: "display:flex;gap:40px;margin-top:36px" }, sigLine("Employee signature / Date", sig, fmtD(a.created_at)),
      sigLine("Manager signature" + (mgrName() ? " / " + mgrName() : "") + " / Date", a.status === "approved" || a.status === "rejected" ? mgrSig() : null, a.decided_at ? fmtD(a.decided_at) : "")));
}
// payroll: absence days with no clock-in → excused (approved) / absent (everything else, incl. waiting)
// from 2027-01-01 (owner 12/6): approved sick / bereavement is UNPAID but not an attendance problem; the 6th approved sick day of a year is turned into an unexcused absence by the DB (pr_leave_2027.sql)
const LEAVE2027 = "2027-01-01";
// owner 2026-12-08: sick leave is ALWAYS unpaid from the 2026-12-01 payroll on (paid sick days before that are not taken back);
// the only difference from an unexcused absence is that an approved sick day is not an attendance problem. Bereavement stays paid until 2027.
const SICK_UNPAID = "2026-12-01";
const absPaid = a => isPat(a) || String(a.day) < (a.kind === "sick" ? SICK_UNPAID : LEAVE2027);
function applyAbsences(days, list) {
  const by = Object.fromEntries((list || []).map(a => [String(a.day), a]));
  for (const d of days || []) { const a = by[d.date]; delete d.abs;
    if (!a || d.prevPaid || d.card || d.sepPay) continue;
    if (isPat(a)) { d.shift = ""; d.ot = null; d.type = a.status === "approved" ? "excused" : "off"; delete d.absHold; if (a.status === "approved" || a.status === "pending") d.abs = a.status; continue; }   // paternity: never an unexcused absence
    d.shift = ""; d.ot = null; d.type = a.status === "approved" ? (absPaid(a) ? "excused" : "excusedUnpaid") : "absent"; d.abs = a.status; if (absHold(a)) d.absHold = absHoldTo(a); else delete d.absHold; }
  return days;
}
const absTag = d => d.abs === "noted" && d.absHold && today() <= d.absHold ? "⏳ " + evL(`결석 · 보류 (${absDayL(d.absHold)}까지 증빙)`, `absent · on hold (proof by ${absDayL(d.absHold)})`) : d.abs === "approved" ? "🤒 " + evL("결석 · 확인서 승인", "absent · approved") : d.abs === "pending" ? "⏳ " + evL("결석 · 확인 대기", "absent · waiting") : d.abs ? "🚫 " + evL("무단결근", "unexcused") : "";
/* ---- owner: absences with proof → approve / reject ---- */
async function absenceCard() {
  const card = h("div", { class: "card", id: "abs-review" }, h("h2", {}, "🤒 " + evL("결석 확인", "Absences")),
    h("small", { class: "muted" }, evL("2027년부터: 승인해도 무급 · 근태 문제 없음, 병가는 연 5일까지 (6일째는 승인해도 자동 무단결근) · 진단서에 '00부터 00까지 (ㅇ일)' 문구 필수, 경조사는 당일 1일만. 병가는 12/1부터 무급: 승인 = 무급이지만 근태 문제 없음 (개근휴가 유지). 증빙 있는 경조사 = 확인서 → 승인하면 유급 1일 (2026년까지 · SIL 안 씀, 개근휴가 유지). 반려하면 무단결근. 증빙 없는 병가·경조사는 7일 보류 → 그 안에 증빙이 없으면 자동 무단결근 (개인 사유는 바로 무단결근). 급여 화면에 자동 반영돼요.",
      "From 2027: approved = unpaid but no attendance problem; sick leave up to 5 days a year (the 6th becomes unexcused automatically even if approved); bereavement / family the day itself only. Sick leave is unpaid from Dec 1: approve = unpaid but no attendance problem (monthly paid vacation kept). Bereavement with proof = confirmation → approve = paid 1 day (until 2026 · no SIL, keeps the monthly paid vacation). Reject = unexcused. Sick / bereavement without proof = on hold for 7 days, then unexcused automatically if no proof (personal reason = unexcused right away). Payroll picks it up automatically.")));
  let rows = []; try { rows = patFold(await db.listAbsences({ from: addD(today(), -60), withProof: true })); } catch (e) { card.append(h("p", { class: "muted" }, errMsg(e))); return card; }
  const big = src => sheet([h("img", { src, style: "width:100%;height:auto;border-radius:6px" }), h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => document.getElementById("sheetRoot").innerHTML = "" }, t("close")))]);
  const decide = (a, ok) => { const memo = h("input", { type: "text", maxlength: 200, placeholder: evL("메모 (선택)", "Note (optional)"), style: "width:100%" });
    const chk = ok && (certNeed(a) || isPat(a)) ? h("input", { type: "checkbox", id: "abs-cert-ok", style: "width:20px;height:20px" }) : null;
    const close = sheet([h("h3", {}, `${a.employees?.name} · ${absDaysL(a)} — ` + (isPat(a) ? (ok ? evL("출산휴가 승인 (유급)", "Approve paternity leave (paid)") : evL("반려 (무급 휴무)", "Reject (unpaid day off)")) : ok ? (absPaid(a) ? evL("승인 (유급 1일)", "Approve (paid 1 day)") : evL("승인 (무급 · 근태 문제 없음)", "Approve (unpaid · no attendance problem)")) : evL("반려 (무단결근)", "Reject (unexcused)"))), chk ? h("label", { style: "display:flex;gap:8px;align-items:center;margin:0 0 10px;font-weight:700" }, chk,
        h("span", {}, isPat(a) ? evL("혼인증명서와 출산 증빙을 모두 확인했어요", "I checked both the marriage certificate and the proof of delivery") : evL(`진단서 사진에 '부터 ~ 까지 (ㅇ일)' 문구가 있고 기간이 맞아요${certL(a) ? " — " + certL(a) : ""}`, `The certificate photo says 'from … to … (N days)' and the period matches${certL(a) ? " — " + certL(a) : ""}`))) : null, memo,
      h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")),
        h("button", { class: "btn " + (ok ? "primary" : "danger"), type: "button", onclick: async () => { if (chk && !chk.checked) return toast(isPat(a) ? evL("서류를 확인하고 체크해 주세요", "Check the documents first") : evL("진단서 기간 문구를 확인하고 체크해 주세요", "Check the period on the certificate first")); try { const r = await db.absenceDecide(a.id, ok, memo.value); if (!r.ok) throw new Error(t("noData")); close(); if (r.late) toast("⚠️ " + evL("이미 확정된 급여 기간이 있어요. 일급 직원이면 다음 급여에 소급으로 넣어 주세요.", "Part of this is in a payroll that is already final. For daily-paid staff, add it as retro pay in the next payroll.")); if (ok && r.status === "rejected") toast("⚠️ " + (r.why === "sick_cap" ? evL("병가 연 5일을 넘어서 무단결근으로 처리됐어요", "Over 5 sick days this year → unexcused absence") : evL("경조사는 당일 1일만이라 무단결근으로 처리됐어요", "Bereavement / family is 1 day only → unexcused absence"))); render(); } catch (e) { toast(errMsg(e)); } } }, ok ? evL("승인", "Approve") : evL("반려", "Reject")))]); };
  const line = a => h("div", { class: "item", style: "display:block" },
    h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("b", {}, a.employees?.name || "?"), h("span", {}, absDaysL(a) + (a.plan_shift && !isPat(a) ? " · " + SHIFT_LABEL(a.plan_shift) : "")), h("span", {}, absKindL(a.kind)), absPill(a), h("span", { class: "sp" }),
      (a.proof || []).length && a.status !== "approved" ? h("button", { class: "btn sm primary", type: "button", onclick: () => decide(a, true) }, evL("승인", "Approve")) : null,
      (a.proof || []).length && a.status !== "rejected" ? h("button", { class: "btn sm", type: "button", onclick: () => decide(a, false) }, evL("반려", "Reject")) : null,
      h("button", { class: "btn sm", type: "button", onclick: () => docSheet(absDoc(a, a.employees, sigOf(a.employee_id)), absDocName(a, a.employees)) }, "🖨 " + (isPat(a) ? evL("출산휴가서", "Leave form") : absIsConf(a) ? t("lt_conf") : t("lt_ex")))),
    (a.proof || []).length ? h("div", { class: "row", style: "gap:6px;margin-top:6px" }, a.proof.map(p => h("img", { src: p, style: "width:72px;height:72px;object-fit:cover;border-radius:6px;border:1px solid var(--line);cursor:pointer", onclick: () => big(p) }))) : null,
    certNeed(a) && (a.proof || []).length ? h("div", { style: "font-size:13px;font-weight:700;margin-top:4px" + (certL(a) ? "" : ";color:var(--bad)") }, certL(a) ? "📄 " + certL(a) : "⚠️ " + evL("진단서 기간 없음", "No period from the certificate")) : null,
    a.note || a.decided_note ? h("div", { class: "muted", style: "font-size:13px" }, [a.note ? "“" + a.note + "”" : "", a.decided_note ? "💬 " + a.decided_note : ""].filter(Boolean).join(" · ")) : null);
  const open = a => a.status === "pending" || absHold(a) || (isPat(a) && a.status === "noted");
  const pend = rows.filter(open), done = rows.filter(a => !open(a));
  if (pend.length) card.style.border = "2px solid var(--gold)";
  card.append(pend.length ? h("div", { class: "list" }, pend.map(line)) : h("p", { class: "muted" }, evL("확인할 결석이 없어요", "No absences to check")));
  if (done.length) card.append(h("details", {}, h("summary", { class: "muted" }, evL("최근 결석", "Recent absences") + ` (${done.length})`), h("div", { class: "list" }, done.map(line))));
  return card;
}
/* ---- ⚠️ warnings (owner 2026-11-21) — 「징계 규정 및 경고 통지서」 11/17:
   service + cashbook counted together (from 2026-09-01, yearly), tardiness / unauthorized absence each on their own (from 2026-11-18, yearly).
   1 written warning · 2 written explanation · 3 disciplinary action · 4 suspension / schedule cut up to 7 days · 5+ damages / termination.
   Owner registers → staff sees it on app open, confirms with their saved signature and may explain in writing within 5 days → print. ---- */
const WARN_CAT = { service: ["응대", "Customer service"], cashbook: ["캐시북", "Cash book"], late: ["지각", "Tardiness"], absent: ["무단결석", "Unauthorized absence"] };
const WARN_STEP = [null, ["서면 경고", "Written warning"], ["사유서 제출", "Written explanation required"], ["징계", "Disciplinary action"],
  ["정직 또는 스케줄 차감 (최대 7일)", "Suspension or schedule reduction (up to 7 days)"], ["손해배상 청구 또는 해고 절차", "Claim for damages or termination proceedings"]];
const warnCatL = c => evL(...(WARN_CAT[c] || ["?", "?"]));
const warnCatEn = c => (WARN_CAT[c] || ["", ""])[1];
const warnGrp = c => c === "service" || c === "cashbook" ? "svc" : c;
const warnGrpL = g => g === "svc" ? evL("응대·캐시북", "Service & cash book") : warnCatL(g);
const ordEn = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const warnStepL = n => n ? evL(`${n}회 · ${WARN_STEP[Math.min(n, 5)][0]}`, `${ordEn(n)} · ${WARN_STEP[Math.min(n, 5)][1]}`) : evL("참고 (횟수 제외)", "Reference (not counted)");
const warnActL = w => w.step ? evL(`${w.step}회 · `, `${ordEn(w.step)} · `) + (w.action || WARN_STEP[Math.min(w.step, 5)][lang === "ko" ? 0 : 1]) : warnStepL(null) + (w.action ? " · " + w.action : "");
const warnStepEn = n => n ? `${ordEn(n)} violation — ${WARN_STEP[Math.min(n, 5)][1]}` : "For reference only (not counted)";
const isIR = w => w.kind === "ir";
const warnTagL = w => isIR(w) ? "📝 " + evL("IR 요청 (경고 아님)", "IR request (not a warning)") : warnStepL(w.step);
const warnLate = w => !w.explain && new Date(w.explain_by) < new Date();
// no explanation / IR by the deadline → recorded as "explanation waived" (owner 11/24)
const warnByD = w => absDayL(String(w.explain_by || new Date(new Date(w.issued_at).getTime() + 5 * 864e5).toISOString()).slice(0, 10));
const warnWaivedL = w => evL(`해명 포기 (${warnByD(w)} 기한 내 미제출)`, `Explanation waived (none by ${warnByD(w)})`);
const warnWaivedEn = w => `No ${isIR(w) ? "report" : "explanation"} was received by the deadline (${new Date(w.explain_by || new Date(new Date(w.issued_at).getTime() + 5 * 864e5)).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric" })}). The employee is deemed to have waived the right to explain. / 기한 내 해명 없음 — 해명 포기`;
// must be done before using the app (owner 11/23: "나중에" was pressed by everyone) — unsigned warning, or IR still writable
const warnMust = w => !w.ack_at && !w.refused_at && w.status !== "void" && !(isIR(w) && warnLate(w));
// IR no longer blocks the app or clocking (owner 2026-12-14: IRs can be long) — only unsigned warnings do
const irOpenNote = () => h("div", { style: "font-weight:700;color:var(--bad);margin:4px 0" }, evL("⚠️ 제출할 때까지 앱을 열 때마다 다시 떠요. 출퇴근·휴게는 그동안에도 찍을 수 있어요.", "⚠️ This opens every time you open the app until you submit. You can still clock in / out and take breaks meanwhile."));
const warnMustNote = () => h("div", { style: "font-weight:700;color:var(--bad);margin:4px 0" }, evL("⛔ 이걸 끝내야 앱을 쓸 수 있어요 (출퇴근 포함).", "⛔ Finish this first to use the app (including clock in / out)."));
const warnPill = w => h("span", { class: "pill " + (w.ack_at ? "paid" : w.refused_at ? "late" : "draft") },
  isIR(w) ? (w.ack_at ? evL("IR 제출함", "IR submitted") : w.refused_at ? evL("서명 거부", "Refused to sign") : warnLate(w) ? evL("해명 포기", "Waived") : evL("IR 써 주세요", "Please write IR")) :
  w.ack_at ? evL("확인·사인함", "Signed") : w.refused_at ? evL("서명 거부", "Refused to sign") : evL("확인 필요", "Please confirm"));
const warnErr = e => ({ warn_late: evL("해명 기한(통지 후 5일)이 지났어요", "The 5-day explanation period has ended"), warn_explained: evL("해명은 이미 냈어요", "You already sent an explanation"),
  ir_need: evL("무슨 일이 있었는지 IR을 적어 주세요", "Please write your incident report"), need_sig: evL("먼저 사인을 등록해 주세요", "Please register your signature first"), noData: t("noData") })[e] || pinErr(e, "noData");
// ⛔ server refused clock in: unsigned warning / unsubmitted IR (owner 11/24) → notice + open the popup now
function warnPunchBlocked(btns) {
  btns?.forEach(b => b.disabled = false);
  const close = sheet([h("h3", { style: "color:var(--bad)" }, "⛔ " + evL("출근을 찍을 수 없어요", "You can't clock in yet")),
    h("p", { style: "font-size:15px;line-height:1.55" }, evL("확인 안 한 경고가 있어요. 경고에 사인해야 출근을 찍을 수 있어요. (IR은 출근을 막지 않아요)", "You have a warning you haven't signed. Sign it first, then clock in. (An IR does not block clocking in.)")),
    h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", id: "warn-block-go", style: "padding:12px;font-size:16px", onclick: () => { close(); EMP.warn = null;
      warnReminder().then(shown => { if (shown) EMP.afterWarn = () => renderStaffHome(); else renderStaffHome(); }); } }, "✍️ " + evL("지금 확인하기", "Check it now")))], { lock: true });
}
const warnDocName = (w, e) => `${isIR(w) ? "Incident report" : "Warning notice"} - ${fullName(e)} - ${w.day}`;
// printable notice; hist = the other warnings of the same group (for the record table)
function warnDoc(w, e, sig, hist) {
  if (isIR(w)) return irDoc(w, e, sig);
  e = e || {}; const name = fullName(e);
  const cell = "padding:6px;border:1px solid #999;vertical-align:top";
  const row = (x, y) => h("tr", {}, h("th", { style: cell + ";text-align:left;width:34%;background:#f3f3f3" }, x), h("td", { style: cell }, y));
  const dt = d => new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
  const past = (hist || []).filter(x => x.id !== w.id && warnGrp(x.cat) === warnGrp(w.cat) && x.step && (!w.step || x.step < w.step)).sort((a, b) => a.step - b.step);
  const next = w.step ? [w.step + 1, w.step + 2].filter(n => n <= 5).map(n => `${ordEn(n)}: ${WARN_STEP[n][1]}`).join(" · ") : "";
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px;font-size:14px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, "NOTICE OF WARNING / 경고 통지서"), h("div", { style: "text-align:center;margin-bottom:14px" }, "Paltong"),
    h("table", { style: "width:100%;border-collapse:collapse" },
      row("Employee", name + (e.position ? " · " + e.position : "")), row("Date of notice", dt(w.issued_at)), row("Date of incident", dt(w.day)),
      row("Violation", warnCatEn(w.cat) + (w.order_no ? " · Order #" + String(w.order_no).replace(/^#/, "") : "")),
      row("Details", h("div", { style: "white-space:pre-wrap" }, w.detail)),
      row("Count", warnStepEn(w.step)), row("Action", w.action || (w.step ? WARN_STEP[Math.min(w.step, 5)][1] : "Recorded for reference")),
      w.verbal_on ? row("Verbal warning given", dt(w.verbal_on)) : null,
      (w.proof_n ?? (w.proof || []).length) ? row("Evidence", `${w.proof_n ?? w.proof.length} screenshot(s) on file`) : null),
    past.length ? [h("h3", { style: "margin:16px 0 6px" }, "Previous violations / 이전 위반"),
      h("table", { style: "width:100%;border-collapse:collapse" }, h("tr", {}, ...["#", "Date", "Details", "Action"].map(x => h("th", { style: cell + ";background:#f3f3f3;text-align:left" }, x))),
        ...past.map(x => h("tr", {}, h("td", { style: cell }, ordEn(x.step)), h("td", { style: cell }, x.day), h("td", { style: cell }, warnCatEn(x.cat) + " — " + x.detail),
          h("td", { style: cell }, x.action || WARN_STEP[Math.min(x.step, 5)][1]))))] : null,
    h("p", { style: "margin:14px 0 0" }, (w.step >= 2 ? "Please submit a written explanation" : "You may submit a written explanation") + ` within 5 days of this notice (until ${dt(w.explain_by || new Date(new Date(w.issued_at).getTime() + 5 * 864e5).toISOString())}).`
      + " If no explanation is received by then, you are deemed to have waived your right to explain and the matter will be decided on the available evidence."
      + (next ? ` Further violations may lead to — ${next}.` : "")),
    h("h3", { style: "margin:16px 0 6px" }, "Employee's explanation / 직원 해명"),
    h("div", { style: "border:1px solid #999;min-height:80px;padding:10px;white-space:pre-wrap" }, w.explain ? w.explain + (w.explain_at ? `\n\n(${fmtD(w.explain_at)})` : "") : warnLate(w) ? warnWaivedEn(w) : ""),
    h("p", { style: "font-size:13px;margin:14px 0 0" }, "I acknowledge that I received this notice. My signature confirms receipt only and does not mean I agree with its contents."),
    w.refused_at ? h("p", { style: "font-size:13px;margin:6px 0 0;color:#a00" }, `Employee refused to sign on ${fmtD(w.refused_at)}.` + (w.refused_note ? " " + w.refused_note : "")) : null,
    h("div", { style: "display:flex;gap:40px;margin-top:30px" }, sigLine("Employee signature / Date", w.ack_at ? sig : null, w.ack_at ? fmtD(w.ack_at) : ""),
      sigLine("Manager" + (mgrName() ? " / " + mgrName() : "") + " / Date", mgrSig(), fmtD(w.issued_at))));
}
// 📝 IR (incident report) — not a warning; the employee writes what happened
function irDoc(w, e, sig) {
  e = e || {}; const name = fullName(e);
  const cell = "padding:6px;border:1px solid #999;vertical-align:top";
  const row = (x, y) => h("tr", {}, h("th", { style: cell + ";text-align:left;width:34%;background:#f3f3f3" }, x), h("td", { style: cell }, y));
  const dt = d => new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px;font-size:14px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, "INCIDENT REPORT / 경위서"), h("div", { style: "text-align:center;margin-bottom:14px" }, "Paltong"),
    h("table", { style: "width:100%;border-collapse:collapse" },
      row("Employee", name + (e.position ? " · " + e.position : "")), row("Date requested", dt(w.issued_at)), row("Date of incident", dt(w.day)),
      row("Type", warnCatEn(w.cat) + (w.order_no ? " · Order #" + String(w.order_no).replace(/^#/, "") : "")),
      row("Incident", h("div", { style: "white-space:pre-wrap" }, w.detail)),
      (w.proof_n ?? (w.proof || []).length) ? row("Evidence", `${w.proof_n ?? w.proof.length} screenshot(s) on file`) : null),
    h("p", { style: "margin:12px 0 0" }, "This is a request for an incident report, not a warning. It is not counted as a violation."),
    h("h3", { style: "margin:16px 0 6px" }, "Employee's report / 직원 경위"),
    h("div", { style: "border:1px solid #999;min-height:140px;padding:10px;white-space:pre-wrap" }, w.explain ? w.explain + (w.explain_at ? `\n\n(${fmtD(w.explain_at)})` : "") : warnLate(w) ? warnWaivedEn(w) : ""),
    h("p", { style: "font-size:13px;margin:14px 0 0" }, "I confirm that the report above is true and correct to the best of my knowledge."),
    h("div", { style: "display:flex;gap:40px;margin-top:30px" }, sigLine("Employee signature / Date", w.ack_at ? sig : null, w.ack_at ? fmtD(w.ack_at) : ""),
      sigLine("Manager" + (mgrName() ? " / " + mgrName() : "") + " / Date", mgrSig(), fmtD(w.issued_at))));
}
// 항목별 해명 IR (ai_state = 'items', AI 없음 · 사장님 2026-12-12): 항목마다 답 + 증빙 사진(선택), 임시저장 가능, 다 쓰면 제출(사인)
function irItemsSheet(w, emp, sig, done) {
  const items = w.ai_items || [], ans = new Map(), late = warnLate(w);
  if (items.some(it => it.grp)) return irChoiceSheet(w, emp, sig, done);
  const body = h("div", {}, h("small", { class: "muted" }, evL("불러오는 중…", "Loading…")));
  const status = h("div", { style: "font-weight:700;margin:8px 0" });
  const collect = () => items.map(it => { const a = ans.get(it.n) || {}; return { n: it.n, text: (a.text || "").trim(), proof: a.proof || [] }; });
  const upd = () => { const done_ = collect().filter(a => a.text.length >= 5).length; status.textContent = evL(`답한 항목 ${done_}/${items.length}`, `Answered ${done_}/${items.length}`); };
  const draw = () => { body.innerHTML = "";
    items.forEach(it => { const a = ans.get(it.n) || { text: "", proof: [] }; ans.set(it.n, a);
      const ta = h("textarea", { rows: 3, maxlength: 1000, style: "width:100%", id: "iri-" + it.n, placeholder: evL("이 항목 해명 (5자 이상)", "Your answer for this item (5+ characters)"), disabled: late || null, oninput: e => { a.text = e.target.value; upd(); } });
      ta.value = a.text || "";
      body.append(h("div", { style: "border-top:1px solid var(--line);padding:10px 0" },
        h("div", { style: "font-weight:700;white-space:pre-wrap" }, it.n + ". " + (lang === "ko" && it.text_ko ? it.text_ko : it.text)),
        lang === "ko" || !it.text_ko ? null : h("div", { class: "muted", style: "font-size:13px;white-space:pre-wrap" }, it.text_ko),
        it.proof_hint ? h("small", { class: "muted", style: "display:block" }, "📷 " + it.proof_hint) : null,
        ta, late ? null : absPhotoPicker(a.proof, () => {}))); });
    upd(); };
  const send = async final => {
    const list = collect();
    if (final) { const m = list.find(a => a.text.length < 5); if (m) { toast(evL(`${m.n}번 항목을 적어 주세요`, `Please answer item ${m.n}`)); document.getElementById("iri-" + m.n)?.focus(); return; } }
    btnS.disabled = btnF.disabled = true;
    try { const r = await db.empIrItemsSave(EMP.no, EMP.pin, w.id, list, final);
      if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); }
      if (!r.ok) throw new Error(r.err === "ir_item_text" ? evL(`${r.n}번 항목을 적어 주세요`, `Please answer item ${r.n}`) : warnErr(r.err));
      if (final) { w.ack_at = r.ack_at; w.explain = "submitted"; w.explain_at = r.explain_at; close(); toast(evL("해명을 제출했어요", "Explanation submitted")); done && done(true); }
      else toast(evL(`임시저장했어요 · 남은 항목 ${r.missing}개`, `Saved · ${r.missing} item(s) left`));
    } catch (e) { toast(errMsg(e)); }
    btnS.disabled = btnF.disabled = false; };
  const btnS = h("button", { class: "btn", type: "button", id: "iri-save", style: "flex:1", onclick: () => send(false) }, "💾 " + evL("임시저장", "Save draft"));
  const btnF = h("button", { class: "btn primary", type: "button", id: "iri-send", style: "flex:1", onclick: () => send(true) }, "✍️ " + evL("제출 (사인)", "Submit (sign)"));
  // 해명 포기 (사장님 2026-12-12): 포기하면 기록으로 남고, 재발하면 무조건 경고로 넘어가요 (DB pr_ir_waived_recur)
  const btnW = h("button", { class: "btn danger", type: "button", id: "iri-waive", style: "width:100%;margin-top:8px", onclick: () => confirmSheet(evL(
      "해명을 포기할까요?\n\n포기하면 할 말이 없는 것으로 기록돼요. 이후 캐시북 문제가 다시 생기면(재발) 이 건은 무조건 경고로 넘어가요. 포기하면 되돌릴 수 없어요.",
      "Waive your explanation?\n\nIt is recorded that you have nothing to say. If a cash book problem happens again, this notice is converted to a WARNING automatically. You cannot undo this."), async () => {
      try { const r = await db.empIrWaive(EMP.no, EMP.pin, w.id);
        if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); }
        if (!r.ok) throw new Error(warnErr(r.err));
        w.ack_at = r.ack_at; w.explain = "waived"; w.explain_at = r.explain_at; close(); toast(evL("해명 포기로 기록했어요", "Recorded: explanation waived")); done && done(true);
      } catch (e) { toast(errMsg(e)); } }) }, "🚫 " + evL("해명 포기", "Waive explanation"));
  const must = warnMust(w);
  const close = sheet([h("h3", { style: "color:var(--gold)" }, "📝 " + evL("항목별 해명 요청", "Notice to explain — item by item")),
    h("div", { style: "border:2px solid var(--gold);border-radius:8px;padding:10px;line-height:1.55" },
      h("div", {}, h("b", {}, absDayL(String(w.day))), " · ", h("b", {}, warnCatL(w.cat))),
      h("div", { style: "white-space:pre-wrap;margin:6px 0;font-size:15px" }, w.detail)),
    h("small", { class: "muted", style: "display:block;margin:8px 0" }, evL(`모든 항목에 답해야 제출돼요. 중간에 임시저장할 수 있어요. 기한: ${fmtD(w.explain_by)}.`, `Every item needs an answer before you can submit. You can save a draft and continue later. Deadline: ${fmtD(w.explain_by)}.`)),
    must ? h("div", { style: "font-weight:700;color:var(--bad);margin:4px 0" }, evL("⚠️ 제출할 때까지 앱을 열 때마다 다시 떠요.", "⚠️ This opens every time you open the app until you submit.")) : null,
    late ? h("small", { class: "muted" }, warnErr("warn_late")) : null,
    status, body,
    late ? null : h("div", { class: "row", style: "margin-top:10px;gap:8px;position:sticky;bottom:0;background:var(--bg,#fff);padding:8px 0" }, btnS, btnF),
    late ? null : btnW,
    late ? null : h("small", { class: "muted", style: "display:block;margin-top:4px" }, evL("기한까지 제출하지 않으면 해명 포기로 처리돼요. 해명 포기 후 재발하면 무조건 경고예요.", "If nothing is submitted by the deadline, it counts as waived. Waived + repeated = warning, no exceptions.")),
    h("div", { class: "row", style: "margin-top:6px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", id: "iri-later", onclick: () => { close(); done && done(false); } }, must ? evL("나중에 이어서", "Continue later") : t("close")))], { lock: true });
  db.empIrItemsLoad(EMP.no, EMP.pin, w.id).then(r => { for (const a of (r.answers || [])) ans.set(a.n, { text: a.text || "", proof: a.proof || [] }); draw(); }).catch(() => draw());
}
// 둘 중 하나 IR (사장님 2026-12-13): A = 영수증 다 찾아서 지출마다 사진 / B = 질문에 정확히 설명. 선택은 answers n=0.
// 저장은 바뀐 항목만 보냄 (서버가 병합) — 사진이 많아서.
function irChoiceSheet(w, emp, sig, done) {
  const items = w.ai_items || [], ans = new Map(), dirty = new Set(), late = warnLate(w);
  const A = items.filter(it => it.grp === "A"), B = items.filter(it => it.grp === "B");
  let choice = "";
  const body = h("div", {}, h("small", { class: "muted" }, evL("불러오는 중…", "Loading…")));
  const status = h("div", { style: "font-weight:700;margin:8px 0" });
  const pick = h("div", { class: "row", style: "gap:8px;margin:8px 0" });
  const mark = n => { dirty.add(n); upd(); };
  const upd = () => {
    if (choice === "A") { const k = A.filter(it => (ans.get(it.n)?.proof || []).length).length; status.textContent = evL(`영수증 넣은 지출 ${k}/${A.length}`, `Receipts added ${k}/${A.length}`); }
    else if (choice === "B") { const k = B.filter(it => (ans.get(it.n)?.text || "").trim().length >= 20).length; status.textContent = evL(`답한 질문 ${k}/${B.length}`, `Questions answered ${k}/${B.length}`); }
    else status.textContent = evL("먼저 A 또는 B를 고르세요", "First choose A or B"); };
  const drawPick = () => { pick.innerHTML = "";
    for (const [k, ko, en] of [["A", "A · 영수증 다 찾아서 넣기", "A · Find and add ALL receipts"], ["B", "B · 정확하게 설명하기", "B · Explain exactly"]])
      pick.append(h("button", { class: "btn" + (choice === k ? " primary" : ""), type: "button", id: "irc-" + k, style: "flex:1;padding:10px", disabled: late || null,
        onclick: () => { choice = k; dirty.add(0); drawPick(); draw(); } }, evL(ko, en))); };
  const draw = () => { body.innerHTML = "";
    const list = choice === "A" ? A : choice === "B" ? B : [];
    if (choice === "A") body.append(h("small", { class: "muted", style: "display:block" }, evL("지출마다 그 영수증 사진을 넣으세요. 설명은 필요 없어요. 모든 지출에 사진이 있어야 제출돼요.", "Add the receipt photo for each expense. No explanation needed. Every expense needs a photo before you can submit.")));
    if (choice === "B") body.append(h("small", { class: "muted", style: "display:block" }, evL("항목별 설명은 필요 없어요. 아래 질문에만 정확하게 답하세요 (20자 이상).", "No item-by-item explanation. Answer only the questions below, exactly (20+ characters).")));
    list.forEach(it => { const a = ans.get(it.n) || { text: "", proof: [] }; ans.set(it.n, a);
      const isA = it.grp === "A";
      const ta = isA ? null : h("textarea", { rows: 5, maxlength: 1500, style: "width:100%", id: "iri-" + it.n, placeholder: evL("정확하게 적어 주세요", "Write exactly"), disabled: late || null, oninput: e => { a.text = e.target.value; mark(it.n); } });
      if (ta) ta.value = a.text || "";
      body.append(h("div", { style: "border-top:1px solid var(--line);padding:10px 0", id: "irw-" + it.n },
        h("div", { style: "font-weight:700;white-space:pre-wrap" }, (isA ? "" : it.n - 100 + ". ") + (lang === "ko" && it.text_ko ? it.text_ko : it.text)),
        lang === "ko" || !it.text_ko ? null : h("div", { class: "muted", style: "font-size:13px;white-space:pre-wrap" }, it.text_ko),
        ta, late || !isA ? null : absPhotoPicker(a.proof, () => mark(it.n)))); });
    upd(); };
  const payload = () => [{ n: 0, text: choice, proof: [] }, ...[...dirty].filter(n => n).map(n => { const a = ans.get(n) || {}; return { n, text: (a.text || "").trim(), proof: a.proof || [] }; })];
  const send = async final => {
    if (final && !choice) return toast(evL("A 또는 B를 고르세요", "Choose A or B"));
    if (final && choice === "A") { const m = A.find(it => !(ans.get(it.n)?.proof || []).length); if (m) { toast(evL("사진 없는 지출이 있어요: " + (m.text_ko || m.text).split("\n")[0], "This expense has no photo: " + m.text.split("\n")[0])); document.getElementById("irw-" + m.n)?.scrollIntoView({ block: "center" }); return; } }
    if (final && choice === "B") { const m = B.find(it => (ans.get(it.n)?.text || "").trim().length < 20); if (m) { toast(evL(`${m.n - 100}번 질문에 정확하게 답해 주세요`, `Please answer question ${m.n - 100} exactly`)); document.getElementById("iri-" + m.n)?.focus(); return; } }
    btnS.disabled = btnF.disabled = true;
    try { const r = await db.empIrItemsSave(EMP.no, EMP.pin, w.id, payload(), final);
      if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); }
      if (!r.ok) throw new Error(r.err === "ir_choice" ? evL("A 또는 B를 고르세요", "Choose A or B") : r.err === "ir_item_photo" ? evL("사진 없는 지출이 있어요", "An expense has no photo") : r.err === "ir_item_text" ? evL("질문에 정확하게 답해 주세요", "Please answer every question") : warnErr(r.err));
      dirty.clear();
      if (final) { w.ack_at = r.ack_at; w.explain = "submitted"; w.explain_at = r.explain_at; close(); toast(evL("제출했어요", "Submitted")); done && done(true); }
      else toast(evL(`임시저장했어요 · 남은 ${r.missing}개`, `Saved · ${r.missing} left`));
    } catch (e) { toast(errMsg(e)); }
    btnS.disabled = btnF.disabled = false; };
  const btnS = h("button", { class: "btn", type: "button", id: "iri-save", style: "flex:1", onclick: () => send(false) }, "💾 " + evL("임시저장", "Save draft"));
  const btnF = h("button", { class: "btn primary", type: "button", id: "iri-send", style: "flex:1", onclick: () => send(true) }, "✍️ " + evL("제출 (사인)", "Submit (sign)"));
  const btnW = h("button", { class: "btn danger", type: "button", id: "iri-waive", style: "width:100%;margin-top:8px", onclick: () => confirmSheet(evL(
      "해명을 포기할까요?\n\n포기하면 할 말이 없는 것으로 기록돼요. 이후 캐시북 문제가 다시 생기면(재발) 이 건은 무조건 경고로 넘어가요. 포기하면 되돌릴 수 없어요.",
      "Waive your explanation?\n\nIt is recorded that you have nothing to say. If a cash book problem happens again, this notice is converted to a WARNING automatically. You cannot undo this."), async () => {
      try { const r = await db.empIrWaive(EMP.no, EMP.pin, w.id);
        if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); }
        if (!r.ok) throw new Error(warnErr(r.err));
        w.ack_at = r.ack_at; w.explain = "waived"; w.explain_at = r.explain_at; close(); toast(evL("해명 포기로 기록했어요", "Recorded: explanation waived")); done && done(true);
      } catch (e) { toast(errMsg(e)); } }) }, "🚫 " + evL("해명 포기", "Waive explanation"));
  const must = warnMust(w);
  const close = sheet([h("h3", { style: "color:var(--gold)" }, "📝 " + evL("해명 요청 — 둘 중 하나", "Notice to explain — choose one")),
    h("div", { style: "border:2px solid var(--gold);border-radius:8px;padding:10px;line-height:1.55" },
      h("div", {}, h("b", {}, absDayL(String(w.day))), " · ", h("b", {}, warnCatL(w.cat))),
      h("div", { style: "white-space:pre-wrap;margin:6px 0;font-size:15px" }, w.detail)),
    h("small", { class: "muted", style: "display:block;margin:8px 0" }, evL(`기한: ${fmtD(w.explain_by)}. 중간에 임시저장할 수 있어요.`, `Deadline: ${fmtD(w.explain_by)}. You can save a draft and continue later.`)),
    must ? h("div", { style: "font-weight:700;color:var(--bad);margin:4px 0" }, evL("⚠️ 제출할 때까지 앱을 열 때마다 다시 떠요.", "⚠️ This opens every time you open the app until you submit.")) : null,
    late ? h("small", { class: "muted" }, warnErr("warn_late")) : null,
    pick, status, body,
    late ? null : h("div", { class: "row", style: "margin-top:10px;gap:8px;position:sticky;bottom:0;background:var(--bg,#fff);padding:8px 0" }, btnS, btnF),
    late ? null : btnW,
    late ? null : h("small", { class: "muted", style: "display:block;margin-top:4px" }, evL("기한까지 제출하지 않으면 해명 포기로 처리돼요. 해명 포기 후 재발하면 무조건 경고예요.", "If nothing is submitted by the deadline, it counts as waived. Waived + repeated = warning, no exceptions.")),
    h("div", { class: "row", style: "margin-top:6px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", id: "iri-later", onclick: () => { close(); done && done(false); } }, must ? evL("나중에 이어서", "Continue later") : t("close")))], { lock: true });
  db.empIrItemsLoad(EMP.no, EMP.pin, w.id).then(r => { for (const a of (r.answers || [])) { if (a.n === 0) choice = ["A", "B"].includes(a.text) ? a.text : ""; else ans.set(a.n, { text: a.text || "", proof: a.proof || [] }); } drawPick(); draw(); }).catch(() => { drawPick(); draw(); });
}
function irSheet(w, emp, sig, done) {
  if (w.ai_items && w.ai_state === "items" && !w.explain) return irItemsSheet(w, emp, sig, done);
  const canWrite = !w.explain && !warnLate(w);
  const ex = canWrite ? h("textarea", { id: "ir-text", rows: 7, maxlength: 1500, style: "width:100%", placeholder: evL("예: 주문 받은 시간 → 조리 → 포장 → 배달, 무엇이 왜 잘못됐는지, 앞으로 어떻게 할지", "e.g. time the order came in → cooking → packing → delivery, what went wrong and why, what you will do next time") }) : null;
  const proofBox = h("div", { class: "row", style: "gap:6px;flex-wrap:wrap" });
  const showProof = async btn => { btn.disabled = true; try { const r = await db.empWarnProof(EMP.no, EMP.pin, w.id); proofBox.innerHTML = "";
      (r.proof || []).forEach(p => proofBox.append(h("img", { src: p, style: "width:100%;max-width:320px;border-radius:6px;border:1px solid var(--line)" }))); btn.remove(); } catch (e) { btn.disabled = false; toast(errMsg(e)); } };
  const go = canWrite ? h("button", { class: "btn primary", type: "button", id: "ir-send", style: "flex:1;padding:12px;font-size:16px" }, "✍️ " + evL("IR 제출 (사인)", "Submit IR (sign)")) : null;
  if (go) go.onclick = async () => {
    const txt = ex.value.trim(); if (txt.length < 20) return toast(evL("무슨 일이 있었는지 자세히 적어 주세요", "Please write what happened in detail"));
    go.disabled = true;
    try { const r = await db.empWarnAck(EMP.no, EMP.pin, w.id, txt); if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); } if (!r.ok) throw new Error(warnErr(r.err));
      w.ack_at = r.ack_at || w.ack_at; w.explain = txt; w.explain_at = r.explain_at;
      close(); toast(evL("IR을 제출했어요 · 서류 탭에서 인쇄할 수 있어요", "IR submitted · you can print it in the Documents tab")); done && done(true);
    } catch (e) { go.disabled = false; toast(errMsg(e)); } };
  const must = warnMust(w);
  const later = h("button", { class: "btn", type: "button", id: "ir-later", onclick: () => { close(); done && done(false); } }, must ? evL("나중에 쓰기", "Write later") : t("close"));
  const close = sheet([h("h3", { id: "ir-pop", style: "color:var(--gold)" }, "📝 " + evL("IR (경위서) 작성 요청", "Incident Report (IR) request")),
    h("div", { style: "border:2px solid var(--gold);border-radius:8px;padding:10px;line-height:1.55" },
      h("div", {}, h("b", {}, absDayL(String(w.day))), " · ", h("b", {}, warnCatL(w.cat)), w.order_no ? " · #" + String(w.order_no).replace(/^#/, "") : ""),
      h("div", { style: "white-space:pre-wrap;margin:6px 0;font-size:15px" }, w.detail),
      w.proof_n ? h("div", { style: "margin-top:6px" }, h("button", { class: "btn sm", type: "button", onclick: e => showProof(e.currentTarget) }, `📷 ${evL("증빙 보기", "See evidence")} (${w.proof_n})`), proofBox) : null),
    h("small", { class: "muted", style: "display:block;margin:8px 0" }, evL(
      `경고가 아니에요 (횟수에 안 들어가요). 무슨 일이 있었는지, 왜 그렇게 됐는지 사실대로 적어 주세요. 기한: ${fmtD(w.explain_by)}. 기한까지 안 내면 할 말이 없는 것으로 보고 있는 기록으로 판단해요.`,
      `This is not a warning (not counted). Please write honestly what happened and why. Deadline: ${fmtD(w.explain_by)}. If nothing is submitted by then, it will be decided on the available records.`)),
    w.explain ? h("div", { style: "background:var(--line);border-radius:6px;padding:8px;white-space:pre-wrap" }, "📝 " + w.explain) : null,
    must ? irOpenNote() : null,
    ex, !canWrite && !w.explain ? h("small", { class: "muted" }, warnErr("warn_late")) : null,
    h("div", { class: "row", style: "margin-top:10px;gap:8px" }, later, go),
    must ? null : h("div", { class: "row", style: "margin-top:6px" }, h("span", { class: "sp" }), h("button", { class: "btn sm ghost", type: "button", onclick: () => docSheet(irDoc(w, emp, sig), warnDocName(w, emp)) }, "🖨 " + t("print")))], { lock: true });
}
/* staff */
// load failed → keep EMP.warn as it was (never pretend "no warnings") and remember the error (2026-11-24: a 405 showed "No warnings" to staff who had some)
async function loadMyWarn() { try { const r = await db.empWarnings(EMP.no, EMP.pin); if (!r.ok) throw new Error(r.err); EMP.warn = r.rows || []; EMP.warnErr = false; } catch { EMP.warnErr = true; } return EMP.warn || []; }
function warnSheet(w, emp, sig, done) {
  if (isIR(w)) return irSheet(w, emp, sig, done);
  const canExplain = !w.explain && !warnLate(w);
  const ex = canExplain ? h("textarea", { id: "warn-explain", rows: 4, maxlength: 1500, style: "width:100%", placeholder: evL("해명 (선택 · 5일 안에, 한 번만 낼 수 있어요)", "Your explanation (optional · within 5 days, can be sent once)") }) : null;
  const proofBox = h("div", { class: "row", style: "gap:6px;flex-wrap:wrap" });
  const showProof = async btn => { btn.disabled = true; try { const r = await db.empWarnProof(EMP.no, EMP.pin, w.id); proofBox.innerHTML = "";
      (r.proof || []).forEach(p => proofBox.append(h("img", { src: p, style: "width:100%;max-width:320px;border-radius:6px;border:1px solid var(--line)" }))); btn.remove(); } catch (e) { btn.disabled = false; toast(errMsg(e)); } };
  const go = h("button", { class: "btn primary", type: "button", id: "warn-ack", style: "flex:1;padding:12px;font-size:16px" },
    w.ack_at ? "📝 " + evL("해명 보내기", "Send explanation") : "✍️ " + evL("확인했어요 (사인)", "I received it (sign)"));
  go.onclick = async () => {
    const txt = ex ? ex.value.trim() : "";
    if (w.ack_at && !txt) return toast(evL("해명을 적어 주세요", "Write your explanation"));
    if (w.step >= 2 && !w.ack_at && !txt && !confirm(evL("2회부터는 사유서(해명)를 내야 해요. 해명 없이 사인만 할까요? (5일 안에 나중에 낼 수 있어요)", "From the 2nd time a written explanation is required. Sign without it now? (You can still send it within 5 days)"))) return;
    go.disabled = true;
    try { const r = await db.empWarnAck(EMP.no, EMP.pin, w.id, txt); if (!r.ok && r.err === "need_sig") { close(); toast(warnErr("need_sig")); return renderSignFirst(); } if (!r.ok) throw new Error(warnErr(r.err));
      w.ack_at = r.ack_at || w.ack_at; if (txt) { w.explain = txt; w.explain_at = r.explain_at; }
      close(); toast(evL("저장했어요 · 서류 탭에서 인쇄할 수 있어요", "Saved · you can print it in the Documents tab")); done && done(true);
    } catch (e) { go.disabled = false; toast(errMsg(e)); } };
  const must = warnMust(w);
  const later = must ? null : h("button", { class: "btn", type: "button", id: "warn-later", onclick: () => { close(); done && done(false); } }, t("close"));
  const close = sheet([h("h3", { id: "warn-pop", style: "color:var(--bad)" }, "⚠️ " + evL("경고 통지", "Warning notice")),
    h("div", { style: "border:2px solid var(--bad);border-radius:8px;padding:10px;line-height:1.55" },
      h("div", {}, h("b", {}, absDayL(String(w.day))), " · ", h("b", {}, warnCatL(w.cat)), w.order_no ? " · #" + String(w.order_no).replace(/^#/, "") : ""),
      h("div", { style: "white-space:pre-wrap;margin:6px 0;font-size:15px" }, w.detail),
      h("div", { style: "font-weight:700;color:var(--bad)" }, warnActL(w)),
      w.verbal_on ? h("div", { class: "muted" }, evL("구두 경고: ", "Verbal warning: ") + absDayL(String(w.verbal_on))) : null,
      w.proof_n ? h("div", { style: "margin-top:6px" }, h("button", { class: "btn sm", type: "button", onclick: e => showProof(e.currentTarget) }, `📷 ${evL("증빙 보기", "See evidence")} (${w.proof_n})`), proofBox) : null),
    h("small", { class: "muted", style: "display:block;margin:8px 0" }, evL("사인은 통지를 받았다는 확인이에요 (잘못을 인정한다는 뜻은 아니에요). 할 말이 있으면 통지 후 5일 안에 해명을 쓸 수 있어요. 기한까지 해명이 없으면 해명할 권리를 포기한 것으로 보고, 있는 증거로 결정해요.",
      "Signing only confirms you received this notice — it does not mean you admit it. If you want to explain, write it within 5 days of the notice. If there is no explanation by then, you are deemed to have waived your right to explain and it will be decided on the available evidence.")),
    w.explain ? h("div", { style: "background:var(--line);border-radius:6px;padding:8px;white-space:pre-wrap" }, "📝 " + w.explain) : null,
    must ? warnMustNote() : null,
    ex, !canExplain && !w.explain ? h("small", { class: "muted" }, warnErr("warn_late")) : null,
    h("div", { class: "row", style: "margin-top:10px;gap:8px" }, later, w.ack_at && !canExplain ? null : go),
    must ? null : h("div", { class: "row", style: "margin-top:6px" }, h("span", { class: "sp" }), h("button", { class: "btn sm ghost", type: "button", onclick: () => docSheet(warnDoc(w, emp, sig, EMP.warn), warnDocName(w, emp)) }, "🖨 " + t("print")))], { lock: true });
}
// 💱 잔돈 바꿔 준 직원: "얼마 바꿨나요?" — 캐시북에서 거스름돈이 부족하면 세는 직원이 바꿔 준 사람을 골라요 (사장님 2026-11-30)
async function exchangeReminder(after) {
  if (EMP.preview || !EMP.pin || EMP.exchOpen) return false;
  let rows = [];
  try { const r = await db.empExchanges(EMP.no, EMP.pin); rows = r?.ok ? r.rows || [] : []; } catch { return false; }
  if (!rows.length || document.getElementById("sheetRoot")?.children.length) return false;
  EMP.exchOpen = true;
  const next = i => { if (i >= rows.length) { EMP.exchOpen = false; after?.(); return; } exchangeSheet(rows[i], () => next(i + 1)); };
  next(0); return true;
}
function exchangeSheet(x, done) {
  const stg = x.stage === "final" ? evL("마감", "close") : evL("중간마감", "mid-close");
  const amt = h("input", { id: "ex-amt", inputmode: "numeric", placeholder: "₱", style: "font-size:18px;padding:10px;width:100%" });
  const send = async none => {
    const v = +String(amt.value).replace(/[^\d.]/g, "");
    if (!none && !(v > 0)) return toast(evL("바꿔 준 금액을 적어 주세요", "Enter the amount you changed"));
    try { const r = await db.empExchangeAnswer(EMP.no, EMP.pin, x.id, none ? null : v, none);
      if (!r.ok && r.err !== "noData") throw new Error(r.err);
      close(); toast(evL("보냈어요", "Sent")); done(); } catch (e) { toast(errMsg(e)); } };
  const close = sheet([h("h3", {}, "💱 " + evL("잔돈 바꿔 줬나요?", "Did you give change?")),
    h("p", {}, evL(`${x.counter || "직원"}님이 방금 캐시북 서랍 잔돈을 당신이 바꿔 줬다고 했어요 (${absDayL(String(x.biz_date))} ${stg}). 얼마를 바꿔 줬나요?`,
      `${x.counter || "A staff member"} says you just gave change for the cash drawer (${absDayL(String(x.biz_date))} ${stg}). How much did you change?`)),
    field(evL("바꿔 준 금액", "Amount you changed"), amt),
    h("div", { class: "row", style: "gap:8px;margin-top:10px" },
      h("button", { class: "btn", type: "button", id: "ex-none", onclick: () => send(true) }, evL("안 바꿔 줬어요", "I did not give change")),
      h("span", { class: "sp" }),
      h("button", { class: "btn primary", type: "button", id: "ex-send", onclick: () => send(false) }, evL("보내기", "Send")))], { lock: true });
}
// app open: unsigned warnings pop up one by one (before the repair check / what's new)
async function warnReminder() {
  if (EMP.preview) return false;
  const rows = await loadMyWarn(); const todo = rows.filter(warnMust);
  if (!todo.length || document.getElementById("sheetRoot")?.children.length) return false;
  const emp = EMP.data?.employee || {}, sig = EMP.data?.signature;
  const nextOne = i => { if (i >= todo.length) { const f = EMP.afterWarn; EMP.afterWarn = null; f?.(); return; }
    warnSheet(todo[i], emp, sig, () => nextOne(i + 1)); };
  nextOne(0); return true;
}
function myWarnCard(v, emp) {
  if (!EMP.warn) { if (!EMP.warnLoading) { EMP.warnLoading = true; loadMyWarn().then(r => { EMP.warnLoading = false; if (r.length && !document.getElementById("my-warn")) renderStaffHome(); }); } return null; }
  const rows = EMP.warn; if (!rows.length) return null;
  const by = {}; for (const w of rows) if (w.step) { const g = warnGrp(w.cat); by[g] = Math.max(by[g] || 0, w.step); }
  return h("div", { class: "card", id: "my-warn", style: rows.some(w => !w.ack_at) ? "border:2px solid var(--bad)" : "" },
    h("h2", {}, rows.every(isIR) ? "📝 IR" : "⚠️ " + evL("경고 · IR", "Warnings · IR")),
    h("small", { class: "muted" }, Object.entries(by).map(([g, n]) => `${warnGrpL(g)} ${n}${evL("회", "x")}`).join(" · ") || evL("횟수에 들어가는 경고 없음", "No counted warnings")),
    h("div", { class: "list", style: "margin-top:8px" }, rows.slice(0, 10).map(w => h("div", { class: "item", style: "cursor:pointer", onclick: () => warnSheet(w, emp, v.signature, () => renderStaffHome()) },
      h("div", { class: "t" }, absDayL(String(w.day)) + " · " + warnCatL(w.cat)), h("div", { class: "s" }, warnTagL(w) + " · " + w.detail.slice(0, 60)), h("div", { class: "m" }, warnPill(w))))));
}
/* owner */
/* ---- ☕ owner: breaks vs customer time (supabase/pr_breaks.sql, owner 2026-11-26). Break with customers → IR ·
   meal break not taken although there were no customers → explanation letter (one-tap IR) · not possible because of
   customers → paid automatically (bonus line in the ledger, delete it there to cancel). ---- */
async function breakAdminCard() {
  if (S.user?.role !== "owner") return null;
  let R; try { R = await db.breakAdmin(14); } catch { return null; }
  const card = h("div", { class: "card", id: "break-admin" });
  const md = x => { const d = new Date(x); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const hm = x => fmtT(x);
  const askIR = (empId, name, day, detail) => {
    const ta = h("textarea", { rows: 7, style: "width:100%" }, detail);
    const close = sheet([h("h3", {}, "📝 " + evL(`${name} — IR 요청`, `${name} — IR request`)), ta,
      h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")),
        h("button", { class: "btn primary", type: "button", onclick: async () => { try { const r = await db.warnAdd({ employee_id: empId, day, cat: "service", detail: ta.value, kind: "ir" }); if (!r.ok) throw new Error(r.err);
          close(); toast(evL("IR 요청을 보냈어요", "IR requested")); } catch (e) { toast(errMsg(e)); } } }, evL("IR 요청", "Request IR")))]); };
  const dayOf = x => { const d = new Date(x); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const bad = R.breaks.filter(b => b.cust_min > 0), lies = R.days.filter(d => d.deceit_min >= 10), paid = R.days.filter(d => d.paid_min > 0);
  card.append(h("h2", {}, "☕ " + evL("쉬는 시간 · 손님 시간 대조", "Breaks vs customer time")),
    h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, evL("11/26부터 · 손님 = 홀 테이블 열림 (주문 앱, 11/27부터 배달·포장 제외). 12/15부터: 근무 중 테이블 손님 있었으면 IR 없음 + 못 쉰 만큼 보너스로 자동 지급 · 테이블 손님이 한 번도 없던 근무(배달만 포함)에 휴게 안 씀 → 추가 지급 없음 + IR 자동 요청(경고·정직 자동 대상 아님) · 쉬는 시간 끝 안 누름 → IR (취소하려면 보너스 줄 삭제). 잘못 나간 IR은 경고 카드에서 무효. 지난 14일.",
      "From 11/26 · customers = dine-in tables open (order app; delivery/pickup excluded from 11/27). From 12/15: table customers during the shift → no IR, missed break paid automatically as a bonus line · no table customers at all (deliveries only included) and no break → not paid + IR sent automatically (not used for automatic warnings/suspension) · Break end not pressed → IR. Void a wrong IR on the Warnings card. Last 14 days.")));
  const sec = (title, rows, f) => rows.length ? h("div", { style: "margin-top:8px" }, h("b", {}, title), h("div", { class: "list" }, rows.map(f))) : null;
  card.append(
    sec(evL("⚠️ 테이블 손님 있을 때 휴식 (12/15부터 자동 IR 없음)", "⚠️ Break while table customers (no automatic IR from 12/15)"), bad, b => h("div", { class: "item" },
      h("div", { class: "t" }, `${b.name} · ${md(b.start)} ${hm(b.start)}–${b.end ? hm(b.end) : "…"}`, h("span", { class: "pill late", style: "margin-left:6px" }, evL(`손님 ${b.cust_min}분`, `${b.cust_min} min`))),
      h("div", { class: "s" }, custL(b.cust) + (b.auto ? evL(" · 퇴근 때 자동 종료", " · closed at clock-out") : "")),
      b.ir_id ? h("span", { class: "pill draft" }, evL("📝 IR 자동 요청됨", "📝 IR sent automatically")) : h("button", { class: "btn sm", type: "button", onclick: () => askIR(b.employee_id, b.name, dayOf(b.start),
        `Took a break while there were customers / orders — ${md(b.start)} ${hm(b.start)}–${b.end ? hm(b.end) : "?"} (${b.cust_min} min with ${custL(b.cust).replace(/[🍽🛵] /gu, "")}).\nRule (notice 'Break Time Rules', from Nov 26): no breaks while there are customers.\n\nPlease write: why you took a break at that time, what work was waiting, and what you will do so it does not happen again.`) }, "📝 IR"))),
    sec(evL("📝 손님 없는데 휴게 안 씀 (미지급 · 사유서 대상)", "📝 No break although no customers (not paid · explanation)"), lies, d => h("div", { class: "item" },
      h("div", { class: "t" }, `${d.name} · ${md(d.in_at)} ${hm(d.in_at)}–${hm(d.out_at)}`, h("span", { class: "pill late", style: "margin-left:6px" }, evL(`${d.deceit_min}분 안 쉼`, `${d.deceit_min} min`))),
      h("div", { class: "s" }, evL(`휴게 ${d.taken_min}/${d.need_min}분 · 손님 없는 시간 ${d.free_min}분`, `break ${d.taken_min}/${d.need_min} min · no-customer time ${d.free_min} min`)),
      d.ir_id ? h("span", { class: "pill draft" }, evL("📝 IR 자동 요청됨", "📝 IR sent automatically")) : h("button", { class: "btn sm", type: "button", onclick: () => askIR(d.employee_id, d.name, dayOf(d.in_at),
        `Break rule not followed — meal break not taken while there were no customers — shift ${md(d.in_at)} ${hm(d.in_at)}–${hm(d.out_at)}: break taken ${d.taken_min} of ${d.need_min} min, while there were ${d.free_min} min with no dine-in customers (quiet stretches of 30 min or more).\nRule (from Nov 26): take your break when there are no customers. Break time you could have taken but did not is not paid as extra (${d.deceit_min} min).\n\nPlease write: why you did not take your break when there were no customers, and what you will do from now on.`) }, "📝 IR"))),
    sec(evL("💰 손님 때문에 못 쉰 휴게 (급여 포함)", "💰 Break not possible because of customers (paid)"), paid, d => h("div", { class: "item" },
      h("div", { class: "t" }, `${d.name} · ${md(d.in_at)}`), h("div", { class: "s" }, evL(`휴게 ${d.taken_min}/${d.need_min}분 · ${d.paid_min}분 지급`, `break ${d.taken_min}/${d.need_min} · ${d.paid_min} min paid`)),
      h("div", { class: "m money pos" }, "+" + money(d.amount)))),
    !bad.length && !lies.length && !paid.length ? h("small", { class: "muted" }, evL(`기록 ${R.breaks.length}건 · 문제 없음`, `${R.breaks.length} breaks · nothing to check`)) : null);
  return card;
}
async function warnAdminCard() {
  const card = h("div", { class: "card", id: "warn-admin" });
  let rows = []; try { rows = await db.listWarnings({ withVoid: true }); } catch (e) { card.append(h("h2", {}, "⚠️ " + evL("경고", "Warnings")), h("p", { class: "muted" }, errMsg(e))); return card; }
  const emps = S.employees.filter(e => e.active && !e.resigned_on && e.name !== "test");
  const empOf = id => S.employees.find(e => e.id === id) || {};
  const act = rows.filter(w => w.status === "active");
  const cur = (id, g) => act.filter(w => w.employee_id === id && w.grp === g && w.step).reduce((m, w) => Math.max(m, w.step), 0);
  const sumRows = emps.map(e => ({ e, s: cur(e.id, "svc"), l: cur(e.id, "late"), a: cur(e.id, "absent") })).filter(x => x.s + x.l + x.a);
  const pc = n => h("td", { style: n >= 3 ? "color:var(--bad);font-weight:700" : n ? "font-weight:700" : "color:var(--muted)" }, n ? warnStepL(n) : "-");
  const print = async w => { let full = w; if (!w.proof) { try { full = { ...w, proof: await db.warnProof(w.id) }; } catch { } }
    docSheet(warnDoc(full, empOf(w.employee_id), sigOf(w.employee_id), act.filter(x => x.employee_id === w.employee_id)), warnDocName(w, empOf(w.employee_id))); };
  const op = (w, o, ask, withNote) => { const note = withNote ? h("input", { type: "text", maxlength: 300, style: "width:100%", placeholder: withNote }) : null;
    const close = sheet([h("h3", {}, ask), note, h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")),
      h("button", { class: "btn primary", type: "button", onclick: async () => { try { const r = await db.warnSet(w.id, o, note?.value); if (!r.ok) throw new Error(t("noData")); close(); refresh(); } catch (e) { toast(errMsg(e)); } } }, t("ok")))]); };
  // owner: add / change the evidence screenshots of a registered warning (staff see them under "See evidence")
  const proofEdit = async w => { let photos = []; try { photos = await db.warnProof(w.id); } catch (e) { return toast(errMsg(e)); }
    const save = h("button", { class: "btn primary", type: "button", id: "warn-proof-save" }, t("save"));
    const close = sheet([h("h3", {}, "📷 " + evL("증빙 캡처 (최대 3장)", "Evidence screenshots (up to 3)")), h("small", { class: "muted" }, `${empOf(w.employee_id).name || ""} · ${absDayL(String(w.day))} · ${warnCatL(w.cat)}`),
      absPhotoPicker(photos, () => { }), h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), save)]);
    save.onclick = async () => { save.disabled = true; try { const r = await db.warnProofSet(w.id, photos); if (!r.ok) throw new Error(r.err === "bad_proof" ? evL("사진을 다시 올려 주세요", "Attach the photos again") : t("noData"));
      close(); toast(evL("증빙을 저장했어요", "Evidence saved")); refresh(); } catch (e) { save.disabled = false; toast(errMsg(e)); } }; };
  const line = w => { const e = empOf(w.employee_id);
    return h("div", { class: "item", style: "display:block" + (w.status === "void" ? ";opacity:.55" : "") },
      h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("b", {}, e.name || "?"), h("span", {}, absDayL(String(w.day))), h("span", {}, warnCatL(w.cat)),
        h("b", { style: w.step >= 3 ? "color:var(--bad)" : "" }, warnTagL(w)), w.status === "void" ? h("span", { class: "pill" }, evL("무효", "Void")) : warnPill(w), h("span", { class: "sp" }),
        h("button", { class: "btn sm", type: "button", onclick: () => print(w) }, "🖨"),
        w.status === "active" ? h("button", { class: "btn sm", type: "button", onclick: () => proofEdit(w) }, "📷") : null,
        w.status === "active" && !w.ack_at && !w.refused_at ? h("button", { class: "btn sm", type: "button", onclick: () => op(w, "refused", evL(`${e.name} — 서명 거부로 기록할까요?`, `Record that ${e.name} refused to sign?`), evL("메모 · 증인 (예: 11/21 Mina 앞에서 거부)", "Note · witness")) }, evL("서명 거부", "Refused")) : null,
        w.status === "active" && w.refused_at && !w.ack_at ? h("button", { class: "btn sm ghost", type: "button", onclick: () => op(w, "unrefused", evL("서명 거부 기록을 지울까요?", "Remove the refusal?")) }, evL("거부 취소", "Undo refusal")) : null,
        w.status === "active" ? h("button", { class: "btn sm ghost", type: "button", onclick: () => op(w, "void", evL("이 경고를 무효로 할까요? 횟수에서 빠지고 직원 화면에서 사라져요.", "Void this warning? It leaves the count and the staff screen."), evL("사유 (선택)", "Reason (optional)")) }, evL("무효", "Void"))
          : h("button", { class: "btn sm ghost", type: "button", onclick: () => op(w, "unvoid", evL("다시 살릴까요?", "Restore it?")) }, evL("되살리기", "Restore"))),
      h("div", { class: "muted", style: "font-size:13px;white-space:pre-wrap" }, w.detail + (w.action ? " → " + w.action : "")),
      w.explain ? h("div", { style: "font-size:13px;margin-top:2px" }, "📝 " + w.explain) : warnLate(w) ? h("div", { style: "font-size:13px;color:var(--bad);font-weight:700" }, "⏰ " + warnWaivedL(w)) : null); };
  const refresh = async () => { const c = await warnAdminCard(); card.replaceWith(c); };
  const open = act.filter(w => !w.ack_at && !w.refused_at);
  card.append(h("div", { class: "row" }, h("h2", {}, "⚠️ " + evL("경고", "Warnings")), h("span", { class: "sp" }),
      h("button", { class: "btn primary", type: "button", id: "warn-add", onclick: () => warnAddSheet(emps, act, refresh) }, "+ " + evL("경고 · IR 등록", "Add warning · IR"))),
    h("small", { class: "muted" }, evL("응대·캐시북 합산(9/1부터 1년), 지각·무단결석 각각(11/18부터 1년) · 1회 서면 경고 → 2회 사유서 → 3회 징계 → 4회 정직(최대 7일) → 5회+ 손해배상·해고 절차. 등록하면 직원 앱에 바로 떠요 → 직원이 사인 + 5일 안에 해명.",
      "Service + cash book together (yearly from 9/1), tardiness / absence each (yearly from 11/18) · 1 written warning → 2 explanation → 3 disciplinary → 4 suspension (≤7 days) → 5+ damages / termination. Staff see it in the app right away → sign + explain within 5 days.")),
    sumRows.length ? h("div", { class: "tbl", style: "margin-top:8px" }, h("table", {}, h("tr", {}, h("th", {}, evL("직원", "Staff")), h("th", {}, warnGrpL("svc")), h("th", {}, warnCatL("late")), h("th", {}, warnCatL("absent"))),
      ...sumRows.map(x => h("tr", {}, h("td", {}, x.e.name), pc(x.s), pc(x.l), pc(x.a))))) : "",
    open.length ? h("p", { style: "margin:8px 0 0;font-weight:700;color:var(--warn)" }, evL(`직원 확인 대기 ${open.length}건`, `${open.length} waiting for the staff`)) : "",
    rows.length ? h("div", { class: "list", style: "margin-top:6px" }, act.slice(0, 15).map(line)) : h("p", { class: "muted" }, evL("등록된 경고가 없어요", "No warnings yet")),
    act.length > 15 || rows.length > act.length ? h("details", {}, h("summary", { class: "muted" }, evL("더 보기 · 무효", "More · void") + ` (${rows.length - Math.min(15, act.length)})`),
      h("div", { class: "list" }, [...act.slice(15), ...rows.filter(w => w.status === "void")].map(line))) : "");   // card.append(null) would print "null"
  return card;
}
function warnAddSheet(emps, act, done) {
  const st = { cat: null, photos: [] };
  const emp = sel([["", evL("직원 선택", "Pick staff")], ...emps.map(e => [e.id, e.name])], "", { id: "warn-emp" });
  const day = h("input", { type: "date", id: "warn-day", value: today(), max: today() });
  const detail = h("textarea", { id: "warn-detail", rows: 3, maxlength: 1000, style: "width:100%", placeholder: evL("무슨 일이 있었는지 (예: DK 주문 35분 미확인 → 배달 75분, 손님 컴플레인)", "What happened") });
  const order = h("input", { type: "text", id: "warn-order", maxlength: 60, placeholder: evL("주문번호 (선택)", "Order no. (optional)") });
  const verbal = h("input", { type: "date", id: "warn-verbal", max: today() });
  const counted = h("input", { type: "checkbox", id: "warn-counted", checked: true });
  const ir = h("input", { type: "checkbox", id: "warn-ir" });
  const warnOnly = h("div", {});
  const action = h("input", { type: "text", id: "warn-action", maxlength: 200 });
  const preview = h("div", { id: "warn-step", style: "font-weight:700;margin:6px 0" });
  const catBox = h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin:4px 0 8px" });
  // same counting as the server view: group + yearly window, by day order
  const calc = () => { if (!emp.value || !st.cat || !day.value || !counted.checked || ir.checked) return null;
    const start = warnGrp(st.cat) === "svc" ? "2026-09-01" : "2026-11-18"; if (day.value < start) return null;
    const win = d => { let s = start; for (;;) { const n = String(+s.slice(0, 4) + 1) + s.slice(4); if (d >= n) s = n; else return s; } };
    return act.filter(w => w.employee_id === emp.value && w.grp === warnGrp(st.cat) && w.step && win(String(w.day)) === win(day.value) && String(w.day) <= day.value).length + 1; };
  const upd = () => { catBox.innerHTML = ""; Object.keys(WARN_CAT).forEach(k => catBox.append(h("button", { class: "btn" + (st.cat === k ? " primary" : ""), type: "button", id: "warn-cat-" + k, onclick: () => { st.cat = k; upd(); } }, warnCatL(k))));
    warnOnly.style.display = ir.checked ? "none" : "";
    const n = calc(); preview.textContent = st.cat && emp.value ? "→ " + (ir.checked ? warnTagL({ kind: "ir" }) : warnStepL(n)) : ""; preview.style.color = n >= 3 ? "var(--bad)" : "";
    action.placeholder = n ? WARN_STEP[Math.min(n, 5)][lang === "ko" ? 0 : 1] : evL("조치 (선택)", "Action (optional)"); };
  emp.onchange = day.onchange = counted.onchange = ir.onchange = upd; upd();
  const send = h("button", { class: "btn primary", type: "button", id: "warn-send" }, evL("등록 · 직원에게 보내기", "Save · send to staff"));
  send.onclick = async () => {
    if (!emp.value) return toast(evL("직원을 골라 주세요", "Pick the staff")); if (!st.cat) return toast(evL("구분을 골라 주세요", "Pick the type"));
    if (!detail.value.trim()) return toast(evL("내용을 적어 주세요", "Write what happened"));
    send.disabled = true;
    try { const r = await db.warnAdd({ employee_id: emp.value, day: day.value, cat: st.cat, detail: detail.value, order_no: order.value, action: action.value, verbal_on: verbal.value || null, counted: counted.checked && !ir.checked, proof: st.photos, kind: ir.checked ? "ir" : "warning" });
      if (!r.ok) throw new Error(r.err === "bad_proof" ? evL("사진을 다시 올려 주세요", "Attach the photos again") : t("noData"));
      const tag = warnTagL({ kind: r.kind, step: r.step }); close(); toast(evL(`등록했어요 · ${tag}`, `Saved · ${tag}`)); done && done();
    } catch (e) { send.disabled = false; toast(errMsg(e)); } };
  const close = sheet([h("h3", {}, "⚠️ " + evL("경고 등록", "Add warning")),
    field(evL("직원", "Staff"), emp), field(evL("사건 날짜", "Date of incident"), day),
    h("label", { style: "font-weight:700" }, evL("구분", "Type")), catBox, field(evL("내용", "Details"), detail), order, preview,
    h("label", { class: "check" }, ir, evL("📝 IR(경위서)만 요청 — 경고 아님, 횟수 제외", "📝 Ask for an IR only — not a warning, not counted")),
    (warnOnly.append(field(evL("조치 (비우면 단계 기본 문구)", "Action (empty = default for the count)"), action),
      field(evL("구두 경고 한 날 (있으면)", "Verbal warning given on (if any)"), verbal),
      h("label", { class: "check" }, counted, evL("횟수에 넣기 (끄면 참고 기록)", "Count it (off = reference only)"))), warnOnly),
    h("label", { style: "font-weight:700;display:block;margin-top:8px" }, evL("증빙 캡처 (최대 3장, 선택)", "Evidence screenshots (up to 3, optional)")), absPhotoPicker(st.photos, () => { }),
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), send)]);
}
const CONF_MODES = ["work", "cover", "relief", "delivery", "errand", "boss"];   // 확인서 (work reasons) — the rest are 사유서
const isConf = p => CONF_MODES.includes(p.mode) || (p.mode === "personal" && p.kind === "in" && (p.dev_min ?? 0) < 0);
const letterName = p => `${isConf(p) ? "Confirmation" : "Explanation letter"} - ${p.employees?.info?.full_name || p.employees?.name || ""} - ${fmtD(p.punched_at)}`;
function printLetter(p) { docSheet(letterDoc(p, sigOf(p.employee_id)), letterName(p)); }
function letterDoc(p, sig) {
  const e = p.employees || {}, name = e.info?.full_name || e.name || "";
  const plan = p.plan_shift && !/^(off|sil)$/.test(p.plan_shift) ? SHIFT_LABEL(p.plan_shift) : "No shift scheduled";
  const d = new Date(p.punched_at);
  const dev = p.dev_min == null ? "No shift scheduled" : p.dev_min > 0 ? `${p.dev_min} minute(s) late` : `${-p.dev_min} minute(s) early`;
  const row = (a, b) => h("tr", {}, h("th", { style: "text-align:left;width:38%;padding:6px;border:1px solid #999;background:#f3f3f3" }, a), h("td", { style: "padding:6px;border:1px solid #999" }, b));
  return h("div", { class: "slip", style: "font-family:Arial,sans-serif;color:#000;background:#fff;padding:24px;max-width:720px" },
    h("h2", { style: "text-align:center;margin:0 0 4px" }, isConf(p) ? "CONFIRMATION / 확인서" : "EXPLANATION LETTER / 사유서"), h("div", { style: "text-align:center;margin-bottom:16px" }, "Paltong"),
    h("table", { style: "width:100%;border-collapse:collapse;font-size:14px" },
      row("Employee name", name), row("Position", e.position || ""), row("Date", d.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric", weekday: "short" })),
      row(p.kind === "in" ? "Clock in" : "Clock out", d.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" })), row("Scheduled shift", plan), row("Difference", dev),
      row("Status", p.status === "approved" ? "Approved (reason accepted)" : p.status === "rejected" ? "Noted (reason not accepted)" : "Waiting for approval") ),
    h("h3", { style: "margin:18px 0 6px" }, "Reason / 사유"), h("div", { style: "border:1px solid #999;min-height:110px;padding:10px;white-space:pre-wrap;font-size:14px" }, p.reason || ""),
    p.job ? h("table", { style: "width:100%;border-collapse:collapse;font-size:14px;margin-top:10px" },
      row(p.job.type === "delivery" ? "Delivery (order app)" : "Errand (order app)", p.job.type === "delivery" ? `#${p.job.no || ""}${p.job.zone ? " · " + p.job.zone : ""}` : `${p.job.title || ""}${p.job.place ? " · " + p.job.place : ""}`),
      row(p.job.type === "delivery" ? "Picked up → delivered" : "Started → done", `${p.job.picked || p.job.started ? fmtT(p.job.picked || p.job.started) : "—"} → ${p.job.delivered || p.job.done ? fmtT(p.job.delivered || p.job.done) : "—"}`),
      row("Checked", p.job.verified ? "Matches the order app — approved automatically" : "Not matched — waiting for the manager")) : null,
    h("p", { style: "font-size:13px;margin:14px 0 0" }, ["delivery", "errand", "boss"].includes(p.mode) && p.kind === "in" && (p.dev_min ?? 0) > 0
      ? "I was late for the work reason above. I agree that the late time is excused only if this is confirmed / approved."
      : CONF_MODES.includes(p.mode)
      ? "I worked outside my scheduled hours for the work reason above" + (p.other?.name ? ` (coworker: ${p.other.name}${p.other_ack_at ? (p.other_ok ? " — confirmed" : " — denied") : " — not yet confirmed"})` : "") + ". I agree that this time is recorded as overtime and paid only if approved by the manager."
      : p.mode === "personal" && p.kind === "in" && (p.dev_min ?? 0) < 0 ? "I came in before my scheduled time for a personal reason (to avoid being late). I confirm this time is not work time and is not paid."
      : p.mode === "cashbook" ? "The Cash Book must be closed before the end of the shift; this time is not overtime."
      : p.kind === "in" && (p.dev_min ?? 0) > 0 ? "I confirm that I was late for the personal reason above. I understand the late minutes are deducted from my salary."
      : p.kind === "out" && (p.dev_min ?? 0) < 0 ? "I confirm that I left early for the personal reason above. I understand only the time until I clocked out is paid."
      : "I confirm that the information above is true and correct. This time is for a personal reason and is not overtime."),
    h("div", { style: "display:flex;gap:40px;margin-top:36px" }, sigLine("Employee signature / Date", sig, fmtD(p.punched_at)), sigLine("Manager signature" + (mgrName() ? " / " + mgrName() : "") + " / Date", p.status === "approved" || p.status === "rejected" ? mgrSig() : null, p.decided_at && p.status !== "pending" ? fmtD(p.decided_at) : "")));
}
function clockCard() {
  const punches = (EMP.data?.punches || []).slice().sort((a, b) => new Date(b.at) - new Date(a.at));
  const last = punches[0];
  const inNow = last && last.kind === "in";
  const status = !last ? t("notIn") : inNow ? tf("clockedIn", { t: fmtDT(last.at) }) : tf("clockedOut", { t: fmtDT(last.at) });
  const press = async kind => {
    const btns = document.querySelectorAll("#clock button"); btns.forEach(b => b.disabled = true);
    try {
      const loc = await getLoc();
      const r = await db.punch(EMP.no, EMP.pin, kind, null, loc);
      if (!r.ok && r.err === "away") { toast(t("awayErr")); btns.forEach(b => b.disabled = false); return; }
      if (!r.ok && r.err === "warn_pending") { warnPunchBlocked(btns); return; }
      if (!r.ok && r.need_reason) { btns.forEach(b => b.disabled = false); askReason(kind, r, loc); return; }
      if (!r.ok) { toast(pinErr(r.err)); return; }
      if (r.dup) { toast(t("clockDup")); return; }
      toast(tf("clockDone", { k: t(kind === "in" ? "punchIn" : "punchOut"), t: fmtT(r.at) }));
      EMP.brk = undefined; EMP.data = await db.empView(EMP.no, EMP.pin); renderStaffHome();
    } catch (e) { toast(errMsg(e)); btns.forEach(b => b.disabled = false); }
  };
  const recent = punches.slice(0, 10);
  return h("div", { class: "card", id: "clock" }, h("h2", {}, t("clock")), h("p", { class: "muted", style: "margin:0" }, t("clockHelp")),
    h("div", { class: "clockStatus" + (inNow ? " in" : "") }, status),
    (() => { // latest session: the last IN and the OUT after it, big and always visible
      const lastIn = punches.find(p => p.kind === "in"), lastOut = punches.find(p => p.kind === "out" && (!lastIn || new Date(p.at) > new Date(lastIn.at)));
      const cell = (k, p) => h("div", {}, h("small", {}, t(k) + (p ? " · " + `${new Date(p.at).getMonth() + 1}/${new Date(p.at).getDate()}` : "")), h("b", {}, p ? fmtT(p.at) : "—:—"),
        p && p.status && p.status !== "ok" ? h("span", { class: "pill " + (p.status === "approved" ? "paid" : p.status === "rejected" ? "late" : "draft"), style: "margin-left:6px" }, t(p.status === "rejected" ? "rv_st_rejected" : "st_" + p.status)) : null);
      return h("div", { class: "clockToday", id: "clock-today" }, cell("punchIn", lastIn), cell("punchOut", lastOut));
    })(),
    h("details", { class: "rules", style: "margin:0 0 8px" }, h("summary", { class: "muted" }, "ℹ️ " + t("rulesTitle")),
      h("ul", { style: "margin:6px 0 0;padding-left:18px;font-size:13px;display:grid;gap:4px" }, ...t("rules").map(x => h("li", {}, x)),
        (EMP.data?.employee?.position || "") === "waiter" ? h("li", { style: "font-weight:700;color:var(--bad)" }, t("rulesHall")) : null)),
    h("div", { class: "clockBtns" },
      h("button", { class: "btn primary big", type: "button", id: "clock-in", disabled: !!inNow, onclick: () => press("in") }, "▶ " + t("punchIn")),
      h("button", { class: "btn big", type: "button", id: "clock-out", disabled: !last || !inNow, onclick: () => press("out") }, "■ " + t("punchOut"))),
    breakBox(inNow),
    recent.length ? h("details", { open: true }, h("summary", { class: "muted" }, t("clockRecent")), h("div", { class: "list" }, recent.map(p => h("div", { class: "item" },
      h("div", { class: "t" }, t(p.kind === "in" ? "punchIn" : "punchOut"), p.source === "admin" ? h("span", { class: "pill draft", style: "margin-left:6px" }, t("punchAdmin")) : null,
        p.status && p.status !== "ok" ? h("span", { class: "pill " + (p.status === "approved" ? "paid" : p.status === "rejected" ? "late" : "draft"), style: "margin-left:6px" }, t(p.status === "rejected" ? "rv_st_rejected" : "st_" + p.status)) : null),
      h("div", { class: "s" }, fmtDT(p.at) + (p.reason ? " · " + p.reason : "")))))) : null);
}
/* ---- ☕ break start / end (owner 2026-11-26 · supabase/pr_breaks.sql). Only while clocked in. Starting while customers
   or orders are in → warning first (IR). After clock-out the shift's meal break is checked against customer time:
   could not rest because of customers → paid · did not rest although there was no customer → explanation letter. ---- */
async function loadMyBreaks() { try { const r = await db.empBreaks(EMP.no, EMP.pin); if (r.ok) { EMP.brk = r; EMP.brkAt = Date.now(); } } catch { } breakFloat(); return EMP.brk; }
/* ⏰ owner 2026-11-26 04:24: breaks may be split; the shift total is 1 hour. A floating bar on every tab counts down while
   on a break; past 1:00:00 it turns red, vibrates and beeps every 10 s until "Break end" is pressed (the server also
   pushes every minute — pr_break_nag). */
let breakTick = null, breakBeepAt = 0;
const brkUsedS = () => { const B = EMP.brk; if (!B) return 0; return (B.used_s || 0) + (B.open ? Math.floor((Date.now() - (EMP.brkAt || Date.now())) / 1000) : 0); };
const mmss = sec => { const a = Math.abs(sec); return `${a >= 3600 ? Math.floor(a / 3600) + ":" : ""}${String(Math.floor(a % 3600 / 60)).padStart(a >= 3600 ? 2 : 1, "0")}:${String(a % 60).padStart(2, "0")}`; };
function breakBeep() { try { const C = window.AudioContext || window.webkitAudioContext; const ctx = breakBeep.ctx || (breakBeep.ctx = new C()); const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.25; o.start(); o.stop(ctx.currentTime + 0.6); } catch { } }
function breakFloat() {
  let el = document.getElementById("break-float");
  const B = EMP.brk;
  if (!EMP.data || !B?.open) { el?.remove(); if (breakTick) { clearInterval(breakTick); breakTick = null; } return; }
  if (!el) { el = h("div", { id: "break-float", style: "position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;padding:10px 12px;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.3);display:flex;align-items:center;gap:8px;font-weight:700" }); document.body.append(el); }
  const draw = () => {
    if (!EMP.brk?.open) return breakFloat();
    const need = EMP.brk.need_s || 3600, used = brkUsedS(), left = need - used, over = left < 0;
    el.style.background = over ? "var(--bad)" : "var(--gold, #c9a227)"; el.style.color = "#fff";
    el.replaceChildren(h("span", {}, over ? evL(`⏰ 쉬는 시간 1시간 지남 (+${mmss(-left)}) — 지금 끝을 누르세요!`, `⏰ Break time is over (+${mmss(-left)}) — press Break end now!`)
        : evL(`☕ 쉬는 중 · 남은 시간 ${mmss(left)}`, `☕ On break · ${mmss(left)} left`)),
      h("span", { style: "flex:1" }),
      h("button", { class: "btn", type: "button", id: "break-float-end", style: "background:#fff;color:#000", onclick: async e => { e.target.disabled = true;
        try { const r = await db.empBreak(EMP.no, EMP.pin, "end"); if (!r.ok && r.err !== "no_open") throw new Error(r.err);
          toast(evL("✅ 쉬는 시간 끝 ", "✅ Break ended ") + (r.end ? fmtT(r.end) : "") + (r.ir ? evL(" → 📝 IR 요청이 왔어요", " → 📝 IR request sent") : ""));
          await loadMyBreaks(); renderStaffHome(); } catch (err) { e.target.disabled = false; toast(errMsg(err)); } } }, "■ " + evL("끝", "End")));
    if (over && Date.now() - breakBeepAt > 10000) { breakBeepAt = Date.now(); breakBeep(); try { navigator.vibrate?.([400, 200, 400]); } catch { } }
  };
  draw();
  if (!breakTick) breakTick = setInterval(draw, 1000);
}
const custL = c => (c || []).map(x => (x.kind === "table" ? "🍽 " : "🛵 ") + x.no).join(", ");
function breakBox(inNow) {
  const B = EMP.brk || {}, open = B.open;
  const go = async (act, force) => {
    const btn = document.getElementById("break-btn"); if (btn) btn.disabled = true;
    try {
      const r = await db.empBreak(EMP.no, EMP.pin, act, force);
      if (!r.ok && r.err === "busy") {
        const close = sheet([h("h3", { style: "color:var(--bad)" }, evL("⚠️ 지금 테이블 손님이 있어요", "⚠️ There are table customers now")),
          h("p", {}, custL(r.cust)),
          h("p", { style: "font-weight:700" }, evL("손님을 먼저 챙기고, 테이블 손님이 없을 때 쉬세요. 못 쉰 시간은 급여에 들어가요.", "Please take care of the customers first and rest when there are no table customers. Break time you cannot take is added to your pay.")),
          h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sp" }),
            h("button", { class: "btn", type: "button", onclick: () => close() }, evL("안 쉴게요", "I won't rest")),
            h("button", { class: "btn ghost", type: "button", id: "break-force", onclick: () => { close(); go("start", true); } }, evL("그래도 쉬기", "Rest anyway")))]);
        if (btn) btn.disabled = false; return;
      }
      if (!r.ok) { toast(r.err === "not_in" ? evL("출근 중일 때만 쉬는 시간을 찍을 수 있어요", "You can only take a break while clocked in") : r.err === "open" ? evL("이미 쉬는 중이에요", "You are already on a break") : r.err === "no_open" ? evL("쉬는 중이 아니에요", "You are not on a break") : pinErr(r.err)); }
      else if (act === "start") toast(evL("☕ 쉬는 시간 시작 ", "☕ Break started ") + fmtT(r.at));
      else toast(evL("✅ 쉬는 시간 끝 ", "✅ Break ended ") + fmtT(r.end) + (r.cust_min ? evL(` · ⚠️ 손님 있던 시간 ${r.cust_min}분`, ` · ⚠️ ${r.cust_min} min with customers`) : "") + (r.ir ? evL(" → 📝 IR 요청이 왔어요", " → 📝 IR request sent") : ""));
      await loadMyBreaks(); renderStaffHome();
    } catch (e) { toast(errMsg(e)); if (btn) btn.disabled = false; }
  };
  const today0 = new Date(); today0.setHours(today0.getHours() - 20);
  const recent = (B.breaks || []).filter(b => new Date(b.start) > today0);
  const mins = b => Math.round(((b.end ? new Date(b.end) : new Date()) - new Date(b.start)) / 60000);
  const day = (B.days || [])[0];
  return h("div", { id: "break-box", style: "margin:10px 0;padding:10px;border-radius:10px;border:1px dashed var(--gold)" },
    h("div", { class: "row", style: "align-items:center;gap:8px;flex-wrap:wrap" },
      h("b", {}, "☕ " + evL("쉬는 시간", "Break")),
      open ? h("span", { class: "pill draft" }, evL("쉬는 중 · ", "On break · ") + fmtT(open.start) + "~") : null,
      h("span", { class: "sp" }),
      h("button", { class: "btn" + (open ? " primary" : ""), type: "button", id: "break-btn", disabled: !inNow && !open, onclick: () => go(open ? "end" : "start") },
        open ? "■ " + evL("쉬는 시간 끝", "Break end") : "☕ " + evL("쉬는 시간 시작", "Break start"))),
    B.need_s ? h("div", { style: "margin-top:4px;font-size:13px;font-weight:700" + (brkUsedS() > B.need_s ? ";color:var(--bad)" : "") },
      evL(`이번 근무 쉬는 시간 ${mmss(brkUsedS())} / ${mmss(B.need_s)} · 나눠서 쉬어도 돼요 (합계 1시간)`, `Break used this shift ${mmss(brkUsedS())} / ${mmss(B.need_s)} · you can split it (1 hour in total)`)) : null,
    h("small", { class: "muted", style: "display:block;margin-top:4px" }, evL("쉴 때는 꼭 시작 · 끝을 누르세요 (깜박했다는 건 부주의 → 사유서). 배달·포장 주문만 있을 때는 쉬어도 돼요. 테이블 손님 때문에 못 쉰 휴게는 급여에 포함돼요 (사유서 없음). 1시간이 지나면 끝을 누를 때까지 계속 알림이 와요.",
      "Always press start and end when you rest ('I forgot' = carelessness → explanation letter). You can rest when there are only delivery / pickup orders. Meal break you could not take because of table customers is paid (no IR). After 1 hour you get alerts until you press end.")),
    recent.length ? h("div", { style: "margin-top:6px;font-size:13px;display:grid;gap:2px" }, recent.map(b => h("div", {},
      `${fmtT(b.start)}–${b.end ? fmtT(b.end) : "…"} · ${mins(b)}${evL("분", " min")}` + (b.auto ? evL(" (퇴근 때 자동 종료)", " (closed at clock-out)") : ""),
      b.cust_min ? h("b", { style: "color:var(--bad)" }, evL(` · ⚠️ 손님 ${b.cust_min}분 (${custL(b.cust)})`, ` · ⚠️ customers ${b.cust_min} min (${custL(b.cust)})`)) : null))) : null,
    day ? h("div", { style: "margin-top:6px;font-size:13px" }, evL("지난 근무 ", "Last shift ") + `${new Date(day.in_at).getMonth() + 1}/${new Date(day.in_at).getDate()} · ` +
      evL(`휴게 ${day.taken_min}/${day.need_min}분`, `break ${day.taken_min}/${day.need_min} min`),
      day.paid_min ? h("b", { style: "color:var(--good, #2a7)" }, evL(` · 손님 때문에 못 쉰 ${day.paid_min}분 급여 포함 +₱${money(day.amount)}`, ` · ${day.paid_min} min not possible (customers) paid +₱${money(day.amount)}`)) : null,
      day.deceit_min >= 10 ? h("b", { style: "color:var(--bad)" }, evL(` · 손님 없는 시간에 안 쉰 ${day.deceit_min}분 — 미지급 · 사유서 대상`, ` · ${day.deceit_min} min not rested with no customers — not paid · explanation letter`)) : null) : null);
}
/* ---- staff self-calculator: shifts + statutory deductions only, nothing saved ---- */
const SC = { month: null, half: null, days: [], gov: { sss: false, philhealth: false, pagibig: false, share: 0.5 }, fillShift: "8-18" };
// 미리 계산: 비어 있는 날은 스케줄표(계획) 기준으로 채움
const planDay = (date, sh) => !sh ? { date, shift: "", type: "off" } : sh === "off" ? { date, shift: "", type: "off" } : sh === "sil" ? { date, shift: "", type: "sil" } : { date, shift: sh, type: "regular" };
/* ---- staff: expected pay for the current pay period, from the schedule (not final) ---- */
function myEstCard(emp, v) {
  const per = periodForDate(today());
  const done = (v.payrolls || []).find(p => p.period_start === per.start && (p.status === "paid" || p.shared));
  if (done) return null;
  const planBy = Object.fromEntries((v.schedule || []).map(r => [r.day, r.shift]));
  const paidBefore = new Set((v.payrolls || []).flatMap(p => (p.result?.rows || []).filter(r => !r.carry && (DAY_TYPES[r.type]?.worked || r.type === "sil" || +r.amount > 0)).map(r => r.date)));
  const days = [...(per.carry || []).filter(d => !paidBefore.has(d)).map(d => ({ ...planDay(d, planBy[d]), date: d, carry: true })), ...datesBetween(per.start, per.end).map(d => planDay(d, planBy[d]))];
  applyAbsences(days, EMP.abs || []);
  applyHolidays(days, HOL);
  const worked = paidDays(days).filter(d => DAY_TYPES[d.type]?.worked || d.type === "sil");
  if (!worked.length) return null;
  const st = EMP.data?.settings || {};
  const R = computePayroll(paidDays(days), { scheme: schemeOf(emp), payType: emp.pay_type || "daily", daily: +emp.daily_rate, monthly: +emp.monthly_rate || 0, breakHrs: breakFor(emp, st.break_hours),
    allowancePerDay: +emp.allowance_per_day || 0, gov: { share: 0.5 }, govShare: 0.5, hoursPerDay: +st.hours_per_day || 10, latePenalty: st.late_penalty !== false,
    monthlyBasic: +st.monthly_basic || 25945, otIncluded: st.monthly_ot_incl ?? 1 });
  // owner 2026-11-30 "확인 왜 안 떠": bonuses already recorded for this period (e.g. ☕ missed-break pay) are added to the estimate
  const inPer = d => { const q = periodForDate(d); return q.start === per.start; };
  const bon = (v.ledger || []).filter(l => PLUS_KINDS.has(l.kind) && !l.deducted && l.biz_date && inPer(l.biz_date));
  const bonSum = bon.reduce((a, l) => a + (+l.amount || 0), 0);
  return h("div", { class: "card", id: "my-est", style: "border:2px dashed var(--gold)" },
    h("div", { class: "row", style: "align-items:center;flex-wrap:wrap" },
      h("div", {}, h("h2", { style: "margin:0" }, t("myEst")), h("div", { class: "muted" }, periodLabel(per.start, per.end) + " · " + tf("myEstDays", { n: worked.length }))),
      h("span", { class: "sp" }), h("div", { class: "money", style: "font-size:26px;font-weight:800" }, "₱" + money(R.gross + bonSum))),
    bon.length ? h("div", { style: "margin-top:6px;font-size:13px" }, ...bon.map(l => h("div", { class: "money pos" }, `+₱${money(l.amount)} · ${l.biz_date.slice(5)} ${noteOf(l) || t("k_" + l.kind)}`))) : null,
    h("p", { class: "muted", style: "margin:8px 0 0;font-size:13px" }, t("myEstNote")));
}
function staffCalcCard(emp, v) {
  const planBy = Object.fromEntries((v?.schedule || []).map(r => [r.day, r.shift]));
  const monthly = (emp.pay_type || "daily") === "monthly";
  if (!SC.month) { const p = periodForDate(today()); SC.half = p.half; SC.month = p.start.slice(0, 7); }
  const setPeriod = () => { const [y, m] = SC.month.split("-").map(Number); const p = periodOf(y, m, SC.half); SC.start = p.start; SC.end = p.end;
    const by = Object.fromEntries(SC.days.map(d => [d.date, d])); SC.days = datesBetween(p.start, p.end).map(d => by[d] || planDay(d, planBy[d])); };
  setPeriod();
  const opts = () => ({ scheme: schemeOf(emp), payType: emp.pay_type || "daily", daily: +emp.daily_rate, monthly: +emp.monthly_rate || 0, breakHrs: breakFor(emp, EMP.data?.settings?.break_hours), allowancePerDay: +emp.allowance_per_day || 0, gov: SC.gov, govShare: +SC.gov.share === 1 ? (SC.half === 2 ? 1 : 0) : 0.5, hoursPerDay: +(EMP.data?.settings?.hours_per_day) || 10, latePenalty: EMP.data?.settings?.late_penalty !== false, monthlyBasic: +(EMP.data?.settings?.monthly_basic) || 25945, otIncluded: EMP.data?.settings?.monthly_ot_incl ?? 1 });
  let R = computePayroll(paidDays(SC.days), opts());
  const monthIn = h("input", { type: "month", id: "scMonth", value: SC.month, onchange: e => { SC.month = e.target.value; setPeriod(); draw(); } });
  const halfSel = sel([[1, t("first")], [2, t("second")]], SC.half, { id: "scHalf", onchange: e => { SC.half = +e.target.value; setPeriod(); draw(); } });
  const fillSel = sel(SHIFTS.map(v => [v, SHIFT_LABEL(v)]), SC.fillShift, { onchange: e => SC.fillShift = e.target.value });
  const fillBtn = h("button", { class: "btn sm", type: "button", onclick: () => { for (const d of SC.days) { d.shift = SC.fillShift; d.type = "regular"; } draw(); } }, t("fillAll"));
  const rosterEl = h("div", { class: "roster" }), sumEl = h("p", { class: "muted" }), tbl = h("table"), netEl = h("div", { class: "net", style: "font:700 24px var(--mono);color:var(--good)" });
  const govBox = (k, label) => h("label", { class: "check" }, h("input", { type: "checkbox", id: "sc_" + k, checked: !!SC.gov[k], onchange: e => { SC.gov[k] = e.target.checked; draw(); } }), label);
  const shareSel = sel([[0.5, t("govShare")], [1, t("govFull")]], SC.gov.share, { onchange: e => { SC.gov.share = +e.target.value; draw(); } });
  function draw() {
    R = computePayroll(paidDays(SC.days), opts());
    rosterEl.innerHTML = "";
    for (const d of SC.days) {
      const dow = new Date(d.date + "T00:00:00").getDay(); const wk = dow === 5 || dow === 6;
      const sh = DAY_TYPES[d.type]?.worked ? shiftHours(d.shift, dayBreak(d, breakFor(emp, EMP.data?.settings?.break_hours))) : null;
      const toggle = () => { if (d.type === "off") { d.shift = d.shift || SC.fillShift; d.type = "regular"; } else { d.shift = ""; d.type = "off"; } draw(); };
      rosterEl.append(h("div", { class: "day" + (d.type === "off" ? " off" : "") + (d.type === "sil" ? " sil" : "") + (/holiday|special|absent/.test(d.type) ? " hol" : "") + (wk ? " wknd" : "") },
        h("div", { class: "d", role: "button", style: "cursor:pointer", onclick: toggle }, t("dow")[dow], h("b", {}, +d.date.slice(8))),
        ...(() => { const c = shiftPicker(d, false, () => draw(), SC.fillShift); return [c[0],
        sel(dayTypesFor(schemeOf(emp), emp.pay_type).map(k => [k, t("type_" + k)]), d.type, { "aria-label": "day type", onchange: e => { d.type = e.target.value; if (!DAY_TYPES[d.type].worked) d.shift = ""; else if (!d.shift) d.shift = SC.fillShift; draw(); } }), c[1]]; })(),
        DAY_TYPES[d.type]?.worked && !monthly && schemeOf(emp) === "paper" && otInput(d, false, calc, +(EMP.data?.settings?.hours_per_day) || 10, breakFor(emp, EMP.data?.settings?.break_hours)),
        sh && sh.worked > 0 && h("div", { class: "hrs" }, hrsLine(sh, schemeOf(emp) === "paper", monthly, +(EMP.data?.settings?.hours_per_day) || 10, breakFor(emp, EMP.data?.settings?.break_hours)))));
    }
    calc();
  }
  function calc() {
    R = computePayroll(paidDays(SC.days), opts());
    sumEl.textContent = summaryText(R);
    tbl.innerHTML = ""; tbl.append(...resultRows(R, { pay_type: emp.pay_type || "daily", allowance_per_day: +emp.allowance_per_day || 0 }));
    netEl.textContent = "₱" + money(R.net);
  }
  draw();
  const rate = monthly ? `₱${money(emp.monthly_rate)}/mo` : `₱${money(emp.daily_rate)}/day`;
  return h("div", { class: "card", id: "my-calc" }, h("h2", {}, t("myCalc")), h("small", { class: "muted" }, t("myCalcHelp")),
    h("div", { class: "grid2" }, field(t("month"), monthIn), field(t("period"), halfSel), field(monthly ? t("monthlyRate") : t("daily"), h("div", { class: "money", style: "padding:9px 0" }, rate))),
    h("div", { class: "row" }, fillSel, fillBtn, h("span", { class: "muted" }, t("weekendHelp"))), h("small", { class: "muted" }, t("tapOff")),
    rosterEl, sumEl,
    h("div", { class: "row" }, h("b", {}, t("gov")), shareSel), h("div", { class: "row" }, govBox("sss", "SSS"), govBox("philhealth", "PhilHealth"), govBox("pagibig", "Pag-IBIG")), h("small", { class: "muted" }, t("govHelp")),
    h("div", { class: "tbl" }, tbl),
    h("div", { class: "row" }, h("span", { class: "muted" }, t("est")), h("span", { class: "sp" }), netEl));
}
function setLangOnly(l) { lang = l; try { localStorage.setItem("pp-lang", l); } catch {} document.documentElement.lang = l; }
function langSwitch() {
  return h("div", { class: "row" },
    h("button", { type: "button", class: "btn sm", "aria-pressed": lang === "ko", onclick: () => setLang("ko") }, "한국어"),
    h("button", { type: "button", class: "btn sm", "aria-pressed": lang === "en", onclick: () => setLang("en") }, "English"));
}
function setLang(l) { lang = l; try { localStorage.setItem("pp-lang", l); } catch {} document.documentElement.lang = l; S.user ? render() : EMP.data ? renderStaffHome() : renderLogin(); }

function render() {
  root.innerHTML = "";
  // owner 2026-11-12: no separate 급여 계산 tab (open a payroll from 지급 예정 / 급여 내역); 요청 first, 인쇄 on its own
  const printOnly = S.user?.printer && S.user?.role !== "owner";   // Mina (manager): print signed documents only — nothing to approve or edit
  if (printOnly) S.tab = "print";
  // owner 2026-11-24 "너무 헷갈리고 너저분": 6 tabs — money things grouped under 💰 급여 with a small sub-menu
  const MONEY = [["due", t("tab_due")], ["hist", t("tab_hist")], ["ledger", t("tab_ledger")], ["m13", t("tab_13")]];
  const inMoney = S.tab === "pay" || MONEY.some(([k]) => k === S.tab);
  if (inMoney && S.tab !== "pay") S.moneyTab = S.tab;
  const tabs = printOnly ? [["print", "🖨 " + evL("인쇄", "Print")]] : [["req", "📋 " + evL("요청", "Requests")], ["money", "💰 " + evL("급여", "Payroll")], ["sched", "🗓 " + evL("스케줄", "Schedule")], ["emp", "👥 " + evL("직원", "Staff")], ["print", "🖨 " + evL("인쇄", "Print")], ["set", "⚙️ " + evL("설정", "Settings")]];
  root.append(
    h("div", { class: "top" }, h("span", { class: "brand" }, t("app")), h("span", { class: "sp" }),
      h("span", { class: "muted", style: "color:inherit;opacity:.8;font-size:13px" }, S.user?.name || ""),
      h("button", { onclick: () => setLang(lang === "ko" ? "en" : "ko") }, lang === "ko" ? "EN" : "한"),
      h("button", { onclick: menu }, "⋯")),
    h("div", { class: "tabs", role: "tablist" }, tabs.map(([k, l]) => h("button", { role: "tab", "aria-selected": String(k === "money" ? inMoney : S.tab === k), onclick: () => { S.tab = k === "money" ? S.moneyTab || "due" : k; render(); window.scrollTo(0, 0); } }, l))),
    inMoney && !printOnly ? h("div", { class: "subtabs", role: "tablist" }, MONEY.map(([k, l]) => h("button", { type: "button", "aria-selected": String(S.tab === k || (S.tab === "pay" && k === "due")), onclick: () => { S.tab = k; render(); } }, l))) : "",
    h("div", { id: "pend-bar" }),
    h("main", { id: "main" }));
  pendingBar();
  const tab = S.tab, done = ({ req: renderReq, print: renderPrint, pay: renderPay, sched: renderSched, emp: renderEmp, ledger: renderLedger, due: renderDue, hist: renderHist, m13: render13, set: renderSet })[tab]();
  // fold the side cards (owner 2026-11-24): the tab's own main card and cards that need action (solid border) stay open
  const mainT = { sched: t("tab_sched"), emp: t("tab_emp"), ledger: t("tab_ledger") }[tab];
  if (tab === "req" || mainT) Promise.resolve(done).then(() => { const m = document.getElementById("main"); if (!m || S.tab !== tab) return;
    if (tab === "req") m.firstElementChild?.setAttribute("data-nofold", "1");
    foldCards(m, "adm-" + tab, S, (n, title) => !!mainT && title.startsWith(mainT)); }).catch(() => {});
}
/* ---- owner: web push on this device (approval alerts) ---- */
const pushOK = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const pushIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const b64ToU8 = b => { const p = "=".repeat((4 - b.length % 4) % 4), s = atob((b + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); };
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
async function pushSub() { if (!pushOK()) return null; try { const r = await navigator.serviceWorker.getRegistration("/"); return r ? await r.pushManager.getSubscription() : null; } catch { return null; } }
async function pushEnable() {
  if (!pushOK()) throw new Error(pushIOS() && !isStandalone() ? t("push_ios") : t("push_unsup"));
  if (await Notification.requestPermission() !== "granted") throw new Error(t("push_denied"));
  const info = await db.pushInfo();
  const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(info.public_key) });
  const j = sub.toJSON(), label = (pushIOS() ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "PC") + " · " + new Date().toLocaleDateString();
  await db.pushSubscribe(j.endpoint, j.keys.p256dh, j.keys.auth, label);
  await db.pushTest().catch(() => { });
}
async function pushDisable() { const s = await pushSub(); if (s) { await db.pushUnsubscribe(s.endpoint).catch(() => { }); await s.unsubscribe().catch(() => { }); } }
async function pushSheet() {
  const sub = await pushSub(); let info = null; try { info = await db.pushInfo(); } catch { }
  const close = sheet([h("h3", {}, t("push_menu")), h("p", {}, sub ? t("push_state_on") : t("push_state_off"), info ? " · " + tf("push_devices", { n: info.devices }) : ""),
    h("div", { style: "display:grid;gap:8px" },
      sub ? h("button", { class: "btn primary", type: "button", onclick: async () => { try { await db.pushTest(); toast("✓"); } catch (e) { toast(errMsg(e)); } } }, t("push_test"))
        : h("button", { class: "btn primary", type: "button", onclick: async () => { try { await pushEnable(); toast(t("push_done")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, t("push_on")),
      sub ? h("button", { class: "btn", type: "button", onclick: async () => { await pushDisable(); close(); render(); } }, t("push_off")) : null,
      h("button", { class: "btn ghost", type: "button", onclick: () => close() }, t("cancel")))]);
}
/* ---- staff: "get notifications?" on app open → allow → this phone gets warning / IR / reminder pushes (owner 11/23) ---- */
async function empPushEnable() {
  if (!pushOK()) throw new Error(pushIOS() && !isStandalone() ? evL("아이폰: 공유 → 홈 화면에 추가 → 그 아이콘으로 앱을 열고 다시 눌러 주세요", "iPhone: tap Share → Add to Home Screen, open the app from that icon, then tap again") : evL("이 브라우저는 알림이 안 돼요 (안드로이드는 Chrome으로 열어 주세요)", "This browser cannot get notifications (on Android open it in Chrome)"));
  if (await Notification.requestPermission() !== "granted") throw new Error(evL("알림이 차단돼 있어요 — 브라우저 설정 → 사이트 설정 → 알림에서 허용해 주세요", "Notifications are blocked — allow them in the browser: Settings → Site settings → Notifications"));
  const st = await db.empPushStatus(EMP.no, EMP.pin, null); if (!st.ok || !st.public_key) throw new Error(t("noData"));
  const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(st.public_key) });
  const j = sub.toJSON(), label = (pushIOS() ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "PC") + " · " + new Date().toLocaleDateString();
  const r = await db.empPushSubscribe(EMP.no, EMP.pin, j.endpoint, j.keys.p256dh, j.keys.auth, label); if (!r.ok) throw new Error(t("noData"));
}
let empPushAsked = false;
async function empPushCheck() {
  if (empPushAsked || EMP.preview || !EMP.data || !EMP.pin) return; empPushAsked = true;
  const sub = await pushSub(); let st = null;
  try { st = await db.empPushStatus(EMP.no, EMP.pin, sub?.endpoint || null); } catch { return; }
  if (!st?.ok || st.on) return;
  if (sub && "Notification" in window && Notification.permission === "granted") { empPushEnable().catch(() => { }); return; }   // allowed before → re-register quietly
  const denied = "Notification" in window && Notification.permission === "denied";
  const wait = n => { if (document.getElementById("sheetRoot")?.children.length) { if (n < 120) setTimeout(() => wait(n + 1), 1500); return; } show(); };
  const show = () => {
    const go = h("button", { class: "btn primary", type: "button", id: "emp-push-on", style: "flex:1;padding:12px;font-size:16px" }, "🔔 " + evL("알림 허용", "Allow notifications"));
    go.onclick = async () => { go.disabled = true; try { await empPushEnable(); close(); toast(evL("✅ 알림을 켰어요 · 테스트 알림을 보냈어요", "✅ Notifications on · a test was sent")); } catch (e) { go.disabled = false; toast(errMsg(e)); } };
    const close = sheet([h("h3", {}, "🔔 " + evL("이 폰으로 알림을 받을까요?", "Get notifications on this phone?")),
      h("p", { style: "line-height:1.55" }, evL("경고 통지, IR 요청, 중요한 안내가 오면 바로 알려 드려요. 아래 버튼을 누르고, 폰에서 묻는 창이 뜨면 '허용'을 눌러 주세요.",
        "We will tell you right away when there is a warning notice, an IR request or an important notice. Tap the button below, then tap 'Allow' when your phone asks.")),
      denied ? h("small", { class: "muted", style: "display:block;margin-bottom:8px;color:var(--bad)" }, evL("지금 알림이 차단돼 있어요. 브라우저 설정 → 사이트 설정 → 알림에서 이 사이트를 '허용'으로 바꾼 뒤 다시 눌러 주세요.", "Notifications are blocked now. Go to browser Settings → Site settings → Notifications, set this site to 'Allow', then tap again.")) : null,
      pushIOS() && !isStandalone() ? h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, evL("아이폰: 공유 버튼 → '홈 화면에 추가' → 그 아이콘으로 앱을 열어야 알림을 켤 수 있어요.", "iPhone: tap Share → 'Add to Home Screen', then open the app from that icon to turn on notifications.")) : null,
      h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn", type: "button", id: "emp-push-later", onclick: () => close() }, evL("나중에", "Later")), go)], { lock: true }); };
  wait(0);
}
/* ---- owner: "waiting for approval" bar under the tabs (every tab) ---- */
async function pendingBar() {
  const bar = document.getElementById("pend-bar"); if (!bar || S.user?.role !== "owner") return;
  if (pushOK() && Notification.permission !== "denied" && !lsGet("pr_push_later") && !(await pushSub()))
    bar.append(h("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;background:#111;color:#fff" },
      h("span", { style: "font-weight:700" }, t("push_ask")), h("span", { class: "sp" }),
      h("button", { class: "btn sm primary", type: "button", onclick: async () => { try { await pushEnable(); toast(t("push_done")); render(); } catch (e) { toast(errMsg(e)); } } }, t("push_on")),
      h("button", { class: "btn sm ghost", type: "button", style: "color:#fff", onclick: ev => { lsSet("pr_push_later", "1"); ev.currentTarget.parentNode.remove(); } }, t("push_later"))));
  let p = null; try { p = await db.pendingCounts(); } catch { return; }
  if (!p || !(+p.leave + +p.punch + +p.cash + +(p.recv || 0) + +(p.absence || 0))) return;
  const go = (tab, id) => { S.tab = tab; render(); setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" }), 400); };
  const chip = (n, k, tab, id) => +n ? h("button", { class: "btn sm", type: "button", style: "background:#fff;color:#111", onclick: () => go(tab, id) }, tf(k, { n })) : null;
  bar.append(h("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;background:var(--gold, #f5b800);color:#111;font-weight:700" },
    h("span", {}, t("pend_title")), +p.absence ? h("button", { class: "btn sm", type: "button", style: "background:#fff;color:#111", onclick: () => go("req", "abs-review") }, evL(`🤒 결석 ${p.absence}`, `🤒 Absence ${p.absence}`)) : null, chip(p.leave, "pend_leave", "req", "sil-req-admin"), chip(p.punch, "pend_punch", "req", "punch-review"), chip(p.cash, "pend_cash", "ledger", "cash-issues"),
    +p.recv ? h("button", { class: "btn sm", type: "button", style: "background:#fff;color:#111", onclick: () => go("req", "recv-admin") }, evL(`📥 받음 확인 ${p.recv}`, `📥 Received ${p.recv}`)) : null));
}
function menu() {
  const close = sheet([
    h("h3", {}, S.user?.name || ""),
    h("button", { class: "btn", onclick: () => { close(); changePw(); } }, t("changePw")),
    S.user?.role === "owner" || S.user?.printer ? h("button", { class: "btn", onclick: () => { close(); pushSheet(); } }, t("push_menu")) : null,
    S.user?.role === "owner" || S.user?.printer ? h("button", { class: "btn", id: "m-signed-print", onclick: () => { close(); signedPrintSheet(); } }, "🖨 " + evL("사인 완료 서류 한번에 인쇄", "Print all signed documents")) : null,
    S.user?.role === "owner" ? h("button", { class: "btn", id: "m-preview", onclick: () => { close(); previewPick(); } }, "👀 " + evL("직원 화면 미리보기", "Preview staff screen")) : null,
    h("button", { class: "btn", onclick: async () => { await db.signOut(); location.reload(); } }, t("logout")),
    h("button", { class: "btn ghost", onclick: () => close() }, t("close")),
  ]);
}
/* ---- owner: preview one employee's staff screen, read-only (owner 2026-11-14 "나도 직원용 화면 볼 수 있게해줘") ---- */
function previewPick() {
  const list = (S.employees || []).filter(e => e.active && !e.info?.no_payroll);
  const close = sheet([h("h3", {}, "👀 " + evL("누구 화면을 볼까요?", "Whose screen?")),
    h("p", { class: "muted" }, evL("직원이 보는 화면 그대로 보여요. 보기만 되고 버튼은 작동하지 않아요. PIN을 아직 안 만든 직원은 볼 수 없어요.", "Shows exactly what the employee sees. View only — buttons do not work. Employees who have not set a PIN yet cannot be previewed.")),
    h("div", { class: "list" }, list.map(e => h("div", { class: "item", onclick: () => { close(); startPreview(e); } }, h("div", { class: "t" }, e.name), h("div", { class: "s" }, `${t("empNoLbl")} ${e.emp_no}`)))),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")))]);
}
async function startPreview(e) {
  try {
    const v = await db.admEmpView(e.id);
    if (!v.ok) return toast(v.err === "no_pin" ? evL("이 직원은 아직 PIN을 만들지 않았어요", "This employee has not set a PIN yet") : t("noData"));
    db.setPreview(e.id);
    Object.assign(EMP, { no: e.emp_no, pin: "preview", data: v, tab: "home", preview: true, newShown: false });
    try { localStorage.removeItem("pr_new_seen_" + e.emp_no); } catch {}   // 미리보기에서는 새 기능 안내도 항상 보여 줌
    renderStaffHome(); window.scrollTo(0, 0);
  } catch (er) { toast(errMsg(er)); }
}
function endPreview() {
  db.setPreview(null); Object.assign(EMP, { no: "", pin: "", data: null, preview: false });
  document.getElementById("sheetRoot").innerHTML = ""; render(); window.scrollTo(0, 0);
}
function changePw() {
  const pw = h("input", { type: "password", id: "npw", minlength: 6 });
  const close = sheet(h("form", { onsubmit: async e => { e.preventDefault(); try { await db.changePassword(pw.value); toast(t("saved")); close(); } catch (er) { toast(errMsg(er)); } } },
    h("h3", {}, t("changePw")), field(t("newPw"), pw), h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", type: "submit" }, t("save")))));
}

function resultRows(R, P) {
const monthly = P.pay_type === "monthly";
  const rows = []; const row = (l, v, cls = "") => rows.push(h("tr", { class: cls }, h("td", {}, l), h("td", { class: "r" }, v)));
  const paper = R.scheme === "paper";
  row(monthly ? t("basicM") : paper ? t("basic") : t("basicC"), money(R.basic));
  if (R.premium) row(paper ? t("premium") : t("premiumC"), money(R.premium));
  if (monthly && R.builtInOt) row(tf("basicSplit", { b: money(R.monthlyBasic / 2), o: money(R.builtInOt) }), "");
  if (monthly && R.otPay) row(`${t("otExtra")} (${R.otHours}h)`, money(R.otPay)); else if (monthly && R.otHours) row(`${t("otIncl")} · ${R.otHours}h`, "0.00"); else if (R.otPay) row(paper ? `${tf("ot", { h: R.hoursPerDay || 10 })} ${R.otHours}h × ₱${money(R.hourly)}` : `${t("otC")} (${R.otHours}h)`, money(R.otPay));
  if (R.ndPay) row(`${t("nd")} (${R.ndHours}h)`, money(R.ndPay));
  if (R.silPay - (R.mpvPay || 0) > 0) row(`${t("silPay")} · SIL (${R.silDays - (R.mpvDays || 0)})`, money(R.silPay - (R.mpvPay || 0))); if (R.mpvPay) row(`${evL("개근휴가", "Monthly paid vacation")} · MPV (${R.mpvDays})`, money(R.mpvPay)); if (R.holidayOffPay) row(t("holOff"), money(R.holidayOffPay)); if (R.excusedPay) row(`${evL("병가·경조사·출산휴가 (확인서)", "Excused absence / paternity (proof)")} (${R.excusedDays})`, money(R.excusedPay));
  if (R.allowance) row(tf("allowance", { d: R.daysWorked, a: money(P.allowance_per_day ?? (R.daysWorked ? R.allowance / R.daysWorked : 0)) }), money(R.allowance));
  // ledger items (advances / shortage / other / bonus) itemized by date when we have them (live payroll or saved with the result)
  const items = (R.ledgerItems || P.ledger || []).filter(l => l.kind !== "shortage" || (l.verified && l.authorized));
  const itemsOf = k => items.filter(l => l.kind === k);
  const itemRow = (l, sign, cls) => row(`　· ${l.biz_date ? l.biz_date.slice(5).replace("-", "/") : ""} ${noteOf(l) || t("k_" + l.kind)}`, sign + money(l.amount), cls + " sub");
  const bonusItems = itemsOf("bonus");
  if (R.bonus) { row(t("bonus"), money(R.bonus)); bonusItems.forEach(l => itemRow(l, "+", "")); }
  if (R.retro) { row(t("retro"), money(R.retro)); itemsOf("retro").forEach(l => itemRow(l, "+", "")); }
  if (R.incentive) row(t("incentive"), money(R.incentive));
  if (R.absentDed) row(tf("absentDed", { d: R.absentDays }), "−" + money(R.absentDed), "neg");
  if (R.unpaidDays) row(`${evL("병가·경조사 (무급)", "Sick / bereavement (unpaid)")} (${R.unpaidDays})`, R.unpaidDed ? "−" + money(R.unpaidDed) : "0.00", R.unpaidDed ? "neg" : "");
  if (R.late) row(`${t("lateDed")} (${R.lateMinutes}m)`, "−" + money(R.late), "neg");
  row(t("gross"), money(R.gross), "sum");
  const dedTotal = (+R.advances || 0) + (+R.shortage || 0) + (+R.sss || 0) + (+R.philhealth || 0) + (+R.pagibig || 0) + (+R.penalty || 0) + (+R.otherDeduction || 0);
  if (dedTotal) row(t("dedHead"), "", "head");
  const adv = itemsOf("advance");
  if (R.advances) { row(`${t("adv")} (${adv.length || 1})`, "−" + money(R.advances), "neg"); adv.forEach(l => itemRow(l, "−", "neg")); }
  const sh = itemsOf("shortage");
  if (R.shortage) { row(t("shortage"), "−" + money(R.shortage), "neg"); sh.forEach(l => itemRow(l, "−", "neg")); }
  if (R.sss) row(t("govSSS"), "−" + money(R.sss), "neg"); if (R.philhealth) row(t("govPH"), "−" + money(R.philhealth), "neg"); if (R.pagibig) row(t("govPI"), "−" + money(R.pagibig), "neg");
  if (R.penalty) row(t("penalty"), "−" + money(R.penalty), "neg");
  if (R.otherDeduction) { const oth = itemsOf("other"); const manual = Math.round(((+R.otherDeduction || 0) - oth.reduce((a, l) => a + +l.amount, 0)) * 100) / 100;
    row(t("other"), "−" + money(R.otherDeduction), "neg"); oth.forEach(l => itemRow(l, "−", "neg")); if (manual > 0.001) row(`　· ${t("otherManual")}`, "−" + money(manual), "neg sub"); }
  if (dedTotal) row(t("dedTotal"), "−" + money(dedTotal), "sum neg");
  row(`${t("net")} = ${money(R.gross)} − ${money(dedTotal)}`, money(R.net), "net");
  return rows;
}

const summaryText = R => R.scheme === "paper" ? tf("summary", { d: R.daysWorked, hd: R.halfDays ? tf("halfSum", { n: R.halfDays }) : "", o: R.otHours, s: R.silDays }) : tf("summaryC", { d: R.daysWorked, h: R.hoursWorked, o: R.otHours, n: R.ndHours || 0, s: R.silDays });
const schemeOf = emp => emp?.scheme === "paper" ? "paper" : "contract";
const hrsLine = (sh, paper, monthly, hpd = 10, brk = 1) => !sh || !(sh.worked > 0) ? "" : paper ? `${sh.span}h` + (paperOt(sh, hpd, brk) ? ` · OT ${paperOt(sh, hpd, brk)}h` : "") : `${sh.reg}h` + (sh.ot ? ` · OT ${sh.ot}h${monthly ? " (incl.)" : ""}` : "") + (sh.nd ? ` · ND ${sh.nd}h` : "");
/* per-day overtime hours as written on the time card */
function otInput(d, locked, onChange, hpd = 10, brk = 1) {
  const auto = paperOt(shiftHours(d.shift, 0), hpd, brk);
  return h("label", { class: "otin", title: t("otAuto") }, t("otDay"), h("input", { type: "number", step: 0.5, min: 0, max: 12, value: d.ot ?? "", placeholder: String(auto), disabled: locked, "aria-label": "OT hours", oninput: e => { d.ot = e.target.value === "" ? null : Math.max(0, +e.target.value || 0); onChange(); } }), "h");
}
/* shift picker: preset list + "time card" with in/out time inputs; value is "8-18" or "HH:MM-HH:MM" */
function shiftPicker(d, locked, onChange, fillShift) {
  const custom = d.shift && !isPreset(d.shift);
  const selEl = sel([["", t("off")], ...SHIFTS.map(v => [v, SHIFT_LABEL(v)]), ["custom", t("custom")]], custom ? "custom" : d.shift, { disabled: locked, "aria-label": "shift", onchange: e => {
    const v = e.target.value;
    if (v === "custom") { const p = parseShift(d.shift || fillShift) || { start: 480, end: 1080 }; d.shift = `${mm(p.start)}-${mm(p.end)}`; }
    else d.shift = v;
    if (!d.shift && DAY_TYPES[d.type].worked) d.type = "off"; if (d.shift && !DAY_TYPES[d.type].worked) d.type = "regular"; onChange(); } });
  if (!custom) return [selEl];
  const p = parseShift(d.shift);
  const tIn = h("input", { type: "time", value: mm(p.start), disabled: locked, "aria-label": t("inT"), oninput: e => { if (e.target.value) { d.shift = `${e.target.value}-${mm(parseShift(d.shift).end)}`; onChange(false); } } });
  const tOut = h("input", { type: "time", value: mm(p.end), disabled: locked, "aria-label": t("outT"), oninput: e => { if (e.target.value) { d.shift = `${mm(parseShift(d.shift).start)}-${e.target.value}`; onChange(false); } } });
  return [selEl, h("div", { class: "row", style: "grid-column:1/-1;gap:4px;flex-wrap:nowrap" }, tIn, h("span", { class: "muted" }, "→"), tOut)];
}
const mm = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/* ================= PAYROLL TAB ================= */
function defaultPay() {
  const p = periodForDate(today()); const half = p.half;
  return { employee_id: "", month: p.start.slice(0, 7), half, start: p.start, end: p.end, id: null, status: "draft", loaded: false,
    pay_type: "daily", daily_rate: +S.settings.min_wage || 718, monthly_rate: +S.settings.kitchen_monthly || 30000, allowance_per_day: 0,
    break_hours: +S.settings.break_hours || 1, days: [], late_minutes: 0, incentive: 0, other_deduction: 0,
    gov: { sss: !!S.settings.sss_on, philhealth: !!S.settings.philhealth_on, pagibig: !!S.settings.pagibig_on, share: +S.settings.gov_share || 0.5 },
    ledger: [], paid_on: null, paid_via: null, pay_via: "CASH", pay_split: 0, pay_rest: "CASH", pay_fee: 0, pay_by: null, restDow: 1, fillShift: "8-18" };
}
function emptyDay(date) { return { date, shift: "", type: "off" }; }
/* 1–15 payroll after a 31-day month: the previous month's 30th (day + night) and 31st come in as carried rows (소급 이월).
   Taken from what's already in this payroll, else the 16–30 payroll's roster, else the Cash Book plan.
   A carried date the 16–30 payroll already paid (older rule / paid leave) is kept as "excluded" so it is never paid twice. */
const carryNorm = d => { if (d.prevPaid) { d.shift = ""; d.type = "off"; } return d; };
/* clock-ins paired per business day, with the manager's decisions:
   late clock-out paid only when approved (every minute) — pending / rejected / hall Cash Book / personal → cut at the scheduled end;
   early clock-in paid from the actual time only when approved as work; late clock-in approved = paid from the scheduled start (no cut),
   pending / rejected late clock-in and early clock-out always cut */
function decidedPunches(rows) {
  const at = r => r.punched_at || r.at;
  const by = pairPunches(rows.map(r => ({ kind: r.kind, at: at(r) })));
  const outSt = new Map(rows.filter(r => r.kind === "out").map(r => [new Date(at(r)).getTime(), r.mode === "personal" || r.mode === "cashbook" ? "rejected" : r.status || "ok"]));
  const inSt = new Map(rows.filter(r => r.kind === "in").map(r => [new Date(at(r)).getTime(), r.mode === "personal" ? "ok" : r.status || "ok"]));
  for (const x of Object.values(by)) {
    const si = x.in ? inSt.get(x.in.getTime()) : null, so = x.out ? outSt.get(x.out.getTime()) : null;
    x.inOk = si === "approved";
    x.minExtra = so === "approved" ? 0 : so === "pending" || so === "rejected" ? Infinity : 60;
    x.pending = si === "pending" || so === "pending";
  }
  return by;
}
/* the paid part of a day's clock-in against the planned shift */
const paidOf = (x, plan) => plan && parseShift(plan) && x.shift ? paidShift(plan, x.shift, x.minExtra, x.inOk) : x.shift;
/* put clock-ins (with decisions) on the payroll days; returns { n filled, inc incomplete } */
function applyPunchRows(P, rows) {
  const by = decidedPunches(rows); let n = 0, inc = 0;
  for (const d of P.days) { const x = by[d.date]; if (!x) continue;
    if (x.shift) { const plan = DAY_TYPES[d.type]?.worked && d.shift && !d.card ? d.shift : (d.plan || ""); d.plan = plan || undefined; d.card = x.shift.replace("-", "–"); d.shift = paidOf(x, plan); if (!DAY_TYPES[d.type]?.worked) d.type = "regular"; n++; if (d.carry) carryNorm(d); } else { inc++; } }
  return { n, inc };
}
async function carryRows(P, emp, saved, plan) {
  if (!P.carry.length) return [];
  const mine = Object.fromEntries((saved || []).filter(d => d.carry).map(d => [d.date, d]));
  // carried-in days come from the payroll just before: 16–30 → the 15th of the same month's 1–15 · 1–15 → last month's 30th/31st
  let prev = null; try { prev = await db.getPayroll(emp.id, P.carry[0].slice(0, 8) + (+P.half === 2 ? "01" : "16")); } catch { }
  if (+P.half !== 2 && prev && prev.status === "paid" && prev.period_end === P.carry[1]) return [];   // old 16–31 period: the 31st was already paid
  const prevBy = Object.fromEntries((prev?.days || []).map(d => [d.date, d]));
  const prevPaid = new Set(((prev?.status === "paid" || prev?.shared_at) ? prev?.result?.rows || [] : []).filter(r => !r.carry && (DAY_TYPES[r.type]?.worked || r.type === "sil" || +r.amount > 0)).map(r => r.date));
  if (!plan && P.carry.some(d => !mine[d] && !prevBy[d])) { plan = {}; try { plan = Object.fromEntries((await db.cashbookShifts(P.carry[0], P.carry[P.carry.length - 1])).filter(r => String(r.staff_name || "").trim().toLowerCase() === String(emp.name).trim().toLowerCase() && r.shift).map(r => [r.day, r.shift])); } catch { } }
  return P.carry.map(date => carryNorm({ ...(mine[date] || prevBy[date] || planDay(date, (plan || {})[date])), date, carry: true, ...(prevPaid.has(date) ? { prevPaid: true } : {}) }));
}
async function loadPay(P) {
  const emp = S.employees.find(e => e.id === P.employee_id);
  P.pay_type = payTypeOf(emp);
  const [y, m] = P.month.split("-").map(Number); const p = periodOf(y, m, P.half); P.start = p.start; P.end = p.end; P.carry = p.carry || [];
  const dates = datesBetween(P.start, P.end);
  if (emp) {
    const row = await db.getPayroll(P.employee_id, P.start);
    if (row) {
      Object.assign(P, { id: row.id, status: row.status, daily_rate: +row.daily_rate, monthly_rate: +row.monthly_rate || +emp.monthly_rate, allowance_per_day: +row.allowance_per_day,
        break_hours: +row.break_hours, late_minutes: row.late_minutes, incentive: +row.incentive, other_deduction: +row.other_deduction, gov: row.gov, paid_on: row.paid_on, paid_via: row.paid_via, shared_at: row.shared_at || null, ack_at: row.ack_at || null, note: row.note || "", result: row.result || null, pay_via: row.result?.payout?.via || row.paid_via || "CASH", pay_split: +(row.result?.payout?.split || 0), pay_rest: row.result?.payout?.rest || "CASH", pay_fee: +(row.result?.payout?.fee || 0), pay_by: row.result?.payout?.by || null });
      if (row.status !== "paid" && !row.result?.payout && recvPref(emp, "pay")) Object.assign(P, prefPay(recvPref(emp, "pay")));   // 💳 staff choice (owner 12/01)
      if (row.status !== "paid") P.gov = { share: 0.5, ...(row.gov || {}), fixed: govFixedOf(emp) };   // saved payroll: keep the ticks as saved
      const byDate = Object.fromEntries((row.days || []).map(d => [d.date, d]));
      if (row.status === "paid") { P.end = row.period_end; P.days = (row.days || []).slice(); }   // paid: exactly what was paid (old 16–31 periods too)
      else P.days = [...await carryRows(P, emp, row.days), ...dates.map(d => byDate[d] && !byDate[d].carry ? byDate[d] : emptyDay(d))];
    } else {
      Object.assign(P, { id: null, status: "draft", break_hours: breakFor(emp, S.settings.break_hours), daily_rate: +emp.daily_rate, monthly_rate: +emp.monthly_rate || +S.settings.kitchen_monthly, allowance_per_day: +emp.allowance_per_day || 0,
        late_minutes: 0, incentive: 0, other_deduction: 0, paid_on: null, paid_via: null, shared_at: null, note: "", result: null, pay_via: emp.info?.gcash ? "GCASH" : "CASH", pay_split: 0, pay_rest: "CASH", pay_fee: 0, pay_by: null, ...prefPay(recvPref(emp, "pay")),
        gov: govFor(emp, { sss: !!S.settings.sss_on, philhealth: !!S.settings.philhealth_on, pagibig: !!S.settings.pagibig_on, share: +S.settings.gov_share || 0.5 }, P.end) });
      // 새 급여: 스케줄표(계획) 기준으로 미리 채움 — 실제 출퇴근은 "앱 출퇴근 불러오기"로 덮어쓰기
      let plan = {}; try { plan = Object.fromEntries((await db.cashbookShifts(P.carry[0] || P.start, P.end)).filter(r => String(r.staff_name || "").trim().toLowerCase() === String(emp.name).trim().toLowerCase() && r.shift).map(r => [r.day, r.shift])); } catch { }
      P.days = [...await carryRows(P, emp, null, plan), ...dates.map(d => planDay(d, plan[d]))];
    }
    // open payroll: app clock-ins (with the manager's approve / reject) go on the schedule automatically
    if (P.status !== "paid" && !P.shared_at) { try { applyPunchRows(P, await db.listPunches(P.employee_id, P.carry[0] || P.start, P.end)); } catch { } }
    // 결석 알리기: no clock-in that day → excused (proof approved) / absent (owner 2026-11-17)
    if (P.status !== "paid" && !P.shared_at) { try { applyAbsences(P.days, await db.listAbsences({ employeeId: P.employee_id, from: P.carry[0] || P.start, to: P.end })); } catch { } }
    // New Year event days (12/31 shift, 1/1 store duty) are paid separately, never in the regular cutoff (owner 2026-11-10)
    if (P.status !== "paid" && !P.shared_at) for (const d of P.days) if (EV_DAYS.has(d.date) && (d.shift || DAY_TYPES[d.type]?.worked)) {
      d.card = (d.card ? d.card + " · " : "") + evL("별도 지급", "paid separately"); d.shift = ""; d.type = "off"; d.sepPay = true; }
    if (P.status !== "paid" && !P.shared_at) applyHolidays(P.days, HOL);   // public holidays included from the start
    try { P.mpv = new Set((await db.reqMpvDays(P.carry[0] || P.start, P.end, P.employee_id)).map(k => k.split("|").pop())); } catch { P.mpv = new Set(); }
    if (P.status !== "paid" && !P.shared_at) for (const d of P.days) { if (d.type === "sil" && P.mpv.has(d.date)) d.mpv = true; else delete d.mpv; }
    const led = await db.listLedger({ employeeId: P.employee_id });
    // rows recorded after a payroll was finalized are added to that payroll itself by the pr_late_adv trigger (owner 2026-12-20: December never spills into the next year)
    const inPeriod = l => periodForDate(l.biz_date).start === P.start;
    P.ledger = led.filter(l => (P.id && l.payroll_id === P.id) || (!l.payroll_id && inPeriod(l)));
    if (emp.position !== "waiter") P.ledger = P.ledger.filter(l => l.kind !== "shortage" || l.self_req_at);   // 교대 확인: 본인이 고른 급여 차감은 직책 상관없이

  } else { P.days = dates.map(d => emptyDay(d)); P.ledger = []; }
}
function payOpts(P) {
  const sum = k => P.ledger.filter(l => l.kind === k && (k !== "shortage" || (l.verified && l.authorized))).reduce((a, l) => a + +l.amount, 0);
  const o = { scheme: schemeOf(S.employees.find(e => e.id === P.employee_id)), payType: P.pay_type, daily: P.daily_rate, monthly: P.monthly_rate, breakHrs: P.break_hours, allowancePerDay: P.allowance_per_day,
    lateMinutes: P.late_minutes, incentive: P.incentive, bonus: sum("bonus"), retro: sum("retro"), advances: sum("advance"), shortage: sum("shortage"),
    otherDeduction: (+P.other_deduction || 0) + sum("other"), gov: P.gov, govShare: +P.gov.share === 1 ? (+P.half === 2 ? 1 : 0) : 0.5, hoursPerDay: +S.settings.hours_per_day || 10, latePenalty: S.settings.late_penalty !== false, monthlyBasic: +S.settings.monthly_basic || 25945, otIncluded: S.settings.monthly_ot_incl ?? 1 };
  return o;
}
async function renderPay() {
  const main = document.getElementById("main");
  if (!S.pay) S.pay = defaultPay();
  if (!S.pay.loaded) { await loadPay(S.pay); S.pay.loaded = true; }
  const P = S.pay;
  const emp = S.employees.find(e => e.id === P.employee_id);
  const owner = S.user?.role === "owner";
  const locked = P.status === "paid" || !!P.shared_at;   // paid, or finalized & shown to the employee → figures fixed
  // a paid payroll shows the figures it was paid with (stored result), not a fresh recomputation
  const calc = () => locked && P.result && P.result.net != null ? { ...P.result } : computePayroll(paidDays(P.days), payOpts(P));
  const R = calc();
  const monthly = P.pay_type === "monthly";
  const re = async () => { P.loaded = false; render(); };

  // --- header ---
  const empSel = sel([["", "—"], ...S.employees.filter(e => onPayroll(e, P.start) || e.id === P.employee_id).map(e => [e.id, e.name])], P.employee_id, { id: "pEmp", onchange: async e => { P.employee_id = e.target.value; await re(); } });
  const monthIn = h("input", { type: "month", id: "pMonth", value: P.month, onchange: async e => { P.month = e.target.value; await re(); } });
  const halfSel = sel([[1, t("first")], [2, t("second")]], P.half, { id: "pHalf", onchange: async e => { P.half = +e.target.value; await re(); } });
  const numIn = (id, key, step, obj = P) => h("input", { type: "number", id, value: obj[key], step, min: 0, disabled: locked, oninput: e => { obj[key] = +e.target.value || 0; refresh(); } });
  const headFields = [field(t("employee"), empSel)];
  headFields.push(field(t("month"), monthIn), field(t("period"), halfSel));
  if (monthly) headFields.push(field(t("monthlyRate"), numIn("pMonthly", "monthly_rate", 100)));
  else headFields.push(field(t("daily"), numIn("pDaily", "daily_rate", 1)));
  headFields.push(field(t("breakH"), numIn("pBreak", "break_hours", 0.5)));
  if (emp?.position === "rider") headFields.push(field(t("allowDay"), numIn("pAllow", "allowance_per_day", 10)));
  const note = monthly ? t("monthlyNote") : emp?.position === "rider" ? t("riderNote") : null;
  const head = h("div", { class: "card" },
    h("div", { class: "row" }, h("button", { class: "btn sm ghost", type: "button", id: "pay-back", onclick: () => { S.tab = "due"; render(); } }, "← " + t("tab_due")), h("h2", {}, t("tab_pay")), h("span", { class: "sp" }), P.id && h("span", { class: "pill " + (P.status === "paid" ? "paid" : P.shared_at ? "paid" : "draft") }, P.status === "paid" ? t("paid") : P.shared_at ? t("sharedPill") : t("draft")), P.id && (P.shared_at || P.status === "paid") && h("span", { class: "pill " + (P.ack_at ? "paid" : "draft"), title: P.ack_at ? new Date(P.ack_at).toLocaleString() : "" }, P.ack_at ? t("ackPill") : t("ackWait")),
      emp && h("span", { class: "pill " + (emp.position || "") }, t("pos_" + emp.position), " · ", t("pt_" + P.pay_type).split(" (")[0], " · ", t("scheme_" + schemeOf(emp)))),
    h("div", { class: "grid2" }, headFields), note && h("small", { class: "muted" }, note), P.note && h("div", { class: "muted", style: "white-space:pre-line;padding:8px 10px;border-left:3px solid var(--gold);background:var(--bg);border-radius:6px" }, "📝 " + String(P.note).replaceAll("[[ACK]]", "\n\n✍ ")));

  // --- roster ---
  const rosterEl = h("div", { class: "roster", id: "roster" });
  const sumEl = h("p", { class: "muted", id: "rosterSum" });
  const summary = () => summaryText(R);
  const paper = schemeOf(emp) === "paper";
  const hrsText = sh => hrsLine(sh, paper, monthly, +S.settings.hours_per_day || 10, P.break_hours);
  const refreshHrs = d => { const el = rosterEl.querySelector(`.hrs[data-d="${d.date}"]`); if (el) el.textContent = hrsText(DAY_TYPES[d.type]?.worked ? shiftHours(d.shift, dayBreak(d, P.break_hours)) : null); };
  function drawRoster() {
    rosterEl.innerHTML = "";
    for (const d of P.days) {
      const dt = new Date(d.date + "T00:00:00"); const dow = dt.getDay(); const wk = dow === 5 || dow === 6;   // 주말 = 금·토
      const toggle = () => { if (locked) return; if (d.type === "off") { d.shift = d.shift || P.fillShift; d.type = "regular"; } else { d.shift = ""; d.type = "off"; d.ot = null; } drawRoster(); refresh(); };
      const tag = d.abs ? absTag(d) : d.type === "sil" && P.mpv?.has(d.date) ? "MPV · " + evL("개근휴가", "monthly paid vacation") : HOL[d.date] && !d.carry ? "🎌 " + (HOL[d.date].kind === "regular" ? t("holReg") : t("holSp")) : d.carry ? (paidDays([d]).length ? t("carryIn") : t("carryInNone")) : carriesOver(d.date, d.shift) ? t("carryOut") : "";
      const lbl = h("div", { class: "d", role: "button", title: t("off"), style: locked ? "" : "cursor:pointer", onclick: toggle }, t("dow")[dow], h("b", {}, (d.carry ? +d.date.slice(5, 7) + "/" : "") + +d.date.slice(8)), tag && h("small", { class: "carryTag" }, tag));
      const sh = DAY_TYPES[d.type]?.worked ? shiftHours(d.shift, dayBreak(d, P.break_hours)) : null;
      const cls = "day" + (d.carry ? " carry" : "") + (!d.carry && carriesOver(d.date, d.shift) ? " carryOut" : "") + (HOL[d.date] ? " hol" : "") + (d.type === "off" ? " off" : "") + (d.type === "sil" || d.type === "excused" ? " sil" : "") + (/holiday|special|absent/.test(d.type) ? " hol" : "") + (wk ? " wknd" : "");
      const shiftCtl = shiftPicker(d, locked, (redraw = true) => { if (redraw || d.carry || [15, 30].includes(+d.date.slice(8))) drawRoster(); else { refreshHrs(d); const o = rosterEl.querySelector(`.otin[data-d="${d.date}"] input`); if (o) o.placeholder = String(paperOt(shiftHours(d.shift, 0), +S.settings.hours_per_day || 10, P.break_hours)); } refresh(); }, P.fillShift);
      const typeSel = sel(dayTypesFor(schemeOf(emp), P.pay_type).map(k => [k, t("type_" + k)]), d.type, { disabled: locked, "aria-label": "day type", onchange: e => { d.type = e.target.value; if (!DAY_TYPES[d.type].worked) d.shift = ""; else if (!d.shift) d.shift = P.fillShift; drawRoster(); refresh(); } });
      const hrsEl = h("div", { class: "hrs", "data-d": d.date }, hrsText(sh));
      const otEl = DAY_TYPES[d.type]?.worked && !monthly && paper ? otInput(d, locked, refresh, +S.settings.hours_per_day || 10, P.break_hours) : null; if (otEl) otEl.dataset.d = d.date;
      rosterEl.append(h("div", { class: cls }, lbl, shiftCtl[0], typeSel, shiftCtl[1], otEl, hrsEl));
    }
    sumEl.textContent = summary();
  }
  let fillRow;
  {
    const fillSel = sel(SHIFTS.map(v => [v, SHIFT_LABEL(v)]), P.fillShift, { onchange: e => P.fillShift = e.target.value });
    const fillBtn = h("button", { class: "btn sm", type: "button", id: "fillAll", disabled: locked, onclick: () => { for (const d of P.days) { d.shift = P.fillShift; d.type = "regular"; } drawRoster(); refresh(); } }, t("fillAll"));
    const schedBtn = h("button", { class: "btn sm", type: "button", id: "fromSched", disabled: locked || !emp, onclick: async () => {
      try {
        const rows = (await db.cashbookShifts(P.carry?.[0] || P.start, P.end)).filter(r => String(r.staff_name || "").trim().toLowerCase() === String(emp.name).trim().toLowerCase() && r.shift);
        if (!rows.length) return toast(t("schedNone"));
        const by = Object.fromEntries(rows.map(r => [r.day, r.shift]));
        let n = 0;
        for (const d of P.days) { const sh = by[d.date]; if (!sh) continue; n++;
          if (sh === "off") { d.shift = ""; d.type = "off"; } else if (sh === "sil") { d.shift = ""; d.type = "sil"; } else if (SHIFTS.includes(sh)) { d.shift = sh; if (!DAY_TYPES[d.type]?.worked) d.type = "regular"; }
          if (d.carry) carryNorm(d); }
        drawRoster(); refresh(); toast(tf("schedLoaded", { n }));
      } catch (e) { toast(errMsg(e)); } } }, t("fromSched"));
    const punchBtn = h("button", { class: "btn sm primary", type: "button", id: "fromPunch", disabled: locked || !emp, onclick: async () => {
      try {
        const rows = await db.listPunches(P.employee_id, P.carry?.[0] || P.start, P.end);
        if (!rows.length) return toast(t("punchNone"));
        const { n, inc } = applyPunchRows(P, rows);
        applyHolidays(P.days, HOL); drawRoster(); refresh(); toast(tf("punchLoaded", { n, x: inc ? tf("punchIncomplete", { n: inc }) : "" }));
      } catch (e) { toast(errMsg(e)); } } }, t("fromPunch"));
    fillRow = h("div", { class: "row" }, punchBtn, fillSel, fillBtn, schedBtn, h("span", { class: "muted" }, t("weekendHelp")));
  }
  const punchBox = h("div", { class: "list" });
  const punchDet = h("details", { ontoggle: async e => { if (e.target.open) await loadPunchList(); } }, h("summary", { class: "muted" }, t("punchList")), punchBox);
  async function loadPunchList() {
    if (!emp) return; punchBox.innerHTML = "";
    try {
      const rows = await db.listPunches(P.employee_id, P.start, P.end);
      for (const r of rows) punchBox.append(h("div", { class: "item" },
        h("div", { class: "t" }, t(r.kind === "in" ? "punchIn" : "punchOut"), r.source === "admin" ? h("span", { class: "pill draft", style: "margin-left:6px" }, t("punchAdmin")) : null,
          r.status && r.status !== "ok" ? h("span", { class: "pill " + (r.status === "approved" ? "paid" : r.status === "rejected" ? "late" : "draft"), style: "margin-left:6px" }, t(r.status === "rejected" ? "rv_st_rejected" : "st_" + r.status)) : null),
        h("div", { class: "s" }, fmtDT(r.punched_at) + (r.reason ? " · " + r.reason : "")),
        owner && h("button", { class: "btn sm danger m", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.deletePunch(r.id); await loadPunchList(); }) }, "✕")));
      if (!rows.length) punchBox.append(h("span", { class: "muted" }, t("punchNone")));
      if (owner) {
        const kind = sel([["in", t("punchIn")], ["out", t("punchOut")]], "in", {}), at = h("input", { type: "datetime-local", value: P.start + "T08:00" });
        punchBox.append(h("div", { class: "row" }, kind, at, h("button", { class: "btn sm", type: "button", onclick: async () => { if (!at.value) return;
          try { await db.addPunch({ employee_id: P.employee_id, kind: kind.value, punched_at: new Date(at.value).toISOString() }); await loadPunchList(); } catch (e) { toast(errMsg(e)); } } }, "+ " + t("punchAdd"))));
      }
    } catch (e) { punchBox.append(h("span", { class: "err" }, errMsg(e))); }
  }
  const roster = h("div", { class: "card" }, h("h2", {}, t("roster")), fillRow, h("small", { class: "muted" }, t("fillHelp")), h("small", { class: "muted" }, t("carryHelp")), rosterEl, sumEl, punchDet);

  // --- adjustments & deductions ---
  const adjFields = [];
  adjFields.push(field(t("late"), numIn("pLate", "late_minutes", 1), t(paper ? "lateHelp" : "lateHelpC") + money(R.perMinute)));
  adjFields.push(field(t("incentive"), numIn("pInc", "incentive", 1)), field(t("other"), numIn("pOth", "other_deduction", 1)));
  const govBox = (k, label) => h("label", { class: "check" }, h("input", { type: "checkbox", id: "g_" + k, checked: !!P.gov[k], disabled: locked, onchange: e => { P.gov[k] = e.target.checked; refresh(); } }), label, +(P.gov.fixed || {})[k] > 0 ? h("small", { class: "muted" }, ` ₱${money(P.gov.fixed[k])}/${t("perMonth")}`) : null);
  const shareSel = sel([[0.5, t("govShare")], [1, t("govFull")]], P.gov.share, { disabled: locked, onchange: e => { P.gov.share = +e.target.value; refresh(); } });
  const ledList = h("div", { class: "list" });
  for (const l of P.ledger) ledList.append(h("div", { class: "item", onclick: () => ledgerForm(l, re) },
    h("div", { class: "t" }, t("k_" + l.kind), l.kind === "shortage" && !(l.verified && l.authorized) && h("span", { class: "pill draft", style: "margin-left:6px" }, t("notDeducted"))),
    h("div", { class: "s" }, l.biz_date, noteOf(l) ? ` · ${noteOf(l)}` : ""), h("div", { class: "m money " + (PLUS_KINDS.has(l.kind) ? "pos" : "neg") }, (PLUS_KINDS.has(l.kind) ? "+" : "−") + money(l.amount))));
  // payment method stays editable for the owner even after the payroll is finalized or paid (figures don't change)
  async function savePayout() {
    if (!locked || !P.id || !P.result) return refresh();
    try { await db.savePayroll({ id: P.id, result: { ...P.result, payout: payoutOf(P, P.result, emp) }, ...(P.status === "paid" ? { paid_via: P.pay_via } : {}) }); toast(t("saved")); await re(); } catch (e) { toast(errMsg(e)); }
  }
  const payViaSel = sel(PAY_OPTS, P.pay_via || "CASH", { disabled: !owner, onchange: e => { P.pay_via = e.target.value; P.pay_by = null; if (![P.pay_via, P.pay_rest].some(v => WALLET_FEE.includes(v))) P.pay_fee = 0; savePayout(); } });
  const restSel = sel(PAY_OPTS, P.pay_rest || "CASH", { id: "pRest", disabled: !owner, style: "width:auto", onchange: e => { P.pay_rest = e.target.value; P.pay_by = null; if (![P.pay_via, P.pay_rest].some(v => WALLET_FEE.includes(v))) P.pay_fee = 0; savePayout(); } });
  // 💳 what the employee chose (owner 2026-12-01) — the payout follows it; owner can still change it here (e.g. no GCash balance)
  const myPref = recvPref(emp, "pay");
  const prefLine = h("div", { id: "pPref", style: "font-size:13px;margin:2px 0" });
  const drawPref = () => { prefLine.innerHTML = ""; prefLine.append(myPref ? h("span", { style: samePayout(P, myPref) ? "color:var(--ok,#1a7f37)" : "color:var(--bad);font-weight:700" },
      "💳 " + evL("직원이 고른 방법: ", "Employee chose: ") + recvText(myPref, emp, R.net) + (samePayout(P, myPref) ? " ✓" : " — " + evL("지금 지급 방법과 달라요", "differs from the payout below")),
      !samePayout(P, myPref) && owner ? h("button", { class: "btn sm", type: "button", style: "margin-left:6px", onclick: () => { Object.assign(P, prefPay(myPref)); payViaSel.value = P.pay_via; restSel.value = P.pay_rest; splitIn.value = P.pay_split || ""; savePayout(); } }, evL("직원 선택대로", "Use employee's choice")) : null)
    : h("span", { class: "muted" }, "💳 " + evL("직원이 아직 받는 방법을 안 골랐어요", "Employee has not picked how to receive yet"))); };
  // GCash · Maya 송금 수수료 (사장님 2026-11-21) — 직원 실수령은 그대로, 캐시북에서 같은 계좌에서 같이 빠짐
  const feeIn = h("input", { type: "number", id: "pFee", value: P.pay_fee || "", step: 1, min: 0, placeholder: "0", style: "width:80px", disabled: !owner, oninput: e => { P.pay_fee = +e.target.value || 0; if (!locked) refresh(); }, onchange: () => { if (locked) savePayout(); } });
  const feeBox = h("span", { class: "row", id: "pFeeBox", style: "gap:6px" }, h("span", { class: "muted" }, t("payFee")), feeIn);
  const splitIn = h("input", { type: "number", id: "pSplit", value: P.pay_split, step: 100, min: 0, disabled: !owner, oninput: e => { P.pay_split = +e.target.value || 0; P.pay_by = null; if (!locked) refresh(); }, onchange: () => { if (locked) savePayout(); } });
  const ded = h("div", { class: "card" }, h("h2", {}, t("deductions")),
    h("div", { class: "grid2" }, adjFields),
    h("div", { class: "row" }, h("b", {}, t("ledgerAuto")), h("span", { class: "sp" }), emp && h("button", { class: "btn sm", type: "button", onclick: () => ledgerForm({ employee_id: emp.id, kind: "advance", biz_date: P.end, amount: "" }, re) }, "+ " + t("led_add"))),
    P.ledger.length ? ledList : h("span", { class: "muted" }, t("none")),
    h("div", { class: "row" }, h("b", {}, t("payout")), payViaSel, h("span", { class: "muted" }, t("payoutSplit")), splitIn, h("span", { class: "muted" }, evL("나머지", "rest")), restSel, feeBox, h("span", { class: "muted", id: "payRest" })), prefLine, h("small", { class: "muted" }, t("payoutHelp")),
    h("div", { class: "row" }, h("b", {}, t("gov")), shareSel), h("div", { class: "row" }, govBox("sss", "SSS"), govBox("philhealth", "PhilHealth"), govBox("pagibig", "Pag-IBIG")), h("small", { class: "muted" }, t("govHelp")));

  // --- result ---
  const tbl = h("table");
  function drawResult() { const pr = document.getElementById("payRest"), po = payoutOf(P, R, emp), fb = document.getElementById("pFeeBox");
    const wp = po.parts.find(x => WALLET_FEE.includes(x.via));
    if (fb) fb.style.display = wp ? "" : "none";
    if (pr) pr.textContent = (po.parts.length > 1 ? `→ ${payoutText(po, emp)}` : "") + (po.fee && wp ? ` · ${tf("payFeeTot", { v: viaLabel(wp.via), a: money(Math.round((+wp.amount + po.fee) * 100) / 100) })}` : ""); drawPref(); tbl.innerHTML = ""; tbl.append(...resultRows(R, P)); document.getElementById("barNet").textContent = money(R.net); for13.textContent = `${t("for13")}: ₱${money(R.basicFor13th)}`; }
  const for13 = h("small", { class: "muted" });
  const result = h("div", { class: "card" }, h("h2", {}, t("result")), h("div", { class: "tbl" }, tbl), for13);

  // --- actions ---
  const bar = h("div", { class: "bar" }, h("div", { class: "in" },
    h("div", {}, h("div", { class: "lbl" }, t("netLbl"), emp ? ` · ${emp.name}` : "", ` · ${periodLabel(P.start, P.end)}`), h("div", { class: "net" }, "₱", h("span", { id: "barNet" }, "0"))),
    h("span", { class: "sp" }),
    P.id && h("button", { class: "btn", type: "button", onclick: () => payslip(P, emp, R) }, t("slip")),
    owner && !locked && h("button", { class: "btn primary", type: "button", onclick: () => save(false) }, t("save")),
    owner && !locked && P.id && h("button", { class: "btn", type: "button", title: t("shareHelp"), onclick: () => save(false, { shared_at: new Date().toISOString() }) }, t("share")),
    owner && P.status !== "paid" && P.shared_at && h("button", { class: "btn ghost", type: "button", onclick: async () => { try { await db.savePayroll({ id: P.id, shared_at: null }); await re(); } catch (e) { toast(errMsg(e)); } } }, t("unshare")),
    owner && P.status !== "paid" && P.id && h("button", { class: "btn", type: "button", onclick: () => markPaid() }, t("markPaid")),
    owner && P.status === "paid" && h("button", { class: "btn", type: "button", onclick: () => unpay() }, t("unpay")),
    owner && P.id && h("button", { class: "btn danger sm", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.detachLedger(P.id); await db.deletePayroll(P.id); toast(t("deleted")); await re(); }) }, t("delete"))));

  main.append(head, roster, ded, result, bar);
  drawRoster(); drawResult();

  function refresh() { Object.assign(R, calc()); drawResult(); sumEl.textContent = summary(); }
  async function save(paid, extra = {}) {
    if (!P.employee_id) return toast(t("pickEmp"));
    const res = P.shared_at && P.result && P.result.net != null ? { ...P.result } : computePayroll(paidDays(P.days), payOpts(P));   // finalized: keep the shared figures
    res.payout = payoutOf(P, res, emp);
    res.ledgerItems = P.ledger.map(l => ({ kind: l.kind, biz_date: l.biz_date, amount: +l.amount, note: l.note || "", note_en: l.note_en || "", verified: l.verified, authorized: l.authorized }));
    try {
      const row = await db.savePayroll({ id: P.id || undefined, employee_id: P.employee_id, period_start: P.start, period_end: P.end, pay_type: P.pay_type, daily_rate: P.daily_rate, monthly_rate: P.monthly_rate, allowance_per_day: P.allowance_per_day,
        break_hours: P.break_hours, days: P.days, late_minutes: P.late_minutes, incentive: P.incentive, other_deduction: P.other_deduction, gov: P.gov, result: res, status: paid ? "paid" : P.status, ...extra });
      await db.attachLedger(P.ledger.map(l => l.id), row.id);
      P.id = row.id; toast(t("saved")); await re();
    } catch (e) { toast(errMsg(e)); }
  }
  function markPaid() {
    const dIn = h("input", { type: "date", id: "paidOn", value: today() });
    const vIn = sel(PAY_OPTS, P.paid_via || P.pay_via || "CASH", { id: "paidVia" });
    const [fIn, fField] = feeField(vIn, P.pay_fee, "paidFee");
    const close = sheet([h("h3", {}, t("markPaid")), h("div", { class: "grid2" }, field(t("paidOn"), dIn), field(t("paidVia"), vIn), fField),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", onclick: async () => { close();
        P.pay_via = vIn.value; P.pay_fee = WALLET_FEE.includes(vIn.value) ? +fIn.value || 0 : (+P.pay_split > 0 && WALLET_FEE.includes(P.pay_rest) && P.pay_rest !== vIn.value ? P.pay_fee : 0);
        await save(true, { paid_on: dIn.value, paid_via: vIn.value }); } }, t("markPaid")))]);
  }
  async function unpay() { try { await db.savePayroll({ id: P.id, status: "draft", paid_on: null, paid_via: null }); await re(); } catch (e) { toast(errMsg(e)); } }
}

function payslip(P, emp, R) {
  const days = h("div", { class: "tbl" }, h("table", {}, h("tr", {}, h("th", {}, "Date"), h("th", {}, R.rows.some(r => r.card) ? "Time card" : "Shift"), h("th", {}, "Type"), h("th", { class: "r" }, "Hrs"), h("th", { class: "r" }, "OT"), R.ndHours ? h("th", { class: "r" }, "ND") : null, h("th", { class: "r" }, "₱")),
    R.rows.filter(r => r.type !== "off").map(r => h("tr", {}, h("td", {}, r.date.slice(5)), h("td", {}, r.card || (r.shift ? SHIFT_LABEL(r.shift) : "—")), h("td", {}, t("type_" + r.type)), h("td", { class: "r" }, r.hours || ""), h("td", { class: "r" }, r.ot ? `+${r.ot}h` : ""), R.ndHours ? h("td", { class: "r" }, r.nd || "") : null, h("td", { class: "r" }, money(r.amount))))));
  const rate = P.pay_type === "monthly" ? `₱${money(P.monthly_rate)}/mo` : `₱${money(P.daily_rate)}/day`;
  const close = sheet(h("div", { class: "slip" },
    h("div", { class: "head" }, h("div", {}, h("b", {}, "PALTONG RESTAURANT"), h("div", { class: "muted" }, "603 Remedios St. Malate Manila")), h("div", {}, h("b", {}, t("slip")), h("div", { class: "muted" }, `${P.start} ~ ${P.end}`))),
    h("div", { class: "grid2" }, h("div", {}, h("b", {}, fullName(emp)), h("div", { class: "muted" }, t("pos_" + (emp?.position || "other")))), h("div", {}, rate, h("div", { class: "muted" }, summaryText(R)))),
    h("table", {}, resultRows(R, P)), h("br"), days,
    h("p", { class: "muted" }, `${t("payLine")}: ${payoutText(slipPayout(R.payout || payoutOf(P, R, emp)), emp)}` + (P.status === "paid" ? ` · ${P.paid_on}` : "")), noteParts(P.note).main && h("div", { class: "slipNote" }, noteParts(P.note).main),
    h("div", { class: "sig" + (noteParts(P.note).acks.length ? " one" : "") }, h("div", {}, slipFinal(P) ? sigImg(mgrSig(), "") : null, "Employer / Paltong Restaurant" + (slipFinal(P) && mgrName() ? " · " + mgrName() : ""), h("br"), "Signature · Date"), noteParts(P.note).acks.length ? null : h("div", {}, slipSig(emp, P.ack_at), "Employee / " + fullName(emp), h("br"), "Signature · Date" + (P.ack_at && empSig(emp) ? " · " + fmtD(P.ack_at) : ""))),
    ackBlock(noteParts(P.note).acks, fullName(emp), P.ack_at && empSig(emp), P.ack_at),
    h("div", { class: "row noprint", style: "margin-top:14px" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("close")),
      h("button", { class: "btn", onclick: () => printSlip("detail") }, t("printA4")), h("button", { class: "btn", onclick: () => printSlip("simple") }, t("printSimple")),
      shareButton(() => document.querySelector("#sheetRoot .slip"), `Payslip - ${fullName(emp)} - ${P.start}~${P.end}`))));
}
// simple = 58mm receipt printer (print station): summary only, no day table; detail = A4 with the day table
// prints a copy of the open payslip on its own (top-level), so nothing else on the page (sheets, fixed bars,
// a leftover batch print) can blank the page
function printSlip(mode) {
  const src = document.querySelector("#sheetRoot .slip"); if (!src) return;
  clearPrint();
  const box = h("div", { id: "printOne" }); box.append(src.cloneNode(true)); document.body.append(box);
  document.body.classList.add("print-one"); document.body.classList.toggle("print-simple", mode === "simple");
  window.print(); // left in place until the next print (Android — see printOneDoc)
}

/* ================= SCHEDULE: everyone × every day — actual clock-ins (app) over the Cash Book plan ================= */
const SCH = { month: null, half: null };
async function renderSched() {
  const main = document.getElementById("main");
  if (!SCH.month) { const p = periodForDate(today()); SCH.half = p.half; SCH.month = p.start.slice(0, 7); }
  const [y, m] = SCH.month.split("-").map(Number); const p = { ...periodOf(y, m, SCH.half) }; if (p.monthEnd) p.end = p.monthEnd;
  const monthIn = h("input", { type: "month", value: SCH.month, onchange: e => { SCH.month = e.target.value; render(); } });
  const halfSel = sel([[1, t("first")], [2, t("second")]], SCH.half, { onchange: e => { SCH.half = +e.target.value; render(); } });
  const card = h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_sched")), h("span", { class: "sp" }), monthIn, halfSel), h("small", { class: "muted" }, t("sched_help")));
  const evSlot = h("div"); main.append(evSlot, card);
  eventAdminCard().then(c => { if (c) evSlot.append(c); });
  try {
    const [punches, plan, reqKeys, mpvKeys, suspKeys] = await Promise.all([db.listPunchesAll(p.start, p.end), db.cashbookShifts(p.start, p.end), db.reqOffDays(p.start, p.end), db.reqMpvDays(p.start, p.end), db.suspDays(p.start, p.end)]);
    const reqOff = new Set(reqKeys), mpvSet = new Set(mpvKeys), suspSet = new Set(suspKeys);
    const dates = datesBetween(p.start, p.end); const todayS = today();
    const byEmp = {}; for (const q of punches) (byEmp[q.employee_id] = byEmp[q.employee_id] || []).push({ id: q.id, kind: q.kind, at: q.punched_at, source: q.source, status: q.status, mode: q.mode });
    const owner = S.user?.role === "owner";
    const planBy = {}; for (const r of plan) planBy[String(r.staff_name).trim().toLowerCase() + "|" + r.day] = r.shift;
    const ORDER = ["waiter", "kitchen", "rider", "other"];
    const emps = S.employees.filter(e => onPayroll(e, p.start) && e.name !== "test").sort((a, b) => ORDER.indexOf(a.position) - ORDER.indexOf(b.position));
    const tbl = h("table", { class: "sched" },
      h("tr", {}, h("th", {}, t("employee")), ...dates.map(d => { const dt = new Date(d + "T00:00:00"); return h("th", { class: (d === todayS ? "today " : "") + ((dt.getDay() === 5 || dt.getDay() === 6) ? "wk" : "") }, `${+d.slice(8)}`, h("small", {}, t("dow")[dt.getDay()])); })),
      ...emps.flatMap((e, i) => { const by = decidedPunches(byEmp[e.id] || []);
        const grp = i === 0 || emps[i - 1].position !== e.position
          ? [h("tr", { class: "grp" }, h("th", { colspan: dates.length + 1 }, `${t("pos_" + e.position)} · ${emps.filter(x => x.position === e.position).length}`))] : [];
        return [...grp, h("tr", {}, h("td", { class: "nm" }, e.name), ...dates.map(d => {
          const a = by[d]; const pl = planBy[e.name.trim().toLowerCase() + "|" + d];
          const paid = a?.shift ? paidOf(a, pl) : "";
          const act = a ? (a.shift ? paid.replace("-", "–") + (a.pending ? " ⏳" : "") : (a.in ? fmtT(a.in) + "–?" : "?–" + fmtT(a.out))) : "";
          const real = a?.shift && paid !== a.shift ? t("sched_real") + " " + a.shift.replace("-", "–") : "";
          const raw = (byEmp[e.id] || []).filter(q => { const dt = new Date(q.at); const ds = fmtDate(dt); return ds === d || (ds === addDays(d, 1) && dt.getHours() < 12); });
          return h("td", { class: (a && a.incomplete ? "inc " : "") + (!a && (!pl || pl === "off" || pl === "sil") ? "off" : "") + (owner ? " edit" : ""), title: owner ? t("sched_tap") : "", onclick: owner ? () => punchDaySheet(e, d, raw) : null }, h("div", { class: "act" }, act || (pl && pl !== "off" && pl !== "sil" ? "" : t("sched_none"))), real ? h("div", { class: "real" }, real) : null, pl ? (() => { const key = e.name.trim().toLowerCase() + "|" + d, rq = pl === "off" && reqOff.has(key), sp = pl === "off" && suspSet.has(key); return h("div", { class: "pl" + (sp ? " susp" : rq ? " reqoff" : "") }, planLabel(pl, rq, pl === "sil" && mpvSet.has(key), sp)); })() : null);
        }))]; }));
    card.append(h("div", { class: "tbl" }, tbl));
  } catch (e) { card.append(h("p", { class: "err" }, errMsg(e))); }
}

/* ---- schedule cell → edit that day's clock records (owner) ---- */
function punchDaySheet(emp, date, raw) {
  const rows = raw.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
  const toLocal = at => { const d = new Date(at); return `${fmtDate(d)}T${fmtT(d)}`; };
  const list = h("div", { class: "list" });
  const line = q => { const kind = sel([["in", t("punchIn")], ["out", t("punchOut")]], q.kind, {}); const at = h("input", { type: "datetime-local", value: toLocal(q.at) });
    return h("div", { class: "row", style: "flex-wrap:nowrap;gap:6px" }, kind, at, q.source === "card" || q.source === "admin" ? h("span", { class: "pill draft" }, q.source === "card" ? "card" : t("punchAdmin")) : null,
      h("button", { class: "btn sm", type: "button", onclick: async () => { try { await db.updatePunch(q.id, { kind: kind.value, punched_at: new Date(at.value).toISOString() }); toast(t("saved")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, t("save")),
      h("button", { class: "btn sm danger", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { try { await db.deletePunch(q.id); close(); render(); } catch (e) { toast(errMsg(e)); } }) }, "✕")); };
  rows.forEach(q => list.append(line(q)));
  if (!rows.length) list.append(h("span", { class: "muted" }, t("punchNone")));
  const addKind = sel([["in", t("punchIn")], ["out", t("punchOut")]], rows.length && rows[rows.length - 1].kind === "in" ? "out" : "in", {});
  const addAt = h("input", { type: "datetime-local", value: rows.length && rows[rows.length - 1].kind === "in" ? `${addDays(date, 1)}T08:00` : `${date}T08:00` });
  const close = sheet([h("h3", {}, `${emp.name} · ${date}`), h("p", { class: "muted" }, t("sched_editHelp")), list,
    h("div", { class: "row", style: "flex-wrap:nowrap;gap:6px" }, addKind, addAt, h("button", { class: "btn sm primary", type: "button", onclick: async () => { if (!addAt.value) return;
      try { await db.addPunch({ employee_id: emp.id, kind: addKind.value, punched_at: new Date(addAt.value).toISOString() }); toast(t("saved")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, "+ " + t("punchAdd"))),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("close")))]);
}

/* ================= EMPLOYEES ================= */
function renderEmp() {
  const main = document.getElementById("main"); const owner = S.user?.role === "owner";
  silAdminCard().then(c => main.append(c));
  const list = h("div", { class: "list" });
  const rateOf = e => e.pay_type === "monthly" ? `₱${money(e.monthly_rate)}/mo` : `₱${money(e.daily_rate)}/day`;
  for (const e of S.employees) list.append(h("div", { class: "item", onclick: () => owner && empForm(e) },
    h("div", { class: "t" }, e.name, " ", h("span", { class: "pill " + (e.position || "") }, t("pos_" + e.position)), !e.active && h("span", { class: "pill", style: "margin-left:6px" }, e.resigned_on ? tf("resignedTag", { d: e.resigned_on }) : "✕")),
    h("div", { class: "s" }, `${e.emp_no ? t("empNoLbl") + " " + e.emp_no + " · " : ""}${t("st_" + e.status)} · ${t("pt_" + (e.pay_type || "daily")).split(" (")[0]}${e.position === "rider" && +e.allowance_per_day ? ` · +₱${e.allowance_per_day}/day` : ""} · ${t("scheme_" + schemeOf(e))}${e.hired_on ? " · " + e.hired_on : ""} · ${e.pin_hash ? t("pinSet") : t("pinNotSet")}`), h("div", { class: "m money" }, rateOf(e))));
  main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_emp")), h("span", { class: "sp" }), owner && h("button", { class: "btn primary sm", onclick: () => empForm({ name: "", position: "waiter", daily_rate: S.settings.min_wage, monthly_rate: S.settings.kitchen_monthly, allowance_per_day: 0, pay_type: "daily", status: "probationary", active: true }) }, "+ " + t("emp_add"))), list));
}
function empForm(e) {
  const E = { ...e }; delete E.created_at; delete E.pin_hash; delete E.pin_fails; delete E.pin_locked_until;
  const name = h("input", { type: "text", id: "eName", value: E.name, required: true });
  const eno = h("input", { type: "text", id: "eNo", inputmode: "numeric", value: E.emp_no || "", placeholder: "00013" });
  const pt = sel([["daily", t("pt_daily")], ["monthly", t("pt_monthly")]], E.pay_type || "daily", { id: "ePt", onchange: sync });
  const sch = sel([["contract", t("sch_contract")], ["paper", t("sch_paper")]], schemeOf(E), { id: "eScheme" });
  const pos = sel([["waiter", t("pos_waiter")], ["kitchen", t("pos_kitchen")], ["rider", t("pos_rider")], ["other", t("pos_other")]], E.position, { id: "ePos", onchange: () => {
    if (pos.value === "rider" && !+allow.value) allow.value = S.settings.rider_allowance ?? 100; sync(); } });
  const rate = h("input", { type: "number", id: "eRate", value: E.daily_rate, step: 1, min: 0 });
  const mrate = h("input", { type: "number", id: "eMRate", value: E.monthly_rate || S.settings.kitchen_monthly, step: 100, min: 0 });
  const allow = h("input", { type: "number", id: "eAllow", value: E.allowance_per_day || 0, step: 10, min: 0 });
  const st = sel([["regular", t("st_regular")], ["probationary", t("st_probationary")], ["fixed", t("st_fixed")], ["other", t("st_other")]], E.status, { id: "eSt" });
  const hired = h("input", { type: "date", id: "eHired", value: E.hired_on || "" }); const bday = h("input", { type: "date", id: "eBday", value: E.birthday || "" });
  const active = h("input", { type: "checkbox", id: "eActive", checked: E.active }); const note = h("input", { type: "text", id: "eNote", value: E.note || "" });
  const before = h("input", { type: "number", id: "eBefore", value: E.basic_before_app || 0, step: 1, min: 0 });
  const fullIn = h("input", { type: "text", id: "eFull", value: (E.info || {}).full_name || "", placeholder: "ERIKA FERNANDEZ" });
  const resigned = h("input", { type: "date", id: "eResigned", value: E.resigned_on || "", onchange: () => { if (resigned.value) active.checked = false; } });
  const infoIn = infoInputs(E.info, "ei-");
  const fDaily = field(t("daily"), rate), fMonthly = field(t("monthlyRate"), mrate), fAllow = field(t("allowDay"), allow);
  const govIn = Object.fromEntries(GOV_KEYS.map(k => [k, h("input", { type: "number", id: "eGov_" + k, value: +(E.gov_fixed || {})[k] || "", placeholder: "0", step: 1, min: 0 })]));
  function sync() { fDaily.hidden = pt.value !== "daily"; fMonthly.hidden = pt.value !== "monthly"; fAllow.hidden = pos.value !== "rider"; }
  sync();
  const close = sheet(h("form", { onsubmit: async ev => { ev.preventDefault(); try {
      await db.saveEmployee({ ...E, info: { ...(E.info || {}), ...Object.fromEntries(INFO_KEYS.map(k => [k, infoIn[k].value.trim()])), full_name: fullIn.value.trim() }, gov_fixed: Object.fromEntries(GOV_KEYS.map(k => [k, +govIn[k].value || 0]).filter(([, v]) => v > 0)), emp_no: eno.value.trim() || null, name: name.value.trim(), position: pos.value, pay_type: pt.value, scheme: sch.value, daily_rate: +rate.value, monthly_rate: +mrate.value, allowance_per_day: pos.value === "rider" ? +allow.value : 0, status: st.value, hired_on: hired.value || null, birthday: bday.value || null, active: active.checked, resigned_on: resigned.value || null, note: note.value || null, basic_before_app: +before.value || 0, basic_before_year: new Date().getFullYear() });
      S.employees = await db.listEmployees(true); if (S.pay) S.pay.loaded = false; toast(t("saved")); close(); render(); } catch (er) { toast(errMsg(er)); } } },
    h("h3", {}, E.id ? E.name : t("emp_add")),
    h("div", { class: "grid2" }, field(t("empNo"), eno), field(t("emp_name"), name), field(t("emp_full"), fullIn, t("emp_fullHelp")), field(t("emp_pos"), pos), field(t("emp_payType"), pt), field(t("emp_scheme"), sch), fDaily, fMonthly, fAllow, field(t("emp_status"), st), field(t("emp_hired"), hired, E.hired_self_at ? tf("hired_selfTag", { d: new Date(E.hired_self_at).toLocaleDateString() }) + (E.hired_prev && E.hired_prev !== E.hired_on ? " · " + tf("hired_prevTag", { d: E.hired_prev }) : "") : null), field(t("emp_bday"), bday), field(t("emp_note"), note), field(t("emp_before"), before, t("emp_beforeHelp"))),
    h("div", {}, h("b", {}, t("govFixed")), h("div", { class: "grid2" }, field("SSS", govIn.sss), field("PhilHealth", govIn.philhealth), field("Pag-IBIG", govIn.pagibig)), h("small", { class: "muted" }, t("govFixedHelp"))),
    h("details", { id: "e-info" }, h("summary", {}, t("empInfo")), h("div", { class: "grid2" }, ...INFO_KEYS.map(k => field(t("i_" + k), infoIn[k])))),
    h("label", { class: "check" }, active, t("emp_active")),
    field(t("emp_resigned"), resigned, t("emp_resignedHelp")),
    E.id && E.resigned_on ? resign13Box(E) : null,
    E.id && h("div", { class: "row" }, h("span", { class: "muted" }, e.pin_hash ? t("pinSet") : t("pinNotSet")), h("span", { class: "sp" }),
      h("button", { class: "btn sm", type: "button", id: "e-coe", onclick: () => coeSheet(e, (p, s) => db.coeIssue(E.id, p, s)) }, "📄 COE"),
      h("button", { class: "btn sm", type: "button", id: "e-reset-pin", onclick: async () => { try { await db.resetEmpPin(E.id); S.employees = await db.listEmployees(true); toast(t("pinReset")); close(); render(); } catch (er) { toast(errMsg(er)); } } }, t("resetPin"))),
    E.id && h("div", { class: "row", style: "align-items:center" }, sigOf(E.id) ? sigImg(sigOf(E.id), "max-height:44px;background:#fff;border-radius:6px;padding:2px") : null,
      h("span", { class: "muted" }, sigOf(E.id) ? tf("sig_on", { d: fmtD(sigOf(E.id).signed_at) }) : t("sig_off")), h("span", { class: "sp" }),
      sigOf(E.id) ? h("button", { class: "btn sm", type: "button", id: "e-reset-sig", onclick: () => confirmSheet(t("sig_reset") + "?", async () => { try { await db.resetSignature(E.id); S.sigs = await db.listSignatures(); toast(t("sig_resetDone")); close(); render(); } catch (er) { toast(errMsg(er)); } }, { ask: true }) }, t("sig_reset")) : null),
    E.id ? docsBox(E) : null,
    h("div", { class: "row" }, E.id && h("button", { class: "btn danger sm", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.deleteEmployee(E.id); S.employees = await db.listEmployees(true); close(); render(); }) }, t("delete")),
      h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", type: "submit" }, t("save")))));
}

/* ---- 직원 서류 (pr_docs): COE·계약서 등 PDF/사진 보관, 사장님만 ---- */
const DOC_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp"], DOC_MAX = 8 * 1024 * 1024;
const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB";
function docsBox(E) {
  const list = h("div", { class: "list" }, h("div", { class: "muted" }, t("doc_loading")));
  const title = h("input", { type: "text", id: "docTitle", placeholder: t("doc_namePh") });
  const file = h("input", { type: "file", id: "docFile", accept: DOC_MIME.join(","), onchange: () => { const f = file.files[0]; if (f && !title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, ""); } });
  async function load() {
    let docs;
    try { docs = await db.listDocs(E.id); } catch (er) { list.replaceChildren(h("div", { class: "muted" }, /pr_docs|does not exist|schema cache/i.test(er.raw || er.message) ? t("doc_needTbl") : errMsg(er))); return; }
    list.replaceChildren(...(docs.length ? docs.map(d => h("div", { class: "item" },
      h("div", { class: "t" }, (d.mime === "application/pdf" ? "📄 " : "🖼 ") + d.title),
      h("div", { class: "s" }, `${fmtD(d.created_at)} · ${kb(d.size)}${d.file_name ? " · " + d.file_name : ""}`),
      h("div", { class: "row" }, h("button", { class: "btn sm", type: "button", onclick: () => openDoc(d.id) }, t("doc_open")),
        h("button", { class: "btn danger sm", type: "button", onclick: () => confirmSheet(t("doc_delQ"), async () => { try { await db.deleteDoc(d.id); load(); } catch (er) { toast(errMsg(er)); } }) }, t("delete"))))) : [h("div", { class: "muted" }, t("doc_none"))]));
  }
  async function upload() {
    const f = file.files[0]; if (!f) return toast(t("doc_need"));
    if (!DOC_MIME.includes(f.type)) return toast(t("doc_type")); if (f.size > DOC_MAX) return toast(t("doc_big"));
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
    try { await db.addDoc({ employee_id: E.id, title: title.value.trim() || f.name, file_name: f.name, mime: f.type, size: f.size, data }); title.value = ""; file.value = ""; toast(t("doc_saved")); load(); }
    catch (er) { toast(errMsg(er)); }
  }
  load();
  return h("details", { id: "e-docs" }, h("summary", {}, t("doc_title")), h("small", { class: "muted" }, t("doc_help")), list,
    h("div", { class: "grid2" }, field(t("doc_name"), title), field(t("doc_file"), file)),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary sm", type: "button", id: "docUp", onclick: upload }, t("doc_up"))));
}
async function openDoc(id) {
  const w = window.open("", "_blank"); // 팝업 차단 피하려고 클릭 순간에 창부터 열기
  try {
    const d = await db.getDoc(id);
    const bin = atob(d.data.split(",")[1]); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([buf], { type: d.mime }));
    if (w) w.location = url; else location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (er) { if (w) w.close(); toast(errMsg(er)); }
}

/* ---- contract §6: semi-monthly highest-sales-day bonus = top day's sales × 2% ÷ staff who worked that day ---- */
async function topBonusSheet() {
  const p0 = periodForDate(today());
  const mIn = h("input", { type: "month", value: p0.start.slice(0, 7) }); const hSel = sel([[1, t("first")], [2, t("second")]], p0.half, {});
  const body = h("div", {}); let cur = null;
  async function calc() {
    body.innerHTML = ""; cur = null;
    const [y, m] = mIn.value.split("-").map(Number); const p = periodOf(y, m, +hSel.value);
    try {
      const sales = await db.cashbookSalesByDay(p.start, p.end);
      const days = Object.entries(sales).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
      if (!days.length) { body.append(h("p", { class: "muted" }, t("topNone"))); return; }
      const [top, total] = days[0]; const pool = Math.round(total * 0.02 * 100) / 100;
      const punches = await db.listPunchesAll(p.start, p.end);
      const worked = new Set(); for (const q of punches) { if (q.kind === "in" && fmtDate(new Date(q.punched_at)) === top) worked.add(q.employee_id); }
      const elig = S.employees.filter(e => e.active && ["kitchen", "waiter", "rider"].includes(e.position) && e.pay_type !== "monthly");
      const existing = await db.listLedger({ kind: "bonus" });
      const dup = existing.some(l => l.biz_date === top && /최고매출|highest/i.test(l.note || ""));
      const boxes = elig.map(e => ({ e, cb: h("input", { type: "checkbox", checked: worked.has(e.id) }) }));
      const eachEl = h("b", {});
      const upd = () => { const n = boxes.filter(b => b.cb.checked).length; eachEl.textContent = n ? "₱" + money(Math.round(pool / n * 100) / 100) : "—"; };
      boxes.forEach(b => b.cb.onchange = upd); upd();
      cur = { p, top, total, pool, boxes };
      body.append(h("div", { class: "grid2" }, h("div", {}, h("div", { class: "muted" }, t("topDay")), h("b", {}, top)), h("div", {}, h("div", { class: "muted" }, t("topSales")), h("b", {}, "₱" + money(total))),
          h("div", {}, h("div", { class: "muted" }, t("topPool")), h("b", {}, "₱" + money(pool))), h("div", {}, h("div", { class: "muted" }, t("topEach")), eachEl)),
        h("p", { class: "muted" }, t("topStaff")), h("div", { class: "row", style: "flex-wrap:wrap" }, boxes.map(b => h("label", { class: "check" }, b.cb, b.e.name))),
        dup && h("p", { class: "err" }, t("topExists")));
    } catch (e) { body.append(h("p", { class: "err" }, errMsg(e))); }
  }
  mIn.onchange = calc; hSel.onchange = calc;
  const close = sheet([h("h3", {}, t("topTitle")), h("div", { class: "row" }, mIn, hSel), body,
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")),
      h("button", { class: "btn primary", type: "button", onclick: async () => {
        if (!cur) return; const on = cur.boxes.filter(b => b.cb.checked); if (!on.length) return;
        const each = Math.round(cur.pool / on.length * 100) / 100;
        try {
          for (const b of on) await db.saveLedger({ employee_id: b.e.id, kind: "bonus", biz_date: cur.top, amount: each, note: `최고매출일 보너스 ${cur.top} 매출 ₱${money(cur.total)} × 2% ÷ ${on.length}명 (계약서 6조)`, note_en: `Highest-sales-day bonus ${cur.top} sales ₱${money(cur.total)} × 2% ÷ ${on.length} staff (contract §6)`, verified: true, authorized: true });
          toast(tf("topDone", { n: on.length, a: money(each) })); close(); render();
        } catch (e) { toast(errMsg(e)); } } }, t("topSave")))]);
  await calc();
}
/* ================= LEDGER ================= */
// kinds added to pay (+); everything else is deducted. retro = 소급 (owner 2026-11-30)
var PLUS_KINDS = new Set(["bonus", "retro"]);
const LF = { employeeId: "", kind: "" };
const KINDS = ["advance", "shortage", "bonus", "retro", "other"];
async function renderLedger() {
  const main = document.getElementById("main"); const owner = S.user?.role === "owner";
  const rows = await db.listLedger({ employeeId: LF.employeeId || undefined, kind: LF.kind || undefined });
  const empSel = sel([["", t("led_filter_all")], ...S.employees.map(e => [e.id, e.name])], LF.employeeId, { onchange: e => { LF.employeeId = e.target.value; render(); } });
  const kindSel = sel([["", t("led_filter_all")], ...KINDS.map(k => [k, t("k_" + k)])], LF.kind, { onchange: e => { LF.kind = e.target.value; render(); } });
  const list = h("div", { class: "list" });
  for (const l of rows) {
    const p = periodForDate(l.biz_date);
    list.append(h("div", { class: "item", onclick: () => owner && ledgerForm(l, () => render()) },
      h("div", { class: "t" }, l.employees?.name, " · ", t("k_" + l.kind), " ", h("span", { class: "pill " + (l.payroll_id ? "paid" : "draft") }, l.payroll_id ? t("led_deducted") : t("led_pending")), l.self_req_at ? " " + t("adv_app") : "",
        l.kind === "advance" ? h("button", { class: "btn sm", type: "button", style: "margin-left:6px", onclick: ev => { ev.stopPropagation(); printAdvance(l, S.employees.find(e => e.id === l.employee_id) || { name: l.employees?.name }, sigOf(l.employee_id)); } }, "🖨 " + t("adv_print")) : null),
      h("div", { class: "s" }, l.biz_date, " ", tf("led_applies", { p: periodLabel(p.start, p.end) }), noteOf(l) ? ` · ${noteOf(l)}` : "", l.kind === "shortage" && !(l.verified && l.authorized) ? " · ⚠ " + t("notDeducted") : ""),
      h("div", { class: "m money " + (PLUS_KINDS.has(l.kind) ? "pos" : "neg") }, (PLUS_KINDS.has(l.kind) ? "+" : "−") + money(l.amount))));
  }
  if (owner) main.append(...[await cashIssuesCard(), await bdayCard()].filter(Boolean));
  main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_ledger")), h("span", { class: "sp" }), owner && h("button", { class: "btn primary sm", onclick: () => ledgerForm({ employee_id: S.employees[0]?.id || "", kind: "advance", biz_date: today(), amount: "" }, () => render()) }, "+ " + t("led_add"))),
    h("div", { class: "row" }, empSel, kindSel), h("small", { class: "muted" }, t("bonusHint")),
    owner && h("div", { class: "row" }, h("button", { class: "btn sm", type: "button", id: "topBonus", onclick: topBonusSheet }, "🏆 " + t("topBonus"))),
    rows.length ? list : h("span", { class: "muted" }, t("none"))));
}
// 생일 인센티브: 서버가 생일 당일 자동 판정 (pr_bday_bonus_run) → 여기선 결과·예정 보기
async function bdayCard() {
  let rows = []; try { rows = await db.bdayList(); } catch (e) { return h("div", { class: "card" }, h("p", { class: "muted" }, errMsg(e))); }
  const amt = +S.settings?.bday_bonus || 500;
  const pill = r => r.decided === "paid" ? h("span", { class: "pill paid" }, tf("bd_paid", { a: money(r.amount || amt) }))
    : r.decided === "denied" ? h("span", { class: "pill late" }, t("bd_denied")) : r.decided === "no_record" ? h("span", { class: "pill draft" }, t("bd_norec"))
    : h("span", { class: "pill " + (r.preview === "paid" ? "waiter" : "draft") }, r.preview === "paid" ? t("bd_ok") : t("bd_bad"));
  const noBday = S.employees.filter(e => !e.info?.no_payroll && (e.active && !e.resigned_on && !e.birthday && e.name !== "test")).map(e => e.name);
  return h("div", { class: "card", id: "bday-card" }, h("h2", {}, t("bd_title")), h("small", { class: "muted" }, tf("bd_help", { a: money(amt) })),
    rows.length ? h("div", { class: "list" }, rows.map(r => h("div", { class: "item" }, h("div", { class: "t" }, r.name, " · ", String(r.bday).slice(5).replace("-", "/"), " ", pill(r)),
      h("div", { class: "s" }, r.reason || "")))) : h("p", { class: "muted" }, t("bd_none")),
    noBday.length ? h("p", { class: "muted", style: "margin:8px 0 0" }, tf("bd_missing", { n: noBday.join(", ") })) : null);
}
// 캐시북 중간마감·마감 현금 부족 → 조사 후 책임 웨이터 지정 (자동 공제 아님)
const acctName = a => ({ GCASH: "GCash", MAYA: "Maya" })[a] || (a === "SAVINGBOX" ? (lang === "ko" ? "세이빙박스" : "Saving box") : (lang === "ko" ? "현금" : "Cash"));
// 🔁 교대 확인 차이 — 직원 본인 (pr_cash_handover.sql)
function myCashCard() {
  const slot = h("div", { id: "my-cash" });
  if (EMP.preview) return slot;
  db.empCashList(EMP.no, EMP.pin).then(rows => { slot.textContent = ""; if (rows?.length) slot.append(myCashBody(rows)); }).catch(() => {});
  return slot;
}
function myCashBody(rows) {
  const act = rows.filter(r => r.status === "wait_emp"), rest = rows.filter(r => r.status !== "wait_emp");
  const line = r => tf("mc_line", { d: r.biz_date.slice(5).replace("-", "/"), s: r.stage === "mid" ? t("cbMid") : t("cbFinal"), a: acctName(r.acct), k: r.kind === "over" ? t("ho_over") : t("ho_short"), m: money(r.amount) });
  const answer = async (r, choice, reason) => {
    try { await db.empCashAnswer(EMP.no, EMP.pin, r.id, choice, reason || null); toast(choice === "reason" ? t("mc_sent") : t("mc_done")); }
    catch (e) { toast(errMsg(e)); }
    const slot = document.getElementById("my-cash"); if (slot) slot.replaceWith(myCashCard());
  };
  const pick = r => {
    if (r.kind === "over") return confirmSheet(t("mc_overQ"), () => answer(r, "unknown"), { ask: true });
    const close = sheet([h("h3", {}, t("mc_pickT")), h("p", { class: "muted" }, line(r)),
      h("div", { style: "display:grid;gap:8px" },
        h("button", { class: "btn primary", id: "mc-deduct", onclick: () => { close(); confirmSheet(tf("mc_deductQ", { m: money(r.amount) }), () => answer(r, "deduct"), { ask: true }); } }, t("mc_deduct")),
        h("button", { class: "btn primary", id: "mc-fill", onclick: () => { close(); confirmSheet(tf("mc_fillQ", { m: money(r.amount), a: acctName(r.acct) }), () => answer(r, "fill"), { ask: true }); } }, t("mc_fill")),
        h("button", { class: "btn", onclick: () => close() }, t("cancel")))]);
  };
  const know = r => {
    const ta = h("textarea", { id: "mc-reason", rows: 3, placeholder: t("mc_reasonPh") });
    const close = sheet([h("h3", {}, t("mc_know")), h("p", { class: "muted" }, line(r)), field(t("mc_reasonL"), ta),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("span", { class: "sp" }),
        h("button", { class: "btn primary", id: "mc-send", onclick: () => { const v = ta.value.trim(); if (v.length < 2) return toast(t("mc_needR")); close(); answer(r, "reason", v); } }, t("mc_send")))]);
  };
  return h("div", { class: "card", style: act.length ? "border:2px solid var(--red, #c0392b)" : "" }, h("h2", {}, t("mc_title")),
    act.length ? h("small", { class: "muted" }, t("mc_help")) : null,
    ...act.map(r => h("div", { class: "item", "data-mc": r.id, style: "display:block" },
      h("div", { class: "t" }, h("b", {}, line(r))), h("div", { class: "s" }, tf("mc_by", { c: r.checker || "—" })),
      r.owner_decided ? h("div", { class: "s", style: "font-weight:700" }, t("mc_ownerCharge")) : null,
      h("div", { class: "row", style: "margin-top:8px;flex-wrap:wrap;gap:6px" },
        r.owner_decided ? null : h("button", { class: "btn", type: "button", id: "mc-know-" + r.id, onclick: () => know(r) }, t("mc_know")),
        h("button", { class: "btn primary", type: "button", id: "mc-unk-" + r.id, onclick: () => pick(r) }, r.owner_decided ? t("mc_pickT") : t("mc_unknown"))))),
    rest.length ? h("div", { class: "list" }, rest.map(r => h("div", { class: "item" }, h("div", { class: "t" }, line(r)),
      h("div", { class: "s" }, t("mc_st_" + r.status) + (r.emp_reason ? " · " + r.emp_reason : "") + (r.resolved_note ? " · " + r.resolved_note : ""))))) : null);
}
async function cashIssuesCard() {
  let rows = []; try { rows = await db.listCashIssues(); } catch { return h("span"); }
  const isOpen = r => r.status === "open" || r.status === "wait_owner";
  const open = rows.filter(isOpen), done = rows.filter(r => !isOpen(r)).slice(0, 15);
  const stg = r => r.stage === "mid" ? t("cbMid") : t("cbFinal");
  const item = r => h("div", { class: "item", "data-issue": r.id, onclick: () => r.handover ? (r.status === "open" ? handoverAssignForm(r) : r.status === "wait_owner" ? handoverDecideForm(r) : null) : r.status === "open" && issueForm(r) },
    h("div", { class: "t" }, `${r.biz_date} · ${stg(r)} · `, h("b", {}, acctName(r.acct)), " ", r.handover ? h("span", { class: "pill waiter" }, t("ho_tag")) : null, " ", h("span", { class: "pill " + (isOpen(r) ? "draft" : r.status === "assigned" ? "waiter" : "paid") }, t("is_" + r.status))),
    r.handover ? h("div", { class: "s", style: "font-weight:700;color:var(--ink)" }, [tf("ho_worker", { w: r.counted_by || "—" }), tf("ho_checker", { c: r.checker || "—" }),
      r.emp_choice === "deduct" ? t("ho_choice_deduct") : r.emp_choice === "fill" ? t("ho_choice_fill") : r.emp_choice === "unknown" ? t("ho_choice_unknown") : null,
      r.emp_reason && r.emp_choice !== "unknown" ? t("ho_empReason") + ": " + r.emp_reason : null].filter(Boolean).join(" · ")) : null,
    h("div", { class: "s" }, `${(r.acct || "CASH") === "CASH" ? t("cbCounted") : t("cbReal")} ₱${money(r.counted)} / ${t("cbBook")} ₱${money(r.expected)}` + (r.counted_by ? ` · ${t("cbBy")} ${r.counted_by}` : "") + (r.reason ? ` · ${t("cbReason")}: ${r.reason}` : "") + (r.on_duty?.length ? ` · ${t("cbDuty")}: ${r.on_duty.join(", ")}` : "") + (r.resolved_note ? ` · ${r.resolved_note}` : "")),
    r.suggested ? h("div", { class: "s", style: "font-weight:700;color:var(--ink)" }, "🙋 " + tf("cbSug", { n: r.suggested })) : null,
    h("div", { class: "m money " + (r.kind === "over" ? "pos" : "neg") }, (r.kind === "over" ? "+" : "−") + money(r.amount)));
  return h("div", { class: "card", id: "cash-issues" },
    h("div", { class: "row" }, h("h2", {}, t("cbTitle")), h("span", { class: "sp" }), open.length ? h("span", { class: "pill draft" }, open.length) : null),
    h("small", { class: "muted" }, t("cbHelp")),
    open.length ? h("div", { class: "list" }, open.map(item)) : h("span", { class: "muted" }, t("cbNone")),
    done.length ? h("details", {}, h("summary", { class: "muted" }, t("cbDone")), h("div", { class: "list" }, done.map(item))) : null);
}
function handoverAssignForm(r) {
  const people = S.employees.filter(e => !e.info?.no_payroll && e.active && !e.resigned_on && e.name !== "test");
  const emp = sel([["", "—"], ...people.map(e => [e.id, e.name])], "", { id: "hoEmp" });
  const close = sheet([h("h3", {}, `${r.biz_date} · ${acctName(r.acct)} −₱${money(r.amount)} · ${t("ho_tag")}`), h("p", { class: "muted" }, t("ho_noEmp")),
    field(t("cbWho"), emp, tf("ho_worker", { w: r.counted_by || "—" })),
    h("div", { class: "row" }, h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("span", { class: "sp" }),
      h("button", { class: "btn primary", id: "hoAssign", onclick: async () => { if (!emp.value) return toast(t("pickEmp"));
        try { await db.handoverAssign(r.id, emp.value); toast(t("saved")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, t("ho_assign")))]);
}
function handoverDecideForm(r) {
  const note = h("input", { type: "text", id: "hoNote" });
  const go = async d => { try { await db.ownerDecideCash(r.id, d, note.value.trim()); toast(t("saved")); close(); render(); } catch (e) { toast(errMsg(e)); } };
  const close = sheet([h("h3", {}, t("ho_decideT")), h("p", {}, `${r.biz_date} · ${r.stage === "mid" ? t("cbMid") : t("cbFinal")} · ${acctName(r.acct)} −₱${money(r.amount)}`),
    h("p", { class: "muted" }, tf("ho_worker", { w: r.counted_by || "—" }) + " · " + tf("ho_checker", { c: r.checker || "—" })),
    h("div", { class: "card", style: "margin:0 0 10px" }, h("b", {}, t("ho_empReason") + ": "), r.emp_reason || "—"),
    field(t("ho_decNote"), note),
    h("div", { style: "display:grid;gap:8px" }, h("button", { class: "btn", id: "hoWaive", onclick: () => go("waive") }, t("ho_waive")),
      h("button", { class: "btn primary", id: "hoCharge", onclick: () => go("charge") }, t("ho_charge")), h("button", { class: "btn", onclick: () => close() }, t("cancel")))]);
}
function issueForm(r) {
  const people = S.employees.filter(e => !e.info?.no_payroll && (e.active && !e.resigned_on && e.name !== "test"));
  const byName = n => people.find(e => e.name.toLowerCase() === String(n || "").trim().toLowerCase());
  // default = the employee who completed the order (order app), never the person who did the closing
  const emp = sel([["", "—"], ...people.map(e => [e.id, e.name])], byName(r.suggested)?.id || "", { id: "iEmp" });
  const sales = Array.isArray(r.suspects) ? r.suspects : [];
  const salesBox = h("div", { id: "iSales", style: "margin:6px 0 10px" }, h("div", { class: "muted", style: "font-size:13px;margin-bottom:4px" }, tf("cbSales", { a: acctName(r.acct) })),
    sales.length ? h("div", { class: "list" }, sales.map(x => { const exact = Math.abs(+x.amount - +r.amount) < 0.01;
      return h("div", { class: "item", style: "cursor:pointer" + (exact ? ";border-color:var(--gold);background:#FFF4D6" : ""), onclick: () => { const e = byName(x.staff); if (e) emp.value = e.id; } },
        h("div", { class: "t" }, (x.code || "—") + " · " + (x.staff || t("cbNoStaff")), exact ? h("span", { class: "pill draft", style: "margin-left:6px" }, t("cbExact")) : null),
        h("div", { class: "s" }, new Date(x.at).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })),
        h("div", { class: "m money" }, money(x.amount))); })) : h("p", { class: "muted", style: "margin:0" }, tf("cbNoSales", { a: acctName(r.acct) })));
  const note = h("input", { type: "text", id: "iNote", placeholder: t("cbFoundPh") });
  const close = sheet([h("h3", {}, `${r.biz_date} · ${r.stage === "mid" ? t("cbMid") : t("cbFinal")} · ${acctName(r.acct)} −₱${money(r.amount)}`),
    h("p", { class: "muted" }, t("cbLaw")),
    salesBox,
    field(t("cbWho"), emp, r.suggested ? tf("cbSug", { n: r.suggested }) + " · " + t("cbSugWhy") : t("cbSugWhy")),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary", id: "iAssign", onclick: async () => {
      if (!emp.value) return toast(t("pickEmp"));
      try { await db.assignCashIssue(r.id, emp.value); toast(t("cbAssigned")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, t("cbAssign"))),
    h("hr"),
    field(t("cbDismissLbl"), note),
    h("div", { class: "row" }, h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("span", { class: "sp" }),
      h("button", { class: "btn", id: "iDismiss", onclick: async () => { try { await db.dismissCashIssue(r.id, note.value.trim()); toast(t("saved")); close(); render(); } catch (e) { toast(errMsg(e)); } } }, t("cbDismiss")))]);
}
function ledgerForm(l, after) {
  const L = { ...l }; delete L.employees; delete L.created_at; delete L.created_by;
  const empSel = sel(S.employees.map(e => [e.id, e.name]), L.employee_id, { id: "lEmp" });
  const kind = sel(KINDS.map(k => [k, t("k_" + k)]), L.kind, { id: "lKind", onchange: e => { shortBox.hidden = e.target.value !== "shortage"; } });
  const date = h("input", { type: "date", id: "lDate", value: L.biz_date, required: true }); const amt = h("input", { type: "number", id: "lAmt", value: L.amount, step: 1, min: 1, required: true });
  const note = h("input", { type: "text", id: "lNote", value: L.note || "" }); const noteEn = h("input", { type: "text", id: "lNoteEn", value: L.note_en || "" });
  const ver = h("input", { type: "checkbox", id: "lVer", checked: L.verified !== false }); const auth = h("input", { type: "checkbox", id: "lAuth", checked: !!L.authorized });
  const shortBox = h("div", { style: "display:grid;gap:6px", hidden: L.kind !== "shortage" }, h("label", { class: "check" }, ver, t("led_verified")), h("label", { class: "check" }, auth, t("led_auth")));
  const hint = h("small", { class: "muted" }); const upd = () => { const p = periodForDate(date.value || today()); hint.textContent = tf("led_applies", { p: periodLabel(p.start, p.end) }); };
  date.addEventListener("input", upd); upd();
  const close = sheet(h("form", { onsubmit: async ev => { ev.preventDefault(); try {
      await db.saveLedger({ ...L, employee_id: empSel.value, kind: kind.value, biz_date: date.value, amount: +amt.value, note: note.value || null, note_en: noteEn.value || null, verified: kind.value === "shortage" ? ver.checked : true, authorized: auth.checked });
      toast(t("saved")); close(); after(); } catch (er) { toast(errMsg(er)); } } },
    h("h3", {}, t("led_add")),
    h("div", { class: "grid2" }, field(t("employee"), empSel), field(t("led_kind"), kind), field(t("led_date"), date, hint), field(t("led_amount"), amt), field(t("led_noteKo"), note), field(t("led_noteEn"), noteEn, t("led_noteHelp"))), shortBox,
    h("div", { class: "row" }, L.id && h("button", { class: "btn danger sm", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.deleteLedger(L.id); close(); after(); }) }, t("delete")),
      h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", type: "submit" }, t("save")))));
}

/* ================= HISTORY ================= */
const HF = { month: "" };
async function renderHist() {
  const main = document.getElementById("main");
  const rows = await db.listPayrolls(HF.month ? { from: HF.month + "-01", to: HF.month + "-31" } : {});
  const mIn = h("input", { type: "month", value: HF.month, onchange: e => { HF.month = e.target.value; render(); } });
  // one group per cutoff (period start) — never split the same cutoff because one row's end differs
  const groups = {}; for (const r of rows) { const k = Object.keys(groups).find(x => x.startsWith(r.period_start + "|")) || r.period_start + "|" + r.period_end; (groups[k] ||= []).push(r); }
  const out = [];
  for (const [k, g] of Object.entries(groups)) {
    const [s, e] = k.split("|"); const tot = g.reduce((a, r) => a + (+r.result?.net || 0), 0);
    out.push(h("div", { style: out.length ? "margin-top:18px;padding-top:14px;border-top:1px solid var(--line)" : "margin-top:14px" }, h("div", { class: "row" }, h("h3", {}, periodLabel(s, e)), h("span", { class: "sp" }), h("span", { class: "money" }, `${t("total")} ₱${money(tot)}`),
        h("button", { class: "btn sm", type: "button", onclick: () => batchPrint(g, s, e) }, "🖨 " + t("printBatch"))),
      h("div", { class: "list" }, g.map(r => h("div", { class: "item", onclick: () => { S.pay = { ...defaultPay(), employee_id: r.employee_id, month: s.slice(0, 7), half: +s.slice(8) === 1 ? 1 : 2, loaded: false }; S.tab = "pay"; render(); } },
        h("div", { class: "t" }, r.employees?.name, " ", h("span", { class: "pill " + r.status }, r.status === "paid" ? t("paid") : t("draft"))),
        h("div", { class: "s" }, `${t("pos_" + (r.employees?.position || "other"))} · ${r.result?.daysWorked ?? 0}d · OT ${r.result?.otHours ?? 0}h` + (r.paid_on ? ` · ${r.paid_on} ${r.paid_via || ""}` : "")),
        h("div", { class: "m money" }, "₱" + money(r.result?.net)))))));
  }
  // owner 2026-11-18 night: paid 13th month (pr_thirteenth) also shows here as its own "13th month" group
  const y13 = HF.month ? +HF.month.slice(0, 4) : new Date().getFullYear();
  const x13 = (await db.listThirteenth(y13).catch(() => [])).filter(x => x.paid_on && (!HF.month || x.paid_on.startsWith(HF.month))).sort((a, b) => b.paid_on.localeCompare(a.paid_on));
  if (x13.length) {
    const nameOf = id => S.employees.find(e => e.id === id)?.name || "?";
    out.unshift(h("div", { id: "hist-13", style: "margin-top:14px" }, h("div", { class: "row" }, h("h3", {}, `🎁 ${t("hist_13")} · ${y13}`), h("span", { class: "sp" }), h("span", { class: "money" }, `${t("total")} ₱${money(x13.reduce((a, x) => a + (+x.amount || 0), 0))}`)),
      h("div", { class: "list" }, x13.map(x => h("div", { class: "item", onclick: () => { S.tab = "m13"; render(); } },
        h("div", { class: "t" }, nameOf(x.employee_id), " ", h("span", { class: "pill paid" }, "13th month · " + t("paid"))),
        h("div", { class: "s" }, `${x.paid_on} ${viaLabel(x.paid_via || "")}` + (x.note ? ` · ${x.note}` : "")),
        h("div", { class: "m money" }, "₱" + money(x.amount)))))));
    if (out[1]) out[1].setAttribute("style", "margin-top:18px;padding-top:14px;border-top:1px solid var(--line)");
  }
  // owner 2026-11-15: one card — the month filter and the payroll list together, not two separate boxes
  main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_hist")), h("span", { class: "sp" }), mIn), ...(out.length ? out : [h("p", { class: "muted" }, t("hist_empty"))])));
}

/* ---- 지급 예정: every saved-but-unpaid payroll, grouped by period, with cash / GCash / bank totals ---- */
const payParts = r => r.result?.payout?.parts || [{ via: r.paid_via || "CASH", amount: +r.result?.net || 0 }];
function viaTotals(rows) {
  const tot = {}; for (const r of rows) for (const x of payParts(r)) tot[x.via] = (tot[x.via] || 0) + (+x.amount || 0);
  return PAY_VIAS.map(([v]) => v).concat(Object.keys(tot).filter(v => !PAY_VIAS.some(x => x[0] === v))).filter(v => tot[v]).map(v => [v, Math.round(tot[v] * 100) / 100]);
}
const viaChips = rows => h("div", { class: "row", style: "flex-wrap:wrap;gap:6px" }, viaTotals(rows).map(([v, a]) => h("span", { class: "pill" + (v === "CASH" ? " draft" : " waiter") }, `${viaLabel(v)} ₱${money(a)}`)));
const DUE = { month: null, half: null };
/* one employee's payroll for the period, nothing saved: a saved draft is used as is (admin edits), otherwise
   the Cash Book schedule with the app clock-ins on top — same loading as the Payroll tab, plus advances / gov / bonus */
async function autoPay(emp, month, half, punches) {
  const P = { ...defaultPay(), employee_id: emp.id, month, half };
  await loadPay(P);
  if (P.status === "paid") return { emp, P, paid: true };
  if (!P.shared_at) applyHolidays(P.days, HOL);
  // finalized (shared with the employee): use exactly the figures on the payslip, never a fresh recomputation
  const R = P.shared_at && P.result && P.result.net != null ? { ...P.result } : computePayroll(paidDays(P.days), payOpts(P));
  if (!R.payout) R.payout = payoutOf(P, R, emp);
  return { emp, P, R };
}
/* ---- auto-finalize (owner 2026-11-30 "기간 끝나면 자동 확정·공개", 04:55 "타임카드 올리면 마감 · 바로 확인하게", 04:58 "등록하면 자동으로 클로드에서 확인"):
   the owner uploads each employee's time-card photo (지급 예정 → 🗂 타임카드) → a scheduled Claude run compares the photo with the app
   clock-ins (pr_timecards.app_days) → status 'ok' / 'mismatch'. Only 'ok' payrolls are computed, saved and shared (→ staff push + "확인했어요" popup),
   and only when nothing is open: every work day has a complete app clock-in/out (or an absence), no reason / absence waiting.
   Periods: 1일 급여 = 전달 말일(30·31)–14일 근무 · 16일 급여 = 15–29일 근무 (carriesOver). */
// the payroll periods to close now: last period + current one, when their last paid day is over
function endedPeriods(now = today()) {
  const cur = periodForDate(now), prev = periodForDate(addDays(cur.start, -1));
  return [prev, cur].map(per => ({ ...per, lastPaid: datesBetween(per.start, per.end).filter(d => !carriesOver(d)).pop() })).filter(per => per.lastPaid && now > per.lastPaid);
}
// → { done: "Name ₱net" } | { held: "reason" } | {} (nothing to do)
// owner 2026-12-20: Dec 16–30 payroll finalized before the period ends, from the confirmed schedule (days not worked yet are paid as scheduled)
const EARLY_FIN = { start: "2026-12-16", end: "2026-12-30" };
async function finalizeOne(emp, per, now = today(), early = false) {
  if (schemeOf(emp) === "paper") return { held: evL("종이 방식 — 급여 화면에서 직접 확정", "paper method — finalize on the pay screen") };
  const P = { ...defaultPay(), employee_id: emp.id, month: per.start.slice(0, 7), half: per.half };
  await loadPay(P);
  if (P.status === "paid" || P.shared_at) return {};
  const pd = paidDays(P.days);
  if (!pd.some(d => DAY_TYPES[d.type]?.worked || d.type === "sil")) return {};
  const miss = pd.filter(d => DAY_TYPES[d.type]?.worked && !d.card && !d.prevPaid && !d.sepPay && !(early && d.date >= now)).map(d => d.date.slice(5));   // early: today and later = by schedule
  const absWait = pd.filter(d => d.abs === "pending" || d.absHold).map(d => d.date.slice(5));
  const pend = (await db.listPunches(emp.id, P.carry[0] || P.start, P.end)).filter(q => q.status === "pending").length;
  const why = [miss.length && evL(`출퇴근 빠짐 ${miss.join(", ")}`, `missing clock-in/out ${miss.join(", ")}`), absWait.length && evL(`결석 확인 대기 ${absWait.join(", ")}`, `absence waiting ${absWait.join(", ")}`), pend && evL(`출퇴근 사유 승인 대기 ${pend}건`, `${pend} clock reason(s) waiting`)].filter(Boolean);
  if (why.length) return { held: why.join(" · ") };
  const res = computePayroll(pd, payOpts(P));
  res.payout = payoutOf(P, res, emp);
  res.ledgerItems = P.ledger.map(l => ({ kind: l.kind, biz_date: l.biz_date, amount: +l.amount, note: l.note || "", note_en: l.note_en || "", verified: l.verified, authorized: l.authorized }));
  const row = await db.savePayroll({ id: P.id || undefined, employee_id: emp.id, period_start: P.start, period_end: P.end, pay_type: P.pay_type, daily_rate: P.daily_rate, monthly_rate: P.monthly_rate, allowance_per_day: P.allowance_per_day,
    break_hours: P.break_hours, days: P.days, late_minutes: P.late_minutes, incentive: P.incentive, other_deduction: P.other_deduction, gov: P.gov, result: res, status: P.status, shared_at: new Date().toISOString() });
  await db.attachLedger(P.ledger.map(l => l.id), row.id);
  return { done: `${emp.name} ₱${money(res.net)}` };
}
// what the app would pay, per day — saved next to the photo so Claude can compare the card with it
async function appDaysOf(emp, per) {
  const P = { ...defaultPay(), employee_id: emp.id, month: per.start.slice(0, 7), half: per.half };
  await loadPay(P);
  return paidDays(P.days).map(d => ({ date: d.date, type: d.type, shift: d.shift || "", app: d.card || "" }));
}
let AUTO_FIN_RUN = false;
async function autoFinalize(force) {
  if ((AUTO_FIN_RUN && !force) || S.user?.role !== "owner" || !Object.keys(HOL).length) return; AUTO_FIN_RUN = true;   // no holiday list → don't risk it
  const now = today(), pers = endedPeriods(now);
  if (!pers.length) return;
  const cards = await db.okTimecards(pers.map(p => p.start));
  const done = [], held = [];
  for (const per of pers) {
    for (const emp of S.employees.filter(e => onPayroll(e, per.start) && e.name !== "test")) {
      const tc = cards.find(c => c.employee_id === emp.id && c.period_start === per.start);
      if (!tc || tc.status !== "ok") continue;   // no time card yet / Claude still checking / card ≠ app → owner
      try { const r = await finalizeOne(emp, per, now);
        if (r.done) done.push(r.done); else if (r.held) held.push(`${emp.name} (${periodLabel(per.start, per.end)}): ${r.held}`);
      } catch (e) { held.push(`${emp.name}: ${errMsg(e)}`); }
    }
  }
  if (!done.length && !held.length) return;
  if (S.pay) S.pay.loaded = false;
  const close = sheet([h("h3", {}, "🤖 " + evL("급여 자동 확정", "Payroll auto-finalized")),
    done.length ? h("div", {}, h("b", {}, evL(`확정 · 직원 공개 ${done.length}명`, `Finalized & shared: ${done.length}`)), h("p", { class: "muted", style: "margin:4px 0 10px" }, done.join(" · "))) : null,
    held.length ? h("div", {}, h("b", {}, evL("보류 (확인 필요)", "On hold (check)")), ...held.map(x => h("div", { class: "muted", style: "font-size:13px" }, "• " + x))) : null,
    h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", onclick: () => { close(); render(); } }, t("close")))]);
}
/* ---- owner 2026-12-20: 📌 finalize the Dec 16–30 payroll early, from the confirmed schedule (to Dec 30) → shared with staff.
   Past days still need complete clock-ins (else held, as in auto-finalize); today and later are paid as scheduled. */
// redo = 🔄 (owner 2026-12-20 22:41 "12월엔 다음해로 안넘어가게"): schedule changes / extra work → recompute the finalized, unpaid payslips
// from the real clock-ins (days not worked yet still by schedule) before paying. Held → the payslip stays exactly as it was.
function earlyFinalize(per, redo = false) {
  confirmSheet(redo ? evL(`확정된 ${periodLabel(per.start, per.end)} 급여를 실제 출퇴근·스케줄 변경을 반영해 다시 계산하고 다시 공개할까요?\n아직 지급 안 한 명세서만 바뀌어요. 직원은 다시 확인해야 해요.`,
      `Recompute the finalized ${periodLabel(per.start, per.end)} payslips with the real clock-ins and schedule changes, and share them again?\nOnly unpaid payslips change. Staff confirm again.`)
    : evL(`${periodLabel(per.start, per.end)} 급여를 지금 스케줄 기준으로 일괄 확정하고 직원에게 공개할까요?\n오늘부터 ${per.end.slice(5)}까지는 스케줄대로 계산돼요.`,
    `Finalize ${periodLabel(per.start, per.end)} for everyone now, by schedule, and show it to staff?\nFrom today to ${per.end.slice(5)} is paid as scheduled.`), async () => {
    const done = [], held = [], now = today();
    const close0 = sheet([h("p", { class: "muted" }, h("span", { class: "spin" }), " " + evL("확정 중…", "Finalizing…"))], { lock: true });
    for (const emp of S.employees.filter(e => onPayroll(e, per.start) && e.name !== "test")) {
      let prev = null;
      try {
        if (redo) {
          prev = await db.getPayroll(emp.id, per.start);
          if (!prev || prev.status === "paid" || !prev.shared_at) continue;
          await db.savePayroll({ id: prev.id, shared_at: null });   // unlock → loadPay reads the clock-ins again (the saved result stays until re-saved)
        }
        const r = await finalizeOne(emp, per, now, true);
        if (r.done) { done.push(r.done); if (redo) await db.savePayroll({ id: prev.id, ack_at: null }); }
        else { if (prev) await db.savePayroll({ id: prev.id, shared_at: prev.shared_at }); if (r.held) held.push(`${emp.name}: ${r.held}` + (redo ? evL(" (이전 명세서 그대로)", " (payslip unchanged)") : "")); }
      } catch (e) {
        if (prev) { try { await db.savePayroll({ id: prev.id, shared_at: prev.shared_at }); } catch { } }
        held.push(`${emp.name}: ${errMsg(e)}`);
      }
    }
    close0(); if (S.pay) S.pay.loaded = false;
    const close = sheet([h("h3", {}, "📌 " + evL("스케줄 기준 일괄 확정", "Finalized by schedule")),
      h("div", {}, h("b", {}, evL(`확정 · 직원 공개 ${done.length}명`, `Finalized & shared: ${done.length}`)), h("p", { class: "muted", style: "margin:4px 0 10px" }, done.join(" · ") || "—")),
      held.length ? h("div", {}, h("b", {}, evL("보류 — 급여 화면에서 확인 후 직접 확정", "On hold — check and finalize on the pay screen")), ...held.map(x => h("div", { class: "muted", style: "font-size:13px" }, "• " + x))) : null,
      h("div", { class: "row", style: "margin-top:12px" }, h("span", { class: "sp" }), h("button", { class: "btn primary", onclick: () => { close(); render(); } }, t("close")))]);
  }, { ask: true });
}
/* ---- owner: 🗂 타임카드 — photo per employee for a period → Claude checks → finalized automatically ---- */
const TC_STATUS = s => s === "ok" ? ["paid", evL("✅ Claude 확인 — 일치", "✅ Checked by Claude — matches")] : s === "mismatch" ? ["late", evL("⚠️ 다른 날 있음", "⚠️ Differences")] : ["draft", evL("🤖 Claude 확인 대기", "🤖 Waiting for Claude")];
async function timecardSheet(per0) {
  const pers = endedPeriods(); let per = per0 || pers[pers.length - 1] || periodForDate(today());
  const box = h("div", {}, h("p", { class: "muted" }, h("span", { class: "spin" })));
  const close = sheet([h("h3", {}, "🗂 " + evL("타임카드 올리기", "Upload time cards")), box], { lock: true });
  const draw = async () => {
    box.innerHTML = ""; box.append(h("p", { class: "muted" }, h("span", { class: "spin" })));
    const days = datesBetween(per.start, per.end).filter(d => !carriesOver(d)), work = [...(per.carry || []), ...days];
    let tcs, pays;
    try { [tcs, pays] = await Promise.all([db.listTimecards(per.start), db.listPayrolls({ from: per.start })]); } catch (e) { box.innerHTML = ""; box.append(h("p", { class: "err" }, errMsg(e))); return; }
    const emps = S.employees.filter(e => onPayroll(e, per.start) && e.name !== "test" && !e.info?.no_payroll);
    const choices = [...new Map([...pers, periodForDate(today())].map(p => [p.start, p])).values()];
    box.innerHTML = "";
    box.append(
      choices.length > 1 ? h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-bottom:6px" }, choices.map(p => h("button", { class: "btn sm" + (p.start === per.start ? " primary" : ""), type: "button", onclick: () => { per = p; draw(); } }, periodLabel(p.start, p.end)))) : null,
      h("p", { style: "margin:0 0 6px" }, h("b", {}, `${evL("근무", "Work days")} ${work[0].slice(5)} ~ ${work[work.length - 1].slice(5)}`), " · ", evL(`지급 ${payDayOf(per.start, per.end).slice(5)}`, `pay day ${payDayOf(per.start, per.end).slice(5)}`)),
      h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, evL("직원별로 📷 타임카드 사진을 올리면 Claude가 앱 출퇴근과 대조해요 (매시간). 일치하면 앱을 열 때 자동 확정 → 직원에게 푸시 + 앱에 \"확인했어요\" 창. 다르면 ⚠️로 다른 날을 알려 줘요 → 급여 화면에서 고친 뒤 \"마감\".",
        "Upload each person's time-card photo (📷). Claude compares it with the app clock-ins (every hour). If it matches, the payroll is finalized when you open the app → push + \"I checked it\" popup for the employee. If not, ⚠️ shows the days → fix on the pay screen, then \"Close\".")),
      h("div", { class: "list" }, emps.map(emp => {
        const tc = tcs.find(x => x.employee_id === emp.id), pr = pays.find(x => x.employee_id === emp.id && x.period_start === per.start);
        const final = pr && (pr.shared_at || pr.status === "paid");
        const input = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none", onchange: async e => {
          const files = [...e.target.files].slice(0, 4); e.target.value = ""; if (!files.length) return;
          const btn = row.querySelector(".tc-up"); if (btn) { btn.disabled = true; btn.textContent = "…"; }
          try { const photos = []; for (const f of files) photos.push(await absShrink(f));
            await db.saveTimecard(emp.id, per.start, photos, await appDaysOf(emp, per)); toast(evL(`${emp.name} 올림 — Claude 확인 대기`, `${emp.name} uploaded — waiting for Claude`)); }
          catch (er) { toast(errMsg(er)); }
          draw(); } });
        const st = tc ? TC_STATUS(tc.status) : null;
        const row = h("div", { class: "item", style: "display:block" },
          h("div", { class: "row", style: "align-items:center;gap:6px;flex-wrap:wrap" }, h("b", {}, emp.name),
            final ? h("span", { class: "pill " + (pr.ack_at ? "paid" : "draft") }, pr.status === "paid" ? t("paid") : pr.ack_at ? t("ackPill") : evL("확정 · 직원 확인 대기", "Final · waiting for staff")) : st ? h("span", { class: "pill " + st[0] }, st[1]) : h("span", { class: "muted", style: "font-size:13px" }, evL("사진 없음", "no photo")),
            tc && !final && tc.src !== "owner" ? h("small", { class: "muted" }, tc.src === "chat" ? evL("💬 대화에서 확인", "💬 checked in chat") : evL("👤 직원이 올림", "👤 by staff")) : null,
            h("span", { class: "sp" }), input,
            tc ? h("button", { class: "btn sm ghost", type: "button", onclick: async () => { try { const ph = await db.timecardPhotos(emp.id, per.start); photoView(ph, `${emp.name} · ${periodLabel(per.start, per.end)}`); } catch (er) { toast(errMsg(er)); } } }, "👁") : null,
            final ? null : h("button", { class: "btn sm tc-up" + (tc ? "" : " primary"), type: "button", onclick: () => input.click() }, "📷 " + (tc ? evL("다시", "Again") : evL("올리기", "Upload"))),
            !final && tc && tc.status !== "uploaded" ? h("button", { class: "btn sm", type: "button", onclick: async e => { e.target.disabled = true;
              try { const r = await finalizeOne(emp, per); toast(r.done ? "✅ " + r.done : r.held ? "⏸ " + r.held : evL("할 것 없음", "Nothing to do")); } catch (er) { toast(errMsg(er)); } draw(); } }, "✅ " + evL("마감", "Close")) : null,
            final ? null : h("button", { class: "btn sm ghost", type: "button", onclick: () => { close(); S.pay = { ...defaultPay(), employee_id: emp.id, month: per.start.slice(0, 7), half: per.half, loaded: false }; S.tab = "pay"; render(); } }, "✏️")),
          tc?.check_note ? h("div", { class: "muted", style: "font-size:13px;white-space:pre-wrap;margin-top:4px" }, "🤖 " + tc.check_note) : null);
        return row; })),
      h("div", { class: "row", style: "margin-top:12px" }, h("button", { class: "btn", type: "button", onclick: () => draw() }, "🔄 " + evL("새로고침", "Refresh")), h("span", { class: "sp" }),
        h("button", { class: "btn primary", type: "button", onclick: async () => { close(); await autoFinalize(true).catch(e => toast(errMsg(e))); render(); } }, t("close"))));
  };
  draw();
}
function photoView(photos, title) {
  const close = sheet([h("h3", {}, title), ...(photos || []).map(p => h("a", { href: p, target: "_blank" }, h("img", { src: p, style: "width:100%;border-radius:8px;margin-bottom:8px;border:1px solid var(--line)" }))),
    (photos || []).length ? null : h("p", { class: "muted" }, t("noData")),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary", type: "button", onclick: () => close() }, t("close")))]);
}
async function renderDue() {
  const main = document.getElementById("main");
  if (!DUE.month) { const p = periodForDate(today()); DUE.month = p.start.slice(0, 7); DUE.half = p.half; }
  const [y, m] = DUE.month.split("-").map(Number); const per = periodOf(y, m, DUE.half);
  const mIn = h("input", { type: "month", value: DUE.month, onchange: e => { DUE.month = e.target.value; render(); } });
  const hSel = sel([[1, t("first")], [2, t("second")]], DUE.half, { onchange: e => { DUE.half = +e.target.value; render(); } });
  const head = h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_due")), h("span", { class: "sp" }), mIn, hSel), h("p", { class: "muted" }, h("span", { class: "spin" }), t("due_calc")));
  main.append(head);
  const emps = S.employees.filter(e => onPayroll(e, per.start) && e.name !== "test");
  let all, punches, older;
  try {
    [punches, older] = await Promise.all([db.listPunchesAll(per.carry?.[0] || per.start, per.end), db.listPayrolls({ status: "draft", to: addDays(per.start, -1) })]);
    const pBy = {}; for (const q of punches) (pBy[q.employee_id] ||= []).push(q);
    all = await Promise.all(emps.map(e => autoPay(e, DUE.month, DUE.half, pBy[e.id] || [])));
  } catch (e) { head.lastChild.replaceWith(h("p", { class: "err" }, errMsg(e))); return; }
  const due = all.filter(x => !x.paid), paid = all.filter(x => x.paid);
  const sumK = k => due.reduce((a, x) => a + (+x.R[k] || 0), 0);
  const asRow = x => ({ employee_id: x.emp.id, period_start: x.P.start, period_end: x.P.end, status: "draft", pay_type: x.P.pay_type, daily_rate: x.P.daily_rate, monthly_rate: x.P.monthly_rate, allowance_per_day: x.P.allowance_per_day, employees: x.emp, result: x.R });
  const rows = due.map(asRow);
  const open = x => { S.pay = { ...defaultPay(), employee_id: x.emp.id, month: DUE.month, half: DUE.half, loaded: false }; S.tab = "pay"; render(); };
  const tile = (l, v) => h("div", { style: "text-align:center" }, h("div", { class: "muted", style: "font-size:12px" }, l), h("div", { class: "money", style: "font:600 15px var(--mono)" }, money(v)));
  head.lastChild.replaceWith(h("div", {},
    h("div", { style: "text-align:center;padding:6px 0 10px" }, h("div", { class: "muted" }, `${periodLabel(per.start, per.end)} · ${t("due_total")} · ${tf("due_ppl", { n: due.length })}`),
      h("div", { class: "money", style: "font:700 32px var(--mono);color:var(--good)" }, "₱" + money(sumK("net")))),
    h("div", { class: "grid2", style: "grid-template-columns:1fr 1fr 1fr;margin-bottom:10px" }, tile(t("due_gross"), sumK("gross")), tile("− " + t("due_ded"), sumK("deductions")), tile("= " + t("due_net"), sumK("net"))),
    viaChips(rows),
    paid.length > 0 && h("small", { class: "muted" }, tf("due_paidX", { n: paid.length, names: paid.map(x => x.emp.name).join(", ") })),
    h("small", { class: "muted", style: "display:block;margin-top:6px" }, t("due_help"))));
  const ORDER = ["waiter", "kitchen", "rider", "other"];
  due.sort((a, b) => ORDER.indexOf(a.emp.position) - ORDER.indexOf(b.emp.position) || String(a.emp.name).localeCompare(String(b.emp.name)));
  main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h3", {}, t("due_list")), h("span", { class: "sp" }),
      h("button", { class: "btn sm primary", type: "button", id: "tc-btn", onclick: () => timecardSheet({ ...per, lastPaid: datesBetween(per.start, per.end).filter(d => !carriesOver(d)).pop() }) }, "🗂 " + evL("타임카드", "Time cards")),
      due.length > 0 && h("button", { class: "btn sm", type: "button", onclick: () => batchPrint(rows, per.start, per.end) }, "🖨 " + t("printBatch")),
      S.user?.role === "owner" && per.start === EARLY_FIN.start && due.some(x => !x.P.shared_at) && h("button", { class: "btn sm primary", type: "button", id: "early-fin", onclick: () => earlyFinalize(per) }, "📌 " + evL("스케줄 기준 일괄 확정", "Finalize all by schedule")),
      S.user?.role === "owner" && per.start === EARLY_FIN.start && due.some(x => x.P.shared_at) && h("button", { class: "btn sm", type: "button", id: "early-refin", onclick: () => earlyFinalize(per, true) }, "🔄 " + evL("실제 출퇴근 반영해 다시 확정", "Re-finalize with real clock-ins"))),
    h("div", { class: "tbl" }, h("table", {}, h("tr", {}, h("th", {}, t("employee")), h("th", { class: "r" }, t("due_days")), h("th", { class: "r" }, t("due_net"))),
      due.map(x => h("tr", { style: "cursor:pointer", onclick: () => open(x) },
        h("td", {}, h("b", {}, x.emp.name), " ", h("span", { class: "pill " + (x.P.id ? "draft" : "paid") }, x.P.id ? t("due_saved") : t("due_auto")), x.P.shared_at ? h("span", { class: "pill " + (x.P.ack_at ? "paid" : "draft"), style: "margin-left:4px" }, x.P.ack_at ? t("ackPill") : t("ackWait")) : null,
          h("div", { class: "muted", style: "font-size:12px" }, payoutText(x.R.payout, x.emp))),
        h("td", { class: "r" }, `${x.R.daysWorked ?? 0}d` + (x.R.otHours ? ` +${x.R.otHours}h` : "")),
        h("td", { class: "r" }, money(x.R.net)))),
      h("tr", { class: "sum" }, h("td", {}, t("total")), h("td", {}), h("td", { class: "r" }, money(sumK("net"))))))));
  // unpaid saved payrolls of earlier periods (stored figures)
  if (older.length) {
    const net = r => +r.result?.net || 0;
    main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h3", {}, t("due_prev")), h("span", { class: "sp" }), h("span", { class: "money" }, "₱" + money(older.reduce((a, r) => a + net(r), 0)))),
      h("div", { class: "list" }, older.map(r => h("div", { class: "item", onclick: () => { const s = r.period_start; S.pay = { ...defaultPay(), employee_id: r.employee_id, month: s.slice(0, 7), half: +s.slice(8) === 1 ? 1 : 2, loaded: false }; S.tab = "pay"; render(); } },
        h("div", { class: "t" }, r.employees?.name), h("div", { class: "s" }, periodLabel(r.period_start, r.period_end)), h("div", { class: "m money" }, "₱" + money(net(r))))))));
  }
}

/* ---- fixed monthly gov deductions per employee (amounts actually remitted, from the bookkeeper) ---- */
const GOV_KEYS = ["sss", "philhealth", "pagibig"];
const govFixedOf = emp => Object.fromEntries(GOV_KEYS.map(k => [k, +(emp?.gov_fixed || {})[k] || 0]).filter(([, v]) => v > 0));
// statutory contributions of the current month are NOT deducted from staff who keep working (unticked by default);
// only an employee who resigns by the end of this period has them deducted (whole month, on the final pay).
function govFor(emp, base, end) {
  const fixed = govFixedOf(emp); const leaving = !!emp?.resigned_on && (!end || emp.resigned_on <= end);
  const g = { ...base, fixed };
  for (const k of GOV_KEYS) g[k] = leaving ? (!!fixed[k] || !!base[k]) : false;
  if (leaving) g.share = 1;
  return g;
}
/* ---- payout: how the net is handed over (cash / GCash / bank, optionally split) ---- */
const PAY_VIAS = [["CASH", "Cash"], ["GCASH", "GCash"], ["MAYA", "Maya"], ["METROBANK", "Metrobank"], ["SAVINGBOX", "Saving box"]];   // 라벨용 (예전 기록)
const PAY_OPTS = PAY_VIAS.filter(([v]) => v !== "METROBANK");   // 2026-11-16: Metrobank 삭제 (사장님) — 고르는 칸에서 뺌
const viaLabel = v => (PAY_VIAS.find(x => x[0] === v) || [v, v])[1];
const WALLET_FEE = ["GCASH", "MAYA"];   // 송금 수수료 칸이 뜨는 지급 방법 (사장님 2026-11-21)
// [input, field] — 수수료 칸, 고른 지급 방법이 GCash·Maya일 때만 보임
function feeField(vIn, val, id) {
  const fIn = h("input", { type: "number", id, value: +val || "", step: 1, min: 0, placeholder: "0" });
  const f = field(t("payFee"), fIn); const sync = () => { f.style.display = WALLET_FEE.includes(vIn.value) ? "" : "none"; }; vIn.addEventListener("change", sync); sync();
  return [fIn, f];
}
function payoutOf(P, R, emp) {
  const via = P.pay_via || P.paid_via || "CASH", rest = P.pay_rest || "CASH", net = +R.net || 0, split = Math.min(net, Math.max(0, +P.pay_split || 0));
  const parts = via !== rest && split > 0 && split < net ? [{ via, amount: split }, { via: rest, amount: Math.round((net - split) * 100) / 100 }] : [{ via, amount: net }];
  const w = parts.find(x => WALLET_FEE.includes(x.via));
  const fee = w && net > 0 ? Math.round(Math.max(0, +P.pay_fee || 0) * 100) / 100 : 0;
  if (fee) w.fee = fee;   // 캐시북 줄의 수수료 (같은 계좌에서 같이 빠짐) — 명세서·실수령엔 안 들어감
  return { via, split: parts.length > 1 ? split : 0, rest, parts, ...(fee ? { fee } : {}), ...(P.pay_by ? { by: P.pay_by } : {}) };
}
/* ---- 💳 받는 방법 — staff choose themselves (owner 2026-12-01). emp.info.recv = { pay: {via, split, rest}, th13: {...}, at } (supabase/pr_recv_pref.sql) ---- */
const RECV_OPTS = [["CASH", "💵 Cash"], ["GCASH", "📱 GCash"], ["MAYA", "📱 Maya"]];
const recvPref = (emp, kind) => emp?.info?.recv?.[kind] || null;
function recvText(pr, emp, net) {
  if (!pr) return "";
  const acct = v => v === "GCASH" && emp?.info?.gcash ? ` (${emp.info.gcash})` : v === "MAYA" && emp?.info?.maya ? ` (${emp.info.maya})` : "";
  if (+pr.split > 0 && pr.rest && (net == null || +pr.split < net)) return `${viaLabel(pr.via)}${acct(pr.via)} ₱${money(pr.split)} + ${evL("나머지", "the rest")} ${viaLabel(pr.rest)}${acct(pr.rest)}`;
  return `${evL("전부", "All")} ${viaLabel(pr.via)}${acct(pr.via)}`;
}
// staff choice → the fields payoutOf reads
const prefPay = pr => pr ? { pay_via: pr.via, pay_split: +pr.split > 0 ? +pr.split : 0, pay_rest: pr.rest || "CASH", pay_by: "staff" } : {};
const samePayout = (P, pr) => !pr || (P.pay_via === pr.via && (+pr.split > 0 ? +P.pay_split === +pr.split && (P.pay_rest || "CASH") === pr.rest : !(+P.pay_split > 0) || (P.pay_rest || "CASH") === P.pay_via));
// Payslips (what staff see / sign) show Saving box as Cash; the owner screens keep the real method.
const slipVia = v => v === "SAVINGBOX" ? "CASH" : v;
function slipPayout(po) {
  if (!po || !po.parts) return po; const tot = {};
  for (const x of po.parts) { const v = slipVia(x.via); tot[v] = Math.round(((tot[v] || 0) + +x.amount) * 100) / 100; }
  return { ...po, via: slipVia(po.via), parts: Object.entries(tot).map(([via, amount]) => ({ via, amount })) };
}
function payoutText(po, emp) {
  if (!po || !po.parts) return "";
  const acct = v => v === "GCASH" && emp?.info?.gcash ? ` ${emp.info.gcash}` : v === "MAYA" && emp?.info?.maya ? ` ${emp.info.maya}` : v === "METROBANK" && emp?.info?.bank_acct ? ` ${emp.info.bank_acct}` : "";
  return po.parts.map(x => `${viaLabel(x.via)}${acct(x.via)} ₱${money(x.amount)}`).join(" + ");
}
/* ---- batch print: all payslips of a period, tiled 2 × 3 per A4 (6 per sheet) ---- */
function slipCompact(r) {
  const R = r.result || {}; const emp = r.employees || {};
  const P = { pay_type: r.pay_type || "daily", allowance_per_day: +r.allowance_per_day || 0 };
  const rate = P.pay_type === "monthly" ? `₱${money(r.monthly_rate)}/mo` : `₱${money(r.daily_rate)}/day`;
  return h("div", { class: "slip mini" },
    h("div", { class: "head" }, h("div", {}, h("b", {}, "PALTONG RESTAURANT"), h("div", { class: "muted" }, "603 Remedios St. Malate Manila")), h("div", {}, h("b", {}, t("slip")), h("div", { class: "muted" }, `${r.period_start} ~ ${r.period_end}`))),
    h("div", { class: "grid2" }, h("div", {}, h("b", {}, fullName(emp)), h("div", { class: "muted" }, t("pos_" + (emp.position || "other")))), h("div", {}, rate, h("div", { class: "muted" }, R.net != null ? summaryText(R) : ""))),
    R.net != null ? h("table", {}, resultRows(R, P)) : h("p", { class: "muted" }, t("draft")),
    h("p", { class: "muted" }, `${t("payLine")}: ${R.payout ? payoutText(slipPayout(R.payout), emp) : (r.paid_via ? viaLabel(slipVia(r.paid_via)) + " ₱" + money(R.net) : "")}` + (r.status === "paid" ? ` · ${r.paid_on || ""}` : ` · ${t("notPaidYet")}`)),
    noteParts(r.note).main && h("div", { class: "slipNote" }, noteParts(r.note).main),
    h("div", { class: "sig" + (noteParts(r.note).acks.length ? " one" : "") }, h("div", {}, slipFinal(r) ? sigImg(mgrSig(), "") : null, "Employer · Date"), noteParts(r.note).acks.length ? null : h("div", {}, slipSig({ id: r.employee_id }, r.ack_at), "Employee / " + fullName(emp) + " · Date" + (r.ack_at && sigOf(r.employee_id) ? " " + fmtD(r.ack_at) : ""))),
    ackBlock(noteParts(r.note).acks, fullName(emp), r.ack_at && sigOf(r.employee_id), r.ack_at));
}
/* ---- 🖨 print every signed (completed) document in a date range at once (owner 2026-11-12) ----
   사유서·확인서: staff signed + manager decided (approved / noted) · 가불 확인서: requested (signed) by the staff in the app ·
   급여명세서: staff pressed "확인했어요" (signed). One document per page; payslips 6 per A4 like 🖨 일괄 인쇄. */
function signedPrintSheet() { const close = sheet(signedPrintUI(() => close())); }
function signedPrintUI(onClose) {   // onClose: inside a sheet (⋯ menu) · none: the 🖨 인쇄 tab
  const from = h("input", { type: "date", id: "sp-from" }), to = h("input", { type: "date", id: "sp-to", value: today() });
  const kinds = [["letter", evL("사유서 · 확인서", "Explanation letters · confirmations")], ["adv", evL("가불 확인서", "Cash advance slips")], ["slip", evL("급여명세서 (직원 확인)", "Payslips (confirmed by staff)")]];
  const cbs = kinds.map(([k, label]) => h("label", { class: "row", style: "gap:6px;align-items:center" }, h("input", { type: "checkbox", checked: true, "data-k": k }), label));
  const empSel = sel([["", evL("전 직원", "All staff")], ...S.employees.slice().sort((a, b) => a.name.localeCompare(b.name)).map(e => [e.id, e.name])], "", { id: "sp-emp" });
  const info = h("p", { class: "muted", id: "sp-info", style: "margin:6px 0" }, evL("시작일을 비우면 처음부터예요.", "Leave the start empty to print from the beginning."));
  let docs = null;
  const load = async () => {
    const f = from.value || "2000-01-01", tt = to.value || today(), only = empSel.value || null, want = new Set(cbs.map(c => c.querySelector("input")).filter(i => i.checked).map(i => i.dataset.k));
    if (f > tt) { toast(evL("시작일이 끝일보다 늦어요", "Start is after end")); return null; }
    info.textContent = evL("불러오는 중…", "Loading…");
    const [letters, advs, slips] = await Promise.all([
      want.has("letter") ? db.listLetters(f, tt) : [],
      want.has("adv") ? db.listLedger({ kind: "advance", from: f, to: tt }) : [],
      want.has("slip") ? db.listAckedPayrolls(f, tt) : []]);
    const byName = (a, b) => String(a.n).localeCompare(String(b.n)) || (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    const L = letters.filter(p => (!only || p.employee_id === only) && (p.status === "approved" || p.status === "rejected") && sigOf(p.employee_id))
      .map(p => ({ n: p.employees?.name, d: p.punched_at, el: () => letterDoc(p, sigOf(p.employee_id)) })).sort(byName);
    const A = advs.filter(l => (!only || l.employee_id === only) && l.self_req_at && sigOf(l.employee_id))   // signed = requested by the staff in the app (owner-entered ones were never signed)
      .map(l => { const e = S.employees.find(x => x.id === l.employee_id) || { name: l.employees?.name }; return { n: e.name, d: l.biz_date, el: () => advDoc(l, e, sigOf(l.employee_id)) }; }).sort(byName);
    const P = slips.filter(r => (!only || r.employee_id === only) && r.ack_at && (r.status === "paid" || r.shared_at) && r.period_end >= f && r.period_end <= tt)
      .sort((a, b) => String(a.employees?.name).localeCompare(String(b.employees?.name)) || (a.period_start < b.period_start ? -1 : 1));
    info.textContent = evL(`사유서·확인서 ${L.length} · 가불 확인서 ${A.length} · 급여명세서 ${P.length}`, `Letters ${L.length} · advances ${A.length} · payslips ${P.length}`);
    return { L, A, P, total: L.length + A.length + P.length };
  };
  const refresh = async () => { try { docs = await load(); } catch (er) { info.textContent = ""; toast(errMsg(er)); } };
  [from, to, empSel, ...cbs.map(c => c.querySelector("input"))].forEach(i => i.addEventListener("change", () => { docs = null; refresh(); }));
  const go = async () => {
    try {
      docs ||= await load(); if (!docs) return;
      if (!docs.total) { toast(evL("인쇄할 서류가 없어요", "Nothing to print")); return; }
      clearPrint();
      const page = el => h("div", { class: "docPage" }, el);
      const box = h("div", { id: "printOne" }, ...docs.L.map(x => page(x.el())), ...docs.A.map(x => page(x.el())),
        docs.P.length ? h("div", { id: "batchPrint" }, docs.P.map(slipCompact)) : null);
      document.body.append(box); document.body.classList.add("print-one", "print-signed");
      await Promise.all([...box.querySelectorAll("img")].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
      window.print(); // left in place until the next print (Android — see printOneDoc)
    } catch (er) { toast(errMsg(er)); }
  };
  const parts = [h(onClose ? "h3" : "h2", {}, "🖨 " + evL("사인 완료 서류 한번에 인쇄", "Print all signed documents")),
    h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, field(evL("시작일", "From"), from), field(evL("끝일", "To"), to)),
    h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin:4px 0" },
      h("button", { class: "btn sm", type: "button", onclick: () => { from.value = ""; to.value = today(); docs = null; refresh(); } }, evL("오늘까지 전부", "Everything to today")),
      h("button", { class: "btn sm", type: "button", onclick: () => { const p = periodForDate(today()); from.value = p.start; to.value = today(); docs = null; refresh(); } }, evL("이번 보름", "This half-month")),
      h("button", { class: "btn sm", type: "button", onclick: () => { from.value = today().slice(0, 8) + "01"; to.value = today(); docs = null; refresh(); } }, evL("이번 달", "This month"))),
    field(evL("직원", "Staff"), empSel), h("div", { style: "display:grid;gap:4px;margin:6px 0" }, ...cbs), info,
    h("small", { class: "muted", style: "display:block" }, evL("사인 완료 = 사유서·확인서는 직원 사인 + 사장님 처리(승인/반려), 가불 확인서는 직원이 앱에서 신청(사인)한 것, 급여명세서는 직원이 '확인했어요'를 누른 것. 서류마다 한 장, 급여명세서는 A4 한 장에 6개.", "Signed = letters: staff signature + owner decided · advances: requested (signed) by the staff in the app · payslips: staff pressed \"I confirm\". One document per page; payslips 6 per A4.")),
    h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "sp" }), onClose ? h("button", { class: "btn", type: "button", onclick: onClose }, t("close")) : null,
      h("button", { class: "btn primary", type: "button", id: "sp-go", onclick: go }, "🖨 " + t("print")))];
  refresh();
  return parts;
}
/* ---- owner tabs (2026-11-12): 요청 = everything waiting for a decision · 인쇄 = printing in one place ---- */
async function renderReq() {
  const main = document.getElementById("main");
  main.append(h("div", { class: "card" }, h("h2", {}, "📋 " + evL("요청", "Requests")), h("small", { class: "muted" }, evL("직원이 보낸 것 중 사장님 확인이 필요한 것 — 받음 확인 · 휴가 신청 · 출퇴근 사유 · 13월급 요청.", "Everything from the staff that needs you — received pay · leave · clock-in/out reasons · 13th month requests."))),
    ...[await equipAdminCard(), await noticeAdminCard(), await recvCard(), await absenceCard(), await warnAdminCard(), await breakAdminCard(), await silReqCard(), await hallCallCard(), await reviewCard(), await due13Card()].filter(Boolean));
}
/* ---- 🙋 hall call (owner 2026-11-20): an approved Fri/Sat hall leave leaves the hall short → Mina is asked to come in.
   Mina answers here (print-only login); the owner sees the answers in Requests. "가능" → the 09:40 re-plan puts her on a hall shift. */
async function hallCallCard() {
  let list = []; try { list = await db.hallCalls(); } catch { return null; }
  const mina = S.user?.role !== "owner", open = list.filter(c => c.open);
  if (!list.length && !mina) return null;
  const st = c => c.status === "yes" ? evL("✅ 가능", "✅ Yes") : c.status === "no" ? evL("❌ 불가", "❌ No") : evL("⏳ 답 대기", "⏳ Waiting");
  const answer = async (c, ok) => { try { const r = await db.hallCallAnswer(c.id, ok); if (!r.ok) throw new Error(r.err); toast("✓"); render(); } catch (e) { toast(errMsg(e)); } };
  const sub = mina && pushOK() ? await pushSub() : true;
  return h("div", { class: "card", id: "hall-calls", style: open.some(c => c.status === "asked") ? "border:2px solid var(--gold)" : "" },
    h("h2", {}, "🙋 " + evL("홀 출근 요청", "Hall shift requests")),
    h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, mina
      ? evL("금·토 홀 직원 휴가로 홀이 모자라는 날이에요. 출근할 수 있으면 '가능'을 눌러 주세요 — 다음 날 아침 스케줄에 홀 근무로 들어가요.", "The hall is short on these Fri/Sat because of leave. Press 'Yes' if you can work — you are added to a hall shift in the next morning's schedule.")
      : evL("금·토 홀 휴가로 홀이 모자라면 Mina에게 자동으로 출근 요청이 가요.", "When Fri/Sat hall leave leaves the hall short, Mina is asked automatically.")),
    !sub ? h("div", { class: "row", style: "margin-bottom:8px" }, h("span", {}, evL("📲 출근 요청 알림을 이 폰으로 받기", "📲 Get these requests on this phone")), h("span", { class: "sp" }),
      h("button", { class: "btn sm primary", type: "button", onclick: async () => { try { await pushEnable(); toast(t("push_done")); render(); } catch (e) { toast(errMsg(e)); } } }, t("push_on"))) : null,
    list.length ? h("div", { style: "display:grid;gap:6px" }, list.map(c => h("div", { class: "row", style: "gap:6px;flex-wrap:wrap" },
      h("b", {}, fmtLvDay(String(c.day))), h("span", { class: "muted" }, evL(`${c.name || ""} 휴가`, `${c.name || ""} on leave`)), h("span", { class: "sp" }), h("span", {}, st(c)),
      mina && c.open ? h("button", { class: "btn sm primary", type: "button", onclick: () => answer(c, true) }, evL("가능", "Yes")) : null,
      mina && c.open ? h("button", { class: "btn sm", type: "button", onclick: () => answer(c, false) }, evL("불가", "No")) : null)))
      : h("small", { class: "muted" }, evL("요청 없음", "No requests")));
}
async function renderPrint() {
  const main = document.getElementById("main");
  main.append(...[S.user?.role !== "owner" ? await hallCallCard() : null, h("div", { class: "card", id: "print-signed" }, ...signedPrintUI()),
    S.user?.role !== "owner" ? null : h("div", { class: "card" }, h("h2", {}, "🧾 " + evL("보름치 급여명세서 일괄 인쇄", "Payslips for a pay period")),
      h("small", { class: "muted", style: "display:block;margin-bottom:8px" }, evL("지급 예정 탭에서 기간을 고르고 '🖨 일괄 인쇄'를 누르면 A4 한 장에 6명씩 나와요.", "In the To pay tab choose the period and press 🖨 Print all — 6 per A4.")),
      h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", type: "button", onclick: () => { S.tab = "due"; render(); } }, evL("지급 예정으로 →", "Go to To pay →"))))].filter(Boolean));
}
function batchPrint(rows, s, e) {
  const sorted = rows.slice().sort((a, b) => String(a.employees?.name).localeCompare(String(b.employees?.name)));
  clearPrint();
  const box = h("div", { id: "batchPrint" }, sorted.map(slipCompact));
  document.body.append(box); document.body.classList.add("print-batch");
  window.print(); // left in place until the next print (Android — see printOneDoc)
}

/* ================= 13TH MONTH ================= */
const M13 = { year: new Date().getFullYear() };
async function render13() {
  const main = document.getElementById("main"); const owner = S.user?.role === "owner";
  const year = M13.year;
  const [rows, paid, parts] = await Promise.all([db.listPayrollsYear(year), db.listThirteenth(year).catch(() => []), db.list13Part(year).catch(() => [])]);
  const paidBy = Object.fromEntries(paid.map(x => [x.employee_id, x]));
  const now = new Date(); const elapsedHalves = year < now.getFullYear() ? 24 : (now.getMonth()) * 2 + (now.getDate() > 15 ? 2 : 1);
  const yIn = h("input", { type: "number", id: "y13", value: year, step: 1, min: 2025, max: 2100, style: "width:110px", onchange: e => { M13.year = +e.target.value || year; render(); } });
  const tbl = h("table"); let tot = 0, totBasic = 0, totAvg = 0;
  tbl.append(h("tr", {}, h("th", {}, t("employee")), h("th", { class: "r" }, t("c13_periods")), h("th", { class: "r" }, t("c13_basicApp")), h("th", { class: "r" }, t("c13_basicBefore")), h("th", { class: "r" }, t("c13_total")), h("th", { class: "r" }, t("c13_amount")), h("th", { class: "r" }, t("c13_avg")), h("th", { class: "r" }, t("c13_proj")), h("th", {}, t("c13_status"))));
  for (const e of S.employees.filter(e => !e.info?.no_payroll && (e.active || rows.some(r => r.employee_id === e.id) || (e.resigned_on || "").startsWith(String(year))))) {
    const { mine, basicApp, before, total, amount, avg, monthAvg, oneYear } = calc13(e, year, rows);
    const showBy12 = oneYear !== true, showAvg = oneYear !== false;   // 1년 미만 → ÷12만 · 1년 이상 → 월평균만 · 입사일 없음 → 둘 다
    const proj = oneYear === true ? monthAvg : Math.round((total + avg * Math.max(0, 24 - elapsedHalves)) / 12 * 100) / 100;
    const p = paidBy[e.id]; if (showBy12) tot += amount; if (showAvg) totAvg += monthAvg; totBasic += total;
    const drafts = mine.filter(r => r.status !== "paid").length;
    const myParts = parts.filter(x => x.employee_id === e.id), partSum = myParts.reduce((a, x) => a + +x.amount, 0);
    const full = oneYear === true && monthAvg ? monthAvg : amount;
    tbl.append(h("tr", {},
      h("td", {}, e.name, drafts ? h("small", { class: "muted" }, ` · ${drafts} ${t("draft")}`) : null,
        h("div", {}, h("small", { class: oneYear === null ? "err" : "muted" }, oneYear === null ? t("c13_noHire") : `${t("emp_hired")} ${e.hired_on} · ${resigned13(e, year) ? evL("퇴사 정산 · ÷12", "Final pay · ÷12") : t(oneYear ? "my13_1yr" : "my13_under")}`)),
        e.resigned_on ? h("div", {}, h("small", { class: "muted" }, tf("resignedTag", { d: e.resigned_on }) + " · " + (p?.paid_on ? tf("accessUntil", { d: addDays(p.paid_on, 7) }) : tf("resignDue", { d: addDays(e.resigned_on, 30) })))) : null),
      h("td", { class: "r" }, mine.length), h("td", { class: "r" }, money(basicApp)), h("td", { class: "r" }, money(before)), h("td", { class: "r" }, money(total)),
      h("td", { class: "r" }, showBy12 ? h("b", {}, money(amount)) : h("span", { class: "muted" }, "—")), h("td", { class: "r" }, showAvg ? h("b", {}, money(monthAvg)) : h("span", { class: "muted" }, "—")), h("td", { class: "r muted" }, money(proj)),
      h("td", {}, p ? h("span", { class: "row", style: "gap:6px" }, h("span", { class: "pill paid" }, `${t("c13_paid")} ₱${money(p.amount)}`), h("small", { class: "muted" }, p.paid_on || ""), owner && h("button", { class: "btn sm ghost", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.deleteThirteenth(p.id); render(); }) }, t("c13_unpay")))
                    : owner ? h("span", { class: "row", style: "gap:6px" }, h("button", { class: "btn sm", type: "button", onclick: () => pay13(e, year, total, amount, monthAvg, oneYear) }, t("c13_pay")),
                        h("button", { class: "btn sm ghost", type: "button", onclick: () => part13(e, year, full, partSum) }, "＋ " + evL("일부 지급", "Partial"))) : h("span", { class: "pill draft" }, t("c13_unpaid")),
        parts13El(myParts, owner && !p))));
  }
  tbl.append(h("tr", { class: "sum" }, h("td", {}, t("c13_total_row")), h("td", {}), h("td", {}), h("td", {}), h("td", { class: "r" }, money(totBasic)), h("td", { class: "r" }, money(tot)), h("td", { class: "r" }, money(totAvg)), h("td", {}), h("td", {})));
  main.append(h("div", { class: "card" }, h("div", { class: "row" }, h("h2", {}, t("tab_13")), h("span", { class: "sp" }), h("span", { class: "muted" }, t("y13")), yIn),
    h("small", { class: "muted" }, t("y13help")), h("div", { class: "tbl" }, tbl), h("small", { class: "muted" }, t("c13_projHelp"))));
}
function resigned13(e, year) { return !!e?.resigned_on && e.resigned_on.startsWith(year + "-"); }
/* 1년 기준: 저장된 입사일 → 그해 12월 24일(지급 기한)까지 365일 이상. 입사일 없으면 null */
function oneYear13(e, year) { if (resigned13(e, year)) return false;   // 퇴사 정산은 근속과 상관없이 법대로 ÷12 (사장님 11/17, Erika)
  return e.hired_on ? (new Date(year, 11, 24) - new Date(e.hired_on + "T00:00:00")) >= 365 * 86400000 : null; }
function calc13(e, year, rows) {
  const mine = rows.filter(r => r.employee_id === e.id);
  const basicApp = mine.reduce((a, r) => a + (+r.result?.basicFor13th || 0), 0);
  const before = e.basic_before_year === year ? +e.basic_before_app || 0 : 0;
  const total = basicApp + before, amount = Math.round(total / 12 * 100) / 100;
  const avg = mine.length ? basicApp / mine.length : 0;
  const monthAvg = mine.length ? Math.round(basicApp / mine.length * 2 * 100) / 100 : 0; // 1년 이상 근속자: 한 달치 = 보름 평균 × 2
  const oneYear = oneYear13(e, year);   // true 1년 이상 · false 1년 미만 · null 입사일 없음
  return { mine, basicApp, before, total, amount, avg, monthAvg, oneYear };
}
/* 퇴사 직원: 직원 화면 안 13th month 지급 칸 */
function resign13Box(e) {
  const year = +e.resigned_on.slice(0, 4);
  const box = h("div", { class: "card", style: "margin:0" }, h("b", {}, t("resign13")), h("small", { class: "muted" }, " …"));
  Promise.all([db.listPayrollsYear(year), db.listThirteenth(year).catch(() => [])]).then(([rows, paid]) => {
    const p = paid.find(x => x.employee_id === e.id); const c = calc13(e, year, rows);
    box.innerHTML = "";
    box.append(h("b", {}, `${t("resign13")} · ${year}`), h("small", { class: "muted" }, t("resign13Help")),
      h("div", { class: "row" }, h("span", {}, `${t("c13_total")} ₱${money(c.total)} ÷ 12 = `, h("b", {}, "₱" + money(c.amount))), h("span", { class: "sp" }),
        p ? h("span", { class: "row", style: "gap:6px" }, h("span", { class: "pill paid" }, `${t("c13_paid")} ₱${money(p.amount)}`), h("small", { class: "muted" }, `${p.paid_on || ""} ${p.paid_via || ""}`),
              h("button", { class: "btn sm ghost", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { await db.deleteThirteenth(p.id); render(); }) }, t("c13_unpay")))
          : h("button", { class: "btn sm primary", type: "button", onclick: () => pay13(e, year, c.total, c.amount, c.monthAvg) }, t("c13_pay"))),
      h("small", { class: "muted" }, p?.paid_on ? tf("accessUntil", { d: addDays(p.paid_on, 7) }) : `${tf("resignDue", { d: addDays(e.resigned_on, 30) })} · ${t("accessOpen")}`));
  }).catch(er => box.append(h("div", { class: "err" }, errMsg(er))));
  return box;
}
async function pay13(e, year, total, amount, monthAvg = 0, oneYear = false, pre = {}) {   // pre: {date, via, amount} from the staff's "받았어요"
  // owner 2026-11-20: part of the 13th month can be paid earlier (pr_13_part) → the final record is the rest
  const parts = (await db.list13Part(year).catch(() => [])).filter(x => x.employee_id === e.id);
  const partSum = Math.round(parts.reduce((a, x) => a + +x.amount, 0) * 100) / 100;
  const dIn = h("input", { type: "date", id: "p13On", value: pre.date || today() });
  const full = oneYear === true && monthAvg ? monthAvg : amount;   // 1년 이상 → 월평균, 1년 미만·퇴사 정산 → ÷12
  const def = Math.max(0, Math.round(((pre.amount ?? full) - partSum) * 100) / 100);   // owner 11/21 (June): staff-confirmed amount also minus parts paid earlier
  const pref = recvPref(e, "th13");   // 💳 staff choice (owner 2026-12-01)
  const vIn = sel(PAY_OPTS, pre.via || pref?.via || "CASH", { id: "p13Via" });
  const aIn = h("input", { type: "number", id: "p13Amt", value: def, step: 1, min: 0 });
  const [fIn, fField] = feeField(vIn, 0, "p13Fee");
  const dateOk = () => { if (!dIn.value || !(+aIn.value > 0)) { toast(evL("금액·날짜를 넣어 주세요", "Enter amount and date")); return false; } return true; };
  // split choice (e.g. GCash ₱5,000 + rest cash) → two records: a part (pr_13_part) + the final rest (pr_thirteenth), both go to the cash book
  const splitBtn = pref && +pref.split > 0 && pref.rest && !pre.via ? h("button", { class: "btn", type: "button", id: "p13Split", onclick: async () => {
      if (!dateOk()) return; const tot = +aIn.value;
      if (!(+pref.split < tot)) { vIn.value = pref.via; vIn.dispatchEvent(new Event("change")); return toast(evL(`₱${money(pref.split)}보다 적어서 전부 ${viaLabel(pref.via)}로 — 확인 후 저장하세요`, `Less than ₱${money(pref.split)} → all by ${viaLabel(pref.via)}; check and save`)); }
      const fee = +fIn.value > 0 ? +fIn.value : null;
      try {
        await db.save13Part({ employee_id: e.id, year, amount: +pref.split, paid_on: dIn.value, paid_via: pref.via, fee: WALLET_FEE.includes(pref.via) ? fee : null, note: evL("직원 선택 (나눠 받기)", "employee's choice (split)") });
        const restAmt = Math.round((tot - +pref.split) * 100) / 100, sum = partSum + +pref.split;
        await db.saveThirteenth({ employee_id: e.id, year, basic_total: total, amount: restAmt, paid_on: dIn.value, paid_via: pref.rest, fee: WALLET_FEE.includes(pref.rest) && !WALLET_FEE.includes(pref.via) ? fee : null, note: `일부 먼저 ₱${money(sum)} · 합계 ₱${money(sum + restAmt)}` });
        toast(t("saved")); close(); render();
      } catch (er) { toast(errMsg(er)); } } }, "💳 " + evL(`직원 선택대로 저장: ${viaLabel(pref.via)} ₱${money(pref.split)} + 나머지 ${viaLabel(pref.rest)}`, `Save as chosen: ${viaLabel(pref.via)} ₱${money(pref.split)} + rest ${viaLabel(pref.rest)}`)) : null;
  const close = sheet([h("h3", {}, `${e.name} · ${year} ${t("tab_13")}`), h("p", { class: "muted" }, oneYear === true ? `${t("c13_avg")} ₱${money(monthAvg)}` : oneYear === false ? `${t("c13_total")} ₱${money(total)} ÷ 12 = ₱${money(amount)}` : `${t("c13_total")} ₱${money(total)} ÷ 12 = ₱${money(amount)} · ${t("c13_avg")} ₱${money(monthAvg)}`),
    oneYear === null && monthAvg ? h("div", { class: "row", style: "gap:6px" }, h("button", { class: "btn sm ghost", type: "button", onclick: () => { aIn.value = amount; } }, "÷12"), h("button", { class: "btn sm ghost", type: "button", onclick: () => { aIn.value = monthAvg; } }, t("c13_avg"))) : null,
    partSum ? h("p", { style: "font-weight:700;color:var(--bad)" }, evL(`먼저 준 일부 −₱${money(partSum)} (${parts.map(x => fmtLvDay(x.paid_on) + " ₱" + money(x.amount)).join(", ")}) → 이번에 줄 나머지`, `Paid earlier −₱${money(partSum)} (${parts.map(x => fmtLvDay(x.paid_on) + " ₱" + money(x.amount)).join(", ")}) → pay the rest now`)) : null,
    h("p", { id: "p13Pref", style: "margin:4px 0;font-weight:700" }, pref ? "💳 " + evL("직원이 고른 방법: ", "Employee chose: ") + recvText(pref, e) : h("span", { class: "muted" }, "💳 " + evL("직원이 받는 방법을 안 골랐어요", "Employee has not picked how to receive"))),
    h("div", { class: "grid2" }, field(t("c13_amount"), aIn), field(t("paidOn"), dIn), field(t("paidVia"), vIn), fField),
    splitBtn ? h("div", { class: "row" }, splitBtn) : null,
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", onclick: async () => { try {
      await db.saveThirteenth({ employee_id: e.id, year, basic_total: total, amount: +aIn.value, paid_on: dIn.value, paid_via: vIn.value, fee: WALLET_FEE.includes(vIn.value) && +fIn.value > 0 ? +fIn.value : null, note: partSum ? `일부 먼저 ₱${money(partSum)} · 합계 ₱${money(partSum + +aIn.value)}` : null }); toast(t("saved")); close(); render(); } catch (er) { toast(errMsg(er)); } } }, t("c13_pay")))]);
}

/* 13th month 일부 먼저 지급 (owner 2026-11-20) — 금액·날짜·방법·메모 → pr_13_part (+ 캐시북 자동 줄) */
function part13(e, year, full, partSum = 0, preAmt = null) {
  const left = Math.max(0, Math.round((full - partSum) * 100) / 100);
  const aIn = h("input", { type: "number", id: "p13pAmt", step: 1, min: 1, placeholder: "₱", value: preAmt ?? "" });
  const dIn = h("input", { type: "date", id: "p13pOn", value: today() });
  const vIn = sel(PAY_OPTS, "CASH", { id: "p13pVia" });
  const [fIn, fField] = feeField(vIn, 0, "p13pFee");
  const nIn = h("input", { type: "text", id: "p13pNote", placeholder: evL("메모 (선택)", "Note (optional)") });
  const close = sheet([h("h3", {}, `${e.name} · ${year} ${t("tab_13")} · ${evL("일부 먼저 지급", "Partial payment")}`),
    h("p", { class: "muted" }, evL(`지금까지 13월급 ₱${money(full)}`, `13th so far ₱${money(full)}`) + (partSum ? evL(` · 먼저 준 일부 ₱${money(partSum)} · 남은 ₱${money(left)}`, ` · paid earlier ₱${money(partSum)} · left ₱${money(left)}`) : "")),
    h("small", { class: "muted" }, evL("최종 \"지급 기록\" 때 먼저 준 금액은 자동으로 빠져요. 캐시북 직원 지출에도 자동으로 한 줄 들어가요.", "The final \"Record payment\" subtracts this automatically. A cash book line is added automatically.")),
    h("div", { class: "grid2" }, field(evL("금액", "Amount"), aIn), field(t("paidOn"), dIn), field(t("paidVia"), vIn), fField, field(evL("메모", "Note"), nIn)),
    h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => close() }, t("cancel")), h("button", { class: "btn primary", onclick: async () => {
      const amt = Math.round(+aIn.value * 100) / 100; if (!(amt > 0) || !dIn.value) return toast(evL("금액·날짜를 넣어 주세요", "Enter amount and date"));
      if (left && amt > left) return toast(evL(`남은 금액(₱${money(left)})보다 많아요`, `More than what is left (₱${money(left)})`));
      try { await db.save13Part({ employee_id: e.id, year, amount: amt, paid_on: dIn.value, paid_via: vIn.value, fee: WALLET_FEE.includes(vIn.value) && +fIn.value > 0 ? +fIn.value : null, note: nIn.value.trim() || null }); toast(t("saved")); close(); render(); } catch (er) { toast(errMsg(er)); } } }, evL("일부 지급 기록", "Record partial")))]);
}
function parts13El(list, owner) {
  if (!list?.length) return null;
  return h("div", { style: "font-size:12px;margin-top:4px" }, list.map(x => h("div", { class: "row", style: "gap:4px" },
    h("span", { class: "pill draft" }, `${evL("일부", "Part")} ₱${money(x.amount)}`), h("small", { class: "muted" }, `${x.paid_on} ${viaLabel(slipVia(x.paid_via || ""))}${x.note ? " · " + x.note : ""}`),
    owner ? h("button", { class: "btn sm ghost", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { try { await db.delete13Part(x.id); render(); } catch (er) { toast(errMsg(er)); } }) }, "✕") : null)));
}

function holidayCard() {
  const card = h("div", { class: "card", id: "hol-card" });
  const draw = () => { card.innerHTML = "";
    const list = Object.values(HOL).sort((a, b) => a.day < b.day ? -1 : 1).filter(x => x.day >= today().slice(0, 4) + "-01-01");
    const dIn = h("input", { type: "date", id: "holDay" }), kIn = sel([["special", t("holSp")], ["regular", t("holReg")]], "special", { id: "holKind" }), nIn = h("input", { type: "text", id: "holName", placeholder: "Name" });
    card.append(h("h2", {}, "🎌 " + t("hol_title")), h("small", { class: "muted" }, t("hol_help")),
      h("div", { class: "list" }, list.map(x => h("div", { class: "item" }, h("div", { class: "t" }, `${x.day} · ${x.name}`), h("div", { class: "s" }, x.kind === "regular" ? t("holReg") : t("holSp")),
        h("button", { class: "btn sm danger m", type: "button", onclick: () => confirmSheet(t("confirmDel"), async () => { try { await db.deleteHoliday(x.day); delete HOL[x.day]; draw(); } catch (e) { toast(errMsg(e)); } }) }, "✕")))),
      h("div", { class: "row", style: "flex-wrap:wrap;gap:6px" }, dIn, kIn, nIn, h("button", { class: "btn sm", type: "button", onclick: async () => { if (!dIn.value || !nIn.value.trim()) return;
        try { const r = await db.saveHoliday({ day: dIn.value, kind: kIn.value, name: nIn.value.trim() }); HOL[r.day] = r; draw(); toast(t("saved")); } catch (e) { toast(errMsg(e)); } } }, "+ " + t("hol_add"))));
  };
  draw(); return card;
}
function storeGuardCard() {
  const s = S.settings, card = h("div", { class: "card", id: "store-guard" });
  const draw = () => { const s = S.settings; card.innerHTML = "";
    const on = h("input", { type: "checkbox", id: "sgOn", checked: !!s.punch_guard });
    const rad = h("input", { type: "number", id: "sgRad", value: s.store_radius_m ?? 100, min: 1, step: 1, style: "max-width:120px" });
    const save = async patch => { try { S.settings = await db.saveSettings(patch); toast(t("saved")); draw(); } catch (e) { toast(errMsg(e)); } };
    on.onchange = () => save({ punch_guard: on.checked }); rad.onchange = () => save({ store_radius_m: Math.max(1, Math.round(+rad.value) || 1) });
    card.append(h("h2", {}, t("sg_title")), h("small", { class: "muted" }, t("sg_help")),
      h("div", { class: "row" }, h("label", { class: "check" }, on, t("sg_on"))),
      h("div", {}, h("b", {}, t("sg_ips"))),
      (s.store_ips || []).length ? h("div", { class: "list" }, s.store_ips.map(ip => h("div", { class: "item" }, h("div", { class: "t" }, ip),
        h("button", { class: "btn sm danger m", type: "button", onclick: () => save({ store_ips: s.store_ips.filter(x => x !== ip) }) }, "✕")))) : h("p", { class: "muted" }, t("sg_none")),
      h("button", { class: "btn", type: "button", id: "sgIp", onclick: async () => { try { const r = await db.registerStoreIp(); if (!r.ok) return toast(r.err); S.settings = await db.getSettings(); toast(r.ip); draw(); } catch (e) { toast(errMsg(e)); } } }, "📶 " + t("sg_ipAdd")),
      h("div", { style: "margin-top:10px" }, h("b", {}, t("sg_loc")), " ", h("span", { class: "muted" }, s.store_lat != null ? `${(+s.store_lat).toFixed(5)}, ${(+s.store_lng).toFixed(5)}` : t("sg_none"))),
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "sgLoc", onclick: async () => { const l = await getLoc(); if (!l) return toast(t("sg_locErr")); save({ store_lat: l.lat, store_lng: l.lng }); } }, "📍 " + t("sg_locSet")),
        field(t("sg_radius"), rad)));
  };
  draw(); return card;
}
/* ================= SETTINGS ================= */
function renderSet() {
  const main = document.getElementById("main"); const owner = S.user?.role === "owner"; const s = S.settings;
  const wage = h("input", { type: "number", id: "sWage", value: s.min_wage, step: 1, disabled: !owner }); const brk = h("input", { type: "number", id: "sBrk", value: s.break_hours, step: 0.5, disabled: !owner });
  const rider = h("input", { type: "number", id: "sRider", value: s.rider_allowance ?? 100, step: 10, disabled: !owner }); const kit = h("input", { type: "number", id: "sKit", value: s.kitchen_monthly ?? 30000, step: 100, disabled: !owner });
  const hpd = h("input", { type: "number", id: "sHpd", value: s.hours_per_day ?? 10, step: 1, min: 1, disabled: !owner });
  const mBasic = h("input", { type: "number", id: "sMBasic", value: s.monthly_basic ?? 25945, step: 1, min: 0, disabled: !owner }); const mOt = h("input", { type: "number", id: "sMOt", value: s.monthly_ot_incl ?? 1, step: 0.5, min: 0, disabled: !owner });
  const penSel = sel([["1", t("penOn")], ["0", t("penOff")]], s.late_penalty === false ? "0" : "1", { id: "sPen", disabled: !owner });
  const g = (k, l) => h("label", { class: "check" }, h("input", { type: "checkbox", id: "s_" + k, checked: !!s[k], disabled: !owner }), l);
  const sss = g("sss_on", "SSS"), ph = g("philhealth_on", "PhilHealth"), pag = g("pagibig_on", "Pag-IBIG");
  const share = sel([[0.5, t("govShare")], [1, t("govFull")]], s.gov_share, { disabled: !owner });
  main.append(h("div", { class: "card" }, h("h2", {}, t("tab_set")),
    h("div", { class: "grid2" }, field(t("set_wage"), wage), field(t("set_break"), brk), field(t("set_rider"), rider), field(t("set_kitchen"), kit), field(t("set_mbasic"), mBasic), field(t("set_mot"), mOt), field(t("set_hpd"), hpd), field(t("set_penalty"), penSel)),
    h("div", {}, h("b", {}, t("set_gov"))), h("div", { class: "row" }, sss, ph, pag, share),
    h("div", { class: "row" }, h("span", {}, t("set_lang")), langSwitch()),
    owner && h("div", { class: "row" }, h("span", { class: "sp" }), h("button", { class: "btn primary", onclick: async () => { try {
      S.settings = await db.saveSettings({ min_wage: +wage.value, break_hours: +brk.value, rider_allowance: +rider.value, kitchen_monthly: +kit.value, hours_per_day: +hpd.value || 10, late_penalty: penSel.value === "1", monthly_basic: +mBasic.value || 25945, monthly_ot_incl: +mOt.value || 0, sss_on: sss.firstChild.checked, philhealth_on: ph.firstChild.checked, pagibig_on: pag.firstChild.checked, gov_share: +share.value });
      toast(t("saved")); } catch (e) { toast(errMsg(e)); } } }, t("save")))),
    owner && holidayCard(),
    owner && storeGuardCard(),
    h("div", { class: "card" }, h("h2", {}, t("contract")), h("ul", { style: "margin:0;padding-left:18px;display:grid;gap:8px;font-size:14px" }, t("contractText").map(x => h("li", {}, x)))));
}

/* ---- Add to Home Screen: shown as soon as the link opens (until the app is installed) ---- */
let A2H = null; let a2hShut = false;
const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
/* ---- auto update (owner 2026-11-24 "왜 직원들 자동 업데이트 안되는거지"): phones keep the app open in the background for
   days, so a new deploy never loaded. Compare app.js's ETag when the app comes back to the screen and every 5 minutes;
   if it changed, reload — but only when no popup is open and nobody is typing (sign-in stays: token in localStorage). ---- */
const buildTag = async () => { try { const r = await fetch("/app.js", { method: "HEAD", cache: "no-store" }); return r.ok ? r.headers.get("etag") || r.headers.get("last-modified") : null; } catch { return null; } };
let BUILD = null, updWaiting = false;
buildTag().then(x => { BUILD = x; });
const updSafe = () => !document.getElementById("sheetRoot")?.children.length && !document.querySelector("#notice-pop")
  && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
async function checkUpdate() {
  if (!BUILD) { BUILD = await buildTag(); return; }
  if (!updWaiting) { const x = await buildTag(); if (!x || x === BUILD) return; updWaiting = true; }
  if (updSafe()) location.reload();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkUpdate(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && EMP.data && EMP.pin && !EMP.preview && EMP.newShown) exchangeReminder(); });   // 💱 푸시 누르고 들어왔을 때
setInterval(() => { if (updWaiting || document.visibilityState === "visible") checkUpdate(); }, 5 * 60000);
document.addEventListener("focusout", () => { if (updWaiting) setTimeout(checkUpdate, 1500); });
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); A2H = e; showA2H(); });
window.addEventListener("appinstalled", () => { A2H = null; document.getElementById("a2h")?.remove(); });
function showA2H() {
  if (isStandalone() || a2hShut) return;
  document.getElementById("a2h")?.remove();
  const ua = navigator.userAgent || "", ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|KAKAOTALK|Viber/i.test(ua);
  // staff phones often open in Korean by default: always show the English line too
  const both = k => lang === "en" ? I18N.en[k] : [I18N.ko[k], I18N.en[k]];
  const key = inApp ? "a2h_inapp" : A2H ? "" : ios ? "a2h_ios" : "a2h_other";
  const msg = key ? both(key) : "";
  const box = h("div", { id: "a2h", class: "a2h", role: "dialog" },
    h("img", { src: "/icon-192.png", alt: "", width: 44, height: 44 }),
    h("div", { class: "a2hTxt" }, h("b", {}, lang === "en" ? I18N.en.a2h_title : `${I18N.ko.a2h_title} · ${I18N.en.a2h_title}`),
      ...(Array.isArray(msg) ? msg : msg ? [msg] : []).map((m, i) => h("div", { class: i ? "muted" : "" }, m))),
    !inApp && A2H ? h("button", { class: "btn primary", type: "button", id: "a2h-add", onclick: async () => { const ev = A2H; A2H = null; box.remove(); try { await ev.prompt(); } catch {} } }, t("a2h_btn")) : null,
    h("button", { class: "btn", type: "button", id: "a2h-later", onclick: () => { a2hShut = true; box.remove(); } }, t("a2h_later")));
  document.body.prepend(box);
}
setTimeout(showA2H, 600);
document.documentElement.lang = lang;
boot().catch(e => { root.innerHTML = ""; root.append(h("div", { class: "login" }, h("div", { class: "card" }, h("div", { class: "err" }, String(e.message || e))))); });
