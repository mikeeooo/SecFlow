import { render } from "@testing-library/react";
import { gsap } from "gsap";
import { useRef, useState } from "react";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { usePageReveal } from "../components/usePageReveal";

function Page({ late }: { late: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  usePageReveal(ref, "/x");
  return (
    <div ref={ref}>
      <div data-page-header>Title</div>
      <section className="glass" data-testid="first">
        <p data-testid="content">Card content</p>
        <div className="glass" data-testid="nested" />
      </section>
      {late ? <section className="glass" data-testid="late" /> : null}
    </div>
  );
}

function Host() {
  const [late, setLate] = useState(false);
  return (
    <>
      <button onClick={() => setLate(true)}>load</button>
      <Page late={late} />
    </>
  );
}

describe("usePageReveal", () => {
  it("never fades a glass card, fades its content, skips nested cards, and animates late cards", async () => {
    const view = render(<Host />);
    // the frosted frame only slides; fading it would break its backdrop blur
    expect(view.getByTestId("first").style.opacity).toBe("");
    expect(gsap.getTweensOf(view.getByTestId("first")).length).toBeGreaterThan(0);
    expect(view.getByTestId("content").style.opacity).toBe("0");
    expect(gsap.getTweensOf(view.getByTestId("nested")).length).toBe(0); // rides along with its parent

    await act(async () => view.getByText("load").click());
    await act(async () => Promise.resolve()); // let the MutationObserver deliver
    expect(gsap.getTweensOf(view.getByTestId("late")).length).toBeGreaterThan(0);

    gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1));
    expect(view.getByTestId("content").getAttribute("style") ?? "").not.toContain("opacity");
    expect(view.getByTestId("first").getAttribute("style") ?? "").not.toContain("transform");
    expect(view.getByTestId("late").getAttribute("style") ?? "").not.toContain("opacity");
  });
});
