import { render, waitFor } from "@testing-library/react";
import { Alert } from "../components/ui/alert";
import { InlineMessage } from "../components/inline-message";

describe("an error is brought into view", () => {
  let spy: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    spy = vi.fn();
    Element.prototype.scrollIntoView = spy as unknown as typeof Element.prototype.scrollIntoView;
  });

  it("for an inline error, and again for a new text", async () => {
    const { rerender } = render(<InlineMessage tone="error">Pick a category.</InlineMessage>);
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" }));
    spy.mockClear();
    rerender(<InlineMessage tone="error">Enter an amount.</InlineMessage>);
    await waitFor(() => expect(spy).toHaveBeenCalled());
  });

  it("for a destructive alert, not for the other ones", async () => {
    const first = render(<Alert variant="destructive">failed</Alert>);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    first.unmount();
    spy.mockClear();
    render(
      <>
        <Alert variant="success">saved</Alert>
        <InlineMessage>hint</InlineMessage>
      </>,
    );
    await new Promise((r) => setTimeout(r, 400));
    expect(spy).not.toHaveBeenCalled();
  });
});
