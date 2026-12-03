import { render, screen, waitFor } from "@testing-library/react";
import { DialogContent, Dialog, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { ResponsiveDialog } from "../components/responsive-dialog";

const phone = (on: boolean) => {
  window.matchMedia = ((q: string) =>
    ({ matches: on && q.includes("pointer: coarse"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as unknown as MediaQueryList) as typeof window.matchMedia;
};

describe("focus when a dialog opens", () => {
  afterEach(() => phone(false));

  it("moves into the first field on a computer", async () => {
    phone(false);
    render(
      <ResponsiveDialog open onOpenChange={() => {}} title="T">
        <input aria-label="name" />
      </ResponsiveDialog>,
    );
    await waitFor(() => expect(screen.getByLabelText("name")).toHaveFocus());
  });

  it("leaves the fields alone on a phone, a field with autoFocus too", async () => {
    phone(true);
    render(
      <ResponsiveDialog open onOpenChange={() => {}} title="T">
        <input aria-label="name" autoFocus />
      </ResponsiveDialog>,
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
    expect(screen.getByLabelText("name")).not.toHaveFocus();
  });

  it("does the same for the plain dialog", async () => {
    phone(true);
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>T</DialogTitle>
          <DialogDescription>d</DialogDescription>
          <input aria-label="code" autoFocus />
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
  });
});
