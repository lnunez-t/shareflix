import { render, screen } from "@testing-library/react";
import Link from "next/link";
import { describe, expect, it } from "vitest";
import { MediaRow } from "@/components/MovieCard";
import type { MediaSummary } from "@/lib/api";

const media = {
  mediaType: "movie",
  tmdbId: 42,
  title: "Le Film",
  posterPath: null,
  year: 2024,
  genres: ["Drame"],
} as unknown as MediaSummary;

describe("MediaRow", () => {
  it("accepte un lien dans le sous-titre sans imbriquer de <a>", () => {
    const { container } = render(
      <MediaRow media={media} subtitle={<Link href="/groups/g1">Mon groupe</Link>} right={<button type="button">Options</button>} />,
    );
    expect(screen.getByRole("link", { name: "Le Film" })).toHaveAttribute("href", "/movie/movie-42");
    expect(screen.getByRole("link", { name: "Mon groupe" })).toHaveAttribute("href", "/groups/g1");
    expect(container.querySelector("a a")).toBeNull();
  });

  it("sans href, le titre n'est pas un lien", () => {
    render(<MediaRow media={media} href={false} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByText("Le Film").length).toBeGreaterThan(0);
  });
});
