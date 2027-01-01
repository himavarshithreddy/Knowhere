import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
  ContactPage,
  DataDeletion,
  PrivacyPolicy,
  TermsAndConditions,
} from "./LegalPages";

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, loading: false }),
}));

describe("Legal & Support Pages", () => {
  it("renders Privacy Policy with support@theknowhere.space", () => {
    render(
      <MemoryRouter>
        <PrivacyPolicy />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getAllByText("support@theknowhere.space").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Private Vault Protection/i)).toBeInTheDocument();
  });

  it("renders Terms & Conditions with support@theknowhere.space", () => {
    render(
      <MemoryRouter>
        <TermsAndConditions />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Terms & Conditions" })).toBeInTheDocument();
    expect(screen.getAllByText("support@theknowhere.space").length).toBeGreaterThanOrEqual(1);
  });

  it("renders User Data Deletion instructions with in-app, Instagram, and email options", () => {
    render(
      <MemoryRouter>
        <DataDeletion />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: "User Data Deletion" })).toBeInTheDocument();
    expect(screen.getByText(/Delete Your Account Immediately In-App/i)).toBeInTheDocument();
    expect(screen.getByText(/Disconnect Instagram Integration Only/i)).toBeInTheDocument();
    expect(screen.getAllByText("support@theknowhere.space").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Contact & Support page with support@theknowhere.space", () => {
    render(
      <MemoryRouter>
        <ContactPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Contact & Support" })).toBeInTheDocument();
    expect(screen.getAllByText("support@theknowhere.space").length).toBeGreaterThanOrEqual(1);
  });
});
