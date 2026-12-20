# Project Plan: Collaborative Digital Memory Book Platform

## 1. Core Concept & Positioning
We are building a **collaborative digital memory-book platform** positioned as a standalone digital product brand—**not** a generic single-user scrapbook editor.

- **Core Differentiator:** Frictionless **collaborative memory collection**. One creator initiates a book for a recipient and invites friends, family, or classmates via a shareable link. Anyone with the link can view it without logging in; contributors log in with a free account (via Supabase Auth, no payment required) to submit photos, written memories, funny incidents, captions, notes, and letters, and to edit or delete their own submissions.
- **Automation & Output:** The platform automatically arranges collected contributions into designed scrapbook/collage pages for online preview.
- **Business Model:** Freemium SaaS + Digital Products + Microtransactions. Free users can create, invite, collect, and preview online (with a server-applied watermark). Paid upgrades remove the watermark and unlock high-resolution PDF downloads, premium themes, customization, and printables.
- **Organic Growth Loop:** Creator invites ~20 contributors -> contributors experience the product while submitting -> creator buys & shares finished book -> contributors convert into future creators.

### Supported Occasions
1. **Birthday memory books** (friends collecting photos, wishes, incidents)
2. **College farewell books** (classmates sharing classroom memories, trips, notes)
3. **Anniversary books** (couples compiling milestones and memories)
4. **Family memory books** (multi-generational stories and photos)
5. **Friendship books** (shared experiences among friends)

---

## 2. Technology Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| Frontend & Book Editor | React + Vite |
| Backend API & Rendering Logic | Python + FastAPI |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Media / Image Storage | Supabase Storage |
| PDF Generation | HTML/CSS + Playwright |
| Payments | Razorpay |
| Hosting | Vercel (Frontend) + Render (Backend) |
| Product Analytics | PostHog |

### Non-Negotiable Engineering & Security Invariants
1. **Backend-Enforced Access & Entitlements:** Book ownership, contributor permissions (e.g., editing/deleting only one's own submission), payment entitlements, and download permissions must be strictly verified on the FastAPI backend—never trusted from client state.
2. **Server-Side Watermarking (Photo Assets):** Original uploaded photos are stored in a private Supabase Storage bucket and never exposed directly on unpaid/free books. The backend generates watermarked photo asset derivatives server-side for free-tier previews, while retaining originals privately for paid watermark-free rendering and PDF generation.
3. **Secure Media & Anti-Exploit PDF Downloads:** Uploaded original photos and generated high-resolution PDFs must stay in private storage and only be served via short-lived signed URLs after strict backend authorization + paid entitlement verification. PDF generation endpoints must validate payment/entitlement status on the server before starting a job or returning a download link so users cannot bypass payment to obtain a PDF.

---

## 3. System Modules (6 Major Modules)

1. **Landing Website**
   - Product value proposition, sample memory books, theme gallery, pricing overview, sign-up/login entry points.
2. **Memory Book Creator (Creator Dashboard)**
   - Create/manage books (title, recipient name, occasion, cover, theme), generate unique shareable invitation links (WhatsApp/Instagram friendly), manage contributors, moderate/arrange/edit/remove submissions.
3. **Contribution System**
   - Public/invite-link viewing (no login required to view), login-gated submission flow (free Supabase Auth account required to add, edit, or delete own contributions—no payment required), image uploads, memory/story/letter text entry, captions, and submission preview.
4. **Book Editor & Rendering Engine**
   - Automatic page generation and photo collage layout engine, fonts, text formatting, backgrounds, stickers/decorations, page reordering, cover customization, and online book preview (watermarked for free tier).
5. **Theme & Personalization Marketplace**
   - Catalog and entitlement gating for premium themes, exclusive layouts, custom covers, premium fonts, sticker/decoration packs, personalization packs, and printable bundles.
6. **Payment & Download System**
   - Razorpay checkout and webhook/signature verification, entitlement unlocking, watermark removal, server-side HTML/CSS -> Playwright high-res PDF generation, secure download links, and purchase history.

---

## 4. Phased Implementation Roadmap

Following the blueprint directive: **do not build all 12 phases at once**. Ship a usable end-to-end MVP first (covering Phases 1–7), validate core usage, and then layer monetization, PDF generation, marketplace, and growth analytics.

### Milestone 1 — Usable MVP (Phases 1–7)
*Goal: A creator can sign up, create a book, share an invite link, collect photos/notes, auto-generate a book, and preview it online with a server-side watermark.*

- **Phase 1: Foundation, Auth & Minimal Landing**
  - Set up monorepo/repo structure (`frontend/` React+Vite, `backend/` FastAPI, PostgreSQL + migrations).
  - Integrate Supabase Auth (registration/login) and JWT verification in FastAPI.
  - Build initial landing page explaining the product, occasions, and CTA to create a book.
- **Phase 2: Memory Book Creation & Creator Dashboard**
  - Data models for `users`, `books` (title, recipient_name, occasion, cover_config, theme_id, watermark_enabled, status).
  - CRUD endpoints and dashboard UI to create and configure books with basic free themes.
- **Phase 3: Invitation Links & Contributor Flow**
  - Unique unguessable invite token per book (`invite_links` / `book_invites`).
  - Public read-only view for anyone opening the shared link without login, paired with a login gate (free Supabase Auth account) before adding contributions or performing any other action.
- **Phase 4: Photo & Memory Contribution Management**
  - Authenticated image uploads to private Supabase Storage with file validation (type, size, image processing/thumbnails + watermarked photo derivatives).
  - Contribution form (photos, stories, captions, personal wishes) + contributor preview + edit/delete own submission (strictly verified against authenticated `user_id`).
  - Creator moderation tools in dashboard (view all contributions, reorder, edit, hide/delete).
- **Phase 5: Automatic Collage & Page Generation Engine**
  - Deterministic layout engine mapping contributions (1 photo + text, multi-photo collage, text-only letter/wish) to structured page JSON templates.
  - Support basic page rearrangement and cover generation.
- **Phase 6: Online Book Preview**
  - Interactive page-by-page book reader/previewer in React + public shareable preview link (no login required to view).
  - Server-side page/asset resolution so free previews only receive watermarked photo assets.
- **Phase 7: Server-Side Watermark System**
  - Backend-driven generation and serving of watermarked photo assets whenever a book lacks a verified watermark-removal entitlement; unwatermarked original assets remain inaccessible on free books.

### Milestone 2 — Monetization & High-Res PDF Delivery (Phases 8–10)
*Goal: Enable creators to upgrade, pay via Razorpay, remove watermarks, unlock premium styles, and download print-ready PDFs.*

- **Phase 8: Premium Themes & Personalization**
  - Advanced editor controls (multiple fonts, text formatting, backgrounds, stickers/decorations, custom covers, exclusive layouts).
  - Entitlement checks on backend before saving or rendering premium assets.
- **Phase 9: Razorpay Payment Integration**
  - Product catalog & pricing SKUs (`orders`, `payments`, `entitlements` tables).
  - Razorpay order creation, client checkout, server-side signature verification + webhook reconciliation, and purchase history UI.
- **Phase 10: High-Resolution PDF Generation & Secure Downloads**
  - In-process FastAPI `BackgroundTasks` job using HTML/CSS + Playwright to render watermark-free, print-grade PDFs asynchronously.
  - Strict anti-exploitation safeguards: verify book ownership and verified Razorpay PDF entitlement in PostgreSQL before enqueuing rendering and again before issuing download links; deduplicate/rate-limit render jobs per book; store PDFs in a private bucket; serve only short-lived signed URLs (never expose unwatermarked render HTML/PDF endpoints publicly).

### Milestone 3 — Expansion & Growth Loop (Phases 11–12)
*Goal: Expand average order value with printables and instrument the viral loop.*

- **Phase 11: Printable Marketplace**
  - Printable bundle generation (cards, posters, print-ready layouts) and standalone personalization packs.
- **Phase 12: Analytics & Growth Features**
  - PostHog event tracking across the funnel and viral loop (`book_created`, `invite_shared`, `contribution_submitted`, `preview_viewed`, `checkout_started`, `payment_succeeded`, `pdf_downloaded`).
  - Sample book gallery on landing page and contributor-to-creator conversion prompts after submitting a memory.

---

## 5. Initial Pricing Hypotheses & Validation Metrics

### Pricing Table (Initial Hypotheses in INR)
| Product | Price |
| :--- | :--- |
| Watermark removal + PDF | ₹199 |
| Premium theme | ₹49 |
| Custom cover | ₹39 |
| Premium decoration pack | ₹29 |
| Printable bundle | ₹99 |
| Complete premium bundle | ₹299 |

### Key Metrics & Initial Experiment Target
- **Core Funnel & Viral Metrics:** Books created, invitations per book, contributions per book, books completed, free-to-paid conversion rate, average purchase value, repeat creators, PDF downloads.
- **Early Validation Target:** **100 created books** and **20 paying customers** (early demand/monetization signal before scaling).

---

## 6. Confirmed Architecture & Security Decisions
1. **Auth Boundary (View vs. Mutate):** Viewing a shared book/invite link requires **no login**. Adding contributions ("add stuff") or performing any other action (creating books, editing/deleting own submissions, purchasing, downloading) **requires Supabase Auth login** (free account; no payment required for contributors).
2. **Watermarking Strategy:** Watermarks are baked server-side into **watermarked photo assets** derived from uploaded originals. Originals live in private storage and are only resolved by backend endpoints when the book has a verified paid entitlement (or during authorized premium PDF rendering).
3. **PDF Generation & Anti-Exploitation Controls:** PDF generation runs as an **in-process FastAPI background task** using HTML/CSS + Playwright, protected by:
   - Server-side ownership + PostgreSQL `entitlements` verification (backed by Razorpay signature + webhook verification) on **both** the PDF generation trigger endpoint and the status/download endpoint.
   - Private storage for generated PDFs + short-lived signed download URLs (never predictable or public paths).
   - Per-book job deduplication/concurrency limits and strict isolation of internal HTML render templates from unauthenticated/unpaid callers.
