import { ArrowRight, BookHeart, Camera, Heart, Mail, Search, Sparkles, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookSpreadRenderer } from "../components/BookSpreadRenderer";
import { OccasionScene } from "../components/OccasionScene";
import { api, type BookPage, type OccasionType } from "../lib/api";
import { useAuth } from "../lib/auth";

const SPARKLES = [
  { left: "8%", top: "78%", size: 12, dur: "8s", delay: "0s" },
  { left: "16%", top: "62%", size: 8, dur: "10s", delay: "1.5s" },
  { left: "26%", top: "84%", size: 14, dur: "11s", delay: "0.8s" },
  { left: "38%", top: "72%", size: 9, dur: "9s", delay: "2.4s" },
  { left: "52%", top: "86%", size: 11, dur: "10.5s", delay: "1.1s" },
  { left: "66%", top: "68%", size: 13, dur: "8.5s", delay: "3.1s" },
  { left: "78%", top: "80%", size: 10, dur: "9.8s", delay: "0.4s" },
  { left: "88%", top: "64%", size: 14, dur: "11.5s", delay: "2.0s" },
  { left: "93%", top: "76%", size: 9, dur: "8.2s", delay: "1.8s" },
];

const RIBBON_MEMORIES = [
  "2 AM chai after finals",
  "Your terrible karaoke duet",
  "Sundays in Nani's kitchen",
  "Don't forget us when you move",
  "The photo we thought was lost",
  "Thank you for showing up every time",
  "Our first monsoon umbrella",
  "Happy 30th to our favorite human",
];

const HERO_OCCASIONS: Array<{
  id: OccasionType;
  label: string;
  bookTitle: string;
  recipient: string;
  contributors: string;
  charmTop: string;
  charmBottom: string;
  tapeA: string;
  tintA: string;
  labelA: string;
  tapeB: string;
  tintB: string;
  labelB: string;
  note: string;
  author: string;
}> = [
  {
    id: "birthday",
    label: "Birthday",
    bookTitle: "Thirty Chapters of Aarav",
    recipient: "For Aarav · Made by everyone who loves him",
    contributors: "24 friends & family",
    charmTop: "24 notes waiting inside",
    charmBottom: "Save the happy tears",
    tapeA: "#f4c563",
    tintA: "#fde9c2",
    labelA: "Terrace Cricket · 2006",
    tapeB: "#d4474b",
    tintB: "#fbd8d9",
    labelB: "Midnight Cake · 2026",
    note: "Even though we live in four different time zones now, you're still the first person we call with good news. Happy 30th, bhai.",
    author: "Kabir · Younger Brother",
  },
  {
    id: "farewell",
    label: "Farewell",
    bookTitle: "Four Years in Block B",
    recipient: "For Neha · Before she moves away",
    contributors: "18 classmates",
    charmTop: "Pinned from the whole batch",
    charmBottom: "Take us with you",
    tapeA: "#0f766e",
    tintA: "#d8efe9",
    labelA: "3 AM Canteen Maggi",
    tapeB: "#f4c563",
    tintB: "#fce8c7",
    labelB: "Empty Hostel Keys",
    note: "Four years went by in a blink. Whenever a new city feels quiet, open this book and remember how loudly we cheered for you.",
    author: "Maya · Lab Partner",
  },
  {
    id: "anniversary",
    label: "Anniversary",
    bookTitle: "Ten Years, Two Cities",
    recipient: "For Priya & Sid · Our favorite story",
    contributors: "14 close friends",
    charmTop: "10 years of little moments",
    charmBottom: "Kept with love",
    tapeA: "#d4474b",
    tintA: "#fbe0dc",
    labelA: "First Monsoon Coffee",
    tapeB: "#0f766e",
    tintB: "#dff1ec",
    labelB: "Ten Years Later",
    note: "Watching the two of you still look at each other the way you did ten years ago gives all of us hope.",
    author: "Ananya · Maid of Honor",
  },
  {
    id: "family",
    label: "Family",
    bookTitle: "Sundays at Nani's House",
    recipient: "For Nani · From all your grandkids",
    contributors: "12 cousins & grandkids",
    charmTop: "3 generations together",
    charmBottom: "Heirloom keepsake",
    tapeA: "#ab6b24",
    tintA: "#faebd2",
    labelA: "Mango Pickle Summer",
    tapeB: "#d4474b",
    tintB: "#f9dedf",
    labelB: "Diwali Veranda",
    note: "Every cousin picked the photograph from your house they still think about when they miss home.",
    author: "Rhea · Granddaughter",
  },
  {
    id: "friendship",
    label: "Friendship",
    bookTitle: "The Group Chat Yearbook",
    recipient: "For Samira · Just because",
    contributors: "9 best friends",
    charmTop: "Rescued from group chat",
    charmBottom: "Forever crew",
    tapeA: "#0f766e",
    tintA: "#dcf0eb",
    labelA: "Wrong-Turn Road Trip",
    tapeB: "#f4c563",
    tintB: "#fcedcc",
    labelB: "Rooftop Laughs",
    note: "We finally pulled our favorite memories out of thousands of buried texts so you never forget how loved you are.",
    author: "Dev · College Roommate",
  },
  {
    id: "christmas",
    label: "Christmas",
    bookTitle: "Our Cozy December Book",
    recipient: "For the Kulkarni Family · Under the tree",
    contributors: "16 relatives & friends",
    charmTop: "Wishes under the tree",
    charmBottom: "Open on Dec 25",
    tapeA: "#d4474b",
    tintA: "#fbe0dc",
    labelA: "Hot Cocoa & Carols",
    tapeB: "#0f766e",
    tintB: "#d8efe9",
    labelB: "Christmas Morning",
    note: "Even with half the family snowed in across cities, opening your notes together made our living room feel full again.",
    author: "Meera · Aunt",
  },
  {
    id: "new_year",
    label: "New Year",
    bookTitle: "Everything We Survived in 2026",
    recipient: "For Our Whole Squad · Cheers to 2027",
    contributors: "11 close friends",
    charmTop: "365 days in one book",
    charmBottom: "Midnight countdown",
    tapeA: "#f4c563",
    tintA: "#fde9c2",
    labelA: "Biggest Win · July",
    tapeB: "#d4474b",
    tintB: "#fbd8d9",
    labelB: "11:59 PM Countdown",
    note: "Before midnight hits, look back at how far we came this year—and how lucky we are to start the next one together.",
    author: "Ishaan · Best Friend",
  },
  {
    id: "custom",
    label: "Custom",
    bookTitle: "Thank You, Ms. Nair",
    recipient: "For Any Moment · Name your own occasion",
    contributors: "22 students & parents",
    charmTop: "Your own milestone",
    charmBottom: "Retirement · Baby · Anything",
    tapeA: "#ab6b24",
    tintA: "#faebd2",
    labelA: "Surprise Assembly",
    tapeB: "#0f766e",
    tintB: "#dcf0eb",
    labelB: "Handwritten Thank-You",
    note: "Baby shower, retirement, teacher appreciation, or a surprise just-because book—make it yours in seconds.",
    author: "Class 10B · Parents & Kids",
  },
];

const SHOWCASE_SAMPLES: Array<{
  id: string;
  tag: string;
  themeId: string;
  title: string;
  recipient: string;
  contributors: string;
  quote: string;
  author: string;
  pages: BookPage[];
}> = [
  {
    id: "farewell",
    tag: "College Farewell",
    themeId: "campus-scrapbook",
    title: "Four Years in Block B",
    recipient: "For Neha Sharma",
    contributors: "18 classmates · 34 photos",
    quote:
      "Whenever a new city feels too quiet, open these pages and remember how loudly we laughed at 3 AM before finals.",
    author: "Maya Nair · Lab Partner",
    pages: [
      {
        id: "sample-f-1",
        page_number: 1,
        layout_type: "cover",
        payload: {
          title: "Four Years in Block B",
          recipient_name: "Neha Sharma",
          occasion: "farewell",
          cover_config: { subtitle: "Class of 2026", dedication: "For every late-night cram session and chai run." },
          contributor_count: 18,
          memory_count: 22,
          photo_count: 34,
        },
      },
      {
        id: "sample-f-2",
        page_number: 2,
        layout_type: "letter_spread",
        payload: {
          items: [
            {
              contribution_id: "sf2",
              author_name: "Maya Nair",
              relationship_label: "Lab Partner",
              title: "Before You Catch Your Flight",
              body: "We never thought those 3 AM exam-week Maggi runs would become the moments we miss most. Thank you for holding our little group together through every deadline.",
              kind: "letter",
              photos: [],
            },
          ],
        },
      },
      {
        id: "sample-f-3",
        page_number: 3,
        layout_type: "notes_pair",
        payload: {
          items: [
            {
              contribution_id: "sf3a",
              author_name: "Rohan Verma",
              relationship_label: "Hostel Wingmate",
              title: "Canteen Table #4",
              body: "Still owe you two samosas from third semester. Don't forget us in Bengaluru!",
              kind: "story",
              photos: [],
            },
            {
              contribution_id: "sf3b",
              author_name: "Anjali Krishnan",
              relationship_label: "Design Club",
              title: "Fest Night Crew",
              body: "Nobody else could pull off stage lighting at 2 AM with a smile.",
              kind: "story",
              photos: [],
            },
          ],
        },
      },
    ],
  },
  {
    id: "birthday",
    tag: "30th Birthday",
    themeId: "warm-parchment",
    title: "Thirty Chapters of Aarav",
    recipient: "For Aarav Mehta",
    contributors: "24 friends & family · 41 photos",
    quote:
      "You've spent thirty years showing up for everyone else. Here is a whole book of people showing up for you.",
    author: "Kabir Mehta · Younger Brother",
    pages: [
      {
        id: "sample-b-1",
        page_number: 1,
        layout_type: "cover",
        payload: {
          title: "Thirty Chapters of Aarav",
          recipient_name: "Aarav Mehta",
          occasion: "birthday",
          cover_config: { subtitle: "1996 – 2026", dedication: "Thirty years told by everyone who cheered you on." },
          contributor_count: 24,
          memory_count: 29,
          photo_count: 41,
        },
      },
      {
        id: "sample-b-2",
        page_number: 2,
        layout_type: "letter_spread",
        payload: {
          items: [
            {
              contribution_id: "sb2",
              author_name: "Kabir Mehta",
              relationship_label: "Younger Brother",
              title: "To My First Hero",
              body: "From backyard cricket in Pune to your first apartment in Bengaluru—thank you for always letting me tag along.",
              kind: "letter",
              photos: [],
            },
          ],
        },
      },
    ],
  },
  {
    id: "anniversary",
    tag: "10th Anniversary",
    themeId: "classic-linen",
    title: "Ten Years, Two Cities",
    recipient: "For Priya & Siddharth",
    contributors: "14 guests · 28 photos",
    quote:
      "Every friend at your table tucked in a favorite photograph and a quiet wish for the next ten years.",
    author: "Ananya Rao · Maid of Honor",
    pages: [
      {
        id: "sample-a-1",
        page_number: 1,
        layout_type: "cover",
        payload: {
          title: "Ten Years, Two Cities",
          recipient_name: "Priya & Siddharth",
          occasion: "anniversary",
          cover_config: { subtitle: "2016 – 2026", dedication: "A decade of laughter, moves, and Sunday filter coffee." },
          contributor_count: 14,
          memory_count: 18,
          photo_count: 28,
        },
      },
      {
        id: "sample-a-2",
        page_number: 2,
        layout_type: "letter_spread",
        payload: {
          items: [
            {
              contribution_id: "sa2",
              author_name: "Ananya Rao",
              relationship_label: "Maid of Honor",
              title: "To the Next Ten Years",
              body: "Every guest at your anniversary dinner dropped a favorite photograph and a blessing for the next decade together.",
              kind: "letter",
              photos: [],
            },
          ],
        },
      },
    ],
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeOccasion, setActiveOccasion] = useState<OccasionType>("birthday");
  const [poppedCard, setPoppedCard] = useState<number | null>(null);
  const [inviteInput, setInviteInput] = useState("");
  const [sampleModalIdx, setSampleModalIdx] = useState<number | null>(null);
  const [samplePageIdx, setSamplePageIdx] = useState(0);

  const heroBook = HERO_OCCASIONS.find((o) => o.id === activeOccasion) ?? HERO_OCCASIONS[0];
  const activeSample = sampleModalIdx !== null ? SHOWCASE_SAMPLES[sampleModalIdx] : null;

  useEffect(() => {
    const els = document.querySelectorAll(".scroll-reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const handleOpenInvite = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inviteInput.trim();
    if (!trimmed) return;
    const token = trimmed.includes("/b/") ? trimmed.split("/b/").pop()?.split(/[?#]/)[0] : trimmed;
    if (token) {
      navigate(`/b/${token}`);
    }
  };

  const triggerPolaroidPop = (idx: number) => {
    setPoppedCard(idx);
    setTimeout(() => setPoppedCard(null), 420);
  };

  return (
    <div className="pmt-shell">
      {/* HERO — Cozy Festive Evergreen + Animated Scrapbook Centerpiece */}
      <header className="pmt-hero">
        <div className="sparkle-field" aria-hidden="true">
          {SPARKLES.map((s, idx) => (
            <span
              key={idx}
              className="sparkle-dot"
              style={
                {
                  left: s.left,
                  top: s.top,
                  width: s.size,
                  height: s.size,
                  "--dur": s.dur,
                  "--delay": s.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <div className="pmt-topbar">
          <Link to="/" className="pmt-brand">
            <span className="pmt-brand-icon">
              <BookHeart size={20} />
            </span>
            Keepsake
          </Link>

          <nav className="pmt-nav">
            <a className="pmt-nav-link" href="#what-is">
              Why Keepsake
            </a>
            <a className="pmt-nav-link" href="#samples">
              Stories
            </a>
            <a className="pmt-nav-link" href="#pricing">
              Pricing
            </a>
            {user ? (
              <Link className="btn btn-accent" style={{ height: 36, padding: "0 16px" }} to="/dashboard">
                My books ({user.display_name})
              </Link>
            ) : (
              <Link className="btn btn-secondary" style={{ height: 36, padding: "0 16px" }} to="/auth">
                Sign in
              </Link>
            )}
          </nav>
        </div>

        <div className="pmt-hero-center">
          <h1 className="pmt-h1">A memory book filled by everyone who loves them</h1>
          <p className="pmt-hero-sub">
            Gather the blurry 2 AM photos, the inside jokes nobody else gets, and the letters people rarely say out
            loud—tucked into one keepsake they will hold onto for years.
          </p>
          <div className="pmt-tilt-pill">
            <Sparkles size={15} /> Made with love · Ready to share in 60 seconds
          </div>
        </div>

        <div className="hero-scrapbook-stage">
          <div className="occasion-pills" role="tablist" aria-label="Try an occasion">
            {HERO_OCCASIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === activeOccasion}
                className={`occasion-pill ${item.id === activeOccasion ? "active" : ""}`}
                onClick={() => setActiveOccasion(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <OccasionScene occasion={activeOccasion} />

          <div className="scrapbook-wrapper">
            <span className="floating-charm charm-tl">
              <Heart size={14} color="#d4474b" fill="#d4474b" /> {heroBook.charmTop}
            </span>
            <span className="floating-charm charm-tr">
              <Mail size={14} color="#0f766e" /> Just pinned!
            </span>
            <span className="floating-charm charm-br">
              <Sparkles size={14} color="#ab6b24" /> {heroBook.charmBottom}
            </span>

            <div key={activeOccasion} className="scrapbook-spread-hero spread-animate" data-ui="hero-interactive-scrapbook">
              <div className="scrapbook-page-half">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span className="badge">{heroBook.label} keepsake</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>
                    {heroBook.contributors}
                  </span>
                </div>

                <div>
                  <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 30, lineHeight: 1.08 }}>
                    {heroBook.bookTitle}
                  </h2>
                  <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)" }}>{heroBook.recipient}</p>
                </div>

                <div className="pinned-note-bubble">
                  “{heroBook.note}”
                  <div style={{ marginTop: 8, fontWeight: 700, fontSize: 13 }}>— {heroBook.author}</div>
                </div>
              </div>

              <div className="scrapbook-page-half">
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>
                  Snapshots they almost forgot existed (tap a photo!)
                </div>
                <div className="pinned-sticker-grid">
                  <div
                    className={`pinned-polaroid ${poppedCard === 0 ? "popped" : ""}`}
                    onClick={() => triggerPolaroidPop(0)}
                  >
                    <span className="washi-tape" style={{ background: heroBook.tapeA }} />
                    <div className="polaroid-art" style={{ background: heroBook.tintA }}>
                      <Camera size={22} />
                      <span>{heroBook.labelA}</span>
                    </div>
                  </div>

                  <div
                    className={`pinned-polaroid ${poppedCard === 1 ? "popped" : ""}`}
                    onClick={() => triggerPolaroidPop(1)}
                  >
                    <span className="washi-tape" style={{ background: heroBook.tapeB }} />
                    <div className="polaroid-art" style={{ background: heroBook.tintB }}>
                      <Heart size={22} />
                      <span>{heroBook.labelB}</span>
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)", textAlign: "right" }}>
                  Pinned with tape, stories & love
                </div>
              </div>
            </div>
          </div>

          {/* Gentle gliding ribbon of human moments */}
          <div className="memory-ribbon-track" aria-hidden="true">
            <div className="memory-ribbon-inner">
              {[...RIBBON_MEMORIES, ...RIBBON_MEMORIES].map((snippet, idx) => (
                <span key={idx} className="ribbon-chip">
                  <Heart size={12} color="#f4c563" fill="#f4c563" /> {snippet}
                </span>
              ))}
            </div>
          </div>

          <div className="hero-cta-row">
            <Link
              className="btn btn-accent hero-main-cta"
              to={
                user
                  ? `/dashboard?occasion=${activeOccasion}`
                  : `/auth?mode=register&next=${encodeURIComponent(`/dashboard?occasion=${activeOccasion}`)}`
              }
            >
              Make my memory book <ArrowRight size={18} />
            </Link>

            <form className="invite-lookup-bar" onSubmit={handleOpenInvite}>
              <Search size={15} style={{ opacity: 0.75, flexShrink: 0 }} />
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Have an invite link or code?"
                aria-label="Open an invite link or code"
              />
              <button
                type="submit"
                className="btn btn-secondary"
                style={{ height: 32, padding: "0 14px", fontSize: 13 }}
              >
                Open
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* SECTION 1 — What is Keepsake? + Emotional Connection */}
      <section id="what-is" className="pmt-forest-band">
        <div className="pmt-container">
          <div className="pmt-what-grid scroll-reveal">
            <div>
              <h2 className="pmt-h2">The best gifts aren't bought. They're remembered.</h2>
              <div className="pmt-forest-copy">
                <p style={{ margin: 0 }}>
                  Long after wrapping paper is thrown away, people keep the handwritten cards and the blurry photos
                  that remind them of who stood beside them. Keepsake brings all of those voices together in one
                  place.
                </p>
                <p style={{ margin: 0 }}>
                  You open a blank memory book and drop the link into a family or college group chat. One by one,
                  friends pin the stories they've told a hundred times and the quiet thank-yous they never found the
                  right moment to say.
                </p>
                <p style={{ margin: 0 }}>
                  Anyone can read the finished book online with no login—and friends sign in free in seconds whenever
                  they want to add a photo or letter from the heart.
                </p>
              </div>
            </div>

            <div className="pmt-showcase-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span
                  className="badge"
                  style={{
                    background: "rgba(244, 197, 99, 0.16)",
                    color: "#f4c563",
                    borderColor: "rgba(244, 197, 99, 0.35)",
                  }}
                >
                  Why people cry happy tears
                </span>
                <span style={{ fontSize: 13, color: "rgba(255, 248, 238, 0.72)" }}>20 friends, 1 gift</span>
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 26, lineHeight: 1.15 }}>
                “I didn't know everyone kept these photos of us.”
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "rgba(255, 248, 238, 0.84)" }}>
                When twenty people add just one snapshot and three honest sentences, it becomes something no single
                person could ever give alone.
              </p>
            </div>
          </div>

          <div className="fact-cards-grid scroll-reveal">
            <div className="fact-card">
              <div className="fact-label">The feeling</div>
              <div className="fact-value">A surprise hug made of photos & letters</div>
            </div>
            <div className="fact-card">
              <div className="fact-label">For creators</div>
              <div className="fact-value">Start free, invite friends in one tap</div>
            </div>
            <div className="fact-card">
              <div className="fact-label">For loved ones</div>
              <div className="fact-value">Read freely; sign in free to add memories</div>
            </div>
            <div className="fact-card">
              <div className="fact-label">Inside every page</div>
              <div className="fact-value">Polaroid mosaics, stories & heartfelt wishes</div>
            </div>
            <div className="fact-card">
              <div className="fact-label">Your memories</div>
              <div className="fact-value">Edit your entry anytime, moderate anytime</div>
            </div>
            <div className="fact-card">
              <div className="fact-label">Forever keepsake</div>
              <div className="fact-value">Keep online free, or print in high-res PDF</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 — How It Works + Real Stories */}
      <section id="samples" className="pmt-cream-band">
        <div className="pmt-container">
          <h2 className="pmt-h2 scroll-reveal">How a memory book comes together</h2>
          <div className="steps-trio scroll-reveal">
            <div className="playful-card">
              <span className="step-circle" style={{ background: "#ffefd6", color: "#7b4b20" }}>
                1
              </span>
              <strong style={{ fontSize: 18 }}>Open a book for someone special</strong>
              <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
                Put their name on the cover, write a warm dedication, and grab a shareable link in under a minute.
              </p>
            </div>

            <div className="playful-card">
              <span className="step-circle" style={{ background: "#fde2e2", color: "#a12c30" }}>
                2
              </span>
              <strong style={{ fontSize: 18 }}>Pass the link around like a card</strong>
              <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
                Drop it in WhatsApp or DMs. Friends add their favorite photos, funny memories, and wishes from the
                heart.
              </p>
            </div>

            <div className="playful-card">
              <span className="step-circle" style={{ background: "#d8f0e8", color: "#0f5e56" }}>
                3
              </span>
              <strong style={{ fontSize: 18 }}>Gift a treasure they can hold</strong>
              <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
                Every note turns into balanced spreads and collages—ready to read online or print as a keepsake book.
              </p>
            </div>
          </div>

          <h2 className="pmt-h2 scroll-reveal" style={{ marginTop: 64 }}>
            Stories people kept with Keepsake
          </h2>
          <div className="samples-grid scroll-reveal">
            {SHOWCASE_SAMPLES.map((sample, idx) => (
              <div key={sample.id} className="sample-book-card">
                <div>
                  <span className="badge">{sample.tag}</span>
                  <h3 style={{ margin: "12px 0 4px", fontFamily: "var(--font-display)", fontSize: 24 }}>
                    {sample.title}
                  </h3>
                  <div style={{ fontSize: 13, color: "var(--muted)" }}>
                    {sample.recipient} · {sample.contributors}
                  </div>
                  <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.55 }}>“{sample.quote}”</p>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSampleModalIdx(idx);
                    setSamplePageIdx(0);
                    void api.trackEvent("sample_book_opened", undefined, { sample_id: sample.id });
                  }}
                >
                  Open this book <ArrowRight size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3 — Pricing */}
      <section id="pricing" className="pmt-butter-band">
        <div className="pmt-container">
          <div className="scroll-reveal" style={{ textAlign: "center", maxWidth: 640, margin: "0 auto" }}>
            <h2 className="pmt-h2">Free to collect memories. Pay only to print & keep.</h2>
            <p style={{ margin: "10px 0 0", color: "var(--muted)" }}>
              Your friends never pay anything to share a memory. Upgrade a book only when you're ready to download.
            </p>
          </div>

          <div className="pricing-duo scroll-reveal">
            <div className="price-card">
              <div>
                <span className="badge">Always free</span>
                <div className="price-figure" style={{ marginTop: 14 }}>
                  ₹0
                </div>
                <p style={{ margin: "10px 0 0", fontSize: 14, color: "var(--muted)" }}>
                  Create unlimited books, invite everyone you love, build collages, and share the watermarked online
                  edition.
                </p>
              </div>
              <Link className="btn btn-secondary" to={user ? "/dashboard" : "/auth?mode=register"}>
                Start free book
              </Link>
            </div>

            <div className="price-card price-card-featured">
              <div>
                <span className="badge badge-warn">Most loved</span>
                <div className="price-figure" style={{ marginTop: 14 }}>
                  ₹199
                </div>
                <p style={{ margin: "10px 0 0", fontSize: 14, color: "var(--muted)" }}>
                  <strong>Watermark Removal + Print PDF.</strong> Unlocks spotless original photos and a print-ready
                  PDF keepsake for one book.
                </p>
              </div>
              <Link className="btn btn-accent" to={user ? "/dashboard" : "/auth?mode=register"}>
                Create & upgrade later
              </Link>
            </div>

            <div className="price-card">
              <div>
                <span className="badge badge-accent">Everything included</span>
                <div className="price-figure" style={{ marginTop: 14 }}>
                  ₹299
                </div>
                <p style={{ margin: "10px 0 0", fontSize: 14, color: "var(--muted)" }}>
                  <strong>Complete Keepsake Bundle.</strong> High-Res PDF, premium themes, custom covers, decorations,
                  & printable tribute poster + cut-out cards.
                </p>
              </div>
              <Link className="btn btn-primary" to={user ? "/dashboard" : "/auth?mode=register"}>
                Get started
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4 — Cozy Footer */}
      <footer className="pmt-footer">
        <div className="pmt-footer-inner">
          <div>
            <div className="pmt-brand">
              <span className="pmt-brand-icon">
                <BookHeart size={20} />
              </span>
              Keepsake
            </div>
            <p style={{ margin: "8px 0 0", fontSize: 14, color: "rgba(255, 248, 238, 0.72)" }}>
              Made for the people you never want to forget.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <a className="pmt-nav-link" href="#what-is">
              Why Keepsake
            </a>
            <a className="pmt-nav-link" href="#pricing">
              Pricing
            </a>
            <a className="pmt-nav-link" href="mailto:hello@keepsakebooks.in">
              hello@keepsakebooks.in
            </a>
            <Link className="btn btn-accent" to={user ? "/dashboard" : "/auth?mode=register"}>
              Make my memory book
            </Link>
          </div>
        </div>
      </footer>

      {activeSample && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Sample book: ${activeSample.title}`}>
          <div className="modal-card" style={{ maxWidth: 820 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <strong style={{ fontSize: 18, fontFamily: "var(--font-display)" }}>{activeSample.title}</strong>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>{activeSample.contributors}</div>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ height: 34, padding: "0 12px" }}
                onClick={() => setSampleModalIdx(null)}
                aria-label="Close sample"
              >
                <X size={16} />
              </button>
            </div>

            {activeSample.pages[samplePageIdx] && (
              <BookSpreadRenderer
                page={activeSample.pages[samplePageIdx]}
                themeId={activeSample.themeId}
                watermarkEnabled={true}
                totalPages={activeSample.pages.length}
              />
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={samplePageIdx <= 0}
                  onClick={() => setSamplePageIdx((i) => Math.max(0, i - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={samplePageIdx >= activeSample.pages.length - 1}
                  onClick={() => setSamplePageIdx((i) => Math.min(activeSample.pages.length - 1, i + 1))}
                >
                  Next
                </button>
              </div>
              <Link className="btn btn-accent" to={user ? "/dashboard" : "/auth?mode=register"}>
                Create a book like this
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
