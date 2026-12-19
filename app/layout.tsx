import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/react";
import { SITE_NAME, SITE_TAGLINE, SITE_URL, ADSENSE_CLIENT, OG_IMAGE, SOCIAL_LINKS, CONTACT_EMAIL } from "@/lib/site";
import JsonLd from "@/components/JsonLd";
import SiteFooter from "@/components/SiteFooter";
import "./globals.css";

const TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;
const DESCRIPTION =
  "부산 16개 구·군, 울산 5개 구·군의 아파트 매매·전세·월세 실거래가를 국토교통부 자료로 매일 확인하세요. 오늘의 실거래, 단지별 가격 추이, 지역 지도를 제공합니다.";

export const metadata: Metadata = {
  // 각 페이지의 주소를 절대 주소로 만들 때 기준이 됩니다 (공유 미리보기·검색엔진용)
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["부산 아파트 실거래가", "울산 아파트 실거래가", "부산 집값", "울산 집값", "아파트 시세"],
  openGraph: {
    title: TITLE,
    description: "부산·울산 아파트 매매·전세·월세 실거래가를 국토교통부 자료로 매일 확인하세요.",
    type: "website",
    locale: "ko_KR",
    url: SITE_URL,
    siteName: SITE_NAME,
    // 페이지마다 따로 정하지 않으면 이 브랜드 이미지가 뜹니다 (/daily만 그날 신고가 이미지).
    images: [OG_IMAGE],
  },
  // X(트위터)에 링크를 붙였을 때 작은 썸네일 대신 큰 이미지 카드로 보이게 합니다.
  // 이미지는 각 페이지의 openGraph 이미지를 그대로 씁니다.
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  // 새 글(주간 리포트·상식)을 알리는 RSS 주소 — 네이버 서치어드바이저에도 제출합니다.
  alternates: { types: { "application/rss+xml": `${SITE_URL}/rss.xml` } },
  // Google Search Console 소유권 확인용 값입니다. 비밀번호가 아니라 공개되어도 되는 값이며,
  // 이 값이 사라지면 소유권 확인이 풀리므로 지우지 마세요.
  verification: {
    google: "3pKYt4r2Bf7NyDUswSzEzhIWCh3ypFsvABPzRau8WCA",
    // 네이버 서치어드바이저 소유확인. 네이버는 1년마다 재인증이 필요하니 내년에 한 번 더 받아야 합니다.
    other: { "naver-site-verification": "cff243ffb55da0672ad284d5b2b80beaa235da2b" },
  },
};

// 사이트 전체에 한 번만 심는 구조화 데이터 — "부울아파트"라는 곳이 어떤 조직·웹사이트인지
// 구글에 알려줍니다. 페이지마다 따로 안 넣어도 되고, 여기 한 번이면 모든 페이지에 실립니다.
const SITE_ALT_NAMES = ["buulapt", "buulapt.com", "부울 아파트", "부울아파트 실거래가"];

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}#organization`,
      name: SITE_NAME,
      alternateName: SITE_ALT_NAMES,
      url: `${SITE_URL}/`,
      description: SITE_TAGLINE,
      // 검색 결과 옆에 뜨는 로고 — 구글은 112px 이상 PNG를 권장합니다 (public/logo-512.png).
      logo: `${SITE_URL}/logo-512.png`,
      // 같은 운영자의 공식 계정. 구글이 "부울아파트" 인스타와 이 사이트를 같은 곳으로 묶어 이해하게 합니다.
      sameAs: SOCIAL_LINKS.map((l) => l.url),
      email: CONTACT_EMAIL,
      areaServed: [
        { "@type": "City", name: "부산광역시" },
        { "@type": "City", name: "울산광역시" },
      ],
      knowsAbout: ["부산 아파트 실거래가", "울산 아파트 실거래가", "아파트 신고가", "부동산 실거래 신고"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}#website`,
      // 구글 "사이트 이름" 표시는 홈 주소(끝에 /)를 기준으로 읽습니다.
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      // 사람들이 이렇게도 검색합니다 — 구글이 이 이름들도 같은 사이트로 알아봅니다.
      alternateName: SITE_ALT_NAMES,
      description: DESCRIPTION,
      publisher: { "@id": `${SITE_URL}#organization` },
      inLanguage: "ko-KR",
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <JsonLd data={SITE_JSON_LD} />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@700&family=Noto+Sans+KR:wght@400;500;700&family=IBM+Plex+Mono:wght@400;600;700&display=swap"
        />
        {/*
          구글 애드센스 — lib/site.ts의 ADSENSE_CLIENT에 게시자 ID를 넣으면 켜집니다.
          심사 단계에서는 이 한 줄만 있으면 되고, 광고 위치 지정은 승인 후에 따로 합니다.
        */}
        {ADSENSE_CLIENT && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body>
        {children}
        <SiteFooter />
        {/* 방문자 수 집계 (Vercel Analytics).
            쿠키를 쓰지 않고 개인을 식별하지 않아서, 방문자 동의 배너가 필요 없습니다.
            숫자는 Vercel 대시보드의 Analytics 탭에서 봅니다. */}
        <Analytics />
      </body>
    </html>
  );
}
