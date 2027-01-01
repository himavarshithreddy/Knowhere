import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

type CosmicFooterProps = {
  isAuthenticated?: boolean;
  onOpenAuth?: (prefillCoords?: string) => void;
  variant?: "full" | "compact";
};

export function CosmicFooter({
  isAuthenticated = false,
  onOpenAuth,
  variant = "full",
}: CosmicFooterProps) {
  return (
    <footer
      className={`kw-footer${variant === "compact" ? " kw-footer--compact" : ""}`}
      id="enter-footer"
    >
      <div className="kw-footer-inner">
        {variant === "full" && (
          <div className="kw-footer-cta">
            <div className="kw-footer-cta-copy">
              <h2 className="kw-footer-title">
                Stop losing the best things <em>you find.</em>
              </h2>
              <p className="kw-footer-lead">
                Open your space with a passkey Coordinate or Google, and start
                keeping what actually matters to you.
              </p>
            </div>

            <div className="kw-footer-actions">
              {isAuthenticated ? (
                <Link to="/dashboard" className="kw-btn kw-btn--primary">
                  Open Library <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ) : onOpenAuth ? (
                <button
                  type="button"
                  className="kw-btn kw-btn--primary"
                  onClick={() => onOpenAuth()}
                >
                  Enter Knowhere <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <Link to="/?auth=1" className="kw-btn kw-btn--primary">
                  Enter Knowhere <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
              <Link to="/recover" className="kw-text-link">
                Recover Coords
              </Link>
            </div>
          </div>
        )}

        <div className="kw-footer-grid">
          <div className="kw-footer-brand-col">
            <Link to="/" className="kw-footer-brand">
              Knowhere<span className="kw-footer-dot" aria-hidden="true" />
            </Link>
            <p className="kw-footer-tagline">
              Save what matters. Find it when you need it.
            </p>
            <a
              className="kw-footer-email"
              href="mailto:support@theknowhere.space"
            >
              support@theknowhere.space
            </a>
          </div>

          <nav className="kw-footer-col" aria-label="Product navigation">
            <h3 className="kw-footer-col-title">Explore</h3>
            <a href="/#atlas">Overview</a>
            <a href="/#journey">How it works</a>
            <a href="/#recall">Recall</a>
            <a href="/#momentum">Missions</a>
            <a href="/#sanctuary">Privacy</a>
          </nav>

          <nav className="kw-footer-col" aria-label="Legal and support navigation">
            <h3 className="kw-footer-col-title">Legal &amp; Support</h3>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Service</Link>
            <Link to="/data-deletion">Data Deletion</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/recover">Recover Coords</Link>
          </nav>
        </div>

        <div className="kw-footer-bottom-bar">
          <span>&copy; {new Date().getFullYear()} Knowhere</span>
          <span>
            Built by{" "}
            <a
              href="https://github.com/himavarshithreddy/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Himavarshith Reddy
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
