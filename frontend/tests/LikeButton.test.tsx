import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LikeButton from "@/components/LikeButton";

describe("LikeButton", () => {
  it("like quand ce n'est pas encore aimé", () => {
    const onToggle = vi.fn();
    render(<LikeButton likes={3} liked={false} onToggle={onToggle} />);
    const button = screen.getByRole("button", { name: "J'aime (3 likes)" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("retire le like quand c'est déjà aimé", () => {
    const onToggle = vi.fn();
    render(<LikeButton likes={1} liked onToggle={onToggle} />);
    const button = screen.getByRole("button", { name: "Retirer mon like (1 like)" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith(false);
  });
});
