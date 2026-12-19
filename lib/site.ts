// 사이트 공통 설정 — 이름·문구·연락처를 여기 한 곳에서만 고치면 전체 페이지에 반영됩니다.

export const SITE_NAME = "부울아파트";
export const SITE_TAGLINE = "부산 · 울산 아파트 실거래가 포털";

// ★ 문의받으실 이메일 주소를 여기에 적어주세요. 소개·문의·개인정보처리방침 페이지에 함께 반영됩니다.
export const CONTACT_EMAIL = "jck322@gmail.com";

// 소개 페이지 "운영자"에 표시할 이름. 비워 두면 "개인이 운영합니다"로만 나옵니다.
// 실명·닉네임 등 공개해도 괜찮은 이름을 적으면 소개 페이지에 함께 표시됩니다.
export const OPERATOR_NAME = "찬케이";

// 소개(운영자·편집 원칙) 페이지 최종 수정일
export const ABOUT_UPDATED = "2026년 10월 6일";

// 이용약관 시행일자
export const TERMS_EFFECTIVE_DATE = "2026년 9월 28일";

// 개인정보처리방침에 표시되는 시행일자
export const PRIVACY_EFFECTIVE_DATE = "2026년 10월 14일";

// 사이트 정식 주소 — 사이트맵과 검색엔진 안내에 씁니다 (끝에 / 를 붙이지 않습니다).
export const SITE_URL = "https://buulapt.com";

/**
 * 같은 운영자의 공식 SNS — 바닥글·소개 페이지에 보이는 링크로 걸고, 구조화 데이터(sameAs)에도 씁니다.
 * 구글이 "부울아파트 인스타그램"과 이 사이트를 같은 곳으로 묶어 이해하게 하려는 것입니다.
 * (구조화 데이터에만 있고 화면에 링크가 없으면 연결 신호가 약합니다.)
 */
export const SOCIAL_LINKS = [{ name: "인스타그램", handle: "@buulapt", url: "https://www.instagram.com/buulapt" }];

/**
 * ★ 구글 애드센스 게시자 ID — 신청하면 받는 "ca-pub-0000000000000000" 형태의 값입니다.
 *
 * 이 값을 채워 넣으면 사이트 전체에 애드센스 심사용 스크립트가 자동으로 들어가고,
 * 비워 두면 아무것도 들어가지 않습니다. (잘못된 ID로 스크립트를 넣으면 심사에 불리합니다.)
 * 비밀이 아니라 누구나 볼 수 있는 공개 값이라, 여기 적어 두어도 안전합니다.
 */
export const ADSENSE_CLIENT = "ca-pub-4082758235605392";

/**
 * 링크 미리보기(네이버 블로그·카페, 카카오톡, X 등)에 뜨는 기본 대표 이미지.
 * public/og/buulapt-og-v2.png (1200×630, 좌우 135px는 잘려도 되게 비워 둠). 오늘의 실거래(/daily)만 그날 신고가로 만든 이미지를 따로 씁니다.
 */
export const OG_IMAGE = { url: "/og/buulapt-og-v2.png", width: 1200, height: 630, alt: "부울아파트 — 부산·울산 아파트 실거래가" };
