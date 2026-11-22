// 재개발·재건축 구역 현황 — 국토부 실거래가처럼 자동으로 가져오는 자료가 아니라,
// 부산시 정비사업 통합홈페이지(dynamice.busan.go.kr)·뉴스를 직접 확인해서 손으로 넣는
// 자료입니다. 확실히 확인 안 된 "현재 단계"는 억지로 채우지 않고, 공식 페이지 링크만
// 둡니다 (틀린 정보를 보여주는 것보다 "직접 확인하세요" 링크가 낫습니다).
//
// ── 사장님이 직접 새 구역을 추가하시는 법 ──────────────────────────────
// 1. GitHub에서 이 파일(lib/redevelopment.ts)을 엽니다.
// 2. 아래 ENTRIES 배열 안에서, 이미 있는 항목 하나를 통째로 복사합니다
//    (여는 중괄호 { 부터 닫는 중괄호 }, 까지 — 콤마(,)까지 포함해서).
// 3. 붙여넣고, 값만 바꿉니다:
//    - name: 구역 이름 (예: "우동1구역")
//    - type: "재개발" 또는 "재건축"
//    - regionCode / regionName: 아래 REGION_CODES 표에서 그 구·군 코드를 찾아 넣습니다
//    - officialUrl: 부산시 정비사업 통합홈페이지에서 그 구역을 검색해 나온 주소
//      (모르면 그냥 "https://dynamice.busan.go.kr/" 로 둬도 됩니다)
//    - stage: 확실하면 아래 STAGE_ORDER 중 하나를 그대로 적고, 확실하지 않으면
//      이 줄 자체를 지우거나 `stage: undefined,` 로 둡니다
//    - lastChecked: 확인한 시점 (예: "2026.09")
// 4. 저장(커밋)하면 끝입니다. 화면 쪽 코드는 손댈 필요 없습니다.
//
// 구·군 코드표 (lib/regions.ts와 동일):
//   부산 — 중구 26110·서구 26140·동구 26170·영도구 26200·부산진구 26230·동래구 26260·
//          남구 26290·북구 26320·해운대구 26350·사하구 26380·금정구 26410·강서구 26440·
//          연제구 26470·수영구 26500·사상구 26530·기장군 26710
//   울산 — 중구 31110·남구 31140·동구 31170·북구 31200·울주군 31710

export type RedevelopmentStage =
  | "기본계획"
  | "구역지정"
  | "추진위원회"
  | "조합설립"
  | "사업시행인가"
  | "관리처분인가"
  | "착공"
  | "준공";

/** 화면에 보여줄 단계 순서 + 짧은 설명. 부산시 정비사업 통합홈페이지의 분류를 따랐습니다. */
export const STAGE_ORDER: { stage: RedevelopmentStage; desc: string }[] = [
  { stage: "기본계획", desc: "도시 전체 정비 방향을 정하는 가장 이른 단계" },
  { stage: "구역지정", desc: "정비구역으로 지정 · 정비계획 수립" },
  { stage: "추진위원회", desc: "조합 설립을 준비하는 주민 대표 조직 구성" },
  { stage: "조합설립", desc: "정식 조합 설립 인가" },
  { stage: "사업시행인가", desc: "구체적인 사업 계획(설계 등) 인가" },
  { stage: "관리처분인가", desc: "조합원별 분담금 · 이주 계획 확정" },
  { stage: "착공", desc: "실제 공사 시작" },
  { stage: "준공", desc: "공사 완료 · 입주" },
];

export type RedevelopmentEntry = {
  name: string;
  type: "재개발" | "재건축";
  regionCode: string;
  regionName: string;
  group: "부산" | "울산";
  /** 확실히 확인된 경우에만 적습니다. 불확실하면 넣지 않습니다. */
  stage?: RedevelopmentStage;
  /** stage를 언제 확인했는지 (예: "2026.09") */
  lastChecked?: string;
  officialUrl: string;
  note?: string;
  /** 총 세대수 (확인되면) */
  totalHouseholds?: number;
  /** 시공사 (확인되면) */
  builder?: string;
  /** 주요 이력 — 팝업에서만 보여주는, 목록 카드에는 없는 자세한 내용입니다. */
  history?: { date: string; label: string }[];
  /**
   * 지도에 점을 찍을 위치 (대략적인 구역 중심). 없으면 지도에는 안 나오고 목록에만 나옵니다.
   * 카카오맵에서 그 동네를 찾아 주소창 좌표를 복사해 넣으면 됩니다.
   */
  lat?: number;
  lng?: number;
};

const ENTRIES: RedevelopmentEntry[] = [
  {
    name: "대연8구역",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "사업시행인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000184/main.do",
    totalHouseholds: 3312,
    builder: "포스코이앤씨 (옛 포스코건설)",
    note:
      "일반분양 3,110세대 · 임대 202세대. 2026년 11월 기준 조합원 분양신청을 마치고 관리처분계획을 세우는 중이며, " +
      "관리처분인가는 아직 나지 않았습니다.",
    history: [
      { date: "2020.03", label: "조합설립인가" },
      { date: "2020.10", label: "시공사 선정 (포스코건설)" },
      { date: "2025.09", label: "사업시행계획인가 (남구청, 9월 5일)" },
      { date: "2026.04", label: "조합설립 변경인가 (4월 1일)" },
      { date: "2026.11", label: "조합원 분양신청 마무리 · 관리처분계획 수립 착수" },
    ],
    lat: 35.1355,
    lng: 129.0905,
  },

  // ── 해운대구 ──────────────────────────────────────────────
  {
    name: "우동3구역 (디에이치 아센테르)",
    type: "재개발",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000013/main.do",
    totalHouseholds: 2395,
    builder: "현대건설",
    note: "부산 첫 '디에이치' 브랜드. 임대 121세대 포함, 지하 6층~지상 39층 20개 동 계획.",
    history: [
      { date: "2022.09", label: "시공사 선정 (현대건설)" },
      { date: "2025.02", label: "사업시행인가" },
      { date: "2026.05", label: "관리처분계획인가 (5월 14일)" },
      { date: "2026.08", label: "이주 시작" },
    ],
    lat: 35.172,
    lng: 129.157,
  },
  {
    name: "우동1구역",
    type: "재건축",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "사업시행인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000300/main.do",
    totalHouseholds: 1310,
    note:
      "삼호가든 재건축. 센텀시티역·벡스코역 인근, 지하 7층~지상 34층 20개 동 약 1,310세대 계획. 기존 시공사(DL이앤씨)와 " +
      "결별 후 2026년 3월 대우건설이 수의계약 의향서를 내 사실상 내정됐지만, 10월 초까지 시공사 선정 총회 결과는 확인되지 않습니다.",
    history: [
      { date: "2021.03", label: "시공사 선정 (DL이앤씨)" },
      { date: "2024.05", label: "사업시행계획인가 (5월 15일)" },
      { date: "2025.11", label: "DL이앤씨와 시공계약 해지" },
      { date: "2026.03", label: "시공사 재선정 추진 (대우건설 수의계약 전환)" },
      { date: "2026.07", label: "새 조합장 선출" },
    ],
    lat: 35.1695,
    lng: 129.1315,
  },
  {
    name: "대우마리나 1·2차",
    type: "재건축",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "추진위원회",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000030168/main.do",
    totalHouseholds: 1610,
    note:
      "현재 1,164세대 → 최고 43층 약 1,610세대 신축 계획(시공사 미정). 조합설립 동의율은 2025년 9월 56.5%였고, " +
      "신탁방식 병행 추진을 두고 의견이 갈려 있습니다. 조합설립인가는 아직 확인되지 않습니다.",
    history: [
      { date: "2025.03", label: "추진위원회 승인 신청" },
      { date: "2025.04", label: "추진위원회 승인 (4월 29일)" },
      { date: "2025.09", label: "조합설립 동의율 56.5%" },
    ],
    lat: 35.1555,
    lng: 129.14,
  },
  {
    name: "대우마리나 3차",
    type: "재건축",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "추진위원회",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 995,
    note:
      "현재 750세대 → 최고 38층 약 995세대 계획. 2026년 6월 조합 창립총회를 열었고, 조합설립과 정비계획 변경을 " +
      "함께 신청할 수 있게 됐습니다. 11월 초 기준 조합설립 서류를 보완하는 중이고, 인가는 아직 확인되지 않습니다. " +
      "옆 경남마리나와 함께 재건축하는 방안도 거론됩니다.",
    history: [{ date: "2026.06", label: "조합 창립총회 (6월 13일, 벡스코)" }],
    lat: 35.1548,
    lng: 129.1435,
  },
  {
    name: "반여3구역",
    type: "재건축",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "조합설립",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000028/main.do",
    totalHouseholds: 937,
    builder: "DL이앤씨",
    note:
      "현대그린맨션 재건축(약 915~937세대 계획). 2026년 4월 사업시행인가를 받았다는 민간 자료가 있지만 " +
      "구청 고시로는 아직 확인하지 못해 단계는 조합설립으로 두었습니다. 공식 페이지에서 함께 확인해주세요.",
    history: [
      { date: "2020.02", label: "조합설립인가 (2월 24일)" },
      { date: "2022.12", label: "시공사 선정 (DL이앤씨, 약 2,978억 원)" },
    ],
    lat: 35.2035,
    lng: 129.1275,
  },
  {
    name: "반여3-1구역",
    type: "재건축",
    regionCode: "26350",
    regionName: "해운대구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000030000/main.do",
    totalHouseholds: 811,
    builder: "현대건설",
    note: "조합원분 509세대 · 일반분양 302세대. 지하 3층~지상 35층 계획, 2027년 3월 철거 예정.",
    history: [{ date: "2026.04", label: "관리처분계획인가 (4월 22일)" }],
    lat: 35.205,
    lng: 129.129,
  },

  // ── 연제구 ────────────────────────────────────────────────
  {
    name: "연산13구역",
    type: "재개발",
    regionCode: "26470",
    regionName: "연제구",
    group: "부산",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/",
    builder: "HDC현대산업개발",
    note:
      "연제구 연산동 일원 주택재개발, 지하 3층~지상 최고 34층 계획(공사비 약 2,812억 원). 2026년 10월 3일 총회에서 " +
      "HDC현대산업개발이 시공사로 뽑혔습니다(249표 중 208표). 세대수와 현재 인가 단계는 확인되지 않아 비워 두었습니다.",
    history: [{ date: "2026.10", label: "시공사 선정 (HDC현대산업개발, 10월 3일)" }],
  },

  // ── 수영구 ────────────────────────────────────────────────
  {
    name: "광안A구역",
    type: "재개발",
    regionCode: "26500",
    regionName: "수영구",
    group: "부산",
    stage: "사업시행인가",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000076/main.do",
    totalHouseholds: 2550,
    note:
      "17년간 멈춰 있다가 2025년 다시 본궤도에 오른 구역. 세대수를 2,002 → 2,550세대로 늘리는 계획. " +
      "2026년 9월 총회 뒤 관리처분계획인가를 신청했고, 10월 중순 기준 인가 여부는 아직 확인되지 않습니다.",
    history: [
      { date: "2025.04", label: "사업 재개 (건축심의 조건부 가결)" },
      { date: "2025.04", label: "사업시행계획인가 (4월 16일)" },
      { date: "2025.06", label: "조합설립 변경인가 (6월 11일)" },
      { date: "2026.09", label: "관리처분계획 총회 · 인가 신청" },
    ],
    lat: 35.1585,
    lng: 129.112,
  },
  {
    name: "광안4구역",
    type: "재개발",
    regionCode: "26500",
    regionName: "수영구",
    group: "부산",
    stage: "조합설립",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000030141/main.do",
    totalHouseholds: 966,
    builder: "HDC현대산업개발",
    note: "지상 37층, 총공사비 약 4,196억 원 규모.",
    history: [
      { date: "2022.04", label: "사전타당성 심의 통과" },
      { date: "2023.12", label: "정비구역 지정·고시" },
      { date: "2024.11", label: "조합설립인가 (11월 14일)" },
      { date: "2025.03", label: "시공사 선정 (HDC현대산업개발)" },
    ],
    lat: 35.156,
    lng: 129.115,
  },
  {
    name: "광안5구역",
    type: "재개발",
    regionCode: "26500",
    regionName: "수영구",
    group: "부산",
    stage: "조합설립",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000030162/main.do",
    totalHouseholds: 2090,
    builder: "GS건설",
    note: "광안동 138-6번지 일원, 지하 3층~지상 34층 계획. 창립총회 8개월 만에 시공사 선정까지 마쳐 속도가 빠른 편.",
    history: [
      { date: "2025.08", label: "창립총회" },
      { date: "2025.11", label: "조합설립인가 (11월 3일)" },
      { date: "2026.04", label: "시공사 선정 (GS건설, 4월 26일)" },
    ],
    lat: 35.154,
    lng: 129.1105,
  },
  {
    name: "광안6구역",
    type: "재개발",
    regionCode: "26500",
    regionName: "수영구",
    group: "부산",
    stage: "추진위원회",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 1859,
    note:
      "16개 동, 지하 3층~지상 39층 1,859세대 계획. 2026년 7월 정비구역으로 지정됐고 8월 추진위원회가 꾸려져 " +
      "조합설립을 준비하고 있습니다(시공사 미정). 옆 수영아파트와 함께 추진하는 방안도 거론됩니다.",
    history: [
      { date: "2025.11", label: "정비계획(구역 지정안) 주민공람" },
      { date: "2026.07", label: "정비구역 지정" },
      { date: "2026.08", label: "추진위원회 구성" },
    ],
    lat: 35.16,
    lng: 129.116,
  },
  {
    name: "남천2-3구역 (삼익비치)",
    type: "재건축",
    regionCode: "26500",
    regionName: "수영구",
    group: "부산",
    stage: "사업시행인가",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000084/main.do",
    totalHouseholds: 3060,
    builder: "GS건설",
    note:
      "광안리 바닷가 대표 재건축 단지. 최고 59층 8개 동, 1:1 재건축으로 계획을 바꿔 2026년 6월 사업시행 " +
      "변경인가를 받았고, 2026년 10월 현재 관리처분계획을 수립하는 단계입니다(연말 인가 목표).",
    history: [
      { date: "2022.09", label: "사업시행계획인가 (9월 28일)" },
      { date: "2025.07", label: "조합설립 변경인가 (7월 24일)" },
      { date: "2026.06", label: "사업시행 변경인가 (59층 계획)" },
    ],
    lat: 35.1427,
    lng: 129.1144,
  },

  // ── 부산진구 ──────────────────────────────────────────────
  {
    name: "촉진2-1구역 (시민공원 주변)",
    type: "재개발",
    regionCode: "26230",
    regionName: "부산진구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000000149/main.do",
    totalHouseholds: 1902,
    builder: "포스코이앤씨",
    note: "부산시민공원 주변 재정비촉진구역. 최고 69층, 아파트 1,902세대 + 오피스텔 99실 계획, 2027년 착공 목표.",
    history: [
      { date: "2025.08", label: "관리처분계획인가 (8월 14일)" },
      { date: "2026.01", label: "사업시행 변경인가 (1월 28일)" },
      { date: "2026.08", label: "조합설립 변경인가 (8월 27일)" },
      { date: "2026.09", label: "이주 마무리 단계 (언론 보도)" },
    ],
    lat: 35.164,
    lng: 129.062,
  },

  // ── 사하구 ────────────────────────────────────────────────
  {
    name: "괴정5구역",
    type: "재개발",
    regionCode: "26380",
    regionName: "사하구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/home/BARA_0000000030004/main.do",
    totalHouseholds: 3102,
    builder: "현대건설·대우건설 컨소시엄",
    note:
      "최고 39층, 아파트 3,102세대 + 오피스텔 144실 계획. 사하구 최대 규모 재개발로, 2026년 10월 기준 이주가 " +
      "막바지이고 철거·착공·분양 일정은 아직 발표되지 않았습니다.",
    history: [
      { date: "2024.09", label: "시공사 선정 (현대건설·대우건설)" },
      { date: "2025.08", label: "관리처분계획인가 (8월 20일) · 이주 시작" },
      { date: "2026.10", label: "이주 막바지 (언론 보도)" },
    ],
    lat: 35.101,
    lng: 128.992,
  },

  // ── 울산 ──────────────────────────────────────────────────
  // 울산 구역은 지도에 넣으면 부산 지도가 너무 멀리 줌아웃되어서, 좌표 없이 목록에만 보여줍니다.
  {
    name: "중구 B-04구역",
    type: "재개발",
    regionCode: "31110",
    regionName: "중구",
    group: "울산",
    stage: "관리처분인가",
    lastChecked: "2026.10",
    officialUrl: "https://www.junggu.ulsan.kr/",
    totalHouseholds: 4080,
    builder: "삼성물산·현대건설 컨소시엄",
    note:
      "울산 중구 교동 일원, 울산 최대 규모 재개발(약 4,080세대, 최고 29층). 2026년 착공·2031년 준공이 목표였지만 " +
      "7월 수용재결 지연으로 사업이 멈췄다는 보도가 있었고, 9월에는 철거를 앞두고 구청이 구역 내 길고양이 중성화를 " +
      "시작했습니다(9.22~11.30). 철거·착공 일정은 아직 발표되지 않았습니다.",
    history: [
      { date: "2024.12", label: "관리처분계획인가" },
      { date: "2025.03", label: "이주 시작" },
      { date: "2026.07", label: "수용재결 지연 보도" },
      { date: "2026.09", label: "철거 앞두고 길고양이 중성화 시작 (중구청)" },
    ],
  },
  {
    name: "남구 B-04구역",
    type: "재개발",
    regionCode: "31140",
    regionName: "남구",
    group: "울산",
    lastChecked: "2026.10",
    officialUrl: "https://www.ulsannamgu.go.kr/apt/houRedevelopment/businessStatus.jsp",
    totalHouseholds: 1441,
    builder: "삼성물산",
    note:
      "울산 남구 신정동 일원, 11개 동 1,441세대 계획(브랜드 '래미안 엘리미엄 울산'). 2025년 6월 시공사를 뽑았고, " +
      "현재 인가 단계는 확인되지 않아 비워 뒀습니다.",
    history: [{ date: "2025.06", label: "시공사 선정 (삼성물산, 6월 28일)" }],
  },
  {
    name: "남구 B-01구역 (신정동)",
    type: "재개발",
    regionCode: "31140",
    regionName: "남구",
    group: "울산",
    stage: "조합설립",
    lastChecked: "2026.10",
    officialUrl: "https://www.ulsannamgu.go.kr/apt/houRedevelopment/businessStatus.jsp",
    builder: "현대건설",
    note:
      "울산 남구 신정동 일원, 최고 35층 약 1,500세대 계획(매체에 따라 1,482~1,533세대). 2011년 정비구역 지정 뒤 " +
      "오래 멈춰 있다가 2025년 정비계획이 다시 통과됐고, 2026년 5월 조합설립인가, 9월 19일 총회에서 현대건설을 " +
      "시공사로 뽑았습니다(약 7,110억 원).",
    history: [
      { date: "2025.09", label: "정비구역 지정 조건부 통과 (도시계획위원회)" },
      { date: "2026.05", label: "조합설립인가 (5월 19일)" },
      { date: "2026.09", label: "시공사 선정 (현대건설, 9월 19일)" },
    ],
  },
  // ── 2026.10 추가 ─────────────────────────────────────────
  {
    name: "초량3구역 (호반써밋 초량)",
    type: "재개발",
    regionCode: "26170",
    regionName: "동구",
    group: "부산",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 432,
    builder: "호반건설",
    note:
      "동구 초량3동 일원. 전용 59·70·84㎡ 432세대 중 일반분양 약 252세대로, 2026년 11월 분양 예정이라고 보도됐습니다" +
      "(청약 일정·분양가는 아직 미정).",
    history: [
      { date: "2026.10", label: "11월 일반분양 예정 보도 (호반써밋 초량)" },
      { date: "2026.11", label: "견본주택 연제구 거제동 개관 예정 (날짜 미발표)" },
    ],
    lat: 35.118,
    lng: 129.04,
  },
  {
    name: "금사1구역",
    type: "재개발",
    regionCode: "26410",
    regionName: "금정구",
    group: "부산",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 2630,
    note:
      "금정구 금사동 26-1 일대, 최고 35층 21개 동 약 2,630세대 계획. 시공사 선정 2차 입찰 현장설명회에 대우건설·" +
      "두산건설·중흥토건이 참여했지만 10월 15일 입찰 마감 결과 유찰된 것으로 보도됐습니다.",
    history: [{ date: "2026.10", label: "시공사 선정 2차 입찰 유찰 (10월 15일 마감)" }],
    lat: 35.222,
    lng: 129.112,
  },
  {
    name: "연지3구역",
    type: "재개발",
    regionCode: "26230",
    regionName: "부산진구",
    group: "부산",
    lastChecked: "2026.10",
    officialUrl: "https://dynamice.busan.go.kr/",
    builder: "한화 건설부문",
    note: "부산진구 연지동 일원. 2026년 8월 말 총회에서 한화 건설부문을 시공사로 선정했습니다.",
    history: [{ date: "2026.08", label: "시공사 선정 (한화 건설부문, 8월 29일)" }],
    lat: 35.1705,
    lng: 129.0545,
  },
  // ── 2026.11 추가 (하우징헤럴드 '부산시 정비사업 현황과 전망 — 남구' 2026.11.19 등) ──
  {
    name: "우암1구역 (해링턴마레)",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "착공",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 2205,
    builder: "효성중공업·진흥기업 컨소시엄",
    note:
      "남구 우암동 재개발. 2004년 구역 지정 뒤 뉴스테이 추진과 일반 재개발 전환을 거쳐 2023년 1월 착공했고, " +
      "'해링턴마레'라는 이름으로 2026년 12월 입주 예정입니다. 대규모 입주라 주변 전월세 시세에 영향을 줄 수 있습니다.",
    history: [
      { date: "2017.11", label: "관리처분계획인가" },
      { date: "2021.03", label: "이주·철거 완료" },
      { date: "2022.04", label: "일반 재개발 전환 (사업시행 변경인가)" },
      { date: "2023.01", label: "착공" },
      { date: "2026.12", label: "입주 예정" },
    ],
  },
  {
    name: "대연3구역 (대연 디아이엘)",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "착공",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 4488,
    builder: "롯데건설·HDC현대산업개발 컨소시엄",
    note: "남구 대연동 재개발로 2022년 7월 착공했습니다. 단지 이름은 '대연 디아이엘', 2027년 3월 입주가 목표입니다.",
    history: [
      { date: "2019.04", label: "관리처분계획인가" },
      { date: "2019.06", label: "이주 시작" },
      { date: "2022.07", label: "착공" },
      { date: "2027.03", label: "입주 목표" },
    ],
  },
  {
    name: "문현1구역",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "사업시행인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    builder: "GS건설",
    note: "남구 문현동 재개발. 2026년 10월 사업시행인가를 받았습니다. 세대수는 확인되지 않아 비워 뒀습니다.",
    history: [
      { date: "2008.05", label: "정비구역 지정" },
      { date: "2019.09", label: "조합설립인가" },
      { date: "2020.10", label: "시공사 선정 (GS건설)" },
      { date: "2026.10", label: "사업시행인가" },
    ],
  },
  {
    name: "감만1구역",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 9000,
    builder: "대우건설·동부건설 컨소시엄",
    note:
      "약 9,000세대로 비수도권 최대 규모 재개발로 꼽힙니다. 이주가 마무리 단계이고 일부 철거가 진행 중이지만, " +
      "일반 재개발 전환과 조합장 해임을 둘러싼 분쟁이 이어지고 있습니다(세대수는 보도 기준 어림값).",
    history: [
      { date: "2007.07", label: "조합설립인가" },
      { date: "2018.07", label: "사업시행인가" },
      { date: "2020.12", label: "관리처분계획인가" },
      { date: "2022.04", label: "이주 시작" },
      { date: "2026.11", label: "이주 마무리 · 일부 철거 (보도)" },
    ],
  },
  {
    name: "용호2구역",
    type: "재개발",
    regionCode: "26290",
    regionName: "남구",
    group: "부산",
    stage: "관리처분인가",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    builder: "대우건설",
    note: "남구 용호동 재개발. 이주가 끝나 철거를 앞두고 있습니다. 세대수는 확인되지 않아 비워 뒀습니다.",
    history: [
      { date: "2022.01", label: "사업시행인가" },
      { date: "2023.06", label: "관리처분계획인가" },
      { date: "2024.08", label: "이주 시작" },
      { date: "2026.11", label: "이주 완료 · 철거 앞둠 (보도)" },
    ],
  },
  {
    name: "양정4구역",
    type: "재개발",
    regionCode: "26230",
    regionName: "부산진구",
    group: "부산",
    lastChecked: "2026.11",
    officialUrl: "https://dynamice.busan.go.kr/",
    totalHouseholds: 609,
    note:
      "부산진구 양정동 366-40번지 일대, 지하 3층~지상 26층 609세대 계획. 1차 현장설명회에 동원개발 한 곳만 와서 " +
      "다시 입찰을 냈고, 2차 입찰은 11월 30일 마감 예정입니다. 현재 인가 단계는 확인되지 않아 비워 뒀습니다.",
    history: [{ date: "2026.10", label: "시공사 선정 2차 입찰 공고 (11월 30일 마감 예정)" }],
  },
];

export function getRedevelopmentEntries(): RedevelopmentEntry[] {
  return ENTRIES;
}

/** 팝업에서 "유튜브/네이버에서 찾아보기" 버튼에 쓸 검색 링크. */
export function redevelopmentSearchLinks(name: string, type: "재개발" | "재건축"): { label: string; url: string }[] {
  const q = encodeURIComponent(`${name} ${type}`);
  return [
    { label: "유튜브에서 검색", url: `https://www.youtube.com/results?search_query=${q}` },
    { label: "네이버에서 검색", url: `https://search.naver.com/search.naver?query=${q}` },
  ];
}
