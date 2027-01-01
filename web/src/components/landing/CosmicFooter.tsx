import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

type CosmicFooterProps = {
  isAuthenticated?: boolean;
  onOpenAuth?: (prefillCoords?: string) => void;
};

const SAMPLE_COORDS = ["KX-4821", "MN-7390", "VR-2054"];

export function CosmicFooter({
  isAuthenticated = false,
  onOpenAuth,
}: CosmicFooterProps) {
  return (
    <footer className="kw-footer" id="enter-footer">
      <div className="kw-footer-cta">
        <div className="kw-footer-cta-copy">
          <span className="kw-index">OPEN YOUR SPACE</span>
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

        {!isAuthenticated && onOpenAuth && (
          <div className="kw-footer-coords-box">
            <span className="kw-footer-coords-label">
              Or start immediately with a Coordinate:
            </span>
            <div className="kw-footer-coords-list">
              {SAMPLE_COORDS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className="kw-footer-coord-btn"
                  onClick={() => onOpenAuth(code)}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="kw-footer-bottom">
        <div className="kw-footer-brand-col">
          <span className="kw-footer-brand">
            Knowhere<span className="kw-footer-dot" aria-hidden="true" />
          </span>
          <p>Save what matters. Remember it when it counts.</p>
        </div>

        <nav className="kw-footer-nav" aria-label="Footer navigation">
          <a href="#atlas">Atlas</a>
          <a href="#journey">Journey</a>
          <a href="#recall">Recall</a>
          <a href="#momentum">Momentum</a>
          <a href="#sanctuary">Privacy</a>
          <Link to="/recover">Recover Coords</Link>
        </nav>

        <p className="kw-footer-credit">
          © 2026 Knowhere · Built by{" "}
          <a
            href="https://github.com/himavarshithreddy"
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
