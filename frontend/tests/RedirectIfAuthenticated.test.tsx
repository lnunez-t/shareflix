import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const me = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  authApi: { me: () => me(), logout: vi.fn() },
}));

const { AuthProvider, RedirectIfAuthenticated } = await import("@/components/AuthProvider");

function renderPage() {
  return render(
    <AuthProvider>
      <RedirectIfAuthenticated>
        <p>Bienvenue sur ShareFlix</p>
      </RedirectIfAuthenticated>
    </AuthProvider>,
  );
}

describe("RedirectIfAuthenticated", () => {
  beforeEach(() => {
    replace.mockReset();
    me.mockReset();
  });

  it("affiche la page à un visiteur", async () => {
    me.mockRejectedValue(new Error("401"));
    renderPage();
    expect(await screen.findByText("Bienvenue sur ShareFlix")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("envoie une personne connectée vers la home sans afficher la page", async () => {
    me.mockResolvedValue({ user: { id: "u1", name: "Emma" } });
    renderPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/home"));
    expect(screen.queryByText("Bienvenue sur ShareFlix")).toBeNull();
  });
});
