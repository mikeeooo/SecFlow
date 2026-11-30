import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Wordmark, playWordmark } from "../components/Wordmark";

describe("Wordmark", () => {
  it("keeps an accessible name while the letters are split for the animation", () => {
    render(<Wordmark />);
    expect(screen.getByText("SecFlow")).toBeInTheDocument();
  });

  it("starts hidden and ends as the plain static logo", () => {
    const { container } = render(<Wordmark />);
    const root = container.firstElementChild as HTMLElement;
    const tl = playWordmark(root);
    const brush = root.querySelector("[data-brush]")!;
    expect(brush.getAttribute("stroke-dashoffset")).toBe("-1");
    tl.progress(1);
    expect(brush.hasAttribute("stroke-dasharray")).toBe(false);
    expect(brush.hasAttribute("stroke-dashoffset")).toBe(false);
    root.querySelectorAll("[data-letter]").forEach((letter) => expect(letter.getAttribute("style")).toBeNull());
  });
});
