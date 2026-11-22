/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // 블로그·카페 글에서 주소가 잘못 붙은 링크(/daily/daily/...)를 바른 주소로 보냅니다.
      { source: "/daily/daily/:path*", destination: "/daily/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
