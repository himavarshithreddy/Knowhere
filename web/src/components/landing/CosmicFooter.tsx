import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

type CosmicFooterProps = {
  isAuthenticated?: boolean;
  onOpenAuth?: (prefillCoords?: string) => void;
};

export function CosmicFooter({
  isAuthenticated = false,
  onOpenAuth,
}: CosmicFooterProps) {
  return (
    <footer className="kw-footer" id="enter-footer">
      <div className="kw-footer-cta kw-footer-cta--centered">
        <div className="kw-footer-cta-copy">
          <span className="kw-index">Open your space</span>
          <h2 className="kw-footer-title">
            Stop losing the best things <em>you discover.</em>
          </h2>
          <p className="kw-footer-lead">
            Claim a passwordless Coordinate or sign in with Google to start
            building an external brain that remembers for you.
          </p>

          <div className="kw-footer-actions">
            {isAuthenticated ? (
              <Link to="/dashboard" className="kw-btn kw-btn--primary">
                Open Your Brain <ArrowRight size={16} aria-hidden="true" />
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
              <a href="#atlas" className="kw-btn kw-btn--primary">
                Enter Knowhere <ArrowRight size={16} aria-hidden="true" />
              </a>
            )}
            <Link to="/recover" className="kw-btn kw-btn--ghost">
              Recover Coords
            </Link>
          </div>
        </div>
      </div>

      <div className="kw-footer-bottom">
        <div className="kw-footer-brand-col">
          <span className="kw-footer-brand">
            Knowhere<span className="kw-footer-dot" aria-hidden="true" />
          </span>
          <p>Save what matters. Remember it when it counts.</p>
        </div>

        <nav className="kw-footer-nav" aria-label="Footer navigation">
          <a href="/#atlas">Overview</a>
          <a href="/#journey">How it works</a>
          <a href="/#recall">Recall</a>
          <a href="/#momentum">Missions</a>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/data-deletion">Data Deletion</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/recover">Recover Coords</Link>
        </nav>

        <p className="kw-footer-credit">
          &copy; {new Date().getFullYear()} Knowhere &middot;{" "}
          <a href="mailto:support@theknowhere.space">
            support@theknowhere.space
          </a>{" "}
          &middot; Built by{" "}
          <a
            href="https://github.com/Siddu1976"
            target="_blank"
            rel="noopener noreferrer"
          >
            Himavarshith Reddy
          </a>
        </p>
      </div>
    </footer>
  );
}
