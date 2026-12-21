import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ToastProvider, useToast } from "./ToastContext";

function TestHarness({ onPrimary, onSecondary }: { onPrimary?: () => void; onSecondary?: () => void }) {
  const { addToast } = useToast();
  return (
    <button
      onClick={() =>
        addToast({
          message: "Add a recovery email in Settings so you don't lose your data if you lose your passkeys.",
          type: "info",
          duration: 0,
          action: onPrimary ? { label: "Settings", onClick: onPrimary } : undefined,
          secondaryAction: onSecondary ? { label: "Don't remind again", onClick: onSecondary } : undefined,
        })
      }
    >
      Trigger
    </button>
  );
}

describe("ToastContext", () => {
  it("renders stacked toast with Settings and Don't remind again buttons", async () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();

    render(
      <ToastProvider>
        <TestHarness onPrimary={onPrimary} onSecondary={onSecondary} />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText("Trigger"));
    expect(screen.getByText(/Add a recovery email in Settings/)).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
    expect(screen.getByText("Don't remind again")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Don't remind again"));
    expect(onSecondary).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByText(/Add a recovery email in Settings/)).not.toBeInTheDocument();
    });
  });

  it("invokes primary action and closes toast", async () => {
    const onPrimary = vi.fn();
    render(
      <ToastProvider>
        <TestHarness onPrimary={onPrimary} />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText("Trigger"));
    fireEvent.click(screen.getByText("Settings"));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByText(/Add a recovery email in Settings/)).not.toBeInTheDocument();
    });
  });
});
