import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Avatar, { GroupAvatar } from "@/components/Avatar";
import { API_URL } from "@/lib/api";

const emma = { id: "u1", name: "Emma Dupont", username: "emma", avatarUrl: null };

describe("Avatar", () => {
  it("affiche les initiales sans photo", () => {
    render(<Avatar user={emma} />);
    expect(screen.getByTitle("Emma Dupont")).toHaveTextContent("ED");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("affiche la photo servie par l'API, puis les initiales si elle ne charge pas", () => {
    render(<Avatar user={{ ...emma, avatarUrl: "/users/u1/avatar?v=1" }} />);
    const img = screen.getByRole("img", { name: "Emma Dupont" });
    expect(img).toHaveAttribute("src", `${API_URL}/users/u1/avatar?v=1`);
    fireEvent.error(img);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByTitle("Emma Dupont")).toHaveTextContent("ED");
  });
});

describe("GroupAvatar", () => {
  it("photo du groupe si elle existe, sinon les membres", () => {
    const members = [emma, { id: "u2", name: "Chloé Martin", username: "chloe", avatarUrl: null }];
    const { rerender } = render(<GroupAvatar group={{ name: "Soirée", photoUrl: null, members }} />);
    expect(screen.getByTitle("Chloé Martin")).toBeInTheDocument();

    rerender(<GroupAvatar group={{ name: "Soirée", photoUrl: "/groups/g1/photo?v=2", members }} />);
    expect(screen.getByRole("img", { name: "Soirée" })).toHaveAttribute("src", `${API_URL}/groups/g1/photo?v=2`);
  });
});
