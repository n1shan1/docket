import type { ReactNode } from "react";

type RackCards = {
  dorothy: ReactNode;
  ruben: ReactNode;
  priya: ReactNode;
  marguerite: ReactNode;
};

/** Three columns of the workshop rack showing the states that stop a job from slipping. */
export function BoardRack({ cards }: { cards: RackCards }) {
  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded border-t-4 border-edge bg-slot p-3 pb-4">
          <h3 className="mb-3 px-1 text-lg font-extrabold">New</h3>
          <div className="grid gap-3 sm:grid-cols-[18.5rem_1fr] sm:items-start lg:grid-cols-1">
            <div className="rack-card" inert aria-hidden="true">{cards.dorothy}</div>
            <p className="px-1 text-base leading-snug text-ink">
              <span className="font-semibold">Message failed.</span> The reply didn&rsquo;t go out. One button sends it again, and the follow-ups wait until you decide.
            </p>
          </div>
        </div>

        <div className="rounded border-t-4 border-edge bg-slot p-3 pb-4">
          <h3 className="mb-3 px-1 text-lg font-extrabold">Contacted</h3>
          <ul className="grid gap-5">
            <li className="grid gap-3 sm:grid-cols-[18.5rem_1fr] sm:items-start lg:grid-cols-1">
              <div className="rack-card" inert aria-hidden="true">{cards.ruben}</div>
              <p className="px-1 text-base leading-snug text-ink">
                <span className="font-semibold">Needs a reply.</span> Ruben wrote 35 min ago. The follow-ups stop, and a person takes over.
              </p>
            </li>
            <li className="grid gap-3 border-t border-edge/70 pt-4 sm:grid-cols-[18.5rem_1fr] sm:items-start lg:grid-cols-1">
              <div className="rack-card" inert aria-hidden="true">{cards.priya}</div>
              <p className="px-1 text-base leading-snug text-ink">
                <span className="font-semibold">No next action.</span> A customer cancelled, or a job was forgotten. The card says so until you give it a next step. A cancelled time is free again at once.
              </p>
            </li>
          </ul>
        </div>

        <div className="rounded border-t-4 border-edge bg-slot p-3 pb-4">
          <h3 className="mb-3 px-1 text-lg font-extrabold">Booked</h3>
          <div className="grid gap-3 sm:grid-cols-[18.5rem_1fr] sm:items-start lg:grid-cols-1">
            <div className="rack-card" inert aria-hidden="true">{cards.marguerite}</div>
            <p className="px-1 text-base leading-snug text-ink">
              <span className="font-semibold">Two customers want the same time.</span> Both get it if two of your crew are free. If not, one gets it and the other chooses again. Nobody is booked twice.
            </p>
          </div>
        </div>
      </div>

      <p className="mt-6 border-t border-edge pt-4 text-base text-ink">
        <span className="font-semibold">STOP ends all messages.</span> Filling in the form again doesn&rsquo;t restart them.
      </p>
    </div>
  );
}
