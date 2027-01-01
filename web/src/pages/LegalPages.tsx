import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Mail, ShieldCheck, Trash2, FileText } from "lucide-react";
import { EnterPageChrome } from "../components/EnterPageChrome";
import { CosmicFooter } from "../components/landing/CosmicFooter";
import { useAuth } from "../contexts/AuthContext";
import { usePageSeo } from "../hooks/usePageSeo";
import { SEO } from "../lib/seo";
import "../landing.css";

const SUPPORT_EMAIL = "support@theknowhere.space";
const EFFECTIVE_DATE = "January 1, 2027";

type LegalLayoutProps = {
  eyebrow: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  children: ReactNode;
};

function LegalDocumentLayout({
  eyebrow,
  title,
  subtitle,
  icon,
  children,
}: LegalLayoutProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  const legalNav = [
    { to: "/", label: "Home" },
    { to: "/privacy", label: "Privacy Policy" },
    { to: "/terms", label: "Terms" },
    { to: "/data-deletion", label: "Data Deletion" },
    { to: "/contact", label: "Contact" },
  ];

  const navLinks = (
    <>
      {legalNav.map((item) => {
        const active = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            className={active ? "is-active" : undefined}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );

  const headerAction = user ? (
    <Link to="/dashboard" className="header-cta-btn">
      Open Library
    </Link>
  ) : (
    <Link to="/?auth=1" className="header-cta-btn">
      Enter Knowhere
    </Link>
  );

  return (
    <div className="landing-page legal-page">
      <EnterPageChrome
        variant="landing"
        nav={navLinks}
        action={headerAction}
        mobileFooter={<Link to="/recover">Recover Coords</Link>}
      >
        <main id="main-content" className="legal-main">
          <div className="legal-container">
            <Link to="/" className="legal-back-link">
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Knowhere
            </Link>

            <header className="legal-header">
              <div className="legal-eyebrow">
                <span className="legal-eyebrow-icon" aria-hidden="true">
                  {icon}
                </span>
                <span>{eyebrow}</span>
              </div>
              <h1 className="legal-title">{title}</h1>
              <p className="legal-subtitle">{subtitle}</p>
              <p className="legal-meta">
                Last updated: {EFFECTIVE_DATE} &middot; Contact:{" "}
                <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              </p>
            </header>

            <article className="legal-card">{children}</article>
          </div>
        </main>
        <CosmicFooter variant="compact" isAuthenticated={Boolean(user)} />
      </EnterPageChrome>
    </div>
  );
}

export function PrivacyPolicy() {
  usePageSeo({
    title: SEO.privacy.title,
    description: SEO.privacy.description,
    path: "/privacy",
  });

  return (
    <LegalDocumentLayout
      eyebrow="Legal & Privacy"
      title="Privacy Policy"
      subtitle="How Knowhere collects, processes, protects, and lets you delete your personal library and connected integrations."
      icon={<ShieldCheck size={16} />}
    >
      <section className="legal-section">
        <h2>1. Who We Are</h2>
        <p>
          Knowhere (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) is a
          personal knowledge library and second-brain workspace operated at{" "}
          <strong>theknowhere.space</strong>. If you have any privacy questions
          or requests, contact us at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>

      <section className="legal-section">
        <h2>2. Information We Collect</h2>
        <ul className="legal-list">
          <li>
            <strong>Account &amp; Authentication Data:</strong> When you sign in
            with Google (via Firebase Auth), we receive your display name, email
            address, and profile photo URL. When you use a Knowhere Coordinate
            (&ldquo;Coords&rdquo;), we store a cryptographic hash of your Coords,
            WebAuthn passkey public keys, and an optional recovery email if you
            provide one.
          </li>
          <li>
            <strong>Saved Content &amp; Uploads:</strong> Links, notes,
            categories/clusters, tags, Missions, reminders, images, and PDFs
            that you explicitly save or share into Knowhere.
          </li>
          <li>
            <strong>Extracted Metadata &amp; Transcripts:</strong> Page titles,
            descriptions, thumbnails, and spoken-audio transcripts generated from
            supported video links (such as YouTube videos and Instagram Reels)
            so your saves are searchable.
          </li>
          <li>
            <strong>Connected Integrations (Optional):</strong> If you connect
            Instagram Direct Messages or MCP clients (such as ChatGPT or Claude),
            we store the scoped identifiers, OAuth tokens (encrypted at rest),
            and incoming shared media metadata strictly needed to deliver the
            integration.
          </li>
          <li>
            <strong>Device &amp; Notification Tokens:</strong> Web Push
            subscriptions or Android FCM tokens when you opt into reminders, plus
            your local timezone so reminders arrive at appropriate hours.
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>3. How We Use Your Information</h2>
        <ul className="legal-list">
          <li>
            To store, organize, summarize, transcribe, and index your saved
            resources for keyword and semantic search.
          </li>
          <li>
            To power features you enable, including Missions, smart reminders,
            home widgets, and MCP recall inside ChatGPT or Claude.
          </li>
          <li>
            To ingest content you share via the Android Share Sheet or
            connected Instagram DM integration and confirm when a save succeeds.
          </li>
          <li>
            To protect your account, prevent abuse, and maintain service
            reliability. We <strong>never sell</strong> your personal data or
            use your private library for third-party advertising.
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>4. Private Vault Protection</h2>
        <p>
          Items locked inside your Private Vault (protected by your 4-digit PIN
          and/or biometrics) are excluded from widgets, push notifications,
          rediscovery prompts, and external AI tools connected via MCP.
        </p>
      </section>

      <section className="legal-section">
        <h2>5. Third-Party Services &amp; Subprocessors</h2>
        <p>
          Knowhere relies on trusted infrastructure providers to operate core
          features:
        </p>
        <ul className="legal-list">
          <li>
            <strong>MongoDB Atlas:</strong> Primary database and vector search
            index storage.
          </li>
          <li>
            <strong>Google Firebase:</strong> Authentication (Google sign-in /
            recovery) and cloud file storage for uploaded images, PDFs, and
            media assets.
          </li>
          <li>
            <strong>OpenRouter &amp; Groq:</strong> AI summarization,
            auto-tagging, embeddings, and Whisper audio transcription for saved
            videos and Reels.
          </li>
          <li>
            <strong>Meta / Instagram Platform APIs:</strong> Used only if you
            explicitly link your Instagram account to receive shared Reels via
            Direct Message.
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>6. Data Retention &amp; Your Rights</h2>
        <p>
          We retain your data only while your account is active. Items moved to
          Trash are automatically purged on schedule, or immediately when you
          empty Trash. You may export your full collection (JSON or CSV) or
          permanently delete your account at any time in{" "}
          <strong>Settings</strong>, or by following our{" "}
          <Link to="/data-deletion">User Data Deletion instructions</Link>.
        </p>
      </section>

      <section className="legal-section">
        <h2>7. Contact</h2>
        <p>
          Questions about this Privacy Policy? Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}

export function TermsAndConditions() {
  usePageSeo({
    title: SEO.terms.title,
    description: SEO.terms.description,
    path: "/terms",
  });

  return (
    <LegalDocumentLayout
      eyebrow="Legal"
      title="Terms & Conditions"
      subtitle="The rules and expectations for using Knowhere, our web and Android apps, and connected integrations."
      icon={<FileText size={16} />}
    >
      <section className="legal-section">
        <h2>1. Acceptance of Terms</h2>
        <p>
          By accessing or using Knowhere (web app, Android app, MCP server, or
          messaging integrations), you agree to these Terms &amp; Conditions and
          our <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </section>

      <section className="legal-section">
        <h2>2. Your Account &amp; Security</h2>
        <p>
          You are responsible for safeguarding your Google sign-in, Coordinate
          code, passkeys, and Vault PIN. If you use a Coordinate account without
          a recovery email and lose all registered passkeys, access to that
          workspace cannot be restored.
        </p>
      </section>

      <section className="legal-section">
        <h2>3. Your Content &amp; Acceptable Use</h2>
        <ul className="legal-list">
          <li>
            You retain all rights to the notes, files, and collections you save
            in Knowhere. You grant us a limited license solely to store,
            process, transcribe, summarize, and display that content back to
            you.
          </li>
          <li>
            You agree not to upload unlawful content, abuse API rate limits,
            attempt unauthorized access to other users&apos; spaces, or use
            Knowhere integrations to violate third-party platform rules
            (including Meta/Instagram terms).
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>4. Third-Party Services &amp; Integrations</h2>
        <p>
          Knowhere integrates with external platforms such as Google, Meta
          (Instagram), YouTube, ChatGPT, and Claude. Availability of metadata,
          video transcription, or messaging features depends on those third-party
          APIs and may change without notice.
        </p>
      </section>

      <section className="legal-section">
        <h2>5. Service Availability &amp; Disclaimer</h2>
        <p>
          Knowhere is provided on an &ldquo;as is&rdquo; and &ldquo;as
          available&rdquo; basis. While we take care to protect your saved
          knowledge, we recommend keeping periodic backups via{" "}
          <strong>Settings → Export</strong>. To the maximum extent permitted by
          law, Knowhere is not liable for indirect, incidental, or consequential
          damages arising from service interruptions or data loss.
        </p>
      </section>

      <section className="legal-section">
        <h2>6. Termination &amp; Account Deletion</h2>
        <p>
          You may stop using Knowhere and permanently delete your account at any
          time via <strong>Settings → Danger Zone → Delete account</strong> or
          by visiting <Link to="/data-deletion">User Data Deletion</Link>. We
          may suspend accounts that violate these Terms or threaten platform
          security.
        </p>
      </section>

      <section className="legal-section">
        <h2>7. Contact</h2>
        <p>
          For questions about these Terms, contact{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}

export function DataDeletion() {
  usePageSeo({
    title: SEO.dataDeletion.title,
    description: SEO.dataDeletion.description,
    path: "/data-deletion",
  });

  return (
    <LegalDocumentLayout
      eyebrow="Data Control"
      title="User Data Deletion"
      subtitle="How to permanently delete your Knowhere account, saved resources, or disconnect your Instagram integration."
      icon={<Trash2 size={16} />}
    >
      <section className="legal-section">
        <h2>Option 1: Delete Your Account Immediately In-App</h2>
        <p>
          You can permanently erase your entire Knowhere space at any time
          without contacting support:
        </p>
        <ol className="legal-list legal-list--ordered">
          <li>
            Sign in to Knowhere at{" "}
            <Link to="/">theknowhere.space</Link> (or in the Android app).
          </li>
          <li>
            Open <strong>Settings</strong> from the navigation sidebar.
          </li>
          <li>
            Scroll to <strong>Vault &amp; Danger Zone</strong> and select{" "}
            <strong>Delete account</strong>.
          </li>
          <li>
            Confirm deletion. This immediately and permanently removes your user
            profile, all saved resources, clusters/categories, transcripts,
            vector embeddings, uploaded files in Firebase Storage, interaction
            logs, OAuth refresh tokens, and any linked Instagram integration
            records.
          </li>
        </ol>
      </section>

      <section className="legal-section">
        <h2>Option 2: Disconnect Instagram Integration Only</h2>
        <p>
          If you want to keep your Knowhere library but stop Instagram DM
          capture and remove your Instagram connection:
        </p>
        <ol className="legal-list legal-list--ordered">
          <li>
            Go to <strong>Settings → Integrations → Instagram</strong> in
            Knowhere and click <strong>Disconnect</strong>.
          </li>
          <li>
            You can also revoke access directly inside the Instagram app under{" "}
            <strong>
              Settings &amp; activity → Website permissions / Apps and websites
            </strong>
            .
          </li>
        </ol>
      </section>

      <section className="legal-section">
        <h2>Option 3: Request Deletion via Email</h2>
        <p>
          If you cannot sign in or prefer us to process your deletion request,
          email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the
          subject line <strong>&ldquo;Data Deletion Request&rdquo;</strong> and
          include:
        </p>
        <ul className="legal-list">
          <li>
            Your registered Google/recovery email address, your 6-character
            Coords code (if applicable), or your connected Instagram{" "}
            <code>@username</code>.
          </li>
        </ul>
        <p>
          We will verify ownership and permanently delete all associated data
          within <strong>7 business days</strong>, sending a confirmation once
          complete.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}

export function ContactPage() {
  usePageSeo({
    title: SEO.contact.title,
    description: SEO.contact.description,
    path: "/contact",
  });

  return (
    <LegalDocumentLayout
      eyebrow="Support"
      title="Contact & Support"
      subtitle="Need help with your account, Coords recovery, Instagram integration, or data requests? Reach out directly."
      icon={<Mail size={16} />}
    >
      <section className="legal-section">
        <h2>Support Email</h2>
        <p>
          For account support, bug reports, privacy inquiries, or data deletion
          requests, email us at:
        </p>
        <div className="legal-contact-box">
          <Mail size={18} aria-hidden="true" />
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </div>
        <p>
          We typically respond within 1–2 business days. Please include your
          registered email (or Coords code) if your request is about an existing
          workspace—never share passkey private keys or Vault PINs.
        </p>
      </section>

      <section className="legal-section">
        <h2>Quick Links</h2>
        <ul className="legal-list">
          <li>
            <Link to="/recover">Recover your Coords</Link> — regain access using
            your recovery email.
          </li>
          <li>
            <Link to="/privacy">Privacy Policy</Link> — how your data is
            handled and protected.
          </li>
          <li>
            <Link to="/terms">Terms &amp; Conditions</Link> — terms of service.
          </li>
          <li>
            <Link to="/data-deletion">User Data Deletion</Link> — self-service
            and email deletion instructions.
          </li>
        </ul>
      </section>
    </LegalDocumentLayout>
  );
}
