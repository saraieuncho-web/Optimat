# OPTIMAT

마감재 통합 관리 플랫폼. 14개 카테고리, ~1,400개 자재 DB · BOQ 자동화 · FF&E 스펙북.

> 사내용 (Private). 외부 공개 없음.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 |
| Backend | Supabase (PostgreSQL · Storage · Auth + RLS) |
| Hosting | Vercel (frontend) · Supabase Cloud (DB · Storage) |
| Fonts | Archivo · Archivo Narrow · JetBrains Mono (via `next/font/google`) |

## Project Status

**Phase 0 — Foundation Setup** (in progress)

- [x] Node.js / pnpm / Git 준비
- [x] Next.js 보일러플레이트
- [x] Industrial 디자인 토큰 → Tailwind 4 `@theme` 이식
- [x] Supabase SSR 클라이언트 장착 (`src/lib/supabase/`, `src/proxy.ts`)
- [x] GitHub repo 연결 (`saraieuncho-web/Optimat`, private)
- [ ] Supabase 프로젝트 생성 + `.env.local` 키 입력 ← **다음 단계**
- [ ] Vercel 배포 연결

## Getting Started

```bash
pnpm install
pnpm dev
```

http://localhost:3000

## Environment Variables

`.env.example` 참조하여 `.env.local` 생성. Supabase Dashboard → Settings → API 에서 키 복사.

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # ⚠️ server only — never expose to browser
```

## Project Structure

```
optimat/
  src/
    app/              # Next.js App Router
      layout.tsx      # Root layout — fonts + metadata
      page.tsx        # 디자인 시스템 스모크 테스트 (임시)
      globals.css     # Tailwind 4 + 디자인 토큰 (@theme)
    lib/
      supabase/
        client.ts     # 브라우저용 Supabase 클라이언트
        server.ts     # 서버 컴포넌트용 Supabase 클라이언트
    proxy.ts          # 세션 갱신 (Next.js 16 proxy 컨벤션)
  .env.example
  AGENTS.md           # ⚠️ Next.js 16 breaking changes 경고
```

## Reference

- 디자인 베이스: `../OPTIMAT_Industrial_Desktop.html` (사용자), `../OPTIMAT_Industrial_Mobile.html`, `../OPTIMAT_Admin.html`
- 실행 계획: 8주 로드맵 — Phase 0 ~ Phase 5
